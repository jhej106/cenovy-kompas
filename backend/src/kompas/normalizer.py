"""Český normalizátor gramáží, jednotkových cen a párování produktů (Matcher v3).

PROČ JE TENTO MODUL SRDCEM DATOVÉ KVALITY:
Každý ze 6 českých řetězců zapisuje totéž zboží jinak:
- Albert: "Madeta Jihočeské máslo 250g SUPER CENA"
- Billa:  "Jihočeské máslo 250 g"
- Kaufland u nápojů: "6 x 1,5 l" (někdy s cenou za celý balík, jindy za 1 lahev)
- Kaufland u toaletního papíru: "16x18 m" (16 rolí po 18 metrech)
- Pultové uzeniny a sýry: malá poznámka "cena za 100 g"

Matcher v3 zavádí tvrdou izolaci značek i privátních řetězcových řad, hlídá vzájemně
se vylučující české varianty (druhy masa, klobás, příchutě, káva, stupně piva, sudy)
a používá kontrolu symetrického rozdílu tokenů místo slepého poměru znaků, takže
nesloučí "Ostravská" s "Moravská", "plec" s "pečeně" ani "Birgo" s "Cool".
"""

from __future__ import annotations

import hashlib
import re
import unicodedata
from difflib import SequenceMatcher
from functools import lru_cache

from kompas.config import FUZZY_MATCH_THRESHOLD
from kompas.db import KompasDB, utc_now_iso
from kompas.models import (
    BaseUnit,
    MatchMethod,
    NormalizedOffer,
    NormalizedPackage,
    PackageUnit,
    PriceType,
    ProductRecord,
    RawFlyerItem,
)

# Reklamní výrazy z letáků, které nepatří do kanonického názvu výrobku
_PROMO_NOISE_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(pattern, flags=re.IGNORECASE)
    for pattern in (
        r"\bsuper\s+cena\b",
        r"\bhit\s+t[ýy]dne\b",
        r"\bv[ýy]hodn[ée]\s+balen[íi]\b",
        r"\bmega\s+balen[íi]\b",
        r"\bskv[ěe]l[áa]\s+cena\b",
        r"\bcenov[ýy]\s+trh[áa]k\b",
        r"\btop\s+cena\b",
        r"\bn[áa][šs]\s+tip\b",
        r"\bakčn[íi]\s+cena\b",
        r"\bakce\b",
        r"\bnovinka\b",
        r"\bxxl\b",
    )
)

