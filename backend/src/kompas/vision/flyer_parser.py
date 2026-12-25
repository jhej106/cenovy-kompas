"""Vision AI parser českých akčních letáků s vynuceným JSON schématem a rozpočtovou brzdou."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

from pydantic import ValidationError

from kompas.models import RawFlyerItem
from kompas.vision.ai_client import AIClient, AIClientError
from kompas.vision.budget_guard import BudgetGuard
from kompas.vision.pdf_renderer import render_pdf_pages_ephemeral

logger = logging.getLogger(__name__)

_ALLOWED_CATEGORIES: frozenset[str] = frozenset(
    {
        "dairy",
        "bakery",
        "beverages",
        "meat",
        "produce",
        "pantry",
        "drugstore",
        "frozen",
        "other",
    }
)

# Nativní Structured Outputs schéma pro Gemini API (vynutí kořenový JSON objekt)
FLYER_GEMINI_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "page_validity_from": {"type": "STRING", "nullable": True},
        "page_validity_to": {"type": "STRING", "nullable": True},
        "items": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "raw_name": {"type": "STRING"},
                    "brand": {"type": "STRING", "nullable": True},
                    "category_slug": {
                        "type": "STRING",
                        "enum": sorted(_ALLOWED_CATEGORIES),
                    },
                    "package_text": {"type": "STRING"},
                    "regular_promo_price_czk": {"type": "NUMBER", "nullable": True},
                    "loyalty_price_czk": {"type": "NUMBER", "nullable": True},
                    "is_per_100g": {"type": "BOOLEAN"},
                    "min_quantity": {"type": "INTEGER"},
                    "price_is_per_single_piece": {"type": "BOOLEAN"},
                    "deposit_excluded_note": {"type": "BOOLEAN"},
                    "confidence": {"type": "NUMBER"},
                },
                "required": ["raw_name", "category_slug", "package_text", "confidence"],
            },
        },
    },
    "required": ["items"],
}

FLYER_VISION_SYSTEM_PROMPT = """Jsi přesný extraktor objektivních tržních faktů z českých letáků.
Vrať VÝHRADNĚ platný JSON objekt odpovídající tomuto schématu:
{
  "page_validity_from": "YYYY-MM-DD nebo null",
  "page_validity_to": "YYYY-MM-DD nebo null",
  "items": [
    {
      "raw_name": "string (přesný název výrobku bez reklamních sloganů)",
      "brand": "string nebo null",
      "category_slug": "dairy|bakery|beverages|meat|produce|pantry|drugstore|frozen|other",
      "package_text": "string (např. '250 g', '6 x 1,5 l', '100 g')",
      "regular_promo_price_czk": "number nebo null (cena na pokladně bez věrnostní aplikace)",
      "loyalty_price_czk": "number nebo null (cena s věrnostní kartou/aplikací)",
      "is_per_100g": "boolean (true u uzenin, sýrů a masa s cenou za 100 g)",
      "min_quantity": "integer (výchozí 1; > 1 jen u 'při koupi X ks', ne u krabice/multipacku)",
      "price_is_per_single_piece": "boolean (výchozí false; true jen pro cenu za 1 ks v akci)",
      "deposit_excluded_note": "boolean (true pokud je uvedena záloha za lahev)",
      "confidence": "number (0.0 až 1.0)"
    }
  ]
}

ZÁVAZNÁ PRAVIDLA:
1. Nikdy si nevymýšlej ceny ani gramáže. Je-li cenovka nečitelná, nastav confidence < 0.5.
2. Přeškrtnuté „původní ceny“ a procenta slev z letáku zcela ignoruj – čti jen cenu na pokladně.
3. Vratné zálohy za lahve ('+ záloha 3 Kč') nepřičítej k ceně a nastav deposit_excluded_note = true.
4. U pultového prodeje ('100 g' / 'za 100 g') nastav is_per_100g = true a package_text = "100 g".
5. Neextrahuj nepotravinové zboží (oblečení, nářadí, nábytek) – jen potraviny, nápoje a drogerii.
6. MULTIPACK VS. MNOŽSTEVNÍ AKCE (KRITICKÉ): U uzavřeného balení více kusů (např. zmrzlina
   multipack '4 x 75 ml' za 74,90 Kč, kapsičky '24 x 85 g' za 199 Kč, tuňák '3 x 65 g' za
   74,90 Kč, Kofola '4 x 2 l' za 89,90 Kč) je cena ZA CELÉ BALENÍ: zapiš package_text =
   "4 x 75 ml", price_is_per_single_piece = false a min_quantity = 1. Pole
   price_is_per_single_piece = true nastav jen tehdy, když cenovka výslovně ukazuje cenu za
   1 jednotlivý kus při koupi více kusů (např. '14,90 Kč za 1 ks při koupi 6 ks').
