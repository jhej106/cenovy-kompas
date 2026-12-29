"""Registr 5 českých potravinových řetězců, jejich cenových zón a konkrétních poboček.

PROČ POUŽÍVÁME CENOVÉ ZÓNY (PRICE ZONES) MÍSTO KOPIE CEN PRO KAŽDOU POBOČKU:
V České republice vydává většina řetězců jeden společný leták pro celý formát
prodejen (např. všechny supermarkety Albert nebo všechny prodejny Lidl v ČR),
případně pro několik velkých regionů (Kaufland). Kdybychom stejných 300 cen
ukládali zvlášť pro 1 500 poboček, databáze i stahované JSON soubory v mobilu
uživatele by byly 150× větší a AI by zbytečně četla stejný leták dokola.
Mapování Pobočka -> Cenová zóna udrží provoz na GitHub Pages bleskový a za 0 Kč.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Literal

FormatType = Literal["hypermarket", "supermarket", "discount", "express"]
ChainId = Literal["albert", "lidl", "kaufland", "penny", "billa", "globus"]


@dataclass(frozen=True, slots=True)
class ChainDefinition:
    """Základní definice obchodního řetězce.

    PROČ NEPOUŽÍVÁME LOGA A FIREMNÍ BARVY Z OCHRANNÝCH ZNÁMEK:
    Z právních důvodů (nominativní užití názvu bez grafických ochranných známek)
    identifikujeme řetězec pouze běžným textovým názvem, dvouznakovou zkratkou
    a barvou z naší vlastní palety design systému.
    """

    id: ChainId
    name: str
    short_code: str
    accent_color: str
    loyalty_program_name: str


@dataclass(frozen=True, slots=True)
class PriceZoneDefinition:
    """Cenová zóna sdružující pobočky se shodným akčním letákem."""

    id: str
    chain_id: ChainId
    zone_name: str
    format_type: FormatType


@dataclass(frozen=True, slots=True)
class BranchDefinition:
    """Konkrétní kamenná prodejna přiřazená do jedné cenové zóny."""

    id: str
    chain_id: ChainId
    price_zone_id: str
    name: str
    street: str
    city: str
    postal_code: str
    lat: float | None = None
    lon: float | None = None


# ------------------------------------------------------------------------------
# 1. ŠEST VÝZNAMNÝCH ČESKÝCH POTRAVINOVÝCH ŘETĚZCŮ
# ------------------------------------------------------------------------------
CHAINS: tuple[ChainDefinition, ...] = (
    ChainDefinition(
        id="albert",
        name="Albert",
        short_code="AL",
        accent_color="#0284c7",
        loyalty_program_name="Můj Albert",
    ),
    ChainDefinition(
        id="lidl",
        name="Lidl",
        short_code="LI",
        accent_color="#1e3a8a",
        loyalty_program_name="Lidl Plus",
    ),
    ChainDefinition(
        id="kaufland",
        name="Kaufland",
        short_code="KA",
        accent_color="#b91c1c",
        loyalty_program_name="Kaufland Card",
    ),
    ChainDefinition(
        id="penny",
        name="Penny",
        short_code="PE",
        accent_color="#e03e2d",
        loyalty_program_name="PENNY karta",
    ),
    ChainDefinition(
        id="billa",
        name="Billa",
        short_code="BI",
        accent_color="#facc15",
        loyalty_program_name="BILLA Klub",
    ),
    ChainDefinition(
        id="globus",
        name="Globus",
        short_code="GL",
        accent_color="#ea580c",
        loyalty_program_name="Můj Globus",
    ),
)

# ------------------------------------------------------------------------------
# 2. CENOVÉ ZÓNY (11 ZÓN POKRÝVAJÍCÍCH FORMÁTY A REGIONY V ČR)
# ------------------------------------------------------------------------------
PRICE_ZONES: tuple[PriceZoneDefinition, ...] = (
    # Albert odděluje větší nabídku Hypermarketů a menší formát Supermarketů
    PriceZoneDefinition(
        id="albert_hypermarket",
        chain_id="albert",
        zone_name="Albert Hypermarket (celá ČR)",
        format_type="hypermarket",
    ),
    PriceZoneDefinition(
        id="albert_supermarket",
        chain_id="albert",
        zone_name="Albert Supermarket (celá ČR)",
        format_type="supermarket",
    ),
    # Lidl má jednotnou celostátní cenovou politiku (s pondělní a čtvrteční vlnou)
    PriceZoneDefinition(
        id="lidl_national",
        chain_id="lidl",
        zone_name="Lidl ČR (celostátní zóna)",
        format_type="discount",
    ),
    # Kaufland vydává regionální mutace letáků (deduplikované v adaptéru přes SHA-256)
    PriceZoneDefinition(
        id="kaufland_praha",
        chain_id="kaufland",
        zone_name="Kaufland – Praha",
        format_type="hypermarket",
    ),
    PriceZoneDefinition(
        id="kaufland_stredni_cechy",
        chain_id="kaufland",
        zone_name="Kaufland – Střední a Severní Čechy",
        format_type="hypermarket",
    ),
    PriceZoneDefinition(
        id="kaufland_morava",
        chain_id="kaufland",
        zone_name="Kaufland – Morava a Slezsko",
        format_type="hypermarket",
    ),
    PriceZoneDefinition(
        id="kaufland_zapad",
        chain_id="kaufland",
        zone_name="Kaufland – Západní a Jižní Čechy",
        format_type="hypermarket",
    ),
    # Penny má celostátní letákovou zónu
    PriceZoneDefinition(
        id="penny_national",
        chain_id="penny",
        zone_name="Penny Market ČR (celostátní zóna)",
        format_type="discount",
    ),
    # Billa rozlišuje standardní supermarkety a menší dopravní/městské prodejny
    PriceZoneDefinition(
        id="billa_standard",
        chain_id="billa",
        zone_name="Billa Standardní prodejny",
        format_type="supermarket",
    ),
    PriceZoneDefinition(
        id="billa_express_city",
        chain_id="billa",
        zone_name="Billa Express & Městský formát",
        format_type="express",
    ),
    # Globus sdružuje všech 16 českých hypermarketů do jedné úsporné zóny hlavního letáku
    PriceZoneDefinition(
        id="globus_hypermarket",
        chain_id="globus",
        zone_name="Globus Hypermarket (celá ČR)",
        format_type="hypermarket",
    ),
)

# ------------------------------------------------------------------------------
# 3. STARTOVNÍ SEZNAM 37 ČESKÝCH POBOČEK (Praha, Brno, Ostrava, Plzeň, Olomouc,
#    Liberec, České Budějovice) + možnost jedním řádkem rozšířit v JSONu
# ------------------------------------------------------------------------------
DEFAULT_BRANCHES: tuple[BranchDefinition, ...] = (
    # --- ALBERT (8 poboček: Hypermarket i Supermarket) ---
    BranchDefinition(
        id="al_pha_chodov",
        chain_id="albert",
        price_zone_id="albert_hypermarket",
        name="Albert Hypermarket Praha Chodov",
        street="Roztylská 2321/19",
        city="Praha",
        postal_code="148 00",
        lat=50.0321,
        lon=14.4910,
    ),
    BranchDefinition(
        id="al_pha_flora",
        chain_id="albert",
        price_zone_id="albert_supermarket",
        name="Albert Supermarket Praha Flora",
        street="Vinohradská 2828/151",
        city="Praha",
        postal_code="130 00",
        lat=50.0779,
        lon=14.4614,
    ),
    BranchDefinition(
        id="al_brn_videnska",
        chain_id="albert",
        price_zone_id="albert_hypermarket",
        name="Albert Hypermarket Brno Vídeňská",
        street="Vídeňská 100/119",
        city="Brno",
        postal_code="619 00",
        lat=49.1552,
        lon=16.5973,
    ),
    BranchDefinition(
        id="al_ova_karolina",
        chain_id="albert",
        price_zone_id="albert_hypermarket",
        name="Albert Hypermarket Ostrava Nová Karolina",
        street="Jantarová 3344/4",
        city="Ostrava",
        postal_code="702 00",
        lat=49.8306,
        lon=18.2847,
    ),
    BranchDefinition(
        id="al_plz_americka",
        chain_id="albert",
        price_zone_id="albert_supermarket",
        name="Albert Supermarket Plzeň Americká",
        street="Americká 2407/47",
        city="Plzeň",
        postal_code="301 00",
        lat=49.7426,
        lon=13.3812,
    ),
    BranchDefinition(
        id="al_olo_velkomoravska",
        chain_id="albert",
        price_zone_id="albert_hypermarket",
        name="Albert Hypermarket Olomouc Velkomoravská",
        street="Velkomoravská 479/19",
        city="Olomouc",
        postal_code="779 00",
        lat=49.5861,
        lon=17.2462,
    ),
    BranchDefinition(
        id="al_lib_ceske_mladeze",
        chain_id="albert",
        price_zone_id="albert_hypermarket",
        name="Albert Hypermarket Liberec Nisa",
        street="České mládeže 456",
        city="Liberec",
        postal_code="460 06",
        lat=50.7427,
        lon=15.0493,
    ),
    BranchDefinition(
        id="al_cb_prazska",
        chain_id="albert",
        price_zone_id="albert_hypermarket",
        name="Albert Hypermarket České Budějovice IGY",
        street="Pražská tř. 1247/24",
        city="České Budějovice",
        postal_code="370 04",
        lat=48.9830,
        lon=14.4776,
    ),
    # --- LIDL (7 poboček: celostátní zóna) ---
    BranchDefinition(
        id="li_pha_tupolevova",
        chain_id="lidl",
        price_zone_id="lidl_national",
        name="Lidl Praha Letňany",
        street="Tupolevova 773",
        city="Praha",
        postal_code="199 00",
        lat=50.1363,
        lon=14.5048,
    ),
    BranchDefinition(
        id="li_brn_trnita",
        chain_id="lidl",
        price_zone_id="lidl_national",
        name="Lidl Brno Trnitá",
        street="Trnitá 491/5",
        city="Brno",
        postal_code="602 00",
        lat=49.1886,
        lon=16.6152,
    ),
    BranchDefinition(
        id="li_ova_poruba",
        chain_id="lidl",
        price_zone_id="lidl_national",
        name="Lidl Ostrava Poruba",
        street="17. listopadu 6233/2a",
        city="Ostrava",
        postal_code="708 00",
        lat=49.8321,
        lon=18.1645,
    ),
    BranchDefinition(
        id="li_plz_folmavska",
        chain_id="lidl",
        price_zone_id="lidl_national",
        name="Lidl Plzeň Borská pole",
        street="Folmavská 2837/9",
        city="Plzeň",
        postal_code="301 00",
        lat=49.7289,
        lon=13.3381,
    ),
    BranchDefinition(
        id="li_olo_lazecka",
        chain_id="lidl",
        price_zone_id="lidl_national",
        name="Lidl Olomouc Lazecká",
        street="Lazecká 568/70a",
        city="Olomouc",
        postal_code="779 00",
        lat=49.6054,
        lon=17.2439,
    ),
    BranchDefinition(
        id="li_lib_rochlicka",
        chain_id="lidl",
        price_zone_id="lidl_national",
        name="Lidl Liberec Rochlice",
        street="Rochlická 1291",
        city="Liberec",
        postal_code="460 06",
        lat=50.7521,
        lon=15.0642,
    ),
    BranchDefinition(
        id="li_cb_nemcove",
        chain_id="lidl",
        price_zone_id="lidl_national",
        name="Lidl České Budějovice B. Němcové",
        street="B. Němcové 2135/60",
        city="České Budějovice",
        postal_code="370 01",
        lat=48.9589,
        lon=14.4697,
    ),
    # --- KAUFLAND (7 poboček: všechny 4 regionální zóny) ---
    BranchDefinition(
        id="ka_pha_michle",
        chain_id="kaufland",
        price_zone_id="kaufland_praha",
        name="Kaufland Praha Michle",
        street="U Plynárny 1432/64",
        city="Praha",
        postal_code="140 00",
        lat=50.0568,
        lon=14.4632,
    ),
    BranchDefinition(
        id="ka_lib_ruzodol",
        chain_id="kaufland",
        price_zone_id="kaufland_stredni_cechy",
        name="Kaufland Liberec Růžodol",
        street="České mládeže 1096",
        city="Liberec",
        postal_code="460 06",
        lat=50.7745,
        lon=15.0258,
    ),
    BranchDefinition(
        id="ka_brn_slatina",
        chain_id="kaufland",
        price_zone_id="kaufland_morava",
        name="Kaufland Brno Slatina",
        street="Řípská 1363/26",
        city="Brno",
        postal_code="627 00",
        lat=49.1795,
        lon=16.6801,
    ),
    BranchDefinition(
        id="ka_ova_zabreh",
        chain_id="kaufland",
        price_zone_id="kaufland_morava",
        name="Kaufland Ostrava Zábřeh",
        street="Výškovická 3086/42",
        city="Ostrava",
        postal_code="700 30",
        lat=49.7972,
        lon=18.2356,
    ),
    BranchDefinition(
        id="ka_olo_stursova",
        chain_id="kaufland",
        price_zone_id="kaufland_morava",
        name="Kaufland Olomouc Štursova",
        street="Štursova 1022/5",
        city="Olomouc",
        postal_code="779 00",
        lat=49.6078,
        lon=17.2561,
    ),
    BranchDefinition(
        id="ka_plz_lochotin",
        chain_id="kaufland",
        price_zone_id="kaufland_zapad",
        name="Kaufland Plzeň Lochotín",
        street="Studentská 2573/21",
        city="Plzeň",
        postal_code="323 00",
        lat=49.7694,
        lon=13.3688,
    ),
    BranchDefinition(
        id="ka_cb_na_sadkach",
        chain_id="kaufland",
        price_zone_id="kaufland_zapad",
        name="Kaufland České Budějovice Na Sádkách",
        street="Na Sádkách 1444",
        city="České Budějovice",
        postal_code="370 05",
        lat=48.9791,
        lon=14.4539,
    ),
    # --- PENNY (7 poboček: celostátní zóna) ---
    BranchDefinition(
        id="pe_pha_stodulky",
        chain_id="penny",
        price_zone_id="penny_national",
        name="Penny Praha Stodůlky",
        street="Jeremiášova 2599/1a",
        city="Praha",
        postal_code="155 00",
        lat=50.0472,
        lon=14.3161,
    ),
    BranchDefinition(
        id="pe_brn_cimburkova",
        chain_id="penny",
        price_zone_id="penny_national",
        name="Penny Brno Královo Pole",
        street="Cimburkova 593/4",
        city="Brno",
        postal_code="612 00",
        lat=49.2185,
        lon=16.5979,
    ),
    BranchDefinition(
        id="pe_ova_hrabuvka",
        chain_id="penny",
        price_zone_id="penny_national",
        name="Penny Ostrava Hrabůvka",
        street="Dr. Martínka 1590/6",
        city="Ostrava",
        postal_code="700 30",
        lat=49.7849,
        lon=18.2584,
    ),
    BranchDefinition(
        id="pe_plz_gerska",
        chain_id="penny",
        price_zone_id="penny_national",
        name="Penny Plzeň Bolevec",
        street="Gerská 2031/23",
        city="Plzeň",
        postal_code="323 00",
        lat=49.7782,
        lon=13.3601,
    ),
    BranchDefinition(
        id="pe_olo_tovarni",
        chain_id="penny",
        price_zone_id="penny_national",
        name="Penny Olomouc Hodolany",
        street="Tovární 1200/42b",
        city="Olomouc",
        postal_code="779 00",
        lat=49.5891,
        lon=17.2740,
    ),
    BranchDefinition(
        id="pe_lib_zitavska",
        chain_id="penny",
        price_zone_id="penny_national",
        name="Penny Liberec Žitavská",
        street="Žitavská 253",
        city="Liberec",
        postal_code="460 01",
        lat=50.7712,
        lon=15.0398,
    ),
    BranchDefinition(
        id="pe_cb_horakove",
        chain_id="penny",
        price_zone_id="penny_national",
        name="Penny České Budějovice Máj",
        street="Milady Horákové 1495",
        city="České Budějovice",
        postal_code="370 05",
        lat=48.9838,
        lon=14.4357,
    ),
    # --- BILLA (8 poboček: Standard i Express/City formát) ---
    BranchDefinition(
        id="bi_pha_prosek",
        chain_id="billa",
        price_zone_id="billa_standard",
        name="Billa Praha Prosek",
        street="Vysočanská 382/20",
        city="Praha",
        postal_code="190 00",
        lat=50.1189,
        lon=14.4967,
    ),
    BranchDefinition(
        id="bi_pha_hlavni_nadrazi",
        chain_id="billa",
        price_zone_id="billa_express_city",
        name="Billa Express Praha Hlavní nádraží",
        street="Wilsonova 300/8",
        city="Praha",
        postal_code="120 00",
        lat=50.0831,
        lon=14.4353,
    ),
    BranchDefinition(
        id="bi_brn_nadrazni",
        chain_id="billa",
        price_zone_id="billa_express_city",
        name="Billa Express Brno Hlavní nádraží",
        street="Nádražní 418/1",
        city="Brno",
        postal_code="602 00",
        lat=49.1908,
        lon=16.6128,
    ),
    BranchDefinition(
        id="bi_ova_bohuminska",
        chain_id="billa",
        price_zone_id="billa_standard",
        name="Billa Ostrava Slezská",
        street="Bohumínská 1876/2",
        city="Ostrava",
        postal_code="710 00",
        lat=49.8412,
        lon=18.2994,
    ),
    BranchDefinition(
        id="bi_plz_francouzska",
        chain_id="billa",
        price_zone_id="billa_standard",
        name="Billa Plzeň Slovany",
        street="Francouzská tř. 2080/6",
        city="Plzeň",
        postal_code="326 00",
        lat=49.7295,
        lon=13.4038,
    ),
    BranchDefinition(
        id="bi_olo_8_kvetna",
        chain_id="billa",
        price_zone_id="billa_standard",
        name="Billa Olomouc Centrum",
        street="8. května 465/24",
        city="Olomouc",
        postal_code="779 00",
        lat=49.5955,
        lon=17.2512,
    ),
    BranchDefinition(
        id="bi_lib_palachova",
        chain_id="billa",
        price_zone_id="billa_standard",
        name="Billa Liberec Plaza",
        street="Palachova 1404/2",
        city="Liberec",
        postal_code="460 01",
        lat=50.7697,
        lon=15.0569,
    ),
    BranchDefinition(
        id="bi_cb_lannova",
        chain_id="billa",
        price_zone_id="billa_standard",
        name="Billa České Budějovice Lannova",
        street="Lannova tř. 205/16",
        city="České Budějovice",
        postal_code="370 01",
        lat=48.9746,
        lon=14.4819,
    ),
    # --- GLOBUS (16 českých hypermarketů) ---
    BranchDefinition(
        id="gl_pha_cakovice",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Praha-Čakovice",
        street="Kostelecká 823/77",
        city="Praha",
        postal_code="196 00",
        lat=50.1511,
        lon=14.5133,
    ),
    BranchDefinition(
        id="gl_pha_cerny_most",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Praha-Černý Most",
        street="Chlumecká 765/6",
        city="Praha",
        postal_code="198 19",
        lat=50.1072,
        lon=14.5819,
    ),
    BranchDefinition(
        id="gl_pha_sterboholy",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Praha-Štěrboholy",
        street="Nákupní 389/3",
        city="Praha",
        postal_code="102 00",
        lat=50.0725,
        lon=14.5419,
    ),
    BranchDefinition(
        id="gl_pha_zlicin",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Praha-Zličín",
        street="Sárská 5/133",
        city="Praha",
        postal_code="155 00",
        lat=50.0561,
        lon=14.2939,
    ),
    BranchDefinition(
        id="gl_brn_ivanovice",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Brno-Ivanovice",
        street="Hradecká 408/40",
        city="Brno",
        postal_code="621 00",
        lat=49.2614,
        lon=16.5808,
    ),
    BranchDefinition(
        id="gl_ova_plesna",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Ostrava",
        street="Opavská 326/90",
        city="Ostrava",
        postal_code="725 27",
        lat=49.8551,
        lon=18.1494,
    ),
    BranchDefinition(
        id="gl_plz_chotikov",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Plzeň-Chotíkov",
        street="Chotíkov 385",
        city="Plzeň",
        postal_code="330 17",
        lat=49.7931,
        lon=13.3292,
    ),
    BranchDefinition(
        id="gl_olo_prazska",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Olomouc",
        street="Pražská 248/39",
        city="Olomouc",
        postal_code="779 00",
        lat=49.5912,
        lon=17.2055,
    ),
    BranchDefinition(
        id="gl_lib_stara_kamenicka",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Liberec",
        street="Sousedská 600",
        city="Liberec",
        postal_code="460 11",
        lat=50.7797,
        lon=15.0258,
    ),
    BranchDefinition(
        id="gl_cb_ceske_vrbne",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus České Budějovice",
        street="České Vrbné 2327",
        city="České Budějovice",
        postal_code="370 11",
        lat=49.0022,
        lon=14.4425,
    ),
    BranchDefinition(
        id="gl_par_podebradska",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Pardubice",
        street="Poděbradská 293",
        city="Pardubice",
        postal_code="530 09",
        lat=50.0522,
        lon=15.7647,
    ),
    BranchDefinition(
        id="gl_hav_prostredni_sucha",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Havířov",
        street="U Skleníků 1490/24",
        city="Havířov",
        postal_code="735 64",
        lat=49.7942,
        lon=18.4272,
    ),
    BranchDefinition(
        id="gl_opa_tesinska",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Opava",
        street="Těšínská 2914/83",
        city="Opava",
        postal_code="746 01",
        lat=49.9347,
        lon=17.9394,
    ),
    BranchDefinition(
        id="gl_cho_cernovicka",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Chomutov",
        street="Černovická 5435",
        city="Chomutov",
        postal_code="430 03",
        lat=50.4533,
        lon=13.3869,
    ),
    BranchDefinition(
        id="gl_kv_jenisov",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Karlovy Vary-Jenišov",
        street="Obchodní 30",
        city="Karlovy Vary",
        postal_code="362 11",
        lat=50.2289,
        lon=12.8114,
    ),
    BranchDefinition(
        id="gl_ul_trmice",
        chain_id="globus",
        price_zone_id="globus_hypermarket",
        name="Globus Ústí nad Labem-Trmice",
        street="Tyršova 869",
        city="Ústí nad Labem",
        postal_code="400 04",
        lat=50.6406,
        lon=13.9942,
    ),
)

_DEFAULT_EXTRA_BRANCHES_PATH = (
    Path(__file__).resolve().parents[4] / "data" / "extra_branches.json"
)


def get_chains_map() -> dict[str, ChainDefinition]:
    """Vrátí slovník všech 6 řetězců indexovaný podle jejich ID."""
    return {chain.id: chain for chain in CHAINS}


def get_price_zones_map() -> dict[str, PriceZoneDefinition]:
    """Vrátí slovník všech cenových zón indexovaný podle ID zóny."""
    return {zone.id: zone for zone in PRICE_ZONES}


def load_all_branches(
    extra_branches_path: Path | None = None,
) -> list[BranchDefinition]:
    """Načte výchozí pobočky a bezpečně připojí vlastní pobočky z JSON souboru.

    PROČ PODPORUJEME EXTERNÍ JSON SOUBOR:
    Začátečník nebo přispěvatel komunity si může přidat svou místní prodejnu
    přidáním jediného řádku do `data/extra_branches.json`, aniž by musel měnit
    zdrojový kód v Pythonu. Funkce přitom ihned zkontroluje, zda zadaný řetězec
    a cenová zóna skutečně existují.
    """
    chains_map = get_chains_map()
    zones_map = get_price_zones_map()

    branches_by_id: dict[str, BranchDefinition] = {
        branch.id: branch for branch in DEFAULT_BRANCHES
    }

    target_path = (
        extra_branches_path
        if extra_branches_path is not None
        else _DEFAULT_EXTRA_BRANCHES_PATH
    )

    if target_path.exists():
        raw_text = target_path.read_text(encoding="utf-8").strip()
        if raw_text:
            parsed_items = json.loads(raw_text)
            if not isinstance(parsed_items, list):
                raise ValueError(
                    f"Soubor {target_path} musí obsahovat JSON pole ([...]) poboček."
                )
            for entry in parsed_items:
                branch = BranchDefinition(
                    id=str(entry["id"]).strip(),
                    chain_id=entry["chain_id"],
                    price_zone_id=str(entry["price_zone_id"]).strip(),
                    name=str(entry["name"]).strip(),
                    street=str(entry["street"]).strip(),
                    city=str(entry["city"]).strip(),
                    postal_code=str(entry["postal_code"]).strip(),
                    lat=float(entry["lat"]) if entry.get("lat") is not None else None,
                    lon=float(entry["lon"]) if entry.get("lon") is not None else None,
                )
                validate_branch(branch, chains_map=chains_map, zones_map=zones_map)
                branches_by_id[branch.id] = branch

    return list(branches_by_id.values())


def validate_branch(
    branch: BranchDefinition,
    *,
    chains_map: dict[str, ChainDefinition] | None = None,
    zones_map: dict[str, PriceZoneDefinition] | None = None,
) -> None:
    """Ověří, že pobočka odkazuje na platný řetězec a odpovídající cenovou zónu."""
    known_chains = chains_map if chains_map is not None else get_chains_map()
    known_zones = zones_map if zones_map is not None else get_price_zones_map()

    if not branch.id:
        raise ValueError("Pobočka musí mít neprázdné 'id'.")
    if branch.chain_id not in known_chains:
        raise ValueError(
            f"Pobočka '{branch.id}' odkazuje na neznámý řetězec '{branch.chain_id}'."
        )
    if branch.price_zone_id not in known_zones:
        raise ValueError(
            f"Pobočka '{branch.id}' odkazuje na neznámou cenovou zónu '{branch.price_zone_id}'."
        )
    zone = known_zones[branch.price_zone_id]
    if zone.chain_id != branch.chain_id:
        raise ValueError(
            f"Pobočka '{branch.id}' patří pod řetězec '{branch.chain_id}', "
            f"ale zóna '{zone.id}' patří pod '{zone.chain_id}'."
        )


def export_registry_snapshot(extra_branches_path: Path | None = None) -> dict[str, list[dict]]:
    """Převede celý registr do čistého slovníku připraveného pro JSON export."""
    branches = load_all_branches(extra_branches_path=extra_branches_path)
    return {
        "chains": [asdict(chain) for chain in CHAINS],
        "price_zones": [asdict(zone) for zone in PRICE_ZONES],
        "branches": [asdict(branch) for branch in branches],
    }
