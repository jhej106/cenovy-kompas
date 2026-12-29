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


@pytest.mark.parametrize(
    ("pkg_text", "expected_size", "expected_unit"),
    [
        ("16x18 m", 16.0, "ks"),
        ("32 x 14 m", 32.0, "ks"),
        ("8x15 m", 8.0, "ks"),
        ("2x60 m", 2.0, "ks"),
        ("1x60 m", 1.0, "ks"),
        ("29 cm x 20 m", 1.0, "ks"),
    ],
)
def test_roll_meter_package_parsing(
    pkg_text: str,
    expected_size: float,
    expected_unit: str,
) -> None:
    """Ověří převod `NxY m` u papírových rolí na počet kusů, ale přeskočí rozměr `29 cm x 20 m`."""
    pkg = parse_czech_package(pkg_text)
    assert pkg.package_size == pytest.approx(expected_size)
    assert pkg.package_unit == expected_unit
    assert pkg.multipack_count == 1


def test_matcher_v3_brand_wall_and_private_label_isolation() -> None:
    """Ověří tvrdou zeď značek a izolaci privátních řad napříč řetězci."""
    from kompas.normalizer import score_product_match

    assert (
        score_product_match(
            name_a="Královské Kuřecí prsní řízky",
            brand_a="Královské",
            category_a="meat",
            base_unit_a="kg",
            name_b="Kuřecí prsní řízky",
            brand_b=None,
            category_b="meat",
            base_unit_b="kg",
            chain_a="albert",
            chain_b="lidl",
        )
        == 0.0
    )
    assert (
        score_product_match(
            name_a="Excellent Vepřová žebra",
            brand_a="Excellent",
            category_a="meat",
            base_unit_a="kg",
            name_b="Vepřová žebírka",
            brand_b=None,
            category_b="meat",
            base_unit_b="kg",
            chain_a="albert",
            chain_b="kaufland",
        )
        == 0.0
    )
    assert (
        score_product_match(
            name_a="Dobré maso Vepřová krkovice",
            brand_a="Dobré maso",
            category_a="meat",
            base_unit_a="kg",
            name_b="Dobré maso Vepřová krkovice",
            brand_b="Dobré maso",
            category_b="meat",
            base_unit_b="kg",
            chain_a="albert",
            chain_b="penny",
        )
        == 0.0
    )
    assert (
        score_product_match(
            name_a="Bohemia Kešu solené",
            brand_a="Bohemia",
            category_a="pantry",
            base_unit_a="kg",
            name_b="Kešu nesolené",
            brand_b=None,
            category_b="pantry",
            base_unit_b="kg",
        )
        == 0.0
    )
    assert (
        score_product_match(
            name_a="Bohemia Kešu solené",
            brand_a="Bohemia",
            category_a="pantry",
            base_unit_a="kg",
            name_b="Bohemia Kešu nesolené",
            brand_b="Bohemia",
            category_b="pantry",
            base_unit_b="kg",
        )
        == 0.0
    )
    assert (
        score_product_match(
            name_a="Nowaco Krokety",
            brand_a="Nowaco",
            category_a="frozen",
            base_unit_a="kg",
            name_b="Krokety",
            brand_b=None,
            category_b="frozen",
            base_unit_b="kg",
        )
        == 0.0
    )
    assert (
        score_product_match(
            name_a="Brit Konzerva pro psy",
            brand_a="Brit",
            category_a="other",
            base_unit_a="kg",
            name_b="Konzerva pro psy",
            brand_b=None,
            category_b="other",
            base_unit_b="kg",
        )
        == 0.0
    )
    assert (
        score_product_match(
            name_a="Efko Kysané zelí",
            brand_a="Efko",
            category_a="pantry",
            base_unit_a="kg",
            name_b="Kysané zelí",
            brand_b=None,
            category_b="pantry",
            base_unit_b="kg",
        )
        == 0.0
    )
    # Vlastnické produktové řady se stále bezpečně spárují
    assert (
        score_product_match(
            name_a="Madeta Jihočeské máslo",
            brand_a="Madeta",
            category_a="dairy",
            base_unit_a="kg",
            name_b="Jihočeské máslo",
            brand_b=None,
            category_b="dairy",
            base_unit_b="kg",
        )
        >= 0.92
    )
    assert (
        score_product_match(
            name_a="Dr. Oetker Pizza Ristorante",
            brand_a="Dr. Oetker",
            category_a="frozen",
            base_unit_a="kg",
            name_b="Pizza Ristorante",
            brand_b=None,
            category_b="frozen",
            base_unit_b="kg",
        )
        >= 0.92
    )


