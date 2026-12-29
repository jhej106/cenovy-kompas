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
    get_compatible_categories,
    infer_or_clean_brand,
    is_private_label_brand,
    score_product_match,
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
    """Vyhledá existující produkt v DB pomocí Matcheru v3 BEZ ohledu na `base_unit`."""
    if offer.ean_primary:
        by_ean = db.get_product_by_ean(offer.ean_primary)
        if by_ean is not None:
            return by_ean

    alias_id = db.find_alias_product_id(chain_id, offer.raw_name_normalized)
    if alias_id is not None:
        by_alias = db.get_product_by_id(alias_id)
        if by_alias is not None:
            return by_alias

    resolved_brand = infer_or_clean_brand(offer.canonical_name, offer.brand)
    search_categories = (
        get_compatible_categories(offer.category_slug)
        if resolved_brand
        else (offer.category_slug,)
    )
    candidates = db.list_products_by_categories(search_categories)
    chains_map = (
        db.get_product_chains_map([c.id for c in candidates])
        if is_private_label_brand(resolved_brand)
        else {}
    )

    best: ProductRecord | None = None
    best_score = 0.0
    for cand in candidates:
        cand_chains = chains_map.get(cand.id, set())
        if cand_chains:
            other_chains = cand_chains - {chain_id}
            cand_chain = next(iter(other_chains)) if other_chains else chain_id
        else:
            cand_chain = None

        score = score_product_match(
            name_a=offer.canonical_name,
            brand_a=resolved_brand,
            category_a=offer.category_slug,
            base_unit_a=offer.base_unit,
            name_b=cand.canonical_name,
            brand_b=cand.brand,
            category_b=cand.category_slug,
            base_unit_b=cand.base_unit,
            chain_a=chain_id,
            chain_b=cand_chain,
            package_size_a=offer.package_size,
            package_size_b=cand.current_package_size,
            ignore_base_unit=True,
        )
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
