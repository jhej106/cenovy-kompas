"""Fáze 3 Quality Gate: Matematický detektor anomálií oproti 180denní historii (0 tokenů).

PROČ 95 % POLOŽEK PROJDE TUDY BEZ VOLÁNÍ UMĚLÉ INTELIGENCE:
Většina cen v letácích se pohybuje v běžném historickém pásmu (+/- 35 % od mediánu).
Fáze 3 porovná každou položku s její 180denní historií v SQLite čistou matematikou.
Do Fáze 4 (AI Rozhodčí) odkloní jen skutečně podezřelé skoky:
- propad ceny o > 70 % (např. chybějící číslice: 4,90 Kč místo 49,90 Kč),
- skok jednotkové ceny > 2,8× (např. cena za 100 g omylem zapsaná jako 1 kg),
- nárůst ceny o > 120 % nad medián,
- změna základní jednotky `kg <-> ks` u již známého produktu.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from statistics import median

from kompas.config import (
    FUZZY_MATCH_THRESHOLD,
    QG_ANOMALY_MAX_DROP_RATIO,
    QG_ANOMALY_MAX_RISE_RATIO,
    QG_ANOMALY_UNIT_JUMP_FACTOR,
)
from kompas.db import KompasDB
from kompas.models import NormalizedOffer, ProductRecord, RawFlyerItem
from kompas.normalizer import (
    _extract_comparison_tokens,
    normalize_key_for_alias,
    token_sort_similarity,
)


@dataclass(frozen=True, slots=True)
class SuspiciousCandidate:
    """Podezřelá položka zachycená ve Fázi 3 a předaná AI Rozhodčímu ve Fázi 4."""

    raw_item: RawFlyerItem
    offer: NormalizedOffer
    existing_product: ProductRecord
    historical_median_price_czk: float
    historical_median_unit_price_czk: float
    anomaly_reasons: list[str]


@dataclass(frozen=True, slots=True)
class Stage3AnomalyResult:
    """Rozdělení položek na okamžitě schválené (0 tokenů) a podezřelé pro Fázi 4."""

    clean_offers: list[NormalizedOffer]
    suspicious_candidates: list[SuspiciousCandidate]


def _find_existing_product_readonly(
    db: KompasDB,
    offer: NormalizedOffer,
    *,
    chain_id: str,
) -> ProductRecord | None:
    """Vyhledá existující produkt v DB BEZ ohledu na `base_unit` (aby odhalil záměnu kg <-> ks)."""
    if offer.ean_primary:
        by_ean = db.get_product_by_ean(offer.ean_primary)
        if by_ean is not None:
            return by_ean

    alias_id = db.find_alias_product_id(chain_id, offer.raw_name_normalized)
    if alias_id is not None:
        by_alias = db.get_product_by_id(alias_id)
        if by_alias is not None:
            return by_alias

    offer_brand_norm = normalize_key_for_alias(offer.brand or "")
    offer_full = _extract_comparison_tokens(offer.canonical_name, brand=None)
    offer_core = _extract_comparison_tokens(offer.canonical_name, brand=offer.brand)

    best: ProductRecord | None = None
    best_score = 0.0
    for cand in db.list_products_by_category(offer.category_slug):
        cand_brand_norm = normalize_key_for_alias(cand.brand or "")
        if offer_brand_norm and cand_brand_norm and offer_brand_norm != cand_brand_norm:
            continue

        cand_full = _extract_comparison_tokens(cand.canonical_name, brand=None)
        cand_core = _extract_comparison_tokens(cand.canonical_name, brand=cand.brand)

        if offer_brand_norm and offer_brand_norm == cand_brand_norm:
            score = token_sort_similarity(offer_core, cand_core)
        else:
            score = token_sort_similarity(offer_full, cand_full)
            if min(len(offer_core), len(cand_core)) >= 2:
                score = max(score, token_sort_similarity(offer_core, cand_core))

        if score >= FUZZY_MATCH_THRESHOLD and score > best_score:
            best_score = score
            best = cand

    return best


def run_stage3_anomaly_detection(
    db: KompasDB,
    *,
    chain_id: str,
    valid_pairs: list[tuple[RawFlyerItem, NormalizedOffer]],
    as_of: date | None = None,
) -> Stage3AnomalyResult:
    """Porovná položky s jejich 180denní historií a oddělí anomálie od běžných cen."""
    today = as_of or date.today()
    since_180d = (today - timedelta(days=180)).isoformat()

    clean: list[NormalizedOffer] = []
    suspicious: list[SuspiciousCandidate] = []

    for raw_item, offer in valid_pairs:
        existing = _find_existing_product_readonly(db, offer, chain_id=chain_id)
        if existing is None:
            clean.append(offer)
            continue

        history = db.get_price_history(existing.id, since_date=since_180d)
        if not history:
            clean.append(offer)
            continue

        med_price = float(median(ev.price_czk for ev in history))
        med_unit = float(median(ev.unit_price_czk for ev in history))
        reasons: list[str] = []

        if offer.base_unit != existing.base_unit:
            reasons.append(
                f"Změna základní jednotky z '{existing.base_unit}' na '{offer.base_unit}'."
            )

        if med_price > 0:
            drop_ratio = (med_price - offer.price_czk) / med_price
            rise_ratio = (offer.price_czk - med_price) / med_price
            if drop_ratio > QG_ANOMALY_MAX_DROP_RATIO:
                reasons.append(
                    f"Pokles ceny o {drop_ratio * 100:.1f} % oproti 180d mediánu "
                    f"({offer.price_czk:.2f} vs. {med_price:.2f} Kč)."
                )
            if rise_ratio > QG_ANOMALY_MAX_RISE_RATIO:
                reasons.append(
                    f"Nárůst ceny o {rise_ratio * 100:.1f} % nad 180d medián "
                    f"({offer.price_czk:.2f} vs. {med_price:.2f} Kč)."
                )

        if med_unit > 0 and offer.base_unit == existing.base_unit:
            ratio = (
                offer.unit_price_czk / med_unit
                if offer.unit_price_czk >= med_unit
                else med_unit / offer.unit_price_czk
            )
            if ratio > QG_ANOMALY_UNIT_JUMP_FACTOR:
                reasons.append(
                    f"Jednotková cena se liší {ratio:.2f}× od 180d mediánu "
                    f"({offer.unit_price_czk:.2f} vs. {med_unit:.2f} Kč/{offer.base_unit})."
                )

        if reasons:
            suspicious.append(
                SuspiciousCandidate(
                    raw_item=raw_item,
                    offer=offer,
                    existing_product=existing,
                    historical_median_price_czk=med_price,
                    historical_median_unit_price_czk=med_unit,
                    anomaly_reasons=reasons,
                )
            )
        else:
            clean.append(offer)

    return Stage3AnomalyResult(
        clean_offers=clean,
        suspicious_candidates=suspicious,
    )
