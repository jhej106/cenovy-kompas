"""Testy Fáze 4: Matematický Rating Engine (4 složky, Sanity Cap, věrnostní režim, účtenky)."""

from __future__ import annotations

from datetime import date

import pytest

from kompas.models import PriceEvent
from kompas.rating import compute_offer_rating


def _ev(
    ev_id: int,
    unit_price: float,
    valid_from: str,
    valid_to: str,
    *,
    loyalty_unit: float | None = None,
    price_type: str = "flyer_promo",
) -> PriceEvent:
    return PriceEvent(
        id=ev_id,
        product_id="prod_test",
        price_zone_id="albert_hypermarket",
        price_czk=unit_price,
        loyalty_price_czk=loyalty_unit,
        unit_price_czk=unit_price,
        loyalty_unit_price_czk=loyalty_unit,
        package_size=1000.0,
        package_unit="g",
        price_type=price_type,  # type: ignore[arg-type]
        valid_from=valid_from,
        valid_to=valid_to,
        last_verified_at="2026-12-25T06:00:00+00:00",
    )


def test_insufficient_data_for_brand_new_product() -> None:
    """Produkt s < 3 výskyty a historií <= 21 dní musí vrátit INSUFFICIENT_DATA."""
    curr = _ev(1, 150.0, "2026-12-20", "2026-12-26")
    res = compute_offer_rating(
        curr,
        zone_history=[curr],
        base_unit="kg",
        as_of=date(2026, 12, 25),
    )
    assert res.grade == "INSUFFICIENT_DATA"
    assert res.score is None


def test_rare_deep_discount_earns_grade_a_and_yearly_low() -> None:
    """Vzácný pokles o >35 % pod 180d medián získá známku A a příznak 12M minima."""
    history = [
        _ev(1, 240.0, "2026-07-10", "2026-07-16"),
        _ev(2, 250.0, "2026-08-20", "2026-08-26"),
        _ev(3, 235.0, "2026-10-05", "2026-10-11"),
        _ev(4, 245.0, "2026-11-12", "2026-11-18"),
        _ev(5, 310.0, "2026-11-25", "2026-11-25", price_type="receipt_regular"),
    ]
    curr = _ev(6, 149.0, "2026-12-24", "2026-12-30", loyalty_unit=139.0)
    full_hist = history + [curr]

    res = compute_offer_rating(
        curr,
        zone_history=full_hist,
        base_unit="kg",
        other_chains_active_unit_prices=[185.0, 195.0],
        use_loyalty=False,
        as_of=date(2026, 12, 25),
    )
    assert res.grade == "A"
    assert res.score is not None and res.score >= 85.0
    assert res.is_yearly_low is True
    assert res.history_mode == "combined"
    assert any("účtenek" in line for line in res.explanations)


def test_sanity_cap_limits_score_to_35_when_at_or_above_median() -> None:
    """Cena >= 180d medián nesmí nikdy překročit 35 bodů (Sanity Cap), i když je jinde dráž."""
    history = [
        _ev(1, 100.0, "2026-08-01", "2026-08-07"),
        _ev(2, 100.0, "2026-09-05", "2026-09-11"),
        _ev(3, 100.0, "2026-10-10", "2026-10-16"),
    ]
    curr = _ev(4, 105.0, "2026-12-24", "2026-12-30", loyalty_unit=72.0)
    full_hist = history + [curr]

    std_res = compute_offer_rating(
        curr,
        zone_history=full_hist,
        base_unit="kg",
        other_chains_active_unit_prices=[160.0],
        use_loyalty=False,
        as_of=date(2026, 12, 25),
    )
    assert std_res.score is not None and std_res.score <= 35.0
    assert std_res.grade in {"C", "D"}

    # Po zapnutí věrnostní aplikace (72 Kč/kg vs. medián 100 Kč/kg) skóre výrazně stoupne!
    loy_res = compute_offer_rating(
        curr,
        zone_history=full_hist,
        base_unit="kg",
        other_chains_active_unit_prices=[120.0],
        use_loyalty=True,
        as_of=date(2026, 12, 25),
    )
    assert loy_res.score is not None and loy_res.score > 75.0
    assert loy_res.grade in {"A", "B"}


def test_weight_rescaling_when_no_competitor_offers_exist() -> None:
    """Pokud produkt není aktuálně v jiném řetězci, market_score je None a váhy se přeškálují."""
    history = [
        _ev(1, 200.0, "2026-08-01", "2026-08-07"),
        _ev(2, 200.0, "2026-09-10", "2026-09-16"),
        _ev(3, 200.0, "2026-10-20", "2026-10-26"),
    ]
    curr = _ev(4, 125.0, "2026-12-24", "2026-12-30")
    res = compute_offer_rating(
        curr,
        zone_history=history + [curr],
        base_unit="kg",
        other_chains_active_unit_prices=[],
        as_of=date(2026, 12, 25),
    )
    assert res.components is not None
    assert res.components.market_score is None
    # Bez přeškálování by součet 3 vah dal max 88,3 b.; po přeškálování (/ 0.90) vyjde 98,1 b.
    assert res.score == pytest.approx(98.1, abs=0.3)
    assert res.grade == "A"