# Časté české a středoevropské značky pro rozpoznání značky přímo z textu názvu
# i sjednocení variant zápisu ("Coca Cola" -> "Coca-Cola", "V. Kozel" -> "Velkopopovický Kozel").
_KNOWN_BRANDS: dict[str, str] = {
    # Mlékárenské a chlazené výrobky
    "madeta": "Madeta",
    "olma": "Olma",
    "florian": "Olma",
    "tatra": "Tatra",
    "kunin": "Mlékárna Kunín",
    "mlekarna kunin": "Mlékárna Kunín",
    "meggle": "Meggle",
    "president": "Président",
    "kiri": "Kiri",
    "lučina": "Lučina",
    "lucina": "Lučina",
    "danone": "Danone",
    "activia": "Activia",
    "müller": "Müller",
    "muller": "Müller",
    "zott": "Zott",
    "pribináček": "Pribináček",
    "pribinacek": "Pribináček",
    "rama": "Rama",
    "flora": "Flora",
    "perla": "Perla",
    "hera": "Hera",
    "alpro": "Alpro",
    "choceňská mlékárna": "Choceňská mlékárna",
    "chocenska mlekarna": "Choceňská mlékárna",
    "hollandia": "Hollandia",
    "milko": "Milko",
    "milsy": "Milsy",
    "smetanito": "Smetanito",
    "apetito": "Apetito",
    "sedlčanský": "Sedlčanský",
    "sedlcansky": "Sedlčanský",
    "král sýrů": "Král Sýrů",
    "kral syru": "Král Sýrů",
    "bohemilk": "Bohemilk",
    "laktos": "Laktos",
    "bánovecké": "Bánovecké",
    "banovecke": "Bánovecké",
    # Maso, uzeniny a lahůdky
    "kostelecké uzeniny": "Kostelecké uzeniny",
    "kostelecke uzeniny": "Kostelecké uzeniny",
    "vodňanské kuře": "Vodňanské kuře",
    "vodnanske kure": "Vodňanské kuře",
    "krahulík": "Krahulík",
    "krahulik": "Krahulík",
    "lunter": "Lunter",
    "le&co": "LE&CO",
    "bivoj": "Bivoj",
    "maso uzeniny písek": "Maso Uzeniny Písek",
    "maso uzeniny pisek": "Maso Uzeniny Písek",
    "múúú písek": "Múúú Písek",
    "muuu pisek": "Múúú Písek",
    "handl tyrol": "Handl Tyrol",
    "tarczyński": "Tarczyński",
    "tarczynski": "Tarczyński",
    "varmuža": "Varmuža",
    "varmuza": "Varmuža",
    "delika": "Delika",
    # Nápoje, vody, limonády, energie
    "mattoni": "Mattoni",
    "magnesia": "Magnesia",
    "poděbradka": "Poděbradka",
    "podebradka": "Poděbradka",
    "rajec": "Rajec",
    "korunní": "Korunní",
    "korunni": "Korunní",
    "dobrá voda": "Dobrá voda",
    "dobra voda": "Dobrá voda",
    "aquila": "Aquila",
    "kofola": "Kofola",
    "vinea": "Vinea",
    "coca-cola": "Coca-Cola",
    "coca cola": "Coca-Cola",
    "pepsi": "Pepsi",
    "mirinda": "Mirinda",
    "7up": "7Up",
    "mountain dew": "Mountain Dew",
    "fanta": "Fanta",
    "sprite": "Sprite",
    "schweppes": "Schweppes",
    "kinley": "Kinley",
    "lipton": "Lipton",
    "pfanner": "Pfanner",
    "granini": "Granini",
    "relax": "Relax",
    "robby bubble": "Robby Bubble",
    "red bull": "Red Bull",
    "monster": "Monster",
    "tiger": "Tiger",
    "semtex": "Semtex",
    "capri-sun": "Capri-Sun",
    "capri sun": "Capri-Sun",
    # Piva, cidery, vína a lihoviny
    "pilsner urquell": "Pilsner Urquell",
    "radegast": "Radegast",
    "gambrinus": "Gambrinus",
    "velkopopovický kozel": "Velkopopovický Kozel",
    "velkopopovicky kozel": "Velkopopovický Kozel",
    "v. kozel": "Velkopopovický Kozel",
    "v kozel": "Velkopopovický Kozel",
    "kozel": "Velkopopovický Kozel",
    "birell": "Birell",
    "birgo": "Birgo",
    "staropramen": "Staropramen",
    "budweiser budvar": "Budweiser Budvar",
    "budvar": "Budweiser Budvar",
    "krušovice": "Krušovice",
    "krusovice": "Krušovice",
    "starobrno": "Starobrno",
    "bernard": "Bernard",
    "braník": "Braník",
    "branik": "Braník",
    "svijany": "Svijany",
    "svijanský pivovar": "Svijany",
    "svijansky pivovar": "Svijany",
    "zlatý bažant": "Zlatý Bažant",
    "zlaty bazant": "Zlatý Bažant",
    "heineken": "Heineken",
    "strongbow": "Strongbow",
    "proud": "Proud",
    "zubr": "Zubr",
    "primátor": "Primátor",
    "primator": "Primátor",
    "lobkowicz": "Lobkowicz",
    "březňák": "Březňák",
    "breznak": "Březňák",
    "klášter": "Klášter",
    "klaster": "Klášter",
    "rychtář": "Rychtář",
    "rychtar": "Rychtář",
    "litovel": "Litovel",
    "holba": "Holba",
    "platan": "Platan",
    "corona": "Corona",
    "guinness": "Guinness",
    "bohemia sekt": "Bohemia Sekt",
    "mucha sekt": "Mucha Sekt",
    "mucha": "Mucha",
    "canti": "Canti",
    "cavit": "Cavit",
    "martini": "Martini",
    "cinzano": "Cinzano",
    "aperol": "Aperol",
    "božkov": "Božkov",
    "bozkov": "Božkov",
    "republica": "Republica",
    "becherovka": "Becherovka",
    "jägermeister": "Jägermeister",
    "jagermeister": "Jägermeister",
    "stará žitná myslivecká": "Stará Myslivecká",
    "stara zitna myslivecka": "Stará Myslivecká",
    "stará myslivecká": "Stará Myslivecká",
    "stara myslivecka": "Stará Myslivecká",
    "tullamore d.e.w.": "Tullamore D.E.W.",
    "tullamore dew": "Tullamore D.E.W.",
    "tullamore d e w": "Tullamore D.E.W.",
    "grant's": "Grant's",
    "grants": "Grant's",
    "amundsen": "Amundsen",
    "st. nicolaus": "Nicolaus",
    "nicolaus": "Nicolaus",
    "finlandia": "Finlandia",
    "absolut": "Absolut",
    "metaxa": "Metaxa",
    "bacardí": "Bacardí",
    "bacardi": "Bacardí",
    "hendrick's": "Hendrick's",
    "hendricks": "Hendrick's",
    "tanqueray": "Tanqueray",
    "gordon's": "Gordon's",
    "gordons": "Gordon's",
    "bombay sapphire": "Bombay Sapphire",
    # Slané, pečivo, spíž, káva, čaj, sladkosti
    "bohemia": "Bohemia",
    "lay's": "Lay's",
    "lays": "Lay's",
    "pringles": "Pringles",
    "chio": "Chio",
    "doritos": "Doritos",
    "cheetos": "Cheetos",
    "vital snack": "Vital Snack",
    "k&k": "K&K",
    "ibk trade": "IBK Trade",
    "penam": "Penam",
    "odkolek": "Odkolek",
    "vitana": "Vitana",
    "hamé": "Hamé",
    "hame": "Hamé",
    "hamánek": "Hamánek",
    "hamanek": "Hamánek",
    "kubík": "Kubík",
    "kubik": "Kubík",
    "znojmia": "Znojmia",
    "otma": "Otma",
    "hellmann's": "Hellmann's",
    "hellmanns": "Hellmann's",
    "heinz": "Heinz",
    "maggi": "Maggi",
    "knorr": "Knorr",
    "kotányi": "Kotányi",
    "kotanyi": "Kotányi",
    "podravka": "Podravka",
    "spak": "Spak",
    "efko": "Efko",
    "arax": "Arax",
    "giana": "Giana",
    "lagris": "Lagris",
    "barilla": "Barilla",
    "panzani": "Panzani",
    "rio mare": "Rio Mare",
    "franz josef kaiser": "Franz Josef",
    "franz josef": "Franz Josef",
    "dr. oetker": "Dr. Oetker",
    "dr oetker": "Dr. Oetker",
    "bonduelle": "Bonduelle",
    "emco": "Emco",
    "bona vita": "Bona Vita",
    "bonavita": "Bona Vita",
    "nestlé": "Nestlé",
    "nestle": "Nestlé",
    # Mražené a zmrzliny
    "nowaco": "Nowaco",
    "frosta": "Frosta",
    "aviko": "Aviko",
    "farm frites": "Farm Frites",
    "italpizza": "Italpizza",
    "ben & jerry's": "Ben & Jerry's",
    "magnum": "Magnum",
    "cornetto": "Cornetto",
    "míša": "Míša",
    "misa": "Míša",
    "nogger": "Nogger",
    "calippo": "Calippo",
    "manhattan": "Manhattan",
    # Káva a čaj
    "jacobs": "Jacobs",
    "tchibo": "Tchibo",
    "jihlavanka": "Jihlavanka",
    "lavazza": "Lavazza",
    "nescafé": "Nescafé",
    "nescafe": "Nescafé",
    "davidoff": "Davidoff",
    "segafredo": "Segafredo",
    "l'or": "L'OR",
    "starbucks": "Starbucks",
    "tassimo": "Tassimo",
    "dolce gusto": "Dolce Gusto",
    "pickwick": "Pickwick",
    "jemča": "Jemča",
    "jemca": "Jemča",
    "ahmad tea": "Ahmad Tea",
    # Sladkosti a žvýkačky
    "milka": "Milka",
    "orion": "Orion",
    "opavia": "Opavia",
    "nutella": "Nutella",
    "ferrero": "Ferrero",
    "kinder": "Kinder",
    "lindt": "Lindt",
    "haribo": "Haribo",
    "jojo": "Jojo",
    "corny": "Corny",
    "manner": "Manner",
    "orbit": "Orbit",
    # Drogerie, papír a kosmetika
    "jar": "Jar",
    "ariel": "Ariel",
    "persil": "Persil",
    "savo": "Savo",
    "lenor": "Lenor",
    "silan": "Silan",
    "somat": "Somat",
    "finish": "Finish",
    "pampers": "Pampers",
    "always": "Always",
    "nivea": "Nivea",
    "dove": "Dove",
    "palmolive": "Palmolive",
    "colgate": "Colgate",
    "oral-b": "Oral-B",
    "oral b": "Oral-B",
    "curaprox": "Curaprox",
    "elmex": "Elmex",
    "listerine": "Listerine",
    "head & shoulders": "Head & Shoulders",
    "schauma": "Schauma",
    "old spice": "Old Spice",
    "borotalco": "Borotalco",
    "garnier": "Garnier",
    "bref": "Bref",
    "cif": "Cif",
    "ajax": "Ajax",
    "clin": "Clin",
    "fino": "Fino",
    "tento": "Tento",
    "tento family": "Tento",
    "velvet": "Velvet",
    "zewa": "Zewa",
    "harmony": "Harmony",
    "linteo": "Linteo",
    # Krmiva pro mazlíčky
    "whiskas": "Whiskas",
    "felix": "Felix",
    "pedigree": "Pedigree",
    "purina": "Purina",
    "prevital": "Prevital",
    "brit": "Brit",
    "shelma": "Shelma",
    "sheba": "Sheba",
    "friskies": "Friskies",
    "propesko": "Propesko",
    "cesar": "Cesar",
    "frolic": "Frolic",
    # Privátní značky řetězců – zabraňují sloučení privátní značky s jiným řetězcem/výrobcem
    "albert excellent": "Excellent",
    "excellent": "Excellent",
    "albertovo uzenářství": "Albertovo Uzenářství",
    "albertovo uzenarstvi": "Albertovo Uzenářství",
    "albert": "Albert",
    "nature's promise": "Nature's Promise",
    "natures promise": "Nature's Promise",
    "česká chuť": "Česká chuť",
    "ceska chut": "Česká chuť",
    "královské": "Královské",
    "kralovske": "Královské",
    "dobré maso": "Dobré maso",
    "dobre maso": "Dobré maso",
    "billa premium": "Billa Premium",
    "billa ready": "Billa Ready",
    "billa": "Billa",
    "clever": "Clever",
    "vocílka": "Vocílka",
    "vocilka": "Vocílka",
    "kaufland classic": "K-Classic",
    "k-classic": "K-Classic",
    "k-jarmark": "K-Jarmark",
    "jarmark": "Jarmark",
    "k-favourites": "K-Favourites",
    "k-bio": "K-Bio",
    "purland": "Purland",
    "pilos": "Pilos",
    "pikok pure": "Pikok Pure",
    "pikok": "Pikok",
    "deluxe": "Deluxe",
    "milbona": "Milbona",
    "chef select": "Chef Select",
    "freshona": "Freshona",
    "alesto": "Alesto",
    "sondey": "Sondey",
    "fin carré": "Fin Carré",
    "fin carre": "Fin Carré",
    "cien": "Cien",
    "bellarom": "Bellarom",
    "dulano selection": "Dulano Selection",
    "dulano": "Dulano",
    "karlův dvůr": "Karlův dvůr",
    "karluv dvur": "Karlův dvůr",
    "řezníkův talíř": "Řezníkův talíř",
    "reznikuv talir": "Řezníkův talíř",
    "karlova koruna": "Karlova Koruna",
    "boni": "Boni",
    "srdce domova": "Srdce domova",
    "salto": "Salto",
    "solty": "Solty",
    "soltino": "Soltino",
    "san fabio": "San Fabio",
    "casablanca": "Casablanca",
    "milkeria": "Milkeria",
    "wippy": "Wippy",
    "clina": "Clina",
    "rios": "Rios",
    "penny": "Penny",
    "poctivá výroba globus": "Globus",
    "poctiva vyroba globus": "Globus",
    "váš výběr": "Váš Výběr",
    "vas vyber": "Váš Výběr",
    "naše bio": "Naše Bio",
    "nase bio": "Naše Bio",
    "globus": "Globus",
}

# Krátké nebo obecně znějící značky: sjednocujeme je jen pokud byly předány jako `explicit_brand`,
# nikoli hledáním v běžném textu `raw_name` (aby např. slovo "prima" nebo "fa" nerozbilo názvy).
_EXPLICIT_ONLY_BRANDS: dict[str, str] = {
    "pick": "Pick",
    "hello": "Hello",
    "prima": "Prima",
    "pur": "Pur",
    "fa": "Fa",
    "gourmet": "Gourmet",
}

