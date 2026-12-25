"""Vision AI parser českých akčních letáků s vynuceným JSON schématem a rozpočtovou brzdou."""

from __future__ import annotations

from dataclasses import dataclass

from kompas.models import FlyerPageExtraction, RawFlyerItem
from kompas.vision.ai_client import AIClient
from kompas.vision.budget_guard import BudgetGuard
from kompas.vision.pdf_renderer import render_pdf_pages_ephemeral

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
      "min_quantity": "integer (výchozí 1; např. 2 u 'při koupi 2 ks', 3 u '2+1')",
      "price_is_per_single_piece": "boolean (true pokud cena u multipacku platí za 1 kus)",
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
"""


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

                ai_resp = self.ai_client.generate_vision_json(
                    system_prompt=FLYER_VISION_SYSTEM_PROMPT,
                    user_prompt=user_prompt,
                    jpeg_images=[p.jpeg_bytes for p in chunk],
                )

                call_cost = self.budget_guard.record_vision_call(
                    model_name=ai_resp.model_name,
                    input_tokens=ai_resp.input_tokens,
                    output_tokens=ai_resp.output_tokens,
                    pages_count=len(chunk),
                )
                total_cost_czk = round(total_cost_czk + call_cost, 6)

                extraction = FlyerPageExtraction.model_validate(ai_resp.data)
                if not detected_from and extraction.page_validity_from:
                    detected_from = extraction.page_validity_from[:10]
                if not detected_to and extraction.page_validity_to:
                    detected_to = extraction.page_validity_to[:10]

                all_items.extend(extraction.items)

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
