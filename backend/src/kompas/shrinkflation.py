"""Matematický detektor změny velikosti balení v čase (Shrinkflace).

PROČ KONTROLUJEME ZÁROVEŇ GRAMÁŽ I JEDNOTKOVOU CENU A FILTRUJEME MULTIPACKY:
1. Pokud výrobce zmenší balení (např. z 250 g na 200 g) a úměrně tomu sníží i cenu
   za balení, takže cena za 1 kg klesne, nejde o skryté zdražení jednotkové ceny.
   Proto vyžadujeme pokles velikosti balení alespoň o 3 % PŘI ZACHOVÁNÍ NEBO RŮSTU
   jednotkové ceny (>= 99 % původní jednotkové ceny).
2. Vylučujeme pultový prodej za 100 g (`is_per_100g`), skoky větší než 48 %
   (např. přechod z multipacku 6×1,5 l na 1 lahev 1,5 l) i souběžně prodávané
   varianty balení (např. 2 l, 1,32 l a 0,5 l téhož nápoje v témže období nebo
   když se původní větší balení dále objevuje na trhu).
3. Výstupní popis v češtině uvádí výhradně ověřitelná čísla bez hodnotících nálepek.
"""

from __future__ import annotations

from datetime import date

from kompas.config import (
    SHRINKFLATION_LOOKBACK_DAYS,
    SHRINKFLATION_MIN_SIZE_DROP_RATIO,
    SHRINKFLATION_MIN_UNIT_PRICE_RETENTION,
)
from kompas.db import KompasDB
from kompas.models import BaseUnit, PriceEvent, ShrinkflationEvent

# Maximální pokles gramáže považovaný za úpravu téhož balení (nad 48 % jde typicky
# o přechod z rodinného XXL balení / multipacku na jednokusové balení).
DEFAULT_MAX_SIZE_DROP_RATIO: float = 0.48


def _format_cz_number(value: float, decimals: int = 1) -> str:
    if decimals == 0 or abs(value - round(value)) < 1e-6:
        return f"{int(round(value))}"
    return f"{value:.{decimals}f}".replace(".", ",")


def _format_cz_price(value: float) -> str:
    return f"{value:.2f}".replace(".", ",")


def _infer_base_unit(package_unit: str) -> BaseUnit:
    if package_unit == "g":
        return "kg"
    if package_unit == "ml":
        return "l"
    return "ks"