# Kompaktní klíče značek pro detekci vícenásobných kombo nabídek (např. "Coca-Cola/Fanta/Sprite")
# – privátní značky sem nepatří.
_COMMERCIAL_BRAND_KEYS_FOR_COMBO: frozenset[str] = frozenset(
    {
        "cocacola",
        "fanta",
        "sprite",
        "pepsi",
        "mirinda",
        "7up",
        "mountaindew",
        "kofola",
        "vinea",
        "mattoni",
        "magnesia",
        "podebradka",
        "rajec",
        "korunni",
        "dobravoda",
        "aquila",
        "schweppes",
        "kinley",
        "redbull",
        "monster",
        "tiger",
        "semtex",
        "lipton",
        "pfanner",
        "granini",
        "relax",
        "pilsnerurquell",
        "radegast",
        "gambrinus",
        "velkopopovickykozel",
        "birell",
        "birgo",
        "staropramen",
        "budweiserbudvar",
        "krusovice",
        "starobrno",
        "bernard",
        "branik",
        "svijany",
        "zlatybazant",
        "heineken",
        "bohemiasekt",
        "muchasekt",
        "milka",
        "orion",
        "opavia",
        "kinder",
        "lindt",
        "bohemia",
        "lays",
        "pringles",
    }
)

# Mapa privátních značek -> vlastník (`None` = název sdílený více řetězci, přesto přísně izolovaný)
_PRIVATE_LABEL_OWNER_CHAIN: dict[str, str | None] = {
    # Albert
    "albert": "albert",
    "albertexcellent": "albert",
    "excellent": "albert",
    "albertovouzenarstvi": "albert",
    "naturespromise": "albert",
    "ceskachut": "albert",
    "kralovske": "albert",
    # Billa
    "billa": "billa",
    "billapremium": "billa",
    "billaready": "billa",
    "clever": "billa",
    "vocilka": "billa",
    # Kaufland
    "kclassic": "kaufland",
    "kauflandclassic": "kaufland",
    "kjarmark": "kaufland",
    "jarmark": "kaufland",
    "kfavourites": "kaufland",
    "kbio": "kaufland",
    "purland": "kaufland",
    # Lidl
    "pilos": "lidl",
    "pikok": "lidl",
    "pikokpure": "lidl",
    "deluxe": "lidl",
    "milbona": "lidl",
    "chefselect": "lidl",
    "freshona": "lidl",
    "alesto": "lidl",
    "sondey": "lidl",
    "fincarre": "lidl",
    "cien": "lidl",
    "bellarom": "lidl",
    "dulano": "lidl",
    "dulanoselection": "lidl",
    # Penny
    "penny": "penny",
    "karluvdvur": "penny",
    "reznikuvtalir": "penny",
    "karlovakoruna": "penny",
    "boni": "penny",
    "srdcedomova": "penny",
    "salto": "penny",
    "solty": "penny",
    "soltino": "penny",
    "sanfabio": "penny",
    "casablanca": "penny",
    "milkeria": "penny",
    "wippy": "penny",
    "clina": "penny",
    "rios": "penny",
    # Globus
    "globus": "globus",
    "poctivavyrobaglobus": "globus",
    # Obecné privátní řady sdílené napříč letáky (nikdy neslučovat mezi řetězci)
    "dobremaso": None,
    "vasvyber": None,
    "nasebio": None,
}

# Vlastnické produktové řady, které jednoznačně určují výrobce i bez uvedení značky v letáku
# (např. Billa "Jihočeské máslo" -> Madeta, Penny "Pizza Ristorante" -> Dr. Oetker).
_PROPRIETARY_PRODUCT_LINES: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bjihoceske\s+maslo\b"), "Madeta"),
    (re.compile(r"\bjihocesky\s+eidam\b"), "Madeta"),
    (re.compile(r"\bjihoceska\s+niva\b"), "Madeta"),
    (re.compile(r"\bjihoceske\s+pomazankove\b"), "Madeta"),
    (re.compile(r"\bmadeland\b"), "Madeta"),
    (re.compile(r"\blipanek\b"), "Madeta"),
    (re.compile(r"\bblatacke\s+zlato\b"), "Madeta"),
    (re.compile(r"\bpizza\s+ristorante\b"), "Dr. Oetker"),
    (re.compile(r"\bristorante\b"), "Dr. Oetker"),
    (re.compile(r"\bsvijansky\s+maz\b"), "Svijany"),
    (re.compile(r"\bsvijansky\s+rytir\b"), "Svijany"),
    (re.compile(r"\bstudentska\s+pecet\b"), "Orion"),
    (re.compile(r"\bmodre\s+z\s+nebe\b"), "Orion"),
    (re.compile(r"\bledove\s+kastany\b"), "Orion"),
    (re.compile(r"\bkofila\b"), "Orion"),
    (re.compile(r"\bmargot\b"), "Orion"),
    (re.compile(r"\bolomoucky\s+tvaroh\b"), "Olma"),
    (re.compile(r"\bryze\s+horka\b"), "Radegast"),
    (re.compile(r"\brazna\s+10\b"), "Radegast"),
    (re.compile(r"\bcafissimo\b"), "Tchibo"),
    (re.compile(r"\bbanovecka\s+parenica\b"), "Bánovecké"),
)

# Bezpečné páry kategorií, mezi kterými se stejná ZNÁMÁ značka může rozdělit (např. káva/čaj v
# nápojích vs. spíži nebo kapsičky pro kočky ve spíži vs. ostatním).
_COMPATIBLE_CROSS_CATEGORIES: frozenset[frozenset[str]] = frozenset(
    {
        frozenset(("beverages", "pantry")),
        frozenset(("pantry", "other")),
        frozenset(("meat", "pantry")),
        frozenset(("dairy", "pantry")),
    }
)

# Sjednocení českých tvarů (jednotné/množné číslo, rody, zkratky) pro přesné porovnávání tokenů.
# Nikdy nemění zobrazovaný název produktu – používá se jen při párování.
_CZECH_TOKEN_LEMMAS: dict[str, str] = {
    "chipsy": "chips",
    "limetky": "limetka",
    "pastiky": "pastika",
    "kartacky": "kartacek",
    "kapsicky": "kapsicka",
    "uterky": "uterka",
    "tablety": "tableta",
    "mandarinky": "mandarinka",
    "pomerance": "pomeranc",
    "citrony": "citron",
    "banany": "banan",
    "rajcata": "rajce",
    "okurky": "okurka",
    "brambory": "brambor",
    "jablka": "jablko",
    "hrusky": "hruska",
    "jahody": "jahoda",
    "boruvky": "boruvka",
    "maliny": "malina",
    "hrozny": "hrozen",
    "papriky": "paprika",
    "rohliky": "rohlik",
    "rizky": "rizek",
    "klobasy": "klobasa",
    "klobasky": "klobasa",
    "zebirka": "zebra",
    "obalovany": "obalovana",
    "obalovane": "obalovana",
    "cesnekovo": "cesnekova",
    "cesnekovy": "cesnekova",
    "syrovy": "syrova",
    "syrove": "syrova",
    "strouhany": "strouhana",
    "strouhane": "strouhana",
    "nealko": "nealkoholicke",
    "rozpustna": "instantni",
    "rozpustny": "instantni",
    "svetle": "svetly",
    "svetla": "svetly",
    "tmave": "tmavy",
    "tmava": "tmavy",
    "plnotucna": "plnotucny",
    "plnotucne": "plnotucny",
    "polotucna": "polotucny",
    "polotucne": "polotucny",
    "odstredena": "odstredeny",
    "odstredene": "odstredeny",
    "nizkotucna": "nizkotucny",
    "nizkotucne": "nizkotucny",
    "solena": "soleny",
    "solene": "soleny",
    "nesolena": "nesoleny",
    "nesolene": "nesoleny",
    "slazena": "slazeny",
    "slazene": "slazeny",
    "neslazena": "neslazeny",
    "neslazene": "neslazeny",
    "perliva": "perlivy",
    "perlive": "perlivy",
    "neperliva": "neperlivy",
    "neperlive": "neperlivy",
    "bila": "bily",
    "bile": "bily",
    "cerna": "cerny",
    "cerne": "cerny",
    "cervena": "cerveny",
    "cervene": "cerveny",
    "ruzova": "ruzovy",
    "ruzove": "ruzovy",
    "pikant": "pikantni",
    "uzena": "uzeny",
    "uzene": "uzeny",
    "mleta": "mlety",
    "mlete": "mlety",
    "zrnkova": "zrnkovy",
    "zrnkove": "zrnkovy",
    "bezlaktozova": "bezlaktozovy",
    "bezlaktozove": "bezlaktozovy",
    "bezlepkova": "bezlepkovy",
    "bezlepkove": "bezlepkovy",
    "veprova": "veprovy",
    "veprove": "veprovy",
    "cizrnove": "cizrnovy",
    "lusteninove": "lusteninovy",
    "one": "1",
    "allinone": "all",
    "razna": "razna",
    "kaiser": "kaiser",
}

