"""Testy Fáze 2: Český normalizátor gramáží, pultový prodej 100 g, multipacky a párování."""

from __future__ import annotations

from pathlib import Path

import pytest

from kompas.db import KompasDB
from kompas.models import RawFlyerItem
from kompas.normalizer import (
    clean_canonical_name,
    normalize_raw_flyer_item,
    parse_czech_package,
    resolve_or_create_product,
)


@pytest.mark.parametrize(
    ("pkg_text", "is_100g", "expected_size", "expected_unit", "expected_base_qty", "expected_mp"),
    [
        ("250g", False, 250.0, "g", 0.25, 1),
        ("250 g", False, 250.0, "g", 0.25, 1),
        ("0,5 kg", False, 500.0, "g", 0.5, 1),
        ("15 dkg", False, 150.0, "g", 0.15, 1),
        ("1.5 l", False, 1500.0, "ml", 1.5, 1),
        ("6 x 1,5 l", False, 9000.0, "ml", 9.0, 6),
        ("4×125 g", False, 500.0, "g", 0.5, 4),
        ("100 pracích dávek", False, 100.0, "ks", 100.0, 1),
        ("10 ks", False, 10.0, "ks", 10.0, 1),
        ("100 g", True, 100.0, "g", 0.1, 1),
        ("cena za 100 g", False, 100.0, "g", 0.1, 1),
    ],
)
def test_parse_czech_package_variants(
    pkg_text: str,
    is_100g: bool,
    expected_size: float,
    expected_unit: str,
    expected_base_qty: float,
    expected_mp: int,
) -> None:
    pkg = parse_czech_package(pkg_text, is_per_100g=is_100g)
    assert pkg.package_size == pytest.approx(expected_size)
    assert pkg.package_unit == expected_unit
    assert pkg.base_quantity == pytest.approx(expected_base_qty)
    assert pkg.multipack_count == expected_mp


def test_deli_counter_100g_and_single_piece_multipack_unit_prices() -> None:
    """Ověří správný přepočet pultové šunky (100 g -> Kč/kg) a multipacku za 1 ks."""
    deli_ham = RawFlyerItem(
        raw_name="Pražská šunka nejvyšší jakosti SUPER CENA",
        brand="Kostelecké uzeniny",
        category_slug="meat",
        package_text="100 g",
        regular_promo_price_czk=24.90,
        loyalty_price_czk=19.90,
        is_per_100g=True,
    )
    norm_ham = normalize_raw_flyer_item(
        deli_ham, valid_from="2026-12-24", valid_to="2026-12-30"
    )
    assert norm_ham.is_per_100g is True
    assert norm_ham.unit_price_czk == pytest.approx(249.00)
    assert norm_ham.loyalty_unit_price_czk == pytest.approx(199.00)
    assert "SUPER CENA" not in norm_ham.canonical_name

    # Multipack 6 x 1,5 l, kde leták uvádí cenu 14,90 Kč za 1 lahev při koupi celého balení
    water_mp = RawFlyerItem(
        raw_name="Mattoni přírodní jemně perlivá",
        brand="Mattoni",
        category_slug="beverages",
        package_text="6 x 1,5 l",
        regular_promo_price_czk=14.90,
        min_quantity=1,
        price_is_per_single_piece=True,
    )
    norm_water = normalize_raw_flyer_item(
        water_mp, valid_from="2026-12-24", valid_to="2026-12-30"
    )
    assert norm_water.min_quantity == 6
    assert norm_water.package_size == pytest.approx(1500.0)
    assert norm_water.unit_price_czk == pytest.approx(9.93, abs=0.01)


def test_preserves_fat_percentage_while_stripping_package_and_buzzwords() -> None:
    """Ověří, že čištění názvu nesmaže procenta tuku ('1,5 %', '82 %')."""
    cleaned = clean_canonical_name(
        "Tatra Trvanlivé mléko polotučné 1,5 % 1 l HIT TÝDNE", brand="Tatra"
    )
    assert "1,5 %" in cleaned
    assert "1 l" not in cleaned
    assert "HIT" not in cleaned.upper()


