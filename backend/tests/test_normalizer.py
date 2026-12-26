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


def test_packaged_multipack_guard_prevents_inflated_unit_prices() -> None:
    """Ověří, že multipack v 1 krabici (nanuky, kapsičky, Kofola) se nerozdělí na 1 ks."""
    # 1. Zmrzlina multipack: AI omylem nastavila price_is_per_single_piece=True a min_quantity=4
    popsicles = RawFlyerItem(
        raw_name="Zmrzlina Minecraft multipack",
        category_slug="frozen",
        package_text="4 x 75 ml",
        regular_promo_price_czk=74.90,
        min_quantity=4,
        price_is_per_single_piece=True,
    )
    norm_pop = normalize_raw_flyer_item(
        popsicles, valid_from="2026-12-23", valid_to="2026-12-29"
    )
    assert norm_pop.package_size == pytest.approx(300.0)
    assert norm_pop.unit_price_czk == pytest.approx(249.67, abs=0.01)
    assert norm_pop.min_quantity == 1

    # 2. Kapsičky pro kočky 40 x 85 g za 239,90 Kč
    pouches = RawFlyerItem(
        raw_name="Prevital Kapsičky pro kočky",
        category_slug="other",
        package_text="40 x 85 g",
        regular_promo_price_czk=239.90,
        min_quantity=40,
        price_is_per_single_piece=True,
    )
    norm_pouches = normalize_raw_flyer_item(
        pouches, valid_from="2026-12-23", valid_to="2026-12-29"
    )
    assert norm_pouches.package_size == pytest.approx(3400.0)
    assert norm_pouches.unit_price_czk == pytest.approx(70.56, abs=0.01)
    assert norm_pouches.min_quantity == 1

    # 3. Kofola 4 x 2 l za 89,90 Kč (celý balík 8 l -> 11,24 Kč/l)
    kofola = RawFlyerItem(
        raw_name="Kofola",
        brand="Kofola",
        category_slug="beverages",
        package_text="4 x 2 l",
        regular_promo_price_czk=89.90,
        min_quantity=4,
        price_is_per_single_piece=True,
    )
    norm_kofola = normalize_raw_flyer_item(
        kofola, valid_from="2026-12-23", valid_to="2026-12-29"
    )
    assert norm_kofola.package_size == pytest.approx(8000.0)
    assert norm_kofola.unit_price_czk == pytest.approx(11.24, abs=0.01)
    assert norm_kofola.min_quantity == 1

    # 4. Skutečná množstevní sleva za 1 ks: Capri-Sun 10 x 200 ml za 6,90 Kč/ks -> zůstává 1 ks!
    capri = RawFlyerItem(
        raw_name="Capri-Sun Ovocný nápoj",
        category_slug="beverages",
        package_text="10 x 200 ml",
        regular_promo_price_czk=6.90,
        min_quantity=10,
        price_is_per_single_piece=True,
    )
    norm_capri = normalize_raw_flyer_item(
        capri, valid_from="2026-12-23", valid_to="2026-12-29"
    )
    assert norm_capri.package_size == pytest.approx(200.0)
    assert norm_capri.unit_price_czk == pytest.approx(34.50, abs=0.01)
    assert norm_capri.min_quantity == 10

    # 5. Rozsahový multipack "6 x 45–55 ml" (Míša multipack za 89,90 Kč -> 330 ml, 272,42 Kč/l)
    misa_mp = RawFlyerItem(
        raw_name="Zmrzlina Míša multipack",
        category_slug="frozen",
        package_text="6 x 45–55 ml",
        regular_promo_price_czk=89.90,
        min_quantity=1,
        price_is_per_single_piece=False,
    )
    norm_misa = normalize_raw_flyer_item(
        misa_mp, valid_from="2026-12-23", valid_to="2026-12-29"
    )
    assert norm_misa.package_size == pytest.approx(330.0)
    assert norm_misa.unit_price_czk == pytest.approx(272.42, abs=0.01)
    assert norm_misa.min_quantity == 1