# Čistě popisná česká slova, která jeden řetězec do názvu napíše a jiný vynechá
# (např. "Pilsner Urquell" vs. "Pilsner Urquell Pivo světlý ležák").
_COMPARISON_STOPWORDS_BY_CATEGORY: dict[str, frozenset[str]] = {
    "beverages": frozenset(
        {
            "pivo",
            "svetly",
            "lezak",
            "kava",
            "kavove",
            "kavova",
            "kavovy",
            "mineralni",
            "voda",
            "prirodni",
            "limonada",
            "napoj",
            "energeticky",
            "plech",
            "lahev",
            "lahve",
            "sklo",
            "pet",
            "doc",
            "whisky",
            "whiskey",
            "original",
            "v",
            "a",
        }
    ),
    "pantry": frozenset(
        {"kava", "kavove", "kavova", "kavovy", "original", "a"}
    ),
}
# Slovo "výčepní" se vynechává jen tehdy, když už název jasně obsahuje stupeň (10/11/12),
# aby se "Budvar Výčepní" (10°) nikdy nesloučil s "Budweiser Budvar Original" (12°).
_DEGREE_ONLY_BEVERAGE_STOPWORDS: frozenset[str] = frozenset({"vycepni"})
_DEFAULT_BRAND_STOPWORDS: frozenset[str] = frozenset({"original"})

# Volitelné popisné tokeny povolené v asymetrickém rozdílu (když ostatní klíčová slova sedí)
_OPTIONAL_DESCRIPTOR_TOKENS: frozenset[str] = frozenset(
    {
        "stolni",
        "baleni",
        "syr",
        "doc",
        "plech",
        "lahev",
        "lahve",
        "sklo",
        "pet",
        "kavove",
        "kavova",
        "kavovy",
        "energeticky",
        "whisky",
        "whiskey",
        "a",
    }
)
_OPTIONAL_BRAND_DESCRIPTOR_TOKENS: frozenset[str] = _OPTIONAL_DESCRIPTOR_TOKENS | frozenset(
    {
        "svetly",
        "lezak",
        "pivo",
        "original",
        "prirodni",
        "mineralni",
        "voda",
        "napoj",
        "limonada",
        "kava",
    }
)

# Vzájemně se vylučující skupiny variant – pokud mají dva produkty různou hodnotu
# ze stejné skupiny, jde o odlišný výrobek a nikdy se nesmí sloučit.
_EXCLUSIVE_VARIANT_GROUPS: tuple[frozenset[str], ...] = (
    # Části masa (vepřová plec != pečeně != krkovice != kýta != panenka != žebra)
    frozenset(
        {
            "plec",
            "pecene",
            "krkovice",
            "kyta",
            "panenka",
            "panenska",
            "bok",
            "zebra",
            "koleno",
            "svickova",
            "kotleta",
            "karbonatek",
            "kridla",
            "stehna",
            "prsa",
            "prsni",
            "rizek",
            "nudlicky",
            "nugety",
            "stripsy",
            "cordon",
        }
    ),
    # Druh masa / zvířete
    frozenset(
        {"kureci", "veprovy", "hovezi", "kruti", "kachni", "husi", "kralici", "jehneci", "teleci"}
    ),
    # Druhy klobás a salámů
    frozenset(
        {
            "ostravska",
            "moravska",
            "debrecinska",
            "uhersky",
            "uherska",
            "vysocina",
            "polican",
            "paprikas",
            "gothaj",
            "junior",
            "lovecky",
            "sunkova",
            "spis",
            "tokajsky",
            "toskansky",
            "kremesnik",
            "uherak",
            "hermin",
            "cabajska",
            "csabai",
            "mangalica",
            "sklepmistrova",
            "draci",
            "slavnostni",
            "selska",
        }
    ),
    # Forma kávy
    frozenset({"zrnkovy", "mlety", "instantni", "kapsle"}),
    # Obsah tuku v mléčných výrobcích
    frozenset({"plnotucny", "polotucny", "odstredeny", "nizkotucny", "smetanovy"}),
    # Příchutě a čokolády
    frozenset(
        {
            "jahoda",
            "malina",
            "boruvka",
            "visen",
            "merunka",
            "broskev",
            "mango",
            "ananas",
            "pomeranc",
            "citron",
            "lemon",
            "limetka",
            "vanilka",
            "vanilla",
            "cokolada",
            "kakao",
            "karamel",
            "caramel",
            "orisek",
            "kokos",
            "bily",
            "mlecny",
            "mlecna",
            "horka",
            "tmavy",
            "jablko",
            "hruska",
            "zazvor",
            "paprika",
            "pesto",
            "testoviny",
        }
    ),
    # Opačné vlastnosti
    frozenset({"soleny", "nesoleny"}),
    frozenset({"slazeny", "neslazeny"}),
    frozenset({"perlivy", "neperlivy"}),
    frozenset({"svetly", "tmavy", "polotmavy"}),
    frozenset({"cizrnovy", "lusteninovy", "cockovy", "hrachovy"}),
    # Podřady známých značek (např. Nescafé Gold != Classic, Jacobs Velvet != Krönung)
    frozenset({"gold", "classic", "velvet", "kronung", "crema", "barista", "espresso", "decaf"}),
    # Formy drogerie
    frozenset({"gel", "kapsle", "prasek", "tableta"}),
    # Druhy příloh/produktů téže značky
    frozenset({"testoviny", "pesto", "omacka", "olej", "tucnak", "tunak", "sardelova"}),
)

# Modifikátory citlivé na přítomnost (když je má jen JEDNA ze dvou stran, produkty se nesmí sloučit)
_PRESENCE_SENSITIVE_VARIANTS: frozenset[str] = frozenset(
    {
        "gold",
        "classic",
        "velvet",
        "kronung",
        "crema",
        "barista",
        "ice",
        "zero",
        "light",
        "max",
        "esence",
        "plax",
        "total",
        "perle",
        "bio",
        "bezlaktozovy",
        "bezlepkovy",
        "nealkoholicke",
        "radler",
        "platky",
        "pikantni",
        "uzeny",
        "nesoleny",
        "soleny",
        "neperlivy",
        "tmavy",
        "gel",
        "kapsle",
        "prasek",
        "soft",
        "maxi",
        "mini",
        "mix",
        "vanilka",
        "vanilla",
        "jahoda",
        "malina",
        "cokolada",
        "horka",
        "mlecna",
        "karamel",
        "caramel",
        "citron",
        "lemon",
        "creamy",
        "regular",
        "velka",
        "cizrnovy",
        "lusteninovy",
        "vakuovany",
        "vareny",
        "varena",
        "nudlicky",
        "nugety",
        "bily",
        "cerny",
        "vycepni",
        "33",
        "budvar33",
    }
)

_ALL_VARIANT_TOKENS: frozenset[str] = (
    frozenset().union(*_EXCLUSIVE_VARIANT_GROUPS) | _PRESENCE_SENSITIVE_VARIANTS
)

# Tokeny rozlišující odlišné balení / edici / počet vrstev papíru
_PACK_VARIANT_TOKEN_RE = re.compile(
    r"^(?:\d+pack|multipack|duopack|triopack|sud|keg|basa)$"
)
_NUMERIC_GRADE_TOKEN_RE = re.compile(r"^\d+(?:[.,]\d+)?%?$")
_PLY_TOKEN_RE = re.compile(r"^\d+vrstv[aey]?$")
_KEG_NAME_RE = re.compile(
    r"(?:(?<![.,\d])(?<!\b0\s)(?<!\b1\s)(?<!\b2\s)\b5\s*l\b|\bsud\b|\bkeg\b)",
    flags=re.IGNORECASE,
)
_ANY_MULTIPACK_MARKER_RE = re.compile(r"\d+\s*[x×*]\s*\d+", flags=re.IGNORECASE)

# Regulární výrazy pro české gramáže a multipacky:
# 1. Multipack: "6 x 1,5 l", "4×125 g", "10 x 20g", "3x80 g", i rozsah "6 x 45–55 ml"
_MULTIPACK_RE = re.compile(
    r"(?P<count>\d{1,3})\s*[x×*]\s*(?:\d+(?:[.,]\d+)?\s*[-–—/]\s*)?(?P<amount>\d+(?:[.,]\d+)?)\s*"
    r"(?P<unit>kg|dkg|dag|g|ml|cl|dl|l|ks|kus[ůu]?)\b",
    flags=re.IGNORECASE,
)