"""


def _coerce_optional_float(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        cleaned = val.replace("Kč", "").replace(" ", "").replace(",", ".").strip()
        if not cleaned:
            return None
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def _extract_resilient_items(raw_payload: dict[str, Any]) -> list[RawFlyerItem]:
    """Bezpečně převede položky z AI odpovědi tak, aby jedna rozbitá položka neshodila leták."""
    raw_items = raw_payload.get("items")
    if not isinstance(raw_items, list):
        return []

    parsed_items: list[RawFlyerItem] = []
    for entry in raw_items:
        if not isinstance(entry, dict):
            continue
        cleaned = dict(entry)
        raw_cat = str(cleaned.get("category_slug") or "other").strip().lower()
        cleaned["category_slug"] = raw_cat if raw_cat in _ALLOWED_CATEGORIES else "other"

        if not cleaned.get("package_text"):
            cleaned["package_text"] = "100 g" if cleaned.get("is_per_100g") else "1 ks"

        cleaned["regular_promo_price_czk"] = _coerce_optional_float(
            cleaned.get("regular_promo_price_czk")
        )
        cleaned["loyalty_price_czk"] = _coerce_optional_float(
            cleaned.get("loyalty_price_czk")
        )

        raw_mq = cleaned.get("min_quantity")
        try:
            mq_int = int(raw_mq) if raw_mq is not None else 1
        except (TypeError, ValueError):
            mq_int = 1
        cleaned["min_quantity"] = max(1, mq_int)

        raw_conf = _coerce_optional_float(cleaned.get("confidence"))
        cleaned["confidence"] = (
            max(0.0, min(1.0, raw_conf)) if raw_conf is not None else 0.8
        )

        try:
            parsed_items.append(RawFlyerItem.model_validate(cleaned))
        except ValidationError as exc:
            logger.warning("Přeskakuji neplatnou položku z Vision AI: %s", exc)
    return parsed_items


@dataclass(frozen=True, slots=True)
class ParsedFlyerResult:
    """Souhrnný výsledek přečtení celého PDF letáku (po okamžitém smazání obrázků)."""

    flyer_sha256: str
    total_pdf_pages: int
    processed_pages: int
    skipped_pages: int
    valid_from: str
    valid_to: str
    items: list[RawFlyerItem]
    total_estimated_cost_czk: float


class FlyerVisionParser:
    """Spojuje Zero-Retention PDF renderer, BudgetGuard a Vision AI klienta."""

    def __init__(
        self,
        *,
        ai_client: AIClient,
        budget_guard: BudgetGuard,
        pages_per_batch: int = 2,
    ) -> None:
        self.ai_client = ai_client
        self.budget_guard = budget_guard
        self.pages_per_batch = max(1, min(pages_per_batch, 4))

    def parse_pdf_bytes(
        self,
        pdf_bytes: bytes,
        *,
        chain_name: str,
        loyalty_program_name: str,
        fallback_valid_from: str,
        fallback_valid_to: str,
        skip_non_food_pages: bool = True,
    ) -> ParsedFlyerResult:
        """Převede PDF v dočasné složce, vytáhne položky přes Vision AI a vše uklidí."""
        all_items: list[RawFlyerItem] = []
        detected_from: str | None = None
        detected_to: str | None = None
        total_cost_czk: float = 0.0

        with render_pdf_pages_ephemeral(
            pdf_bytes,
            skip_non_food_pages=skip_non_food_pages,
        ) as render_batch:
            pages = render_batch.rendered_pages
            for start_idx in range(0, len(pages), self.pages_per_batch):
                chunk = pages[start_idx : start_idx + self.pages_per_batch]

                # Před každým síťovým voláním AI ověříme rozpočet v Kč i limit stránek
                self.budget_guard.assert_can_process_pages(len(chunk))

                page_nums = ", ".join(str(p.page_number) for p in chunk)
                user_prompt = (
                    f"Obchodní řetězec: {chain_name} "
                    f"(věrnostní program: {loyalty_program_name}). "
                    f"Stránky letáku: {page_nums}. "
                    f"Výchozí období letáku: {fallback_valid_from} až {fallback_valid_to}. "
                    "Extrahuj všechny čitelné potraviny, nápoje a drogerii do JSONu."
                )

                try:
                    ai_resp = self.ai_client.generate_vision_json(
                        system_prompt=FLYER_VISION_SYSTEM_PROMPT,
                        user_prompt=user_prompt,
                        jpeg_images=[p.jpeg_bytes for p in chunk],
                        response_schema=FLYER_GEMINI_RESPONSE_SCHEMA,
                    )
                except AIClientError as exc:
                    logger.warning(
                        "Vision AI dávka pro %s (strany %s) selhala: %s – přeskakuji dávku.",
                        chain_name,
                        page_nums,
                        exc,
                    )
                    continue

                call_cost = self.budget_guard.record_vision_call(
                    model_name=ai_resp.model_name,
                    input_tokens=ai_resp.input_tokens,
                    output_tokens=ai_resp.output_tokens,
                    pages_count=len(chunk),
                )
                total_cost_czk = round(total_cost_czk + call_cost, 6)

                raw_from = ai_resp.data.get("page_validity_from")
                raw_to = ai_resp.data.get("page_validity_to")
                if not detected_from and isinstance(raw_from, str) and len(raw_from) >= 10:
                    detected_from = raw_from[:10]
                if not detected_to and isinstance(raw_to, str) and len(raw_to) >= 10:
                    detected_to = raw_to[:10]

                all_items.extend(_extract_resilient_items(ai_resp.data))

            return ParsedFlyerResult(
                flyer_sha256=render_batch.flyer_sha256,
                total_pdf_pages=render_batch.total_pdf_pages,
                processed_pages=len(pages),
                skipped_pages=len(render_batch.skipped_page_numbers),
                valid_from=detected_from or fallback_valid_from[:10],
                valid_to=detected_to or fallback_valid_to[:10],
                items=all_items,
                total_estimated_cost_czk=total_cost_czk,
            )