def test_cross_chain_product_matching_madeta_vs_olma_vs_generic(tmp_path: Path) -> None:
    """Ověří sloučení Madeta Jihočeského másla mezi Albertem a Billou bez chybných shod."""
    with KompasDB(tmp_path / "matching.sqlite3") as db:
        db.initialize()

        # 1. Albert: "Madeta Jihočeské máslo 250g"
        albert_item = normalize_raw_flyer_item(
            RawFlyerItem(
                raw_name="Madeta Jihočeské máslo 250g XXL",
                brand="Madeta",
                category_slug="dairy",
                package_text="250g",
                regular_promo_price_czk=49.90,
            ),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
        )
        prod_albert, _ = resolve_or_create_product(db, albert_item, chain_id="albert")

        # 2. Billa: "Jihočeské máslo 250 g" (i kdyby AI nevyplnila samostatné pole brand)
        billa_item = normalize_raw_flyer_item(
            RawFlyerItem(
                raw_name="Jihočeské máslo 250 g",
                brand=None,
                category_slug="dairy",
                package_text="250 g",
                regular_promo_price_czk=47.90,
            ),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
        )
        prod_billa, method_billa = resolve_or_create_product(
            db, billa_item, chain_id="billa"
        )
        assert prod_billa.id == prod_albert.id
        assert method_billa in {"fuzzy", "exact"}

        # 3. Konkurenční značka Olma se NIKDY nesmí sloučit s Madetou
        olma_item = normalize_raw_flyer_item(
            RawFlyerItem(
                raw_name="Olma Klasik máslo 250 g",
                brand="Olma",
                category_slug="dairy",
                package_text="250 g",
                regular_promo_price_czk=48.90,
            ),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
        )
        prod_olma, _ = resolve_or_create_product(db, olma_item, chain_id="penny")
        assert prod_olma.id != prod_albert.id

        # 4. Obecné jednoslovné privátní "Máslo 250 g" bez značky se nesmí přilepit k Madetě
        generic_butter = normalize_raw_flyer_item(
            RawFlyerItem(
                raw_name="Čerstvé máslo 250 g",
                brand=None,
                category_slug="dairy",
                package_text="250 g",
                regular_promo_price_czk=39.90,
            ),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
        )
        prod_generic, _ = resolve_or_create_product(db, generic_butter, chain_id="lidl")
        assert prod_generic.id != prod_albert.id


def test_ean_priority_matching(tmp_path: Path) -> None:
    """Ověří, že shodný EAN kód má vždy nejvyšší prioritu (Priorita 1)."""
    with KompasDB(tmp_path / "ean_match.sqlite3") as db:
        db.initialize()
        item_a = normalize_raw_flyer_item(
            RawFlyerItem(
                raw_name="Pilsner Urquell světlý ležák 0,5 l",
                brand="Pilsner Urquell",
                category_slug="beverages",
                package_text="500 ml",
                regular_promo_price_czk=28.90,
                ean="8594404000015",
            ),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
        )
        prod_a, _ = resolve_or_create_product(db, item_a, chain_id="albert")

        item_b = normalize_raw_flyer_item(
            RawFlyerItem(
                raw_name="Plzeňský Prazdroj ležák lahev",
                brand=None,
                category_slug="beverages",
                package_text="0,5 l",
                regular_promo_price_czk=27.90,
                ean="8594404000015",
            ),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
        )
        prod_b, method_b = resolve_or_create_product(db, item_b, chain_id="kaufland")
        assert prod_b.id == prod_a.id
        assert method_b == "ean"


def test_zero_cost_subcategory_classifier() -> None:
    """Ověří deterministické rozřazení podkategorií (Metoda A – 0 Kč) napříč kategoriemi."""
    from kompas.subcategories import classify_subcategory

    assert classify_subcategory("Zmrzlina Manhattan vanilka", "frozen") == "ice_cream"
    assert classify_subcategory("Dr. Oetker Pizza Ristorante", "frozen") == "ready_meals"
    assert classify_subcategory("Mražený hrášek a kukuřice", "frozen") == "frozen_veg"
    assert classify_subcategory("Madeta Jihočeské máslo", "dairy") == "butter_fats"
    assert classify_subcategory("Madeta Jihočeská niva 45%", "dairy") == "cheese"
    assert classify_subcategory("Bernard 11 světlý ležák", "beverages") == "beer"
    assert classify_subcategory("Jacobs Krönung mletá káva", "beverages") == "coffee_tea"
    assert classify_subcategory("Řezníkův talíř Ostravská klobása", "meat") == "sausages_ham"
    assert classify_subcategory("Neznámá specialita XYZ", "frozen") == "frozen_other"

