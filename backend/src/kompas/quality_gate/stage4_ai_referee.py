"""Fáze 4 Quality Gate: Dávkový AI Rozhodčí pro podezřelé odchylky z Fáze 3.

PROČ MÁ AI ROZHODČÍ ABSOLUTNÍ ZÁKAZ MĚNIT SAMOTNOU CENU (`price_czk`):
Umělá inteligence si nikdy nesmí „domýšlet“, kolik zboží asi stojí. Může udělat
pouze jedno ze tří rozhodnutí:
1. `APPROVE` – jde o skutečný sezónní výprodej (např. čokoládoví zajíci po Velikonocích -75 %).
2. `QUARANTINE` – jde o chybu čtení / uříznutou číslici -> přesunout do `quarantine_queue`.
3. `FIX_PARSE` – opravit POUZE špatně rozparsovanou jednotku nebo balení z původního textu
   (např. '100 g' pultové šunky omylem zapsané jako '1 ks', nebo '6 x 1,5 l' jako '1,5 l').
   Samotná čísla `regular_promo_price_czk` a `loyalty_price_czk` jsou v kódu zamčena!

GRACEFUL DEGRADATION (BEZ API KLÍČE):
Pokud uživatel nemá nastavený `AI_API_KEY` (nebo zasáhla finanční brzda), Fáze 4 se
bezpečně přeskočí a všechny podezřelé položky uloží do karantény.
"""

from __future__ import annotations

import json
from dataclasses import dataclass

from kompas.config import DEFAULT_MAX_REFEREE_ITEMS_PER_RUN
from kompas.db import KompasDB
from kompas.models import NormalizedOffer
from kompas.quality_gate.stage2_schema import validate_single_offer_rules
from kompas.quality_gate.stage3_anomaly import SuspiciousCandidate
from kompas.vision.ai_client import AIClient, AIClientError
from kompas.vision.budget_guard import BudgetExceededError, BudgetGuard

REFEREE_SYSTEM_PROMPT = """Jsi přísný datový auditor českých letákových cen (AI Rozhodčí).
Dostaneš JSON pole podezřelých položek zachycených matematickým filtrem.
Pro každou položku (`index`) vrať verdikt v JSON objektu:
{
  "decisions": [
    {
      "index": 0,
      "verdict": "APPROVE | QUARANTINE | FIX_PARSE",
      "reason": "stručné české vysvětlení",
      "fixed_package_text": "string nebo null (vyplň jen při FIX_PARSE)",
      "fixed_is_per_100g": "boolean nebo null (vyplň jen při FIX_PARSE)",
      "fixed_price_is_per_single_piece": "boolean nebo null (vyplň jen při FIX_PARSE)"
    }
  ]
}

PRAVIDLA ROZHODOVÁNÍ:
- QUARANTINE: Očividná chyba čtení cenovky (např. uříznutá číslice 4,90 Kč místo 49,90 Kč).
- FIX_PARSE: Cena je správně, ale v `raw_name` / `package_text` byla přehlédnuta gramáž,
  multipack (6x1,5 l) nebo pultový prodej za 100 g. NIKDY neměň samotnou cenu!
- APPROVE: Pouze pokud je extrémní sleva (např. -72 %) realistická vzhledem k balení a produktu.
"""


@dataclass(frozen=True, slots=True)
class Stage4RefereeResult:
    """Výsledek dávkového posouzení podezřelých položek."""

    approved_offers: list[NormalizedOffer]
    quarantined_count: int
    fixed_parse_count: int


def _quarantine_candidate(
    db: KompasDB,
    *,
    chain_id: str,
    price_zone_id: str,
    cand: SuspiciousCandidate,
    reason: str,
) -> None:
    db.enqueue_quarantine(
        chain_id=chain_id,
        price_zone_id=price_zone_id,
        raw_payload={
            "raw_item": cand.raw_item.model_dump(),
            "anomaly_reasons": cand.anomaly_reasons,
        },
        stage_failed="stage4_referee",
        reason=reason,
    )