# 2. Balení rolí uváděné jako počet × metry (např. toaletní papír "16x18 m", "32 x 14 m").
# Zachytíme i volitelný rozměr `cm`/`mm` ("29 cm x 20 m" u alobalu), abychom jej mohli přeskočit.
_ROLL_METER_MULTIPACK_RE = re.compile(
    r"(?<![a-zA-Z0-9])(?P<count>\d{1,3})\s*(?P<dim_unit>cm|mm)?\s*[x×*]\s*"
    r"(?P<meters>\d+(?:[.,]\d+)?)\s*m\b",
    flags=re.IGNORECASE,
)

# 3. Jednoduchá jednotka: "250 g", "250g", "0,5 kg", "1.5 l", "100 pracích dávek", "30 ks"
_SINGLE_PACKAGE_RE = re.compile(
    r"(?P<amount>\d+(?:[.,]\d+)?)\s*"
    r"(?P<unit>kg|dkg|dag|g|ml|cl|dl|l|"
    r"prac[íi]ch\s+d[áa]vek|d[áa]vek|d[áa]vky|kapsl[íi]|tablet[y]?|rol[íie]|vajec|ks|kus[ůuy]?)\b",
    flags=re.IGNORECASE,
)

# Detekce pultového prodeje "za 100 g" / "/ 100 g" přímo v textu
_PER_100G_TEXT_RE = re.compile(
    r"(?:\bza\s+100\s*g\b|/\s*100\s*g\b|\bcena\s+za\s+100\s*g\b)",
    flags=re.IGNORECASE,
)

# Vzor pro odstranění gramáže/metráže z názvu produktu (nikdy nemaže procenta tuku jako "1,5 %")
_EMBEDDED_PACKAGE_IN_NAME_RE = re.compile(
    r"\b(?:\d{1,3}\s*[x×*]\s*)?\d+(?:[.,]\d+)?\s*"
    r"(?:kg|dkg|dag|g|ml|cl|dl|l|m|prac[íi]ch\s+d[áa]vek|d[áa]vek|kapsl[íi]|tablet[y]?|"
    r"rol[íie]|ks|kus[ůuy]?)\b",
    flags=re.IGNORECASE,
)


def strip_diacritics(text: str) -> str:
    """Odstraní českou diakritiku (např. 'Jihočeské máslo' -> 'Jihoceske maslo')."""
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def normalize_ean(ean: str | None) -> str | None:
    """Očistí čárový kód EAN; přijímá platné číselné kódy délky 8 až 14 znaků."""
    if not ean:
        return None
    digits = re.sub(r"\D+", "", ean.strip())
    if 8 <= len(digits) <= 14:
        return digits
    return None


def _convert_unit_to_standard(
    amount: float, raw_unit: str
) -> tuple[float, PackageUnit, BaseUnit, float]:
    """Převede libovolnou českou jednotku na (package_size, package_unit, base_unit, base_qty)."""
    u = strip_diacritics(raw_unit.lower().strip())

    if u == "kg":
        grams = amount * 1000.0
        return grams, "g", "kg", grams / 1000.0
    if u in {"dkg", "dag"}:
        grams = amount * 10.0
        return grams, "g", "kg", grams / 1000.0
    if u == "g":
        return amount, "g", "kg", amount / 1000.0

    if u == "l":
        ml = amount * 1000.0
        return ml, "ml", "l", ml / 1000.0
    if u == "dl":
        ml = amount * 100.0
        return ml, "ml", "l", ml / 1000.0
    if u == "cl":
        ml = amount * 10.0
        return ml, "ml", "l", ml / 1000.0
    if u == "ml":
        return amount, "ml", "l", amount / 1000.0

    return amount, "ks", "ks", amount


def extract_roll_meter_count(text: str | None) -> int | None:
    """Vrátí počet rolí z zápisu typu `16x18 m` / `32 x 14 m`, ignoruje rozměr `29 cm x 20 m`."""
    if not text:
        return None
    for match in _ROLL_METER_MULTIPACK_RE.finditer(text):
        if match.group("dim_unit") is not None:
            continue
        count = int(match.group("count"))
        if count >= 1:
            return count
    return None


def parse_czech_package(
    package_text: str | None,
    *,
    raw_name: str = "",
    is_per_100g: bool = False,
) -> NormalizedPackage:
    """Rozparsuje český zápis balení včetně multipacků, rolí v metrech a pultového 100 g."""
    combined_source = f"{package_text or ''} {raw_name}".strip()
    detected_per_100g = is_per_100g or bool(_PER_100G_TEXT_RE.search(combined_source))

    if detected_per_100g:
        return NormalizedPackage(
            package_size=100.0,
            package_unit="g",
            base_unit="kg",
            base_quantity=0.1,
            multipack_count=1,
            single_piece_size=100.0,
            is_per_100g=True,
        )

    for candidate in (package_text or "", raw_name):
        if not candidate.strip():
            continue

        mp_match = _MULTIPACK_RE.search(candidate)
        if mp_match:
            count = int(mp_match.group("count"))
            single_raw = float(mp_match.group("amount").replace(",", "."))
            raw_unit = mp_match.group("unit")
            if count >= 1 and single_raw > 0:
                single_size, pkg_unit, base_unit, single_base_qty = (
                    _convert_unit_to_standard(single_raw, raw_unit)
                )
                return NormalizedPackage(
                    package_size=round(single_size * count, 4),
                    package_unit=pkg_unit,
                    base_unit=base_unit,
                    base_quantity=round(single_base_qty * count, 6),
                    multipack_count=count,
                    single_piece_size=round(single_size, 4),
                    is_per_100g=False,
                )

        # Toaletní papír a kuchyňské utěrky "16x18 m" -> 16 rolí (`multipack_count=1`,
        # aby pojistka nikdy nespočítala cenu jen za 1 roli místo celého balení)
        roll_count = extract_roll_meter_count(candidate)
        if roll_count is not None:
            size = float(roll_count)
            return NormalizedPackage(
                package_size=size,
                package_unit="ks",
                base_unit="ks",
                base_quantity=size,
                multipack_count=1,
                single_piece_size=size,
                is_per_100g=False,
            )

        sg_match = _SINGLE_PACKAGE_RE.search(candidate)
        if sg_match:
            amount_raw = float(sg_match.group("amount").replace(",", "."))
            raw_unit = sg_match.group("unit")
            if amount_raw > 0:
                pkg_size, pkg_unit, base_unit, base_qty = _convert_unit_to_standard(
                    amount_raw, raw_unit
                )
                return NormalizedPackage(
                    package_size=round(pkg_size, 4),
                    package_unit=pkg_unit,
                    base_unit=base_unit,
                    base_quantity=round(base_qty, 6),
                    multipack_count=1,
                    single_piece_size=round(pkg_size, 4),
                    is_per_100g=False,
                )

    return NormalizedPackage(
        package_size=1.0,
        package_unit="ks",
        base_unit="ks",
        base_quantity=1.0,
        multipack_count=1,
        single_piece_size=1.0,
        is_per_100g=False,
    )


def normalize_brand_key(brand: str | None) -> str:
    """Sjednotí značku pro porovnání bez diakritiky, mezer, pomlček a teček."""
    if not brand:
        return ""
    return re.sub(r"[^a-z0-9]+", "", strip_diacritics(brand.lower()))


_ALL_BRAND_LOOKUP: dict[str, str] = {**_KNOWN_BRANDS, **_EXPLICIT_ONLY_BRANDS}
_KNOWN_BRANDS_BY_COMPACT_KEY: dict[str, str] = {
    normalize_brand_key(k): v for k, v in _ALL_BRAND_LOOKUP.items()
}

# Předkompilované regulární výrazy značek seřazené od nejdelších víceslovných.
_KNOWN_BRAND_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = tuple(
    (
        re.compile(rf"(?<!\w){re.escape(strip_diacritics(brand_key))}(?!\w)"),
        _KNOWN_BRANDS[brand_key],
    )
    for brand_key in sorted(_KNOWN_BRANDS.keys(), key=len, reverse=True)
)


def is_private_label_brand(brand: str | None) -> bool:
    """Vrátí True, pokud značka patří do privátní řady řetězce (nesmí se slučovat napříč)."""
    if not brand:
        return False
    return normalize_brand_key(brand) in _PRIVATE_LABEL_OWNER_CHAIN


def get_private_label_owner(brand: str | None) -> str | None:
    """Vrátí `chain_id` vlastníka privátní značky, nebo None pokud je název sdílený/neznámý."""
    if not brand:
        return None
    return _PRIVATE_LABEL_OWNER_CHAIN.get(normalize_brand_key(brand))


def get_compatible_categories(category_slug: str) -> tuple[str, ...]:
    """Vrátí seznam kategorií slučitelných se zadanou kategorií pro stejnou známou značku."""
    result = [category_slug]
    for pair in _COMPATIBLE_CROSS_CATEGORIES:
        if category_slug in pair:
            for other in sorted(pair):
                if other not in result:
                    result.append(other)
    return tuple(result)


