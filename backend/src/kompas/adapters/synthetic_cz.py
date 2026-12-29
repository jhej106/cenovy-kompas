"""Realistický 210denní Demo generátor pro všech 5 českých řetězců (0 tokenů, 0 Kč).

PROČ MÁME SYNTETICKÝ DEMO GENERÁTOR PŘÍMO V PROJEKTU:
1. Okamžitý start pro začátečníka: Po stažení projektu z GitHubu si může kdokoliv
   aplikaci ihned spustit a proklikat na svém počítači bez zadávání API klíče a bez
   placení jediného haléře.
2. Právní čistota (EU sui generis): Veřejný repozitář neobsahuje zkopírované cizí
   databáze, ale čistý engine a deterministicky generovaná demonstrační data.
3. Pokrytí všech testovacích archetypů: Generátor vytváří 210 dní historie pro
   Albert, Lidl, Kaufland, Penny a Billu včetně známek A–D, ročního minima,
   shrinkflace, pultového prodeje za 100 g, multipacků, věrnostních karet i novinek.
"""

from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass
from datetime import date, timedelta

from kompas.adapters.chains_registry import PRICE_ZONES
from kompas.adapters.community_receipts import ingest_single_receipt_price
from kompas.db import KompasDB, utc_now_iso
from kompas.models import CategorySlug, PriceEvent, RawFlyerItem
from kompas.normalizer import normalize_raw_flyer_item, resolve_or_create_product


@dataclass(frozen=True, slots=True)
class _SyntheticArchetype:
    raw_name: str
    brand: str | None
    category_slug: CategorySlug
    ean: str | None
    package_text_old: str
    package_text_new: str
    shrink_days_ago: int | None
    regular_shelf_czk: float
    historical_promo_prices: tuple[float, ...]
    current_promo_czk: float
    current_loyalty_czk: float | None
    weekly_appearance_prob: float
    active_zones: tuple[str, ...]
    is_per_100g: bool = False
    min_quantity: int = 1
    loyalty_only: bool = False
    only_recent_occurrence: bool = False