def test_matcher_v2_merges_word_order_descriptors_and_brand_variants_safely(
    tmp_path: Path,
) -> None:
    """Ověří Matcher v2: sloučí reálné duplicity napříč řetězci a nikdy nesloučí různé edice."""
    with KompasDB(tmp_path / "matcher_v2.sqlite3") as db:
        db.initialize()

        def resolve(
            raw_name: str,
            brand: str | None,
            pkg: str,
            chain_id: str,
            category: str = "beverages",
        ) -> str:
            offer = normalize_raw_flyer_item(
                RawFlyerItem(
                    raw_name=raw_name,
                    brand=brand,
                    category_slug=category,  # type: ignore[arg-type]
                    package_text=pkg,
                    regular_promo_price_czk=24.90,
                ),
                valid_from="2026-12-24",
                valid_to="2026-12-30",
            )
            prod, _ = resolve_or_create_product(db, offer, chain_id=chain_id)
            return prod.id

        # 1. Kozel 11 napříč Albert / Kaufland / Billa (zkratka "V. Kozel" + slovo "Pivo")
        kozel_al = resolve("Velkopopovický Kozel 11", "Velkopopovický Kozel", "500 ml", "albert")
        kozel_ka = resolve(
            "Velkopopovický Kozel 11 Pivo", "Velkopopovický Kozel", "500 ml", "kaufland"
        )
        kozel_bi = resolve("V. Kozel 11", "V. Kozel", "500 ml", "billa")
        assert kozel_al == kozel_ka == kozel_bi

        # Kozel 10 se NIKDY nesmí sloučit s Kozlem 11!
        kozel_10 = resolve("Velkopopovický Kozel 10", "Velkopopovický Kozel", "500 ml", "lidl")
        assert kozel_10 != kozel_al

        # 2. Gambrinus 10: Penny vs. Albert ("Originál") vs. Lidl ("pivo světlé výčepní")
        gamb_pe = resolve("Gambrinus 10", "Gambrinus", "500 ml", "penny")
        gamb_al = resolve("Gambrinus Original 10", "Gambrinus", "500 ml", "albert")
        gamb_li = resolve("Gambrinus 10 pivo světlé výčepní", "Gambrinus", "500 ml", "lidl")
        assert gamb_pe == gamb_al == gamb_li

        # 3. Pilsner Urquell vs. "Pivo světlý ležák" -> sloučí se, ale 10pack zůstane zvlášť!
        pils_al = resolve("Pilsner Urquell", "Pilsner Urquell", "500 ml", "albert")
        pils_ka = resolve(
            "Pilsner Urquell Pivo světlý ležák", "Pilsner Urquell", "500 ml", "kaufland"
        )
        pils_10p = resolve("Pilsner Urquell 10pack", "Pilsner Urquell", "10 x 500 ml", "albert")
        assert pils_al == pils_ka
        assert pils_10p != pils_al

        # 4. Jacobs Krönung instantní: odlišný slovosled a slovo "Káva"
        jacobs_al = resolve("Jacobs Krönung instantní káva", "Jacobs", "200 g", "albert")
        jacobs_pe = resolve("Káva Jacobs Krönung instantní", "Jacobs", "200 g", "penny")
        assert jacobs_al == jacobs_pe

        # 5. Mattoni přírodní vs. Mattoni Esence (ochucená edice zůstane oddělená!)
        mat_al = resolve("Mattoni", "Mattoni", "1,5 l", "albert")
        mat_ka = resolve("MATTONI Minerální voda přírodní", "Mattoni", "1,5 l", "kaufland")
        mat_es = resolve("Mattoni Esence", "Mattoni", "1,5 l", "billa")
        assert mat_al == mat_ka
        assert mat_es != mat_al

        # 6. Coca-Cola s pomlčkou i bez pomlčky vs. Coca-Cola Zero
        cola_al = resolve("Coca-Cola", "Coca-Cola", "2 l", "albert")
        cola_pe = resolve("Coca Cola", "Coca Cola", "2 l", "penny")
        cola_zero = resolve("Coca-Cola Zero", "Coca-Cola", "2 l", "lidl")
        assert cola_al == cola_pe
        assert cola_zero != cola_al

        # 7. Budvar Výčepní (10°) se NIKDY nesmí sloučit s Budweiser Budvar Original (12°)
        bud_vyc_a = resolve("Budvar Výčepní", "Budweiser Budvar", "500 ml", "albert")
        bud_vyc_b = resolve("Budvar pivo světlé výčepní", "Budvar", "500 ml", "kaufland")
        bud_orig = resolve("Budweiser Budvar Original", "Budweiser Budvar", "500 ml", "billa")
        assert bud_vyc_a == bud_vyc_b
        assert bud_orig != bud_vyc_a

        # 8. Privátní značka BILLA se NIKDY nesmí sloučit s jiným výrobcem (Crip Crop)
        toast_billa = resolve("BILLA Toustový chléb máslový", None, "500 g", "billa", "bakery")
        toast_crip = resolve(
            "Chléb toustový máslový Crip Crop", "Crip Crop", "500 g", "penny", "bakery"
        )
        assert toast_billa != toast_crip




