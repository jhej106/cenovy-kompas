"""Testy Fáze 2: Detektor zmenšování balení (shrinkflation.py)."""

from __future__ import annotations

from pathlib import Path

import pytest

from kompas.db import KompasDB
from kompas.models import PriceEvent, ProductRecord
from kompas.shrinkflation import detect_shrinkflation_for_product


def test_detects_shrinkflation_250g_to_200g_with_higher_unit_price(
    tmp_path: Path,
) -> None:
    """Zaznamená pokles z 250 g na 200 g (-20 %) při stejné ceně za balení (+25 % za kg)."""
    with KompasDB(tmp_path / "shrink.sqlite3") as db:
        db.initialize()
        db.upsert_product(
            ProductRecord(
                id="prod_coko_1",
                canonical_name="Studentská mléčná čokoláda",
                brand="Orion",
                category_slug="pantry",
                current_package_size=250.0,
                current_package_unit="g",
                base_unit="kg",
                created_at="2026-04-01T00:00:00+00:00",
                updated_at="2026-04-01T00:00:00+00:00",
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_coko_1",
                price_zone_id="billa_standard",
                price_czk=49.90,
                unit_price_czk=199.60,
                package_size=250.0,
                package_unit="g",
                valid_from="2026-05-10",
                valid_to="2026-05-16",
                last_verified_at="2026-05-10T06:00:00+00:00",
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_coko_1",
                price_zone_id="billa_standard",
                price_czk=49.90,
                unit_price_czk=249.50,
                package_size=200.0,
                package_unit="g",
                valid_from="2026-11-15",
                valid_to="2026-11-21",
                last_verified_at="2026-11-15T06:00:00+00:00",
            )
        )

        events = detect_shrinkflation_for_product(db, "prod_coko_1")
        assert len(events) == 1
        ev = events[0]
        assert ev.old_package_size == 250.0
        assert ev.new_package_size == 200.0
        assert ev.size_drop_pct == pytest.approx(20.0)
        assert ev.unit_price_change_pct == pytest.approx(25.0)
        assert "250 g" in ev.factual_summary_cz
        assert "200 g" in ev.factual_summary_cz


def test_ignores_proportional_price_drop_and_multipack_switch(tmp_path: Path) -> None:
    """Nespustí planý poplach při férovém zlevnění ani při přechodu z 6-packu na 1 ks."""
    with KompasDB(tmp_path / "no_shrink.sqlite3") as db:
        db.initialize()
        db.upsert_product(
            ProductRecord(
                id="prod_voda_1",
                canonical_name="Magnesia přírodní",
                brand="Magnesia",
                category_slug="beverages",
                current_package_size=1500.0,
                current_package_unit="ml",
                base_unit="l",
                created_at="2026-04-01T00:00:00+00:00",
                updated_at="2026-04-01T00:00:00+00:00",
            )
        )
        # Týden 1: celý balík 6 x 1,5 l = 9000 ml
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_voda_1",
                price_zone_id="kaufland_praha",
                price_czk=89.40,
                unit_price_czk=9.93,
                package_size=9000.0,
                package_unit="ml",
                valid_from="2026-10-01",
                valid_to="2026-10-07",
                last_verified_at="2026-10-01T06:00:00+00:00",
            )
        )
        # Týden 2: jedna lahev 1,5 l = 1500 ml (-83,3 % objemu = jiný typ balení, ne shrinkflace)
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_voda_1",
                price_zone_id="kaufland_praha",
                price_czk=15.90,
                unit_price_czk=10.60,
                package_size=1500.0,
                package_unit="ml",
                valid_from="2026-10-15",
                valid_to="2026-10-21",
                last_verified_at="2026-10-15T06:00:00+00:00",
            )
        )
        assert detect_shrinkflation_for_product(db, "prod_voda_1") == []

        # Produkt, kde sice kleslo balení z 500 g na 400 g, ale klesla i jednotková cena o 10 %
        db.upsert_product(
            ProductRecord(
                id="prod_jogurt_1",
                canonical_name="Bílý jogurt selský",
                brand="Olma",
                category_slug="dairy",
                current_package_size=400.0,
                current_package_unit="g",
                base_unit="kg",
                created_at="2026-04-01T00:00:00+00:00",
                updated_at="2026-04-01T00:00:00+00:00",
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_jogurt_1",
                price_zone_id="penny_national",
                price_czk=40.00,
                unit_price_czk=80.00,
                package_size=500.0,
                package_unit="g",
                valid_from="2026-08-01",
                valid_to="2026-08-07",
                last_verified_at="2026-08-01T06:00:00+00:00",
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_jogurt_1",
                price_zone_id="penny_national",
                price_czk=28.80,
                unit_price_czk=72.00,
                package_size=400.0,
                package_unit="g",
                valid_from="2026-09-01",
                valid_to="2026-09-07",
                last_verified_at="2026-09-01T06:00:00+00:00",
            )
        )
        assert detect_shrinkflation_for_product(db, "prod_jogurt_1") == []