@lru_cache(maxsize=8192)
def infer_or_clean_brand(raw_name: str, explicit_brand: str | None) -> str | None:
    """Vyčistí zadanou značku, případně ji rozpozná z názvu výrobku nebo vlastnické řady."""
    lowered_ascii = strip_diacritics(raw_name.lower())

    def _refine_brand(canonical: str) -> str:
        # Sjednocení sektových podznaček ("Bohemia" + "sekt" -> "Bohemia Sekt")
        if canonical == "Bohemia" and re.search(r"\bsekt\b", lowered_ascii):
            return "Bohemia Sekt"
        if canonical == "Mucha" and re.search(r"\bsekt\b", lowered_ascii):
            return "Mucha Sekt"
        # "Jihočeské" z letáku u výrobků Madety sjednotíme na Madeta
        if canonical.lower() in {"jihoceske", "jihočeské"}:
            for pattern, line_brand in _PROPRIETARY_PRODUCT_LINES:
                if pattern.search(lowered_ascii):
                    return line_brand
        return canonical

    if explicit_brand and explicit_brand.strip():
        cleaned = explicit_brand.strip()
        key = strip_diacritics(cleaned.lower())
        if key in _ALL_BRAND_LOOKUP:
            return _refine_brand(_ALL_BRAND_LOOKUP[key])
        compact = normalize_brand_key(cleaned)
        if compact in _KNOWN_BRANDS_BY_COMPACT_KEY:
            return _refine_brand(_KNOWN_BRANDS_BY_COMPACT_KEY[compact])
        return _refine_brand(cleaned)

    for pattern, canonical_brand in _KNOWN_BRAND_PATTERNS:
        if pattern.search(lowered_ascii):
            return _refine_brand(canonical_brand)

    for pattern, line_brand in _PROPRIETARY_PRODUCT_LINES:
        if pattern.search(lowered_ascii):
            return line_brand

    return None


def _extract_multi_brand_key(raw_name: str, resolved_brand: str | None) -> str:
    """Rozliší kombo nabídky více značek (např. `Coca-Cola/Fanta/Sprite`) od jednoho produktu."""
    if "/" not in raw_name and "," not in raw_name:
        return normalize_brand_key(resolved_brand)
    lowered_ascii = strip_diacritics(raw_name.lower())
    matched_keys: set[str] = set()
    for pattern, canonical_brand in _KNOWN_BRAND_PATTERNS:
        compact = normalize_brand_key(canonical_brand)
        if compact in _COMMERCIAL_BRAND_KEYS_FOR_COMBO and pattern.search(lowered_ascii):
            matched_keys.add(compact)
    if len(matched_keys) >= 2:
        return "+".join(sorted(matched_keys))
    return normalize_brand_key(resolved_brand)


def clean_canonical_name(raw_name: str, brand: str | None = None) -> str:
    """Odstraní z názvu produktu reklamní slogany, gramáže a duplicitní mezery."""
    cleaned = raw_name.strip()
    for pattern in _PROMO_NOISE_PATTERNS:
        cleaned = pattern.sub(" ", cleaned)

    cleaned = _PER_100G_TEXT_RE.sub(" ", cleaned)
    cleaned = _EMBEDDED_PACKAGE_IN_NAME_RE.sub(" ", cleaned)
    cleaned = re.sub(r"[,;/\-–—]+\s*$", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" -–—,;/")

    if not cleaned:
        cleaned = raw_name.strip()

    if brand:
        brand_ascii = strip_diacritics(brand.lower())
        cleaned_ascii = strip_diacritics(cleaned.lower())
        brand_compact = normalize_brand_key(brand)
        cleaned_compact = normalize_brand_key(cleaned)
        if brand_ascii not in cleaned_ascii and (
            not brand_compact or brand_compact not in cleaned_compact
        ):
            cleaned = f"{brand} {cleaned}".strip()

    return cleaned


def normalize_key_for_alias(text: str) -> str:
    """Vytvoří stabilní malý ASCII klíč pro tabulku `product_aliases`."""
    ascii_text = strip_diacritics(text.lower())
    tokens = re.findall(r"[a-z0-9%]+", ascii_text)
    return " ".join(tokens)


def _normalize_czech_token(token: str) -> str:
    return _CZECH_TOKEN_LEMMAS.get(token, token)


@lru_cache(maxsize=16384)
def _extract_comparison_tokens(
    name: str,
    brand: str | None = None,
    *,
    category_slug: str | None = None,
    strip_category_stopwords: bool = False,
) -> tuple[str, ...]:
    """Rozloží název na deduplikované, lemmatizované a seřazené ASCII tokeny pro párování."""
    cleaned = clean_canonical_name(name, brand=None)
    ascii_text = strip_diacritics(cleaned.lower())
    tokens = [_normalize_czech_token(t) for t in re.findall(r"[a-z0-9%]+", ascii_text)]

    if brand:
        brand_tokens = {
            _normalize_czech_token(t)
            for t in re.findall(r"[a-z0-9%]+", strip_diacritics(brand.lower()))
        }
        # "Franz Josef Kaiser" se sjednocuje na "Franz Josef", proto "kaiser" nebrání shodě.
        if normalize_brand_key(brand) == "franzjosef":
            brand_tokens.add("kaiser")
        # Zkratka "V. Kozel" -> token "v" patří ke značce Velkopopovický Kozel.
        if normalize_brand_key(brand) == "velkopopovickykozel":
            brand_tokens.add("v")
        # "Stará žitná myslivecká" se sjednocuje na "Stará Myslivecká".
        if normalize_brand_key(brand) == "staramyslivecka":
            brand_tokens.add("zitna")
        # "Tullamore D.E.W." / "TULLAMORE DEW" / "tullamore d e w"
        if normalize_brand_key(brand) == "tullamoredew":
            brand_tokens.update({"d", "e", "w", "dew"})
        # "Bohemia Sekt" / "Mucha Sekt" mají sekt přímo ve značce.
        tokens = [t for t in tokens if t not in brand_tokens]
        if strip_category_stopwords:
            stopwords = (
                _COMPARISON_STOPWORDS_BY_CATEGORY.get(category_slug or "", frozenset())
                | _DEFAULT_BRAND_STOPWORDS
            )
            if category_slug == "beverages" and any(
                _NUMERIC_GRADE_TOKEN_RE.match(t) for t in tokens
            ):
                stopwords = stopwords | _DEGREE_ONLY_BEVERAGE_STOPWORDS
            tokens = [t for t in tokens if t not in stopwords]

    # Sjednocení číslice "1" v All-in-1 / All-in-One
    tokens = [t for t in tokens if t not in {"in"}]
    return tuple(sorted(set(tokens)))


def token_sort_similarity(
    tokens_a: list[str] | tuple[str, ...],
    tokens_b: list[str] | tuple[str, ...],
) -> float:
    """Spočítá podobnost (0.0 až 1.0) dvou sad seřazených slov bez ohledu na slovosled."""
    if not tokens_a or not tokens_b:
        return 0.0
    joined_a = " ".join(sorted(tokens_a))
    joined_b = " ".join(sorted(tokens_b))
    if joined_a == joined_b:
        return 1.0
    la, lb = len(joined_a), len(joined_b)
    if (2.0 * min(la, lb)) / (la + lb) < 0.70:
        return 0.0
    return SequenceMatcher(None, joined_a, joined_b).ratio()


def _levenshtein_is_one(word_a: str, word_b: str) -> bool:
    """Vrátí True právě tehdy, když se dvě slova liší přesně o 1 znak (vložení/smazání/záměna)."""
    if word_a == word_b:
        return False
    la, lb = len(word_a), len(word_b)
    if abs(la - lb) > 1:
        return False
    if la == lb:
        return sum(1 for ca, cb in zip(word_a, word_b, strict=True) if ca != cb) == 1
    shorter, longer = (word_a, word_b) if la < lb else (word_b, word_a)
    i = 0
    j = 0
    edits = 0
    while i < len(shorter) and j < len(longer):
        if shorter[i] == longer[j]:
            i += 1
            j += 1
        else:
            edits += 1
            if edits > 1:
                return False
            j += 1
    return True


def _is_safe_ocr_typo(word_a: str, word_b: str) -> bool:
    """Povolí jen 1znakový OCR překlep na dlouhém slově (např. `ostavska` <-> `ostravska`)."""
    if min(len(word_a), len(word_b)) < 6:
        return False
    if word_a[:2] != word_b[:2]:
        return False
    # Dvě různá známá variantní slova nikdy nejsou překlepem téhož produktu
    if word_a in _ALL_VARIANT_TOKENS and word_b in _ALL_VARIANT_TOKENS:
        return False
    return _levenshtein_is_one(word_a, word_b)