def run_stage4_ai_referee(
    db: KompasDB,
    *,
    chain_id: str,
    price_zone_id: str,
    candidates: list[SuspiciousCandidate],
    ai_client: AIClient | None = None,
    budget_guard: BudgetGuard | None = None,
    max_items_per_run: int = DEFAULT_MAX_REFEREE_ITEMS_PER_RUN,
) -> Stage4RefereeResult:
    """Posoudí podezřelé položky v jednom dávkovém dotazu nebo je bezpečně dá do karantény."""
    if not candidates:
        return Stage4RefereeResult(
            approved_offers=[], quarantined_count=0, fixed_parse_count=0
        )

    quarantined = 0
    approved: list[NormalizedOffer] = []
    fixed_count = 0

    # 1. Tvrdý limit počtu položek poslaných AI Rozhodčímu v jednom běhu
    within_cap = candidates[:max_items_per_run]
    overflow = candidates[max_items_per_run:]
    for extra_cand in overflow:
        _quarantine_candidate(
            db,
            chain_id=chain_id,
            price_zone_id=price_zone_id,
            cand=extra_cand,
            reason=f"Překročen limit MAX_REFEREE_ITEMS_PER_RUN ({max_items_per_run}).",
        )
        quarantined += 1

    # 2. Graceful Degradation bez API klíče
    if ai_client is None or not ai_client.settings.has_ai_key:
        for cand in within_cap:
            _quarantine_candidate(
                db,
                chain_id=chain_id,
                price_zone_id=price_zone_id,
                cand=cand,
                reason="Bez AI_API_KEY přesunuto automaticky do karantény: "
                + "; ".join(cand.anomaly_reasons),
            )
            quarantined += 1
        return Stage4RefereeResult(
            approved_offers=[], quarantined_count=quarantined, fixed_parse_count=0
        )

    # 3. Kontrola měsíční finanční brzdy před voláním AI
    if budget_guard is not None:
        try:
            budget_guard.assert_can_call_referee()
        except BudgetExceededError as exc:
            for cand in within_cap:
                _quarantine_candidate(
                    db,
                    chain_id=chain_id,
                    price_zone_id=price_zone_id,
                    cand=cand,
                    reason=f"Finanční brzda aktivní ({exc}) – přesunuto do karantény.",
                )
                quarantined += 1
            return Stage4RefereeResult(
                approved_offers=[], quarantined_count=quarantined, fixed_parse_count=0
            )

    # 4. Sestavení jediného kompaktního JSON požadavku pro všechny kandidáty
    batch_items = [
        {
            "index": idx,
            "raw_name": c.raw_item.raw_name,
            "package_text": c.raw_item.package_text,
            "is_per_100g": c.raw_item.is_per_100g,
            "price_is_per_single_piece": c.raw_item.price_is_per_single_piece,
            "price_czk": c.offer.price_czk,
            "parsed_unit_price_czk": c.offer.unit_price_czk,
            "parsed_base_unit": c.offer.base_unit,
            "historical_median_price_czk": c.historical_median_price_czk,
            "historical_median_unit_price_czk": c.historical_median_unit_price_czk,
            "historical_base_unit": c.existing_product.base_unit,
            "anomaly_reasons": c.anomaly_reasons,
        }
        for idx, c in enumerate(within_cap)
    ]

    try:
        resp = ai_client.generate_text_json(
            system_prompt=REFEREE_SYSTEM_PROMPT,
            user_prompt=json.dumps({"items": batch_items}, ensure_ascii=False),
        )
        if budget_guard is not None:
            budget_guard.record_referee_call(
                model_name=resp.model_name,
                input_tokens=resp.input_tokens,
                output_tokens=resp.output_tokens,
            )
    except AIClientError as exc:
        for cand in within_cap:
            _quarantine_candidate(
                db,
                chain_id=chain_id,
                price_zone_id=price_zone_id,
                cand=cand,
                reason=f"Selhání AI Rozhodčího ({exc}) – bezpečně uloženo do karantény.",
            )
            quarantined += 1
        return Stage4RefereeResult(
            approved_offers=[], quarantined_count=quarantined, fixed_parse_count=0
        )

    decisions_raw = resp.data.get("decisions") or []
    decisions_by_idx: dict[int, dict] = {
        int(d["index"]): d
        for d in decisions_raw
        if isinstance(d, dict) and "index" in d
    }

    for idx, cand in enumerate(within_cap):
        decision = decisions_by_idx.get(idx)
        if decision is None:
            _quarantine_candidate(
                db,
                chain_id=chain_id,
                price_zone_id=price_zone_id,
                cand=cand,
                reason="AI Rozhodčí nevrátil verdikt pro tuto položku.",
            )
            quarantined += 1
            continue

        verdict = str(decision.get("verdict", "QUARANTINE")).upper().strip()
        reason_txt = str(decision.get("reason", "Bez udání důvodu."))

        if verdict == "APPROVE":
            approved.append(cand.offer)
        elif verdict == "FIX_PARSE":
            # ZÁMEK CENY: Přebíráme výhradně opravu textu balení / příznaků 100g a multipacku,
            # původní ceny z `cand.raw_item` zůstávají 100% nedotčené!
            new_pkg_text = (
                str(decision["fixed_package_text"])
                if decision.get("fixed_package_text")
                else cand.raw_item.package_text
            )
            new_100g = (
                bool(decision["fixed_is_per_100g"])
                if decision.get("fixed_is_per_100g") is not None
                else cand.raw_item.is_per_100g
            )
            new_single = (
                bool(decision["fixed_price_is_per_single_piece"])
                if decision.get("fixed_price_is_per_single_piece") is not None
                else cand.raw_item.price_is_per_single_piece
            )

            patched_raw = cand.raw_item.model_copy(
                update={
                    "package_text": new_pkg_text,
                    "is_per_100g": new_100g,
                    "price_is_per_single_piece": new_single,
                }
            )
            revalidated_offer, err = validate_single_offer_rules(
                patched_raw,
                valid_from=cand.offer.valid_from,
                valid_to=cand.offer.valid_to or cand.offer.valid_from,
            )
            if revalidated_offer is not None:
                approved.append(revalidated_offer)
                fixed_count += 1
            else:
                _quarantine_candidate(
                    db,
                    chain_id=chain_id,
                    price_zone_id=price_zone_id,
                    cand=cand,
                    reason=f"FIX_PARSE neprošel validací Fáze 2: {err}",
                )
                quarantined += 1
        else:
            _quarantine_candidate(
                db,
                chain_id=chain_id,
                price_zone_id=price_zone_id,
                cand=cand,
                reason=f"Zamítnuto AI Rozhodčím: {reason_txt}",
            )
            quarantined += 1

    return Stage4RefereeResult(
        approved_offers=approved,
        quarantined_count=quarantined,
        fixed_parse_count=fixed_count,
    )
