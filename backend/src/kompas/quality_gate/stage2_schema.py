"""Fáze 2 Quality Gate: Tvrdá validace schématu, jistoty AI, platnosti a jednotkových cen."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from kompas.config import (
    CATEGORY_UNIT_PRICE_BOUNDS,
    QG_MAX_FLYER_VALIDITY_DAYS,
    QG_MAX_PRICE_CZK,
    QG_MIN_PRICE_CZK,
    QG_MIN_VISION_CONFIDENCE,
)
from kompas.db import KompasDB
from kompas.legal_guard import scan_text_content
from kompas.models import BaseUnit, NormalizedOffer, RawFlyerItem
from kompas.normalizer import normalize_raw_flyer_item

# Zpřesněné hranice podle kombinace (kategorie, základní jednotka) – např. tekuté mléko
# v litrech má přísnější horní strop než tvrdý zrající sýr v kilogramech.
_REFINED_UNIT_BOUNDS: dict[tuple[str, BaseUnit], tuple[float, float]] = {
    ("dairy", "l"): (8.0, 300.0),
    ("dairy", "kg"): (15.0, 1_500.0),
    ("beverages", "l"): (4.0, 2_500.0),
    ("meat", "kg"): (35.0, 2_800.0),
    ("bakery", "kg"): (15.0, 900.0),
    ("bakery", "ks"): (1.5, 400.0),
}


@dataclass(frozen=True, slots=True)
class Stage2SchemaResult:
    """Výsledek Fáze 2: schválené znormalizované položky a počet položek v karanténě."""

    valid_pairs: list[tuple[RawFlyerItem, NormalizedOffer]]
    quarantined_count: int
    quarantine_reasons: list[str]


def get_unit_price_bounds(category_slug: str, base_unit: BaseUnit) -> tuple[float, float]:
    """Vrátí povolené rozpětí `(min_czk, max_czk)` jednotkové ceny pro danou kategorii."""
    if (category_slug, base_unit) in _REFINED_UNIT_BOUNDS:
        return _REFINED_UNIT_BOUNDS[(category_slug, base_unit)]
    return CATEGORY_UNIT_PRICE_BOUNDS.get(category_slug, (0.5, 10_000.0))


def validate_single_offer_rules(
    raw_item: RawFlyerItem,
    *,
    valid_from: str,
    valid_to: str,
    min_confidence: float = QG_MIN_VISION_CONFIDENCE,
) -> tuple[NormalizedOffer | None, str | None]:
    """Ověří jednu položku; vrátí `(offer, None)` nebo `(None, důvod_zamítnutí)`."""
    if raw_item.confidence < min_confidence:
        return (
            None,
            f"Nízká jistota čtení Vision AI ({raw_item.confidence:.2f} < {min_confidence:.2f}).",
        )

    try:
        d_from = date.fromisoformat(valid_from[:10])
        d_to = date.fromisoformat(valid_to[:10])
    except ValueError:
        return None, f"Neplatný formát kalendářního data ({valid_from} .. {valid_to})."

    if d_from > d_to:
        return None, f"Konec platnosti ({valid_to}) předchází začátku ({valid_from})."

    span_days = (d_to - d_from).days
    if span_days > QG_MAX_FLYER_VALIDITY_DAYS:
        return (
            None,
            f"Platnost letáku je příliš dlouhá ({span_days} dní > {QG_MAX_FLYER_VALIDITY_DAYS}).",
        )

    reg = raw_item.regular_promo_price_czk
    loy = raw_item.loyalty_price_czk
    if (reg is None or reg <= 0) and (loy is None or loy <= 0):
        return None, "Chybí kladná cena (běžná i věrnostní cena je prázdná nebo <= 0)."

    if reg is not None and loy is not None and loy >= reg:
        return (
            None,
            f"Věrnostní cena ({loy:.2f} Kč) musí být nižší než cena bez karty ({reg:.2f} Kč).",
        )

    try:
        offer = normalize_raw_flyer_item(
            raw_item, valid_from=valid_from[:10], valid_to=valid_to[:10]
        )
    except ValueError as exc:
        return None, str(exc)

    if not (QG_MIN_PRICE_CZK < offer.price_czk < QG_MAX_PRICE_CZK):
        return (
            None,
            f"Cena {offer.price_czk:.2f} Kč leží mimo povolený rozsah "
            f"({QG_MIN_PRICE_CZK} až {QG_MAX_PRICE_CZK} Kč).",
        )

    if offer.loyalty_price_czk is not None and offer.loyalty_price_czk <= QG_MIN_PRICE_CZK:
        return (
            None,
            f"Věrnostní cena {offer.loyalty_price_czk:.2f} Kč je <= {QG_MIN_PRICE_CZK} Kč.",
        )

    min_unit, max_unit = get_unit_price_bounds(offer.category_slug, offer.base_unit)
    if not (min_unit <= offer.unit_price_czk <= max_unit):
        return (
            None,
            f"Jednotková cena {offer.unit_price_czk:.2f} Kč/{offer.base_unit} "
            f"je mimo rozumný rozsah kategorie '{offer.category_slug}' "
            f"({min_unit:.2f}–{max_unit:.2f} Kč/{offer.base_unit}).",
        )

    if scan_text_content(
        f"{offer.canonical_name} {offer.brand or ''}", location="stage2_item"
    ):
        return (
            None,
            "Název položky koliduje s právním filtrem (přesunuto do karantény).",
        )

    return offer, None


def run_stage2_schema_validation(
    db: KompasDB,
    *,
    chain_id: str,
    price_zone_id: str,
    raw_items: list[RawFlyerItem],
    valid_from: str,
    valid_to: str,
) -> Stage2SchemaResult:
    """Zvaliduje všechny položky; neplatné rovnou zapíše do `quarantine_queue`."""
    valid_pairs: list[tuple[RawFlyerItem, NormalizedOffer]] = []
    reasons: list[str] = []

    for item in raw_items:
        offer, err_reason = validate_single_offer_rules(
            item, valid_from=valid_from, valid_to=valid_to
        )
        if offer is None:
            reason_txt = err_reason or "Neznámá chyba schématu Fáze 2."
            db.enqueue_quarantine(
                chain_id=chain_id,
                price_zone_id=price_zone_id,
                raw_payload=item.model_dump(),
                stage_failed="stage2_schema",
                reason=reason_txt,
            )
            reasons.append(reason_txt)
        else:
            valid_pairs.append((item, offer))

    return Stage2SchemaResult(
        valid_pairs=valid_pairs,
        quarantined_count=len(reasons),
        quarantine_reasons=reasons,
    )
