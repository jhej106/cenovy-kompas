"""Matematický Rating Engine pro letákové + účtenkové ceny a věrnostní režim.

PROČ RATING ENGINE NEPOUŽÍVÁ PŘEŠKRTNUTÉ CENY Z LETÁKŮ:
Přeškrtnuté „původní“ ceny v letácích se metodicky liší obchod od obchodu. Náš
algoritmus proto hodnotí výhradně měřitelnou časovou řadu jednotkových cen (`Kč/kg`,
`Kč/l`, `Kč/ks`) podle 4 transparentních složek popsaných v `METHODOLOGY.md` a generuje
100% faktické české věty s konkrétními čísly.
"""

from __future__ import annotations

from datetime import date, timedelta
from statistics import median

from kompas.config import (
    MIN_HISTORY_DAYS_FOR_RATING,
    MIN_OCCURRENCES_FOR_RATING,
    SANITY_CAP_SCORE,
    WEIGHT_MARKET,
    WEIGHT_MEDIAN,
    WEIGHT_PERCENTILE,
    WEIGHT_RARITY,
)
from kompas.models import (
    BaseUnit,
    HistoryMode,
    PriceEvent,
    RatingComponents,
    RatingGrade,
    RatingResult,
)

GRADE_LABELS_CZ: dict[RatingGrade, str] = {
    "A": "Historicky mimořádně výhodná cena",
    "B": "Nadprůměrně výhodná cena oproti historii",
    "C": "Často se opakující letáková cena",
    "D": "Běžná nebo vyšší cena oproti 6měsíčnímu mediánu",
    "INSUFFICIENT_DATA": "Krátce sledovaný produkt",
}


def _fmt_cz(val: float, decimals: int = 2) -> str:
    return f"{val:.{decimals}f}".replace(".", ",")


def _clamp(val: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, val))


def effective_event_unit_price(event: PriceEvent, *, use_loyalty: bool) -> float:
    """Vrátí jednotkovou cenu podle toho, zda má uživatel zapnuté věrnostní aplikace."""
    if use_loyalty and event.loyalty_unit_price_czk is not None:
        return event.loyalty_unit_price_czk
    return event.unit_price_czk


def _weighted_median(weighted_pairs: list[tuple[float, int]]) -> float:
    """Spočítá časově vážený medián ze seznamu `(jednotková_cena, počet_aktivních_dní)`."""
    valid = [(val, max(1, w)) for val, w in weighted_pairs if val > 0]
    if not valid:
        raise ValueError("Nelze spočítat vážený medián z prázdného seznamu.")

    valid.sort(key=lambda item: item[0])
    total_weight = sum(w for _, w in valid)
    half = total_weight / 2.0

    cumulative = 0
    for idx, (val, weight) in enumerate(valid):
        cumulative += weight
        if cumulative > half:
            return val
        if cumulative == half and idx + 1 < len(valid):
            return (val + valid[idx + 1][0]) / 2.0
    return valid[-1][0]


def _overlap_days(
    ev_from: date,
    ev_to: date,
    win_start: date,
    win_end: date,
) -> int:
    start = max(ev_from, win_start)
    end = min(ev_to, win_end)
    if end < start:
        return 0
    return (end - start).days + 1