def is_large_single_keg(
    name: str,
    category_slug: str,
    base_unit: BaseUnit,
    package_size: float | None = None,
) -> bool:
    """Identifikuje samostatný velký pivní sud (např. Heineken 5 l), ne multipack lahví."""
    if category_slug != "beverages" or base_unit != "l":
        return False
    if _ANY_MULTIPACK_MARKER_RE.search(name):
        return False
    if package_size is not None and package_size >= 4500.0:
        return True
    return bool(_KEG_NAME_RE.search(name))


def _has_exclusive_variant_conflict(set_a: set[str], set_b: set[str]) -> bool:
    for group in _EXCLUSIVE_VARIANT_GROUPS:
        in_a = set_a & group
        in_b = set_b & group
        if in_a and in_b and in_a != in_b:
            return True
    return False


def score_product_match(
    *,
    name_a: str,
    brand_a: str | None,
    category_a: str,
    base_unit_a: BaseUnit,
    name_b: str,
    brand_b: str | None,
    category_b: str,
    base_unit_b: BaseUnit,
    chain_a: str | None = None,
    chain_b: str | None = None,
    package_size_a: float | None = None,
    package_size_b: float | None = None,
    ignore_base_unit: bool = False,
) -> float:
    """Vyhodnotí shodu dvou produktů (0.0 až 1.0) podle přísných pravidel Matcheru v3.

    Bezpečnostní pojistky:
    1. Jednotka a slučitelnost kategorií (cross-category jen pro stejnou známou značku).
    2. Přísná zeď značek (značkový produkt se nikdy nesloučí s neznačkovým) a izolace
       privátních značek řetězců (např. Královské, Excellent, Dobré maso, Řezníkův talíř).
    3. Ochrana sudů (5 l keg != 0,5 l lahev), multipacků, stupňů piva/tuků a vrstev papíru.
    4. Vzájemně se vylučující skupiny variant a přítomnostně citlivé modifikátory.
    5. Kontrola symetrického rozdílu tokenů (povolí jen bezpečný OCR překlep nebo popisné slovo).
    """
    if not ignore_base_unit and base_unit_a != base_unit_b:
        return 0.0

    resolved_brand_a = infer_or_clean_brand(name_a, brand_a)
    resolved_brand_b = infer_or_clean_brand(name_b, brand_b)
    brand_key_a = _extract_multi_brand_key(name_a, resolved_brand_a)
    brand_key_b = _extract_multi_brand_key(name_b, resolved_brand_b)

    # Přísná zeď značek: rozdílné značky i značka vs. neznačkové zboží -> vždy 0.0
    if brand_key_a != brand_key_b:
        return 0.0

    same_known_brand = bool(brand_key_a and brand_key_a == brand_key_b)

    # Cross-category jen pro stejnou známou značku v kompatibilních párech kategorií
    if category_a != category_b:
        if not same_known_brand or (
            frozenset((category_a, category_b)) not in _COMPATIBLE_CROSS_CATEGORIES
        ):
            return 0.0

    # Privátní značky řetězců se nikdy nesmí sloučit napříč dvěma různými řetězci
    if (
        is_private_label_brand(resolved_brand_a)
        and chain_a
        and chain_b
        and chain_a != chain_b
    ):
        return 0.0

    # Pivní sud (např. Heineken 5 l) se nesmí sloučit s běžnou lahví/plechovkou
    if is_large_single_keg(
        name_a, category_a, base_unit_a, package_size_a
    ) != is_large_single_keg(name_b, category_b, base_unit_b, package_size_b):
        return 0.0

    core_a = _extract_comparison_tokens(
        name_a,
        brand=resolved_brand_a,
        category_slug=category_a,
        strip_category_stopwords=same_known_brand,
    )
    core_b = _extract_comparison_tokens(
        name_b,
        brand=resolved_brand_b,
        category_slug=category_b,
        strip_category_stopwords=same_known_brand,
    )

    set_a = set(core_a)
    set_b = set(core_b)

    # Pojistka edic / multipacků ("10pack" vs. samostatná lahev)
    packs_a = {t for t in set_a if _PACK_VARIANT_TOKEN_RE.match(t)}
    packs_b = {t for t in set_b if _PACK_VARIANT_TOKEN_RE.match(t)}
    if packs_a != packs_b:
        return 0.0

    # Pojistka počtu vrstev u toaletního papíru / utěrek ("3vrstvy" vs. neupřesněno)
    plies_a = {t for t in set_a if _PLY_TOKEN_RE.match(t)}
    plies_b = {t for t in set_b if _PLY_TOKEN_RE.match(t)}
    if plies_a != plies_b:
        return 0.0

    # Pojistka číselných stupňů / procent tuku / velikostí (např. Kozel 10 vs. 11, Metaxa 5* vs. 7*)
    nums_a = {t for t in set_a if _NUMERIC_GRADE_TOKEN_RE.match(t)}
    nums_b = {t for t in set_b if _NUMERIC_GRADE_TOKEN_RE.match(t)}
    if (nums_a or nums_b) and nums_a != nums_b:
        return 0.0

    # Pojistka vzájemně se vylučujících skupin a citlivých modifikátorů
    if _has_exclusive_variant_conflict(set_a, set_b):
        return 0.0
    if (set_a ^ set_b) & _PRESENCE_SENSITIVE_VARIANTS:
        return 0.0

    only_a = set_a - set_b
    only_b = set_b - set_a

    # 1. Přesná shoda lemmatizovaných tokenů
    if not only_a and not only_b:
        if same_known_brand or set_a:
            return 1.0
        return 0.0

    # 2. Obě strany mají odlišné slovo -> povoleno pouze u 1znakového OCR překlepu
    if only_a and only_b:
        if len(only_a) == 1 and len(only_b) == 1:
            word_a = next(iter(only_a))
            word_b = next(iter(only_b))
            if _is_safe_ocr_typo(word_a, word_b):
                return 0.94
        return 0.0

    # 3. Slovo přebývá jen na jedné straně -> povoleno jen pro bezpečná popisná slova
    extra = only_a or only_b
    allowed_optional = (
        _OPTIONAL_BRAND_DESCRIPTOR_TOKENS
        if same_known_brand
        else _OPTIONAL_DESCRIPTOR_TOKENS
    )
    if extra.issubset(allowed_optional) and (bool(set_a & set_b) or same_known_brand):
        return max(0.92, token_sort_similarity(core_a, core_b))
    return 0.0


def build_deterministic_product_id(
    *,
    canonical_name: str,
    brand: str | None,
    category_slug: str,
    base_unit: BaseUnit,
    ean_primary: str | None = None,
    chain_id: str | None = None,
) -> str:
    """Vytvoří deterministické ID produktu z EANu nebo hashe kanonického názvu."""
    clean_ean = normalize_ean(ean_primary)
    if clean_ean:
        return f"ean_{clean_ean}"
    resolved_brand = infer_or_clean_brand(canonical_name, brand)
    core_tokens = _extract_comparison_tokens(
        canonical_name,
        brand=resolved_brand,
        category_slug=category_slug,
        strip_category_stopwords=bool(resolved_brand),
    )
    brand_norm = _extract_multi_brand_key(canonical_name, resolved_brand)
    chain_scope = chain_id if (is_private_label_brand(resolved_brand) and chain_id) else ""
    fingerprint = (
        f"{category_slug}|{base_unit}|{chain_scope}|{brand_norm}|{' '.join(core_tokens)}"
    )
    digest = hashlib.sha256(fingerprint.encode("utf-8")).hexdigest()[:12]
    return f"prod_{digest}"


_PACKAGED_MULTIPACK_HINTS: tuple[str, ...] = (
    "multipack",
    "duopack",
    "triopack",
    "4pack",
    "6pack",
    "8pack",
    "10pack",
    "12pack",
    "kapsick",
    "kapesnik",
    "ubrousk",
    "trio",
)

# Hranice (min_whole_unit_czk, max_single_unit_czk) pro rozlišení celého multipacku od ceny za 1 ks.
_MULTIPACK_SANITY_THRESHOLDS: dict[tuple[str, BaseUnit], tuple[float, float]] = {
    ("frozen", "l"): (35.0, 350.0),
    ("frozen", "kg"): (35.0, 350.0),
    ("beverages", "l"): (8.0, 38.0),
    ("dairy", "kg"): (40.0, 180.0),
    ("dairy", "l"): (20.0, 100.0),
    ("meat", "kg"): (70.0, 250.0),
    ("pantry", "kg"): (50.0, 180.0),
    ("bakery", "kg"): (50.0, 200.0),
    ("drugstore", "l"): (35.0, 120.0),
    ("drugstore", "kg"): (35.0, 120.0),
    ("drugstore", "ks"): (0.15, 0.90),
    ("other", "kg"): (40.0, 250.0),
}