def test_matcher_v3_rejects_semantic_variants_and_merges_real_duplicates() -> None:
    """Ověří blokování variant/sudů/kombo nabídek a správné sloučení reálných duplicit."""
    from kompas.normalizer import score_product_match

    reject_cases = [
        ("Ostravská klobása", None, "meat", "kg",
         "Moravská klobása", None, "meat", "kg", None, None),
        ("Vepřová plec bez kosti", None, "meat", "kg",
         "Vepřová pečeně bez kosti", None, "meat", "kg", None, None),
        ("Tokajský salám", None, "meat", "kg",
         "Toskánský salám", None, "meat", "kg", None, None),
        ("Birgo ochucené nealkoholické pivo", None, "beverages", "l",
         "Cool ochucené nealkoholické pivo", None, "beverages", "l", None, None),
        ("Birgo ochucené nealkoholické pivo", None, "beverages", "l",
         "Velkopopovický Kozel ochucené nealkoholické pivo", "Velkopopovický Kozel",
         "beverages", "l", None, None),
        ("Krušovice 11", "Krušovice", "beverages", "l",
         "Krušovice 12", "Krušovice", "beverages", "l", None, None),
        ("Staropramen 11", "Staropramen", "beverages", "l",
         "Staropramen 12", "Staropramen", "beverages", "l", None, None),
        ("Metaxa 5*", "Metaxa", "beverages", "l",
         "Metaxa 7*", "Metaxa", "beverages", "l", None, None),
        ("Nescafé Gold Instantní káva", "Nescafé", "pantry", "kg",
         "Nescafé Classic Instantní káva", "Nescafé", "pantry", "kg", None, None),
        ("Nescafé Gold Instantní káva", "Nescafé", "pantry", "kg",
         "Nescafé instantní káva", "Nescafé", "pantry", "kg", None, None),
        ("Bohemia Sekt ICE", "Bohemia Sekt", "beverages", "l",
         "Bohemia Sekt", "Bohemia", "beverages", "l", None, None),
        ("Robby Bubble ICE", "Robby Bubble", "beverages", "l",
         "Robby Bubble", "Robby Bubble", "beverages", "l", None, None),
        ("Vodňanské kuře kuřecí nudličky", "Vodňanské kuře", "meat", "kg",
         "Vodňanské kuře kuřecí nugety", "Vodňanské kuře", "meat", "kg", None, None),
        ("Franz Josef Těstoviny", "Franz Josef", "pantry", "kg",
         "Franz Josef Pesto", "Franz Josef", "pantry", "kg", None, None),
        ("Coca-Cola", "Coca-Cola", "beverages", "l",
         "Coca-Cola/Fanta/Sprite Limonáda", "Coca-Cola", "beverages", "l", None, None),
        ("Heineken 5 l", "Heineken", "beverages", "l",
         "Heineken 0,5 l", "Heineken", "beverages", "l", 5000.0, 500.0),
        ("Ariel Prací kapsle", "Ariel", "drugstore", "ks",
         "Ariel Prací kapsle/gel", "Ariel", "drugstore", "ks", None, None),
        ("Velvet Toaletní papír", "Velvet", "drugstore", "ks",
         "Velvet toaletní papír 3vrstvý", "Velvet", "drugstore", "ks", None, None),
    ]
    for na, ba, ca, ua, nb, bb, cb, ub, sa, sb in reject_cases:
        assert (
            score_product_match(
                name_a=na,
                brand_a=ba,
                category_a=ca,
                base_unit_a=ua,  # type: ignore[arg-type]
                name_b=nb,
                brand_b=bb,
                category_b=cb,
                base_unit_b=ub,  # type: ignore[arg-type]
                package_size_a=sa,
                package_size_b=sb,
            )
            == 0.0
        ), f"Nemělo se sloučit: {na!r} vs {nb!r}"

    accept_cases = [
        ("Ostavská klobása", None, "meat", "kg",
         "Ostravská klobása", None, "meat", "kg", None, None),
        ("Jacobs Krönung instantní káva", "Jacobs", "beverages", "kg",
         "Káva Jacobs Krönung instantní", "Jacobs", "pantry", "kg", None, None),
        ("Pickwick Ranní čaj", "Pickwick", "pantry", "kg",
         "Pickwick Ranní čaj", "Pickwick", "beverages", "kg", None, None),
        ("Whiskas kapsičky pro kočky", "Whiskas", "pantry", "kg",
         "Whiskas Kapsičky pro kočky", "Whiskas", "other", "kg", None, None),
        ("Bohemia Sekt", "Bohemia", "beverages", "l",
         "Bohemia Sekt", "Bohemia Sekt", "beverages", "l", None, None),
        ("Mucha Sekt", "Mucha", "beverages", "l",
         "Mucha Sekt", "Mucha Sekt", "beverages", "l", None, None),
        ("Franz Josef Kaiser Sardelová očka", "Franz Josef Kaiser", "pantry", "kg",
         "Franz Josef Sardelová očka", "Franz Josef", "pantry", "kg", None, None),
        ("Stará žitná myslivecká", "Stará žitná myslivecká", "beverages", "l",
         "Stará Myslivecká", "Stará Myslivecká", "beverages", "l", None, None),
        ("Florian Smetanový jogurt", "Florian", "dairy", "kg",
         "Olma Florian smetanový jogurt", "Olma", "dairy", "kg", None, None),
        ("Red Bull", "Red Bull", "beverages", "l",
         "Red Bull Energetický nápoj", "Red Bull", "beverages", "l", None, None),
        ("Hamé Paštika", "Hamé", "pantry", "kg",
         "Hamé Paštiky", "Hamé", "pantry", "kg", None, None),
        ("Limetka", None, "produce", "ks",
         "Limetky", None, "produce", "ks", None, None),
        ("Grant's Triple Wood Whisky", "Grant's", "beverages", "l",
         "GRANT'S Triple Wood", "GRANT'S", "beverages", "l", None, None),
        ("NOWACO Obalovaná gouda", "Nowaco", "frozen", "kg",
         "Obalovaný sýr Gouda Nowaco", "Nowaco", "frozen", "kg", None, None),
        ("Kapsle Tchibo Cafissimo", "Tchibo", "pantry", "ks",
         "Tchibo Cafissimo kávové kapsle", "Tchibo", "pantry", "ks", None, None),
        ("Bílé hrozny stolní bezsemenné", None, "produce", "kg",
         "Hrozny bílé bezsemenné", None, "produce", "kg", None, None),
        ("Canti Prosecco", "Canti", "beverages", "l",
         "Canti Prosecco DOC", "Canti", "beverages", "l", None, None),
        ("Heineken 6 x 0,33 l", "Heineken", "beverages", "l",
         "Heineken 0,33 l", "Heineken", "beverages", "l", 1980.0, 330.0),
        ("Tullamore D.E.W.", "Tullamore D.E.W.", "beverages", "l",
         "TULLAMORE DEW", "TULLAMORE DEW", "beverages", "l", None, None),
        ("Tullamore D.E.W.", None, "beverages", "l",
         "tullamore d e w", None, "beverages", "l", None, None),
    ]
    for na, ba, ca, ua, nb, bb, cb, ub, sa, sb in accept_cases:
        score = score_product_match(
            name_a=na,
            brand_a=ba,
            category_a=ca,
            base_unit_a=ua,  # type: ignore[arg-type]
            name_b=nb,
            brand_b=bb,
            category_b=cb,
            base_unit_b=ub,  # type: ignore[arg-type]
            package_size_a=sa,
            package_size_b=sb,
        )
        assert score >= 0.88, f"Mělo se sloučit ({score}): {na!r} vs {nb!r}"

    from kompas.normalizer import infer_or_clean_brand

    assert infer_or_clean_brand("Spak Gourmet Kečup", None) == "Spak"
    assert infer_or_clean_brand("Spak Gourmet Kečup", "Spak") == "Spak"
    assert infer_or_clean_brand("Gourmet Perle", "Gourmet") == "Gourmet"