def detect_shrinkflation_in_events(
    events: list[PriceEvent],
    *,
    base_unit: BaseUnit | None = None,
    lookback_days: int = SHRINKFLATION_LOOKBACK_DAYS,
    min_size_drop_ratio: float = SHRINKFLATION_MIN_SIZE_DROP_RATIO,
    max_size_drop_ratio: float = DEFAULT_MAX_SIZE_DROP_RATIO,
    min_unit_price_retention: float = SHRINKFLATION_MIN_UNIT_PRICE_RETENTION,
) -> list[ShrinkflationEvent]:
    """Analyzuje chronologickou řadu cen jednoho produktu v jedné cenové zóně."""
    packaged_events = [
        ev for ev in events if not ev.is_per_100g and ev.package_size > 0
    ]
    if len(packaged_events) < 2:
        return []

    sorted_events = sorted(
        packaged_events, key=lambda e: (e.valid_from[:10], e.id or 0)
    )
    detected: list[ShrinkflationEvent] = []
    seen_transitions: set[tuple[float, float, str]] = set()

    prev = sorted_events[0]
    for curr in sorted_events[1:]:
        if curr.package_unit != prev.package_unit:
            prev = curr
            continue

        prev_date = date.fromisoformat(prev.valid_from[:10])
        curr_date = date.fromisoformat(curr.valid_from[:10])
        days_apart = (curr_date - prev_date).days

        # Přeskočíme překrývající se akční okna (souběžný prodej více velikostí téhož produktu).
        prev_valid_to = (
            date.fromisoformat(prev.valid_to[:10]) if prev.valid_to else None
        )
        overlaps_prev = prev_valid_to is not None and prev_valid_to >= curr_date

        # Pokud se původní větší balení dále prodává v den curr_date nebo později,
        # jde o souběžně nabízený sortiment více velikostí, nikoliv o zmenšení balení.
        larger_still_coexists = any(
            other.package_unit == prev.package_unit
            and date.fromisoformat(other.valid_from[:10]) >= curr_date
            and abs(other.package_size - prev.package_size) / prev.package_size < 0.01
            for other in sorted_events
        )

        if (
            1 <= days_apart <= lookback_days
            and not overlaps_prev
            and not larger_still_coexists
            and curr.package_size < prev.package_size
        ):
            drop_ratio = (prev.package_size - curr.package_size) / prev.package_size
            if min_size_drop_ratio <= drop_ratio <= max_size_drop_ratio:
                if curr.unit_price_czk >= prev.unit_price_czk * min_unit_price_retention:
                    transition_key = (
                        round(prev.package_size, 2),
                        round(curr.package_size, 2),
                        curr.price_zone_id,
                    )
                    if transition_key not in seen_transitions:
                        seen_transitions.add(transition_key)
                        resolved_base = base_unit or _infer_base_unit(curr.package_unit)
                        drop_pct = round(drop_ratio * 100.0, 1)
                        unit_change_pct = round(
                            ((curr.unit_price_czk - prev.unit_price_czk) / prev.unit_price_czk)
                            * 100.0,
                            1,
                        )
                        old_size_txt = (
                            f"{_format_cz_number(prev.package_size)} {prev.package_unit}"
                        )
                        new_size_txt = (
                            f"{_format_cz_number(curr.package_size)} {curr.package_unit}"
                        )
                        sign = "+" if unit_change_pct >= 0 else ""
                        summary_cz = (
                            f"Zaznamenaná změna velikosti balení z {old_size_txt} "
                            f"na {new_size_txt} (-{_format_cz_number(drop_pct)} %); "
                            f"jednotková cena se změnila z {_format_cz_price(prev.unit_price_czk)} "
                            f"na {_format_cz_price(curr.unit_price_czk)} Kč/{resolved_base} "
                            f"({sign}{_format_cz_number(unit_change_pct)} %)."
                        )
                        detected.append(
                            ShrinkflationEvent(
                                product_id=curr.product_id,
                                price_zone_id=curr.price_zone_id,
                                old_valid_from=prev.valid_from[:10],
                                new_valid_from=curr.valid_from[:10],
                                old_package_size=prev.package_size,
                                new_package_size=curr.package_size,
                                package_unit=curr.package_unit,
                                base_unit=resolved_base,
                                size_drop_pct=drop_pct,
                                old_unit_price_czk=prev.unit_price_czk,
                                new_unit_price_czk=curr.unit_price_czk,
                                unit_price_change_pct=unit_change_pct,
                                factual_summary_cz=summary_cz,
                            )
                        )
        prev = curr

    return detected


def detect_shrinkflation_for_product(
    db: KompasDB,
    product_id: str,
    *,
    price_zone_id: str | None = None,
    lookback_days: int = SHRINKFLATION_LOOKBACK_DAYS,
) -> list[ShrinkflationEvent]:
    """Načte historii produktu ze SQLite a vrátí seznam detekovaných zmenšení balení."""
    product = db.get_product_by_id(product_id)
    base_unit = product.base_unit if product is not None else None
    history = db.get_price_history(product_id, price_zone_id=price_zone_id)

    if price_zone_id is not None:
        return detect_shrinkflation_in_events(
            history, base_unit=base_unit, lookback_days=lookback_days
        )

    # Seskupíme historii po jednotlivých cenových zónách, abychom nemíchali různé formáty
    by_zone: dict[str, list[PriceEvent]] = {}
    for ev in history:
        by_zone.setdefault(ev.price_zone_id, []).append(ev)

    results: list[ShrinkflationEvent] = []
    for zone_events in by_zone.values():
        results.extend(
            detect_shrinkflation_in_events(
                zone_events, base_unit=base_unit, lookback_days=lookback_days
            )
        )
    results.sort(key=lambda item: item.new_valid_from, reverse=True)
    return results