def _should_treat_price_as_single_piece(
    item: RawFlyerItem,
    pkg: NormalizedPackage,
    price_czk: float,
) -> bool:
    """Ověří, zda cenovka u multipacku (`N × velikost`) platí za 1 ks, ne za celé balení."""
    if not item.price_is_per_single_piece or pkg.multipack_count <= 1:
        return False

    unit_if_whole = price_czk / pkg.base_quantity
    single_base_qty = pkg.base_quantity / pkg.multipack_count
    unit_if_single = price_czk / single_base_qty

    min_whole, max_single = _MULTIPACK_SANITY_THRESHOLDS.get(
        (item.category_slug, pkg.base_unit), (15.0, 250.0)
    )

    if unit_if_whole < min_whole:
        return True

    ascii_name = strip_diacritics(item.raw_name.lower())
    if any(hint in ascii_name for hint in _PACKAGED_MULTIPACK_HINTS):
        return False

    if unit_if_single > max_single:
        return False

    return True


def normalize_raw_flyer_item(
    item: RawFlyerItem,
    *,
    valid_from: str,
    valid_to: str | None,
    price_type: PriceType = "flyer_promo",
) -> NormalizedOffer:
    """Převede surovou položku z Vision AI na znormalizovanou nabídku s jednotkovou cenou."""
    pkg = parse_czech_package(
        item.package_text,
        raw_name=item.raw_name,
        is_per_100g=item.is_per_100g,
    )

    reg_price = item.regular_promo_price_czk
    loy_price = item.loyalty_price_czk

    if reg_price is not None and reg_price > 0:
        price_czk = round(float(reg_price), 2)
        loyalty_only = False
        clean_loyalty = (
            round(float(loy_price), 2)
            if loy_price is not None and loy_price > 0
            else None
        )
    elif loy_price is not None and loy_price > 0:
        price_czk = round(float(loy_price), 2)
        clean_loyalty = price_czk
        loyalty_only = True
    else:
        raise ValueError(
            f"Položka '{item.raw_name}' nemá žádnou kladnou cenu (regular ani loyalty)."
        )

    is_single_piece_promo = _should_treat_price_as_single_piece(item, pkg, price_czk)
    effective_min_qty = item.min_quantity
    if is_single_piece_promo:
        single_base_qty = pkg.base_quantity / pkg.multipack_count
        effective_pkg_size = pkg.single_piece_size
        effective_base_qty = single_base_qty
        effective_min_qty = max(item.min_quantity, pkg.multipack_count)
    else:
        effective_pkg_size = pkg.package_size
        effective_base_qty = pkg.base_quantity
        if pkg.multipack_count > 1 and effective_min_qty == pkg.multipack_count:
            effective_min_qty = 1

    unit_price_czk = round(price_czk / effective_base_qty, 2)
    loyalty_unit_price_czk = (
        round(clean_loyalty / effective_base_qty, 2)
        if clean_loyalty is not None
        else None
    )

    brand = infer_or_clean_brand(item.raw_name, item.brand)
    canonical_name = clean_canonical_name(item.raw_name, brand=brand)
    raw_alias_key = normalize_key_for_alias(f"{item.raw_name} {item.package_text}")

    return NormalizedOffer(
        raw_name=item.raw_name.strip(),
        raw_name_normalized=raw_alias_key,
        canonical_name=canonical_name,
        brand=brand,
        category_slug=item.category_slug,
        ean_primary=normalize_ean(item.ean),
        price_czk=price_czk,
        loyalty_price_czk=clean_loyalty,
        loyalty_only=loyalty_only,
        unit_price_czk=unit_price_czk,
        loyalty_unit_price_czk=loyalty_unit_price_czk,
        package_size=effective_pkg_size,
        package_unit=pkg.package_unit,
        base_unit=pkg.base_unit,
        is_per_100g=pkg.is_per_100g,
        min_quantity=effective_min_qty,
        price_type=price_type,
        valid_from=valid_from[:10],
        valid_to=valid_to[:10] if valid_to else None,
        confidence=item.confidence,
    )


def resolve_or_create_product(
    db: KompasDB,
    offer: NormalizedOffer,
    *,
    chain_id: str,
    fuzzy_threshold: float = FUZZY_MATCH_THRESHOLD,
) -> tuple[ProductRecord, MatchMethod]:
    """Najde existující produkt v SQLite nebo vytvoří nový podle 3úrovňové priority Matcheru v3."""
    now_ts = utc_now_iso()

    # --- PRIORITA 1: EAN ---
    if offer.ean_primary:
        by_ean = db.get_product_by_ean(offer.ean_primary)
        if by_ean is not None:
            db.upsert_alias(
                chain_id=chain_id,
                raw_name_normalized=offer.raw_name_normalized,
                product_id=by_ean.id,
                match_method="ean",
                confidence=1.0,
            )
            return by_ean, "ean"

    # --- PRIORITA 2: PŘESNÝ ALIAS ---
    alias_prod_id = db.find_alias_product_id(chain_id, offer.raw_name_normalized)
    if alias_prod_id is not None:
        by_alias = db.get_product_by_id(alias_prod_id)
        if by_alias is not None:
            return by_alias, "exact"

    # --- PRIORITA 3: MATCHER V3 ---
    resolved_brand = infer_or_clean_brand(offer.canonical_name, offer.brand)
    search_categories = (
        get_compatible_categories(offer.category_slug)
        if resolved_brand
        else (offer.category_slug,)
    )
    candidates = db.list_products_by_categories(search_categories)
    chains_map = (
        db.get_product_chains_map([c.id for c in candidates])
        if is_private_label_brand(resolved_brand)
        else {}
    )

    best_match: ProductRecord | None = None
    best_score: float = 0.0

    for candidate in candidates:
        cand_chains = chains_map.get(candidate.id, set())
        if cand_chains:
            # Pokud má kandidát jiný řetězec než `chain_id`, předáme ten jiný řetězec,
            # aby izolace privátní značky bezpečně zablokovala sloučení.
            other_chains = cand_chains - {chain_id}
            cand_chain = next(iter(other_chains)) if other_chains else chain_id
        else:
            cand_chain = None

        score = score_product_match(
            name_a=offer.canonical_name,
            brand_a=resolved_brand,
            category_a=offer.category_slug,
            base_unit_a=offer.base_unit,
            name_b=candidate.canonical_name,
            brand_b=candidate.brand,
            category_b=candidate.category_slug,
            base_unit_b=candidate.base_unit,
            chain_a=chain_id,
            chain_b=cand_chain,
            package_size_a=offer.package_size,
            package_size_b=candidate.current_package_size,
        )
        if score >= fuzzy_threshold and score > best_score:
            best_score = score
            best_match = candidate

    if best_match is not None:
        # Nikdy nepřepisujeme značku existujícího produktu (ochrana před kontaminací privátní
        # značkou); obohacujeme pouze chybějící primární EAN kód.
        if offer.ean_primary and not best_match.ean_primary:
            enriched = best_match.model_copy(
                update={
                    "ean_primary": offer.ean_primary,
                    "updated_at": now_ts,
                }
            )
            db.upsert_product(enriched)
            best_match = enriched

        db.upsert_alias(
            chain_id=chain_id,
            raw_name_normalized=offer.raw_name_normalized,
            product_id=best_match.id,
            match_method="fuzzy",
            confidence=round(best_score, 4),
        )
        return best_match, "fuzzy"

    # --- VYTVOŘENÍ NOVÉHO PRODUKTU ---
    new_product_id = build_deterministic_product_id(
        canonical_name=offer.canonical_name,
        brand=resolved_brand,
        category_slug=offer.category_slug,
        base_unit=offer.base_unit,
        ean_primary=offer.ean_primary,
        chain_id=chain_id,
    )
    existing_by_det_id = db.get_product_by_id(new_product_id)
    if existing_by_det_id is not None:
        db.upsert_alias(
            chain_id=chain_id,
            raw_name_normalized=offer.raw_name_normalized,
            product_id=existing_by_det_id.id,
            match_method="exact",
            confidence=1.0,
        )
        return existing_by_det_id, "exact"

    new_product = ProductRecord(
        id=new_product_id,
        canonical_name=offer.canonical_name,
        brand=resolved_brand,
        category_slug=offer.category_slug,
        ean_primary=offer.ean_primary,
        current_package_size=offer.package_size,
        current_package_unit=offer.package_unit,
        base_unit=offer.base_unit,
        created_at=now_ts,
        updated_at=now_ts,
    )
    db.upsert_product(new_product)
    db.upsert_alias(
        chain_id=chain_id,
        raw_name_normalized=offer.raw_name_normalized,
        product_id=new_product.id,
        match_method="exact",
        confidence=1.0,
    )
    return new_product, "exact"