def test_ignores_simultaneous_multi_size_variants_and_coexisting_lineup(
    tmp_path: Path,
) -> None:
    """Souběžné varianty (např. Coca-Cola 2 l / 1,32 l / 0,5 l) nevyvolají planý poplach."""
    with KompasDB(tmp_path / "multi_size.sqlite3") as db:
        db.initialize()
        # Case A: Souběžná akce více velikostí ve stejném období
        db.upsert_product(
            ProductRecord(
                id="prod_cola_multi",
                canonical_name="Coca-Cola",
                brand="Coca-Cola",
                category_slug="beverages",
                current_package_size=2000.0,
                current_package_unit="ml",
                base_unit="l",
                created_at="2026-12-01T00:00:00+00:00",
                updated_at="2026-12-01T00:00:00+00:00",
            )
        )
        for pkg_size, price, unit_price in (
            (2000.0, 36.90, 18.45),
            (1320.0, 59.90, 45.38),
            (500.0, 24.90, 49.80),
        ):
            db.upsert_price_event(
                PriceEvent(
                    product_id="prod_cola_multi",
                    price_zone_id="albert_hypermarket",
                    price_czk=price,
                    unit_price_czk=unit_price,
                    package_size=pkg_size,
                    package_unit="ml",
                    valid_from="2026-12-27",
                    valid_to="2027-01-03",
                    last_verified_at="2026-12-27T06:00:00+00:00",
                )
            )
        assert detect_shrinkflation_for_product(db, "prod_cola_multi") == []

        # Case B: Střídající se sortiment dvou velikostí (původní 2 l se znovu vrátí)
        db.upsert_product(
            ProductRecord(
                id="prod_cola_alt",
                canonical_name="Coca-Cola varianta",
                brand="Coca-Cola",
                category_slug="beverages",
                current_package_size=2000.0,
                current_package_unit="ml",
                base_unit="l",
                created_at="2026-12-01T00:00:00+00:00",
                updated_at="2026-12-01T00:00:00+00:00",
            )
        )
        for v_from, v_to, pkg_size, price, unit_price in (
            ("2026-12-10", "2026-12-16", 2000.0, 36.90, 18.45),
            ("2026-12-17", "2026-12-23", 1500.0, 34.90, 23.27),
            ("2026-12-24", "2026-12-30", 2000.0, 36.90, 18.45),
        ):
            db.upsert_price_event(
                PriceEvent(
                    product_id="prod_cola_alt",
                    price_zone_id="albert_hypermarket",
                    price_czk=price,
                    unit_price_czk=unit_price,
                    package_size=pkg_size,
                    package_unit="ml",
                    valid_from=v_from,
                    valid_to=v_to,
                    last_verified_at=f"{v_from}T06:00:00+00:00",
                )
            )
        assert detect_shrinkflation_for_product(db, "prod_cola_alt") == []