def compute_offer_rating(
    current_event: PriceEvent,
    *,
    zone_history: list[PriceEvent],
    base_unit: BaseUnit,
    other_chains_active_unit_prices: list[float] | None = None,
    use_loyalty: bool = False,
    as_of: date | None = None,
) -> RatingResult:
    """Spočítá 4složkové hodnocení nabídky (ve standardním nebo věrnostním režimu)."""
    today = as_of or date.today()
    relevant_history = [
        ev
        for ev in zone_history
        if date.fromisoformat(ev.valid_from[:10]) <= today
    ]
    if not relevant_history:
        relevant_history = [current_event]

    receipt_events = [
        ev
        for ev in relevant_history
        if ev.price_type in {"receipt_regular", "community_verified"}
    ]
    history_mode: HistoryMode = "combined" if receipt_events else "flyer_only"

    # --- 1. PRAVIDLO DOSTATEČNOSTI DAT (min. 3 výskyty NEBO > 21 sledovaných dní) ---
    earliest_date = min(
        date.fromisoformat(ev.valid_from[:10]) for ev in relevant_history
    )
    span_days = (today - earliest_date).days
    occurrences = len(relevant_history)

    if (
        occurrences < MIN_OCCURRENCES_FOR_RATING
        and span_days <= MIN_HISTORY_DAYS_FOR_RATING
    ):
        return RatingResult(
            grade="INSUFFICIENT_DATA",
            score=None,
            label_cz=GRADE_LABELS_CZ["INSUFFICIENT_DATA"],
            is_yearly_low=False,
            history_mode=history_mode,
            components=None,
            explanations=[
                f"Produkt zatím evidujeme jen krátce ({occurrences} výskytů). "
                "Pro objektivní skóre sbíráme další historii."
            ],
        )

    current_unit = effective_event_unit_price(current_event, use_loyalty=use_loyalty)

    # --- 2. SLOŽKA 1: ODCHYLKA OD 180DENNÍHO ČASOVĚ VÁŽENÉHO MEDIÁNU (váha 45 %) ---
    win_180_start = today - timedelta(days=180)
    # Pokud máme letákové záznamy, hlavní medián akčních cen počítáme z předchozích
    # i běžících cen v 180d okně; pokud existují předchozí události, vynecháme právě
    # spuštěný dnešní záznam, aby sám sebe nezkreslil při krátké historii.
    prior_events = [
        ev for ev in relevant_history if ev.id != current_event.id or len(relevant_history) == 1
    ]
    if not prior_events:
        prior_events = relevant_history

    weighted_180: list[tuple[float, int]] = []
    for ev in prior_events:
        ev_from = date.fromisoformat(ev.valid_from[:10])
        ev_to = date.fromisoformat(ev.valid_to[:10]) if ev.valid_to else today
        days_w = _overlap_days(ev_from, ev_to, win_180_start, today)
        if days_w > 0:
            weighted_180.append(
                (effective_event_unit_price(ev, use_loyalty=use_loyalty), days_w)
            )

    if not weighted_180:
        weighted_180 = [
            (effective_event_unit_price(ev, use_loyalty=use_loyalty), 1)
            for ev in prior_events
        ]

    median_180d = round(_weighted_median(weighted_180), 2)
    prices_180d = [price for price, _ in weighted_180] + [current_unit]
    min_180d = round(min(prices_180d), 2)
    max_180d = round(max(prices_180d), 2)
    diff_vs_median = (median_180d - current_unit) / median_180d if median_180d > 0 else 0.0

    if diff_vs_median <= 0.0:
        median_score = 0.0
    elif diff_vs_median >= 0.35:
        median_score = 100.0
    else:
        median_score = (diff_vs_median / 0.35) * 100.0

    # --- 3. SLOŽKA 2: YO-YO / FREKVENCE OPAKOVÁNÍ V LETÁCÍCH ZA 26 TÝDNŮ (váha 25 %) ---
    win_26w_start = today - timedelta(days=26 * 7 - 1)
    threshold_unit = current_unit * 1.03
    matched_week_buckets: set[int] = set()

    for ev in relevant_history:
        if ev.price_type != "flyer_promo":
            continue
        ev_unit = effective_event_unit_price(ev, use_loyalty=use_loyalty)
        if ev_unit > threshold_unit:
            continue

        ev_from = max(win_26w_start, date.fromisoformat(ev.valid_from[:10]))
        ev_to = min(
            today,
            date.fromisoformat(ev.valid_to[:10]) if ev.valid_to else today,
        )
        cur_day = ev_from
        while cur_day <= ev_to:
            bucket = (today - cur_day).days // 7
            if 0 <= bucket < 26:
                matched_week_buckets.add(bucket)
            cur_day += timedelta(days=1)

    promo_weeks_count = max(1, len(matched_week_buckets))
    freq_ratio = round(min(1.0, promo_weeks_count / 26.0), 4)

    if freq_ratio <= 0.12:
        rarity_score = 100.0
    elif freq_ratio >= 0.50:
        rarity_score = 0.0
    else:
        rarity_score = ((0.50 - freq_ratio) / (0.50 - 0.12)) * 100.0

    # --- 4. SLOŽKA 3: ROČNÍ HISTORICKÝ PERCENTIL A 12M MINIMUM (váha 20 %) ---
    win_365_start = today - timedelta(days=365)
    weighted_365: list[tuple[float, int]] = []
    for ev in relevant_history:
        ev_from = date.fromisoformat(ev.valid_from[:10])
        ev_to = date.fromisoformat(ev.valid_to[:10]) if ev.valid_to else today
        w_days = _overlap_days(ev_from, ev_to, win_365_start, today)
        if w_days > 0:
            weighted_365.append(
                (effective_event_unit_price(ev, use_loyalty=use_loyalty), w_days)
            )

    if not weighted_365:
        weighted_365 = [
            (effective_event_unit_price(ev, use_loyalty=use_loyalty), 1)
            for ev in relevant_history
        ]

    total_365_days = sum(w for _, w in weighted_365)
    more_expensive_days = sum(w for price, w in weighted_365 if price > current_unit + 1e-6)
    percentile_score = (
        (more_expensive_days / total_365_days) * 100.0 if total_365_days > 0 else 0.0
    )
    min_365d = round(min(price for price, _ in weighted_365), 2)
    is_yearly_low = current_unit <= min_365d * 1.005

    # --- 5. SLOŽKA 4: SROVNÁNÍ NAPŘÍČ OSTATNÍMI ŘETĚZCI (váha 10 %) ---
    competitor_prices = [p for p in (other_chains_active_unit_prices or []) if p > 0]
    other_chains_median: float | None = None
    market_score: float | None = None

    if competitor_prices:
        other_chains_median = round(float(median(competitor_prices)), 2)
        market_diff = (other_chains_median - current_unit) / other_chains_median
        # Mapování intervalu [-0.20, +0.25] -> [0, 100]
        market_score = _clamp(((market_diff + 0.20) / 0.45) * 100.0)
        raw_total = (
            WEIGHT_MEDIAN * median_score
            + WEIGHT_RARITY * rarity_score
            + WEIGHT_PERCENTILE * percentile_score
            + WEIGHT_MARKET * market_score
        )
    else:
        # Proporcionální přeškálování zbývajících 3 vah na součet 100 %
        non_market_sum = WEIGHT_MEDIAN + WEIGHT_RARITY + WEIGHT_PERCENTILE
        raw_total = (
            WEIGHT_MEDIAN * median_score
            + WEIGHT_RARITY * rarity_score
            + WEIGHT_PERCENTILE * percentile_score
        ) / non_market_sum

    # --- 6. SANITY CAP A URČENÍ ZNÁMKY A–D ---
    sanity_cap_applied = False
    if current_unit >= median_180d and raw_total > SANITY_CAP_SCORE:
        raw_total = SANITY_CAP_SCORE
        sanity_cap_applied = True

    final_score = round(_clamp(raw_total), 1)
    if final_score >= 80.0:
        grade: RatingGrade = "A"
    elif final_score >= 60.0:
        grade = "B"
    elif final_score >= 35.0:
        grade = "C"
    else:
        grade = "D"

    regular_receipt_median = (
        round(
            float(
                median(
                    effective_event_unit_price(ev, use_loyalty=False)
                    for ev in receipt_events
                )
            ),
            2,
        )
        if receipt_events
        else None
    )

    # --- 7. GENEROVÁNÍ ČISTĚ FAKTICKÝCH ČESKÝCH VĚT S PŘESNÝMI ČÍSLY ---
    explanations: list[str] = []
    pct_vs_med = abs(diff_vs_median) * 100.0
    if diff_vs_median > 0.005:
        explanations.append(
            f"Jednotková cena {_fmt_cz(current_unit)} Kč/{base_unit} je o "
            f"{_fmt_cz(pct_vs_med, 1)} % nižší než 180denní medián "
            f"({_fmt_cz(median_180d)} Kč/{base_unit})."
        )
    elif diff_vs_median < -0.005:
        explanations.append(
            f"Jednotková cena {_fmt_cz(current_unit)} Kč/{base_unit} je o "
            f"{_fmt_cz(pct_vs_med, 1)} % vyšší než 180denní medián "
            f"({_fmt_cz(median_180d)} Kč/{base_unit})."
        )
    else:
        explanations.append(
            f"Jednotková cena {_fmt_cz(current_unit)} Kč/{base_unit} odpovídá "
            f"180dennímu mediánu ({_fmt_cz(median_180d)} Kč/{base_unit})."
        )

    low_suffix = " – nejnižší zaznamenaná cena za 12 měsíců" if is_yearly_low else ""
    explanations.append(
        f"Tato nebo nižší letáková cena byla za posledních 26 týdnů zaznamenána "
        f"ve {promo_weeks_count} z 26 týdnů{low_suffix}."
    )

    if regular_receipt_median is not None and regular_receipt_median > 0:
        reg_diff_pct = (
            (regular_receipt_median - current_unit) / regular_receipt_median
        ) * 100.0
        if reg_diff_pct > 0:
            explanations.append(
                f"Oproti evidované běžné regálové ceně z účtenek "
                f"({_fmt_cz(regular_receipt_median)} Kč/{base_unit}) je cena nižší o "
                f"{_fmt_cz(reg_diff_pct, 1)} %."
            )
    elif other_chains_median is not None:
        explanations.append(
            f"Medián aktuálních cen tohoto produktu v ostatních sledovaných řetězcích "
            f"činí {_fmt_cz(other_chains_median)} Kč/{base_unit}."
        )

    components = RatingComponents(
        median_score=round(_clamp(median_score), 1),
        rarity_score=round(_clamp(rarity_score), 1),
        percentile_score=round(_clamp(percentile_score), 1),
        market_score=round(market_score, 1) if market_score is not None else None,
        median_180d_unit_price_czk=median_180d,
        min_180d_unit_price_czk=min_180d,
        max_180d_unit_price_czk=max_180d,
        regular_receipt_median_unit_price_czk=regular_receipt_median,
        promo_weeks_ratio_26w=freq_ratio,
        min_365d_unit_price_czk=min_365d,
        other_chains_median_unit_price_czk=other_chains_median,
        sanity_cap_applied=sanity_cap_applied,
    )

    return RatingResult(
        grade=grade,
        score=final_score,
        label_cz=GRADE_LABELS_CZ[grade],
        is_yearly_low=is_yearly_low,
        history_mode=history_mode,
        components=components,
        explanations=explanations,
    )