_ARCHETYPES: tuple[_SyntheticArchetype, ...] = (
    # --- ARCHETYP A: Výrazně pod 180d mediánem, roční minimum, ve více obchodech ---
    _SyntheticArchetype(
        raw_name="Madeta Jihočeské máslo",
        brand="Madeta",
        category_slug="dairy",
        ean="8593807234501",
        package_text_old="250 g",
        package_text_new="250 g",
        shrink_days_ago=None,
        regular_shelf_czk=69.90,
        historical_promo_prices=(54.90, 56.90, 52.90, 57.90, 54.90),
        current_promo_czk=42.90,
        current_loyalty_czk=39.90,
        weekly_appearance_prob=0.28,
        active_zones=(
            "albert_hypermarket",
            "albert_supermarket",
            "lidl_national",
            "kaufland_praha",
            "kaufland_morava",
            "billa_standard",
            "globus_hypermarket",
        ),
    ),
    _SyntheticArchetype(
        raw_name="Lavazza Qualità Oro zrnková káva",
        brand="Lavazza",
        category_slug="pantry",
        ean="8000070012660",
        package_text_old="1 kg",
        package_text_new="1 kg",
        shrink_days_ago=None,
        regular_shelf_czk=549.00,
        historical_promo_prices=(429.00, 449.00, 419.00, 439.00),
        current_promo_czk=319.00,
        current_loyalty_czk=299.00,
        weekly_appearance_prob=0.20,
        active_zones=(
            "kaufland_praha",
            "kaufland_stredni_cechy",
            "kaufland_morava",
            "kaufland_zapad",
            "albert_hypermarket",
            "billa_standard",
            "globus_hypermarket",
        ),
    ),
    _SyntheticArchetype(
        raw_name="Pilsner Urquell světlý ležák",
        brand="Pilsner Urquell",
        category_slug="beverages",
        ean="8594404000015",
        package_text_old="500 ml",
        package_text_new="500 ml",
        shrink_days_ago=None,
        regular_shelf_czk=33.90,
        historical_promo_prices=(27.90, 28.90, 26.90, 28.90),
        current_promo_czk=22.90,
        current_loyalty_czk=21.90,
        weekly_appearance_prob=0.24,
        active_zones=(
            "lidl_national",
            "penny_national",
            "albert_hypermarket",
            "kaufland_praha",
            "kaufland_zapad",
            "globus_hypermarket",
        ),
    ),
    # --- ARCHETYP B: Nadprůměrně výhodná nabídka ---
    _SyntheticArchetype(
        raw_name="Vodňanské kuře prsní řízky chlazené",
        brand="Vodňanské kuře",
        category_slug="meat",
        ean="8594017420118",
        package_text_old="1 kg",
        package_text_new="1 kg",
        shrink_days_ago=None,
        regular_shelf_czk=219.00,
        historical_promo_prices=(159.90, 169.90, 164.90, 154.90),
        current_promo_czk=129.90,
        current_loyalty_czk=119.90,
        weekly_appearance_prob=0.30,
        active_zones=(
            "albert_hypermarket",
            "penny_national",
            "kaufland_praha",
            "kaufland_morava",
            "globus_hypermarket",
        ),
    ),
    _SyntheticArchetype(
        raw_name="Tatra Trvanlivé mléko polotučné 1,5 %",
        brand="Tatra",
        category_slug="dairy",
        ean="8594006841023",
        package_text_old="1 l",
        package_text_new="1 l",
        shrink_days_ago=None,
        regular_shelf_czk=26.90,
        historical_promo_prices=(18.90, 19.90, 17.90, 19.90),
        current_promo_czk=14.90,
        current_loyalty_czk=13.90,
        weekly_appearance_prob=0.32,
        active_zones=(
            "penny_national",
            "lidl_national",
            "albert_supermarket",
            "billa_standard",
        ),
    ),
    _SyntheticArchetype(
        raw_name="Ariel Prací gel Mountain Spring",
        brand="Ariel",
        category_slug="drugstore",
        ean="8006540893111",
        package_text_old="60 pracích dávek",
        package_text_new="60 pracích dávek",
        shrink_days_ago=None,
        regular_shelf_czk=499.00,
        historical_promo_prices=(369.00, 389.00, 359.00, 379.00),
        current_promo_czk=299.00,
        current_loyalty_czk=279.00,
        weekly_appearance_prob=0.25,
        active_zones=(
            "albert_hypermarket",
            "kaufland_praha",
            "kaufland_stredni_cechy",
            "billa_standard",
        ),
    ),
    _SyntheticArchetype(
        raw_name="Nowaco Filety z aljašské tresky mražené",
        brand="Nowaco",
        category_slug="frozen",
        ean="8594002690144",
        package_text_old="400 g",
        package_text_new="400 g",
        shrink_days_ago=None,
        regular_shelf_czk=149.90,
        historical_promo_prices=(114.90, 119.90, 109.90),
        current_promo_czk=89.90,
        current_loyalty_czk=84.90,
        weekly_appearance_prob=0.22,
        active_zones=("albert_hypermarket", "billa_standard", "penny_national"),
    ),
    # --- ARCHETYP C: Často se opakující letáková cena (Yo-Yo frekvence) ---
    _SyntheticArchetype(
        raw_name="Kofola Originál",
        brand="Kofola",
        category_slug="beverages",
        ean="8594003840012",
        package_text_old="2 l",
        package_text_new="2 l",
        shrink_days_ago=None,
        regular_shelf_czk=39.90,
        historical_promo_prices=(24.90, 26.90, 24.90, 25.90),
        current_promo_czk=23.90,
        current_loyalty_czk=21.90,
        weekly_appearance_prob=0.58,
        active_zones=(
            "lidl_national",
            "penny_national",
            "kaufland_praha",
            "kaufland_morava",
            "albert_hypermarket",
            "billa_express_city",
        ),
    ),
    _SyntheticArchetype(
        raw_name="Jacobs Velvet instantní káva",
        brand="Jacobs",
        category_slug="pantry",
        ean="8711000517659",
        package_text_old="200 g",
        package_text_new="200 g",
        shrink_days_ago=None,
        regular_shelf_czk=199.90,
        historical_promo_prices=(119.90, 124.90, 119.90, 129.90),
        current_promo_czk=114.90,
        current_loyalty_czk=109.90,
        weekly_appearance_prob=0.55,
        active_zones=("penny_national", "albert_supermarket", "billa_standard"),
    ),
    _SyntheticArchetype(
        raw_name="Penam Chléb Šumava krájený",
        brand="Penam",
        category_slug="bakery",
        ean="8594001750412",
        package_text_old="500 g",
        package_text_new="500 g",
        shrink_days_ago=None,
        regular_shelf_czk=32.90,
        historical_promo_prices=(23.90, 24.90, 22.90),
        current_promo_czk=22.90,
        current_loyalty_czk=19.90,
        weekly_appearance_prob=0.50,
        active_zones=("albert_supermarket", "penny_national", "billa_express_city"),
    ),
    _SyntheticArchetype(
        raw_name="Banány čerstvé volné",
        brand=None,
        category_slug="produce",
        ean=None,
        package_text_old="1 kg",
        package_text_new="1 kg",
        shrink_days_ago=None,
        regular_shelf_czk=39.90,
        historical_promo_prices=(26.90, 27.90, 24.90, 29.90),
        current_promo_czk=25.90,
        current_loyalty_czk=22.90,
        weekly_appearance_prob=0.60,
        active_zones=(
            "lidl_national",
            "albert_hypermarket",
            "penny_national",
            "billa_standard",
        ),
    ),
    # --- ARCHETYP D: Cena na úrovni nebo nad půlročním mediánem (Sanity Cap <= 35) ---
    _SyntheticArchetype(
        raw_name="Bohemia Chips Solené",
        brand="Bohemia",
        category_slug="pantry",
        ean="8594004480019",
        package_text_old="140 g",
        package_text_new="140 g",
        shrink_days_ago=None,
        regular_shelf_czk=46.90,
        historical_promo_prices=(29.90, 31.90, 27.90, 29.90),
        current_promo_czk=34.90,
        current_loyalty_czk=31.90,
        weekly_appearance_prob=0.45,
        active_zones=("billa_standard", "billa_express_city", "albert_supermarket"),
    ),
    _SyntheticArchetype(
        raw_name="Jar Platinum kapsle do myčky Lemon",
        brand="Jar",
        category_slug="drugstore",
        ean="8001090784551",
        package_text_old="44 kapslí",
        package_text_new="44 kapslí",
        shrink_days_ago=None,
        regular_shelf_czk=429.00,
        historical_promo_prices=(259.00, 269.00, 249.00),
        current_promo_czk=289.00,
        current_loyalty_czk=259.00,
        weekly_appearance_prob=0.40,
        active_zones=("albert_hypermarket", "kaufland_praha", "kaufland_zapad"),
    ),
    # --- ARCHETYP SHRINKFLACE (Zaznamenané zmenšení balení v posledních měsících) ---
    _SyntheticArchetype(
        raw_name="Orion Studentská pečeť mléčná",
        brand="Orion",
        category_slug="pantry",
        ean="8593893752412",
        package_text_old="200 g",
        package_text_new="170 g",
        shrink_days_ago=65,
        regular_shelf_czk=79.90,
        historical_promo_prices=(44.90, 46.90, 44.90),
        current_promo_czk=44.90,
        current_loyalty_czk=39.90,
        weekly_appearance_prob=0.38,
        active_zones=(
            "albert_hypermarket",
            "billa_standard",
            "kaufland_praha",
            "penny_national",
        ),
    ),
    _SyntheticArchetype(
        raw_name="Choceňská mlékárna Smetanový jogurt bílý",
        brand="Choceňská mlékárna",
        category_slug="dairy",
        ean="8594003320118",
        package_text_old="150 g",
        package_text_new="135 g",
        shrink_days_ago=50,
        regular_shelf_czk=23.90,
        historical_promo_prices=(16.90, 17.90, 15.90),
        current_promo_czk=16.90,
        current_loyalty_czk=14.90,
        weekly_appearance_prob=0.36,
        active_zones=("albert_supermarket", "billa_standard", "kaufland_stredni_cechy"),
    ),
    # --- ARCHETYP PULTOVÝ PRODEJ ZA 100 G (is_per_100g = True) ---
    _SyntheticArchetype(
        raw_name="Kostelecké uzeniny Pražská šunka nejvyšší jakosti",
        brand="Kostelecké uzeniny",
        category_slug="meat",
        ean=None,
        package_text_old="100 g",
        package_text_new="100 g",
        shrink_days_ago=None,
        regular_shelf_czk=31.90,
        historical_promo_prices=(23.90, 24.90, 22.90, 25.90),
        current_promo_czk=18.90,
        current_loyalty_czk=16.90,
        weekly_appearance_prob=0.35,
        active_zones=(
            "albert_hypermarket",
            "billa_standard",
            "kaufland_praha",
            "kaufland_morava",
        ),
        is_per_100g=True,
    ),
    _SyntheticArchetype(
        raw_name="Madeta Jihočeský Eidam 30 % pultový",
        brand="Madeta",
        category_slug="dairy",
        ean=None,
        package_text_old="100 g",
        package_text_new="100 g",
        shrink_days_ago=None,
        regular_shelf_czk=25.90,
        historical_promo_prices=(17.90, 18.90, 19.90),
        current_promo_czk=14.90,
        current_loyalty_czk=13.90,
        weekly_appearance_prob=0.30,
        active_zones=("billa_standard", "kaufland_zapad", "albert_hypermarket"),
        is_per_100g=True,
    ),
    # --- ARCHETYP MULTIPACK (Při koupi 6 ks) ---
    _SyntheticArchetype(
        raw_name="Mattoni přírodní jemně perlivá",
        brand="Mattoni",
        category_slug="beverages",
        ean="8594000620112",
        package_text_old="6 x 1,5 l",
        package_text_new="6 x 1,5 l",
        shrink_days_ago=None,
        regular_shelf_czk=119.40,
        historical_promo_prices=(89.40, 95.40, 83.40),
        current_promo_czk=71.40,
        current_loyalty_czk=65.40,
        weekly_appearance_prob=0.34,
        active_zones=("kaufland_praha", "penny_national", "lidl_national"),
        min_quantity=6,
    ),
    # --- ARCHETYP VÝHRADNĚ S VĚRNOSTNÍ KARTOU (loyalty_only = True) ---
    _SyntheticArchetype(
        raw_name="Milka Alpská mléčná čokoláda",
        brand="Milka",
        category_slug="pantry",
        ean="7622210100917",
        package_text_old="100 g",
        package_text_new="100 g",
        shrink_days_ago=None,
        regular_shelf_czk=44.90,
        historical_promo_prices=(27.90, 29.90, 26.90),
        current_promo_czk=22.90,
        current_loyalty_czk=21.90,
        weekly_appearance_prob=0.35,
        active_zones=("lidl_national", "billa_standard", "penny_national"),
        loyalty_only=True,
    ),
    # --- ARCHETYP INSUFFICIENT_DATA (Krátce sledovaná sezónní novinka) ---
    _SyntheticArchetype(
        raw_name="Božkov Vaječný likér tradiční",
        brand=None,
        category_slug="beverages",
        ean="8594002001995",
        package_text_old="500 ml",
        package_text_new="500 ml",
        shrink_days_ago=None,
        regular_shelf_czk=169.90,
        historical_promo_prices=(129.90,),
        current_promo_czk=119.90,
        current_loyalty_czk=109.90,
        weekly_appearance_prob=0.10,
        active_zones=("albert_hypermarket", "lidl_national", "globus_hypermarket"),
        only_recent_occurrence=True,
    ),
)