def test_reconciler_fixes_rolls_splits_merges_and_preserves_receipts(
    tmp_path: Path,
) -> None:
    """Ověří bezplatný reconciler na testovací SQLite (oprava rolí, dělení, sloučení, účtenky)."""
    from kompas.models import PriceEvent, ProductRecord
    from kompas.reconciler import reconcile_database_with_matcher_v3

    with KompasDB(tmp_path / "reconcile.sqlite3") as db:
        db.initialize()
        ts = "2026-12-29T10:00:00+00:00"

        db.upsert_product(
            ProductRecord(
                id="prod_tento",
                canonical_name="Tento Toaletní papír",
                brand="Tento",
                category_slug="drugstore",
                current_package_size=1.0,
                current_package_unit="ks",
                base_unit="ks",
                created_at=ts,
                updated_at=ts,
            )
        )
        db.upsert_alias(
            chain_id="kaufland",
            raw_name_normalized="tento toaletni papir 16x18 m",
            product_id="prod_tento",
            match_method="exact",
        )
        db.upsert_alias(
            chain_id="kaufland",
            raw_name_normalized="tento toaletni papir 32 x 14 m",
            product_id="prod_tento",
            match_method="fuzzy",
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_tento",
                price_zone_id="kaufland_praha",
                price_czk=99.90,
                unit_price_czk=99.90,
                package_size=1.0,
                package_unit="ks",
                price_type="flyer_promo",
                valid_from="2026-12-23",
                valid_to="2026-12-29",
                last_verified_at=ts,
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_tento",
                price_zone_id="kaufland_praha",
                price_czk=139.90,
                unit_price_czk=139.90,
                package_size=1.0,
                package_unit="ks",
                price_type="flyer_promo",
                valid_from="2026-12-23",
                valid_to="2026-12-29",
                last_verified_at=ts,
            )
        )

        db.upsert_product(
            ProductRecord(
                id="prod_plec",
                canonical_name="Dobré maso Vepřová plec bez kosti",
                brand="Dobré maso",
                category_slug="meat",
                current_package_size=1000.0,
                current_package_unit="g",
                base_unit="kg",
                created_at=ts,
                updated_at=ts,
            )
        )
        db.upsert_alias(
            chain_id="albert",
            raw_name_normalized="veprova plec bez kosti 1 kg",
            product_id="prod_plec",
            match_method="exact",
        )
        db.upsert_alias(
            chain_id="kaufland",
            raw_name_normalized="veprova pecene bez kosti 1 kg",
            product_id="prod_plec",
            match_method="fuzzy",
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_plec",
                price_zone_id="albert_hypermarket",
                price_czk=99.90,
                unit_price_czk=99.90,
                package_size=1000.0,
                package_unit="g",
                price_type="flyer_promo",
                valid_from="2026-12-23",
                valid_to="2026-12-29",
                last_verified_at=ts,
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_plec",
                price_zone_id="kaufland_praha",
                price_czk=119.90,
                unit_price_czk=119.90,
                package_size=1000.0,
                package_unit="g",
                price_type="flyer_promo",
                valid_from="2026-12-23",
                valid_to="2026-12-29",
                last_verified_at=ts,
            )
        )

        db.upsert_product(
            ProductRecord(
                id="prod_rb1",
                canonical_name="Red Bull",
                brand="Red Bull",
                category_slug="beverages",
                current_package_size=250.0,
                current_package_unit="ml",
                base_unit="l",
                created_at=ts,
                updated_at=ts,
            )
        )
        db.upsert_product(
            ProductRecord(
                id="prod_rb2",
                canonical_name="Red Bull Energetický nápoj",
                brand="Red Bull",
                category_slug="beverages",
                current_package_size=250.0,
                current_package_unit="ml",
                base_unit="l",
                created_at=ts,
                updated_at=ts,
            )
        )
        db.upsert_alias(
            chain_id="albert",
            raw_name_normalized="red bull 250 ml",
            product_id="prod_rb1",
            match_method="exact",
        )
        db.upsert_alias(
            chain_id="billa",
            raw_name_normalized="red bull energeticky napoj 250 ml",
            product_id="prod_rb2",
            match_method="exact",
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_rb1",
                price_zone_id="albert_hypermarket",
                price_czk=39.90,
                unit_price_czk=159.60,
                package_size=250.0,
                package_unit="ml",
                price_type="receipt_regular",
                valid_from="2026-12-01",
                valid_to="2026-12-01",
                last_verified_at=ts,
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_rb2",
                price_zone_id="billa_standard",
                price_czk=29.90,
                unit_price_czk=119.60,
                package_size=250.0,
                package_unit="ml",
                price_type="flyer_promo",
                valid_from="2026-12-23",
                valid_to="2026-12-29",
                last_verified_at=ts,
            )
        )

        dry = reconcile_database_with_matcher_v3(db, dry_run=True)
        assert dry.roll_events_fixed == 2
        assert dry.chains_split == 1
        assert dry.duplicates_merged == 1
        assert len(db.list_all_products()) == 4

        applied = reconcile_database_with_matcher_v3(db, dry_run=False)
        assert applied.roll_events_fixed == 2
        assert applied.chains_split == 1
        assert applied.duplicates_merged == 1
        assert applied.receipt_events_before == 1
        assert applied.receipt_events_after == 1

        tento_evs = db.get_price_history("prod_tento")
        assert sorted((e.price_czk, e.package_size) for e in tento_evs) == [
            (99.90, 16.0),
            (139.90, 32.0),
        ]
        plec_chains = db.get_product_chains_map(["prod_plec"])["prod_plec"]
        assert plec_chains == {"albert"}
        rb_prods = [p for p in db.list_all_products() if "Red Bull" in p.canonical_name]
        assert len(rb_prods) == 1
        assert len(db.get_price_history(rb_prods[0].id)) == 2