# Drobné realistické cenové odchylky mezi řetězci (aby srovnání obchodů mělo vítěze)
_ZONE_PRICE_OFFSET: dict[str, float] = {
    "albert_hypermarket": 0.0,
    "albert_supermarket": 2.0,
    "lidl_national": -1.0,
    "kaufland_praha": 0.0,
    "kaufland_stredni_cechy": 0.0,
    "kaufland_morava": -1.0,
    "kaufland_zapad": 0.0,
    "penny_national": -0.5,
    "billa_standard": 1.0,
    "billa_express_city": 4.0,
    "globus_hypermarket": 0.5,
}


class SyntheticCZAdapter:
    """Generuje 210denní realistickou historii 6 českých řetězců do SQLite (0 tokenů)."""

    def __init__(self, *, history_days: int = 210, random_seed: int = 20261225) -> None:
        self.history_days = max(35, history_days)
        self.random_seed = random_seed

    def populate_demo_database(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
    ) -> dict[str, int]:
        """Naplní SQLite 210 dny letákových cen i běžných účtenek pro všech 11 zón."""
        today = as_of or date.today()
        rng = random.Random(self.random_seed)
        zones_by_id = {z.id: z for z in PRICE_ZONES}
        now_ts = utc_now_iso()

        flyers_recorded = 0
        events_written = 0
        receipts_written = 0

        # Zaevidujeme syntetický aktuální leták pro každou z 10 zón
        current_from = (today - timedelta(days=2)).isoformat()
        current_to = (today + timedelta(days=5)).isoformat()
        zone_flyer_ids: dict[str, int] = {}

        for zone in PRICE_ZONES:
            syn_hash = hashlib.sha256(
                f"synthetic|{zone.id}|{current_from}".encode()
            ).hexdigest()
            if not db.is_flyer_ingested(zone.id, syn_hash):
                flyer_id = db.record_ingested_flyer(
                    chain_id=zone.chain_id,
                    price_zone_id=zone.id,
                    flyer_sha256=syn_hash,
                    source_channel="synthetic",
                    valid_from=current_from,
                    valid_to=current_to,
                    page_count=24,
                    items_extracted=len(_ARCHETYPES),
                    items_approved=len(_ARCHETYPES),
                    items_quarantined=0,
                    processed_at=now_ts,
                )
                zone_flyer_ids[zone.id] = flyer_id
                flyers_recorded += 1

        total_weeks = self.history_days // 7

        for arch in _ARCHETYPES:
            for zone_id in arch.active_zones:
                zone_def = zones_by_id[zone_id]
                offset = _ZONE_PRICE_OFFSET.get(zone_id, 0.0)

                # 1. Historické týdny (-210 dní až minulý týden)
                if not arch.only_recent_occurrence:
                    for week_idx in range(total_weeks, 0, -1):
                        days_ago = week_idx * 7 + 2
                        # Garantujeme dostatek historických bodů (min. 4 výskyty)
                        must_include = week_idx in {total_weeks - 1, 18, 11, 5}
                        if not must_include and rng.random() > arch.weekly_appearance_prob:
                            continue

                        w_start = today - timedelta(days=days_ago)
                        w_end = w_start + timedelta(days=5)
                        pkg_txt = (
                            arch.package_text_new
                            if (
                                arch.shrink_days_ago is not None
                                and days_ago <= arch.shrink_days_ago
                            )
                            else arch.package_text_old
                        )

                        base_hist_price = rng.choice(arch.historical_promo_prices)
                        hist_price = round(max(5.90, base_hist_price + offset), 2)
                        hist_loy = (
                            round(max(4.90, hist_price - 2.0), 2)
                            if arch.current_loyalty_czk is not None
                            else None
                        )

                        raw_hist = RawFlyerItem(
                            raw_name=arch.raw_name,
                            brand=arch.brand,
                            category_slug=arch.category_slug,
                            package_text=pkg_txt,
                            regular_promo_price_czk=(
                                None if arch.loyalty_only else hist_price
                            ),
                            loyalty_price_czk=(
                                hist_price if arch.loyalty_only else hist_loy
                            ),
                            is_per_100g=arch.is_per_100g,
                            min_quantity=arch.min_quantity,
                            confidence=0.96,
                            ean=arch.ean,
                        )
                        norm_hist = normalize_raw_flyer_item(
                            raw_hist,
                            valid_from=w_start.isoformat(),
                            valid_to=w_end.isoformat(),
                        )
                        prod, _ = resolve_or_create_product(
                            db, norm_hist, chain_id=zone_def.chain_id
                        )
                        db.upsert_price_event(
                            PriceEvent(
                                product_id=prod.id,
                                price_zone_id=zone_id,
                                price_czk=norm_hist.price_czk,
                                loyalty_price_czk=norm_hist.loyalty_price_czk,
                                unit_price_czk=norm_hist.unit_price_czk,
                                loyalty_unit_price_czk=norm_hist.loyalty_unit_price_czk,
                                package_size=norm_hist.package_size,
                                package_unit=norm_hist.package_unit,
                                is_per_100g=norm_hist.is_per_100g,
                                min_quantity=norm_hist.min_quantity,
                                loyalty_only=norm_hist.loyalty_only,
                                price_type="flyer_promo",
                                valid_from=norm_hist.valid_from,
                                valid_to=norm_hist.valid_to,
                                last_verified_at=now_ts,
                            )
                        )
                        events_written += 1

                # 2. Běžné (neakční) regálové ceny z účtenek pro kombinovanou historii
                if not arch.only_recent_occurrence:
                    for receipt_days_ago in (120, 45):
                        r_date = (today - timedelta(days=receipt_days_ago)).isoformat()
                        r_pkg = (
                            arch.package_text_new
                            if (
                                arch.shrink_days_ago is not None
                                and receipt_days_ago <= arch.shrink_days_ago
                            )
                            else arch.package_text_old
                        )
                        ingest_single_receipt_price(
                            db,
                            price_zone_id=zone_id,
                            raw_name=arch.raw_name,
                            brand=arch.brand,
                            category_slug=arch.category_slug,
                            package_text=r_pkg,
                            price_czk=round(max(6.90, arch.regular_shelf_czk + offset), 2),
                            observed_date=r_date,
                            ean=arch.ean,
                            is_per_100g=arch.is_per_100g,
                        )
                        receipts_written += 1

                # 3. Aktuálně platný letákový záznam (dnes aktivní nabídka)
                curr_reg = round(max(4.90, arch.current_promo_czk + offset), 2)
                curr_loy = (
                    round(max(3.90, arch.current_loyalty_czk + offset), 2)
                    if arch.current_loyalty_czk is not None
                    else None
                )
                if curr_loy is not None and not arch.loyalty_only and curr_loy >= curr_reg:
                    curr_loy = round(max(3.90, curr_reg - 2.0), 2)

                raw_curr = RawFlyerItem(
                    raw_name=arch.raw_name,
                    brand=arch.brand,
                    category_slug=arch.category_slug,
                    package_text=arch.package_text_new,
                    regular_promo_price_czk=None if arch.loyalty_only else curr_reg,
                    loyalty_price_czk=(
                        (curr_loy or curr_reg) if arch.loyalty_only else curr_loy
                    ),
                    is_per_100g=arch.is_per_100g,
                    min_quantity=arch.min_quantity,
                    confidence=0.98,
                    ean=arch.ean,
                )
                norm_curr = normalize_raw_flyer_item(
                    raw_curr,
                    valid_from=current_from,
                    valid_to=current_to,
                )
                prod, _ = resolve_or_create_product(
                    db, norm_curr, chain_id=zone_def.chain_id
                )
                db.upsert_price_event(
                    PriceEvent(
                        product_id=prod.id,
                        price_zone_id=zone_id,
                        flyer_id=zone_flyer_ids.get(zone_id),
                        price_czk=norm_curr.price_czk,
                        loyalty_price_czk=norm_curr.loyalty_price_czk,
                        unit_price_czk=norm_curr.unit_price_czk,
                        loyalty_unit_price_czk=norm_curr.loyalty_unit_price_czk,
                        package_size=norm_curr.package_size,
                        package_unit=norm_curr.package_unit,
                        is_per_100g=norm_curr.is_per_100g,
                        min_quantity=norm_curr.min_quantity,
                        loyalty_only=norm_curr.loyalty_only,
                        price_type="flyer_promo",
                        valid_from=norm_curr.valid_from,
                        valid_to=norm_curr.valid_to,
                        last_verified_at=now_ts,
                    )
                )
                events_written += 1

        # Zajistíme, že i zóny, které neměly v `active_zones` tolik položek, mají min. 6 nabídek
        # (pro bezproblémový průchod Circuit Breakerem ve Fázi 4).
        all_zone_ids = [z.id for z in PRICE_ZONES]
        filler_archetypes = _ARCHETYPES[:7]
        for z_id in all_zone_ids:
            active_rows = db.connection.execute(
                """
                SELECT COUNT(*) FROM price_events
                WHERE price_zone_id = ? AND valid_from <= ? AND valid_to >= ?
                """,
                (z_id, today.isoformat(), today.isoformat()),
            ).fetchone()[0]
            if int(active_rows) < 6:
                z_def = zones_by_id[z_id]
                off = _ZONE_PRICE_OFFSET.get(z_id, 0.0)
                for arch in filler_archetypes:
                    c_reg = round(max(4.90, arch.current_promo_czk + off), 2)
                    c_loy = (
                        round(max(3.90, c_reg - 2.0), 2)
                        if arch.current_loyalty_czk is not None
                        else None
                    )
                    raw_f = RawFlyerItem(
                        raw_name=arch.raw_name,
                        brand=arch.brand,
                        category_slug=arch.category_slug,
                        package_text=arch.package_text_new,
                        regular_promo_price_czk=c_reg,
                        loyalty_price_czk=c_loy,
                        is_per_100g=arch.is_per_100g,
                        min_quantity=arch.min_quantity,
                        confidence=0.97,
                        ean=arch.ean,
                    )
                    norm_f = normalize_raw_flyer_item(
                        raw_f, valid_from=current_from, valid_to=current_to
                    )
                    p_rec, _ = resolve_or_create_product(
                        db, norm_f, chain_id=z_def.chain_id
                    )
                    db.upsert_price_event(
                        PriceEvent(
                            product_id=p_rec.id,
                            price_zone_id=z_id,
                            flyer_id=zone_flyer_ids.get(z_id),
                            price_czk=norm_f.price_czk,
                            loyalty_price_czk=norm_f.loyalty_price_czk,
                            unit_price_czk=norm_f.unit_price_czk,
                            loyalty_unit_price_czk=norm_f.loyalty_unit_price_czk,
                            package_size=norm_f.package_size,
                            package_unit=norm_f.package_unit,
                            is_per_100g=norm_f.is_per_100g,
                            min_quantity=norm_f.min_quantity,
                            loyalty_only=False,
                            price_type="flyer_promo",
                            valid_from=norm_f.valid_from,
                            valid_to=norm_f.valid_to,
                            last_verified_at=now_ts,
                        )
                    )
                    events_written += 1

        return {
            "flyers_recorded": flyers_recorded,
            "products_count": len(db.list_all_products()),
            "price_events_written": events_written,
            "receipts_written": receipts_written,
        }
