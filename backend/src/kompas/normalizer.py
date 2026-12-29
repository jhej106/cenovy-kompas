"""Český normalizátor gramáží, jednotkových cen a párování produktů napříč řetězci.

PROČ JE TENTO MODUL SRDCEM DATOVÉ KVALITY:
Každý z 5 českých řetězců zapisuje totéž zboží jinak:
- Albert: "Madeta Jihočeské máslo 250g SUPER CENA"
- Billa:  "Jihočeské máslo 250 g"
- Kaufland u nápojů: "6 x 1,5 l" (někdy s cenou za celý balík, jindy za 1 lahev)
- Pultové uzeniny a sýry: malá poznámka "cena za 100 g"

Tento modul převede všechny české zápisy na jednotnou základní míru (`Kč/kg`, `Kč/l`,
`Kč/ks`), očistí názvy od reklamního šumu a spojí totožné výrobky pod jedno `product_id`,
aniž by omylem sloučil konkurenční značky (např. Madeta vs. Olma).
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

# Časté české a středoevropské značky pro rozpoznání značky přímo z textu názvu,
# pokud ji Vision AI neoddělila do samostatného pole `brand`, nebo pro sjednocení variant
# ("Coca Cola" -> "Coca-Cola", "V. Kozel" -> "Velkopopovický Kozel").
_KNOWN_BRANDS: dict[str, str] = {
    "madeta": "Madeta",
    "olma": "Olma",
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
    "kostelecké uzeniny": "Kostelecké uzeniny",
    "kostelecke uzeniny": "Kostelecké uzeniny",
    "vodňanské kuře": "Vodňanské kuře",
    "vodnanske kure": "Vodňanské kuře",
    "pick": "Pick",
    "krahulík": "Krahulík",
    "krahulik": "Krahulík",
    "mattoni": "Mattoni",
    "magnesia": "Magnesia",
    "poděbradka": "Poděbradka",
    "podebradka": "Poděbradka",
    "rajec": "Rajec",
    "korunní": "Korunní",
    "korunni": "Korunní",
    "dobrá voda": "Dobrá voda",
    "dobra voda": "Dobrá voda",
    "kofola": "Kofola",
    "coca-cola": "Coca-Cola",
    "coca cola": "Coca-Cola",
    "pepsi": "Pepsi",
    "fanta": "Fanta",
    "sprite": "Sprite",
    "red bull": "Red Bull",
    "monster": "Monster",
    "capri-sun": "Capri-Sun",
    "capri sun": "Capri-Sun",
    "pilsner urquell": "Pilsner Urquell",
    "radegast": "Radegast",
    "gambrinus": "Gambrinus",
    "velkopopovický kozel": "Velkopopovický Kozel",
    "velkopopovicky kozel": "Velkopopovický Kozel",
    "v. kozel": "Velkopopovický Kozel",
    "v kozel": "Velkopopovický Kozel",
    "kozel": "Velkopopovický Kozel",
    "birell": "Birell",
    "staropramen": "Staropramen",
    "budweiser budvar": "Budweiser Budvar",
    "budvar": "Budweiser Budvar",
    "krušovice": "Krušovice",
    "krusovice": "Krušovice",
    "starobrno": "Starobrno",
    "bernard": "Bernard",
    "braník": "Braník",
    "branik": "Braník",
    "bohemia": "Bohemia",
    "lay's": "Lay's",
    "lays": "Lay's",
    "pringles": "Pringles",
    "penam": "Penam",
    "odkolek": "Odkolek",
    "vitana": "Vitana",
    "hamé": "Hamé",
    "hame": "Hamé",
    "znojmia": "Znojmia",
    "otma": "Otma",
    "hellmann's": "Hellmann's",
    "hellmanns": "Hellmann's",
    "heinz": "Heinz",
    "maggi": "Maggi",
    "barilla": "Barilla",
    "panzani": "Panzani",
    "rio mare": "Rio Mare",
    "dr. oetker": "Dr. Oetker",
    "dr oetker": "Dr. Oetker",
    "bonduelle": "Bonduelle",
    "nowaco": "Nowaco",
    "jacobs": "Jacobs",
    "tchibo": "Tchibo",
    "jihlavanka": "Jihlavanka",
    "lavazza": "Lavazza",
    "milka": "Milka",
    "orion": "Orion",
    "opavia": "Opavia",
    "nutella": "Nutella",
    "ferrero": "Ferrero",
    "kinder": "Kinder",
    "lindt": "Lindt",
    "haribo": "Haribo",
    "jar": "Jar",
    "ariel": "Ariel",
    "persil": "Persil",
    "savo": "Savo",
    "lenor": "Lenor",
    "silan": "Silan",
    "somat": "Somat",
    "finish": "Finish",
    "pampers": "Pampers",
    "nivea": "Nivea",
    "dove": "Dove",
    "colgate": "Colgate",
    "oral-b": "Oral-B",
    "oral b": "Oral-B",
    "fino": "Fino",
    "whiskas": "Whiskas",
    "felix": "Felix",
    "pedigree": "Pedigree",
    "purina": "Purina",
    "prevital": "Prevital",
    # Privátní značky řetězců – zabraňují sloučení privátní značky s jiným výrobcem
    "billa": "Billa",
    "clever": "Clever",
    "albert": "Albert",
    "nature's promise": "Nature's Promise",
    "natures promise": "Nature's Promise",
    "k-classic": "K-Classic",
    "k-jarmark": "K-Jarmark",
    "pilos": "Pilos",
    "pikok": "Pikok",
    "karlův dvůr": "Karlův dvůr",
    "karluv dvur": "Karlův dvůr",
    "řezníkův talíř": "Řezníkův talíř",
    "reznikuv talir": "Řezníkův talíř",
    "penny": "Penny",
    "globus": "Globus",
    "poctivá výroba globus": "Globus",
    "poctiva vyroba globus": "Globus",
}

# Čistě popisná česká slova, která jeden řetězec do názvu napíše a jiný vynechá
# (např. "Pilsner Urquell" vs. "Pilsner Urquell Pivo světlý ležák").
# Používají se VÝHRADNĚ při porovnávání tokenů se známou značkou – nikdy nemění
# zobrazovaný kanonický název produktu pro uživatele.
_COMPARISON_STOPWORDS_BY_CATEGORY: dict[str, frozenset[str]] = {
    "beverages": frozenset(
        {
            "pivo",
            "svetle",
            "svetly",
            "lezak",
            "kava",
            "mineralni",
            "voda",
            "prirodni",
            "limonada",
            "napoj",
            "original",
            "v",
        }
    ),
    "pantry": frozenset({"kava", "original"}),
}
# Slovo "výčepní" se vynechává jen tehdy, když už název jasně obsahuje stupeň (10/11/12),
# aby se "Budvar Výčepní" (10°) nikdy nesloučil s "Budweiser Budvar Original" (12°).
_DEGREE_ONLY_BEVERAGE_STOPWORDS: frozenset[str] = frozenset({"vycepni"})
_DEFAULT_BRAND_STOPWORDS: frozenset[str] = frozenset({"original"})

# Tokeny rozlišující odlišné balení / edici, které se nikdy nesmí sloučit se standardním kusem
_PACK_VARIANT_TOKEN_RE = re.compile(
    r"^(?:\d+pack|multipack|duopack|triopack|sud|keg|basa)$"
)
_NUMERIC_GRADE_TOKEN_RE = re.compile(r"^\d+(?:[.,]\d+)?%?$")

# Regulární výrazy pro české gramáže a multipacky:
# Multipack: "6 x 1,5 l", "4×125 g", "10 x 20g", "3x80 g", i rozsah "6 x 45–55 ml"
_MULTIPACK_RE = re.compile(
    r"(?P<count>\d{1,3})\s*[x×*]\s*(?:\d+(?:[.,]\d+)?\s*[-–—/]\s*)?(?P<amount>\d+(?:[.,]\d+)?)\s*"
    r"(?P<unit>kg|dkg|dag|g|ml|cl|dl|l|ks|kus[ůu]?)\b",
    flags=re.IGNORECASE,
)

# Jednoduchá jednotka: "250 g", "250g", "0,5 kg", "1.5 l", "100 pracích dávek", "30 ks"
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

# Vzor pro odstranění gramáže z názvu produktu (nikdy nemaže procenta tuku jako "1,5 %")
_EMBEDDED_PACKAGE_IN_NAME_RE = re.compile(
    r"\b(?:\d{1,3}\s*[x×*]\s*)?\d+(?:[.,]\d+)?\s*"
    r"(?:kg|dkg|dag|g|ml|cl|dl|l|prac[íi]ch\s+d[áa]vek|d[áa]vek|kapsl[íi]|tablet[y]?|ks|kus[ůuy]?)\b",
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

    # Hmotnost -> ukládáme v gramech ('g'), základní jednotka 'kg'
    if u == "kg":
        grams = amount * 1000.0
        return grams, "g", "kg", grams / 1000.0
    if u in {"dkg", "dag"}:
        grams = amount * 10.0
        return grams, "g", "kg", grams / 1000.0
    if u == "g":
        return amount, "g", "kg", amount / 1000.0

    # Objem -> ukládáme v mililitrech ('ml'), základní jednotka 'l'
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

    # Kusové zboží, prací dávky, kapsle, tablety, vejce -> 'ks'
    return amount, "ks", "ks", amount


def parse_czech_package(
    package_text: str | None,
    *,
    raw_name: str = "",
    is_per_100g: bool = False,
) -> NormalizedPackage:
    """Rozparsuje český zápis velikosti balení včetně multipacků a pultového prodeje za 100 g.

    Příklady:
    - `parse_czech_package("250 g")` -> 250 g (0.25 kg)
    - `parse_czech_package("6 x 1,5 l")` -> 9000 ml (9.0 l, multipack_count=6)
    - `parse_czech_package("100 g", is_per_100g=True)` -> 100 g (0.1 kg, is_per_100g=True)
    - `parse_czech_package("100 pracích dávek")` -> 100 ks (100.0 ks)
    """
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

    # Bezpečná výchozí hodnota pro kusové zboží bez uvedené gramáže (např. "Avokádo")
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
    """Sjednotí značku pro porovnání bez diakritiky, mezer, pomlček a teček.

    Příklady: 'Coca-Cola' == 'Coca Cola' -> 'cocacola'; 'Dr. Oetker' -> 'droetker'.
    """
    if not brand:
        return ""
    return re.sub(r"[^a-z0-9]+", "", strip_diacritics(brand.lower()))


_KNOWN_BRANDS_BY_COMPACT_KEY: dict[str, str] = {
    normalize_brand_key(k): v for k, v in _KNOWN_BRANDS.items()
}

# Předkompilované regulární výrazy značek (seřazené od nejdelších víceslovných)
# zabraňují opakované kompilaci při párování tisíců produktů.
_KNOWN_BRAND_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = tuple(
    (
        re.compile(rf"\b{re.escape(strip_diacritics(brand_key))}\b"),
        _KNOWN_BRANDS[brand_key],
    )
    for brand_key in sorted(_KNOWN_BRANDS.keys(), key=len, reverse=True)
)


@lru_cache(maxsize=8192)
def infer_or_clean_brand(raw_name: str, explicit_brand: str | None) -> str | None:
    """Vyčistí zadanou značku, případně ji rozpozná z názvu výrobku."""
    if explicit_brand and explicit_brand.strip():
        cleaned = explicit_brand.strip()
        key = strip_diacritics(cleaned.lower())
        if key in _KNOWN_BRANDS:
            return _KNOWN_BRANDS[key]
        compact = normalize_brand_key(cleaned)
        if compact in _KNOWN_BRANDS_BY_COMPACT_KEY:
            return _KNOWN_BRANDS_BY_COMPACT_KEY[compact]
        return cleaned

    lowered_ascii = strip_diacritics(raw_name.lower())
    for pattern, canonical_brand in _KNOWN_BRAND_PATTERNS:
        if pattern.search(lowered_ascii):
            return canonical_brand
    return None


def clean_canonical_name(raw_name: str, brand: str | None = None) -> str:
    """Odstraní z názvu produktu reklamní slogany, gramáže a duplicitní mezery.

    Zachovává důležité rozlišovací znaky jako obsah tuku ('82 %', '1,5 %') nebo druh.
    Pokud je značka známá a v názvu chybí, sjednotí čitelný název.
    """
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


@lru_cache(maxsize=16384)
def _extract_comparison_tokens(
    name: str,
    brand: str | None = None,
    *,
    category_slug: str | None = None,
    strip_category_stopwords: bool = False,
) -> tuple[str, ...]:
    """Rozloží název na deduplikované, seřazené ASCII tokeny pro porovnání napříč řetězci."""
    cleaned = clean_canonical_name(name, brand=None)
    ascii_text = strip_diacritics(cleaned.lower())
    tokens = re.findall(r"[a-z0-9%]+", ascii_text)
    if brand:
        brand_tokens = set(
            re.findall(r"[a-z0-9%]+", strip_diacritics(brand.lower()))
        )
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
    # Rychlá horní mez SequenceMatcheru: 2*min(len) / (len_a + len_b)
    la, lb = len(joined_a), len(joined_b)
    if (2.0 * min(la, lb)) / (la + lb) < 0.70:
        return 0.0
    return SequenceMatcher(None, joined_a, joined_b).ratio()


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
) -> float:
    """Vyhodnotí shodu dvou produktů (0.0 až 1.0) pravidly Matcheru v2.

    Bezpečnostní pojistky:
    - Rozdílná kategorie, základní jednotka (`kg`/`l`/`ks`) nebo značka -> vždy 0.0.
    - Rozdílná stupňovitost/procenta (např. '10' vs '11', '12') nebo balení ('10pack' vs kus)
      -> vždy 0.0.
    - Při shodné známé značce ignoruje čistě popisný šum ('pivo světlý ležák', 'minerální voda').
    """
    if category_a != category_b or base_unit_a != base_unit_b:
        return 0.0

    resolved_brand_a = infer_or_clean_brand(name_a, brand_a)
    resolved_brand_b = infer_or_clean_brand(name_b, brand_b)
    brand_key_a = normalize_brand_key(resolved_brand_a)
    brand_key_b = normalize_brand_key(resolved_brand_b)

    if brand_key_a and brand_key_b and brand_key_a != brand_key_b:
        return 0.0

    same_known_brand = bool(brand_key_a and brand_key_a == brand_key_b)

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

    # Pojistka edic / multipacků ("10pack" vs. samostatná lahev)
    packs_a = {t for t in core_a if _PACK_VARIANT_TOKEN_RE.match(t)}
    packs_b = {t for t in core_b if _PACK_VARIANT_TOKEN_RE.match(t)}
    if packs_a != packs_b:
        return 0.0

    # Pojistka číselných stupňů / procent tuku (např. Kozel 10 vs. Kozel 11)
    nums_a = {t for t in core_a if _NUMERIC_GRADE_TOKEN_RE.match(t)}
    nums_b = {t for t in core_b if _NUMERIC_GRADE_TOKEN_RE.match(t)}
    if (nums_a or nums_b) and nums_a != nums_b:
        return 0.0

    if same_known_brand:
        if not core_a and not core_b:
            return 1.0
        if not core_a or not core_b:
            return 0.0
        return token_sort_similarity(core_a, core_b)

    full_a = _extract_comparison_tokens(name_a, brand=None)
    full_b = _extract_comparison_tokens(name_b, brand=None)
    score = token_sort_similarity(full_a, full_b)
    if min(len(core_a), len(core_b)) >= 2:
        score = max(score, token_sort_similarity(core_a, core_b))
    return score


def build_deterministic_product_id(
    *,
    canonical_name: str,
    brand: str | None,
    category_slug: str,
    base_unit: BaseUnit,
    ean_primary: str | None = None,
) -> str:
    """Vytvoří deterministické ID produktu z EANu nebo hashe kanonického názvu."""
    clean_ean = normalize_ean(ean_primary)
    if clean_ean:
        return f"ean_{clean_ean}"
    core_tokens = _extract_comparison_tokens(
        canonical_name,
        brand=brand,
        category_slug=category_slug,
        strip_category_stopwords=bool(brand),
    )
    brand_norm = normalize_brand_key(brand)
    fingerprint = f"{category_slug}|{base_unit}|{brand_norm}|{' '.join(core_tokens)}"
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
# Pokud dělení celým multipackem dá realistickou cenu (>= min_whole) a cena za 1 ks by byla
# nepřiměřeně vysoká (> max_single), jde matematicky o cenu za CELÉ balení (ne za 1 kus).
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

    # Pokud by cena za celé balení byla nesmyslně nízká (např. Mattoni 6x1,5 l za 14,90 Kč
    # = 1,66 Kč/l nebo Capri-Sun 10x200 ml za 6,90 Kč = 3,45 Kč/l), jde o cenu za 1 kus!
    if unit_if_whole < min_whole:
        return True

    # Výslovný uzavřený multipack v názvu (např. "Zmrzlina Minecraft multipack", "Kapsičky")
    ascii_name = strip_diacritics(item.raw_name.lower())
    if any(hint in ascii_name for hint in _PACKAGED_MULTIPACK_HINTS):
        return False

    # Pokud by cena za 1 kus vyhnala jednotkovou cenu nad realistický strop kategorie
    # (např. 4x2 l Kofola za 89,90 Kč -> 44,95 Kč/l vs. 11,24 Kč/l), platí cena za celé balení.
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
    """Převede surovou položku z Vision AI na znormalizovanou nabídku s jednotkovou cenou.

    Řeší všechny české chytáky:
    - položky dostupné výhradně s věrnostní aplikací (`regular_promo_price_czk is None`),
    - multipacky v krabici (např. `4 x 75 ml` za 74,90 Kč = celých 300 ml, `min_quantity = 1`),
    - množstevní akce za 1 ks (např. `6 x 1,5 l` za 14,90 Kč/lahev -> 1,5 l, `min_quantity = 6`),
    - pultový prodej uzenin/sýrů s cenou za 100 g -> automatický přepočet na 1 kg.
    """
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
        # Pokud Vision AI omylem zapsala počet kusů v krabici (`4 x 75 ml`) do `min_quantity=4`,
        # vrátíme `min_quantity` zpět na 1 (zákazník kupuje 1 balení, ne 4 balení).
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
    """Najde existující produkt v SQLite nebo vytvoří nový podle 3úrovňové priority.

    Priorita 1 (`ean`): Shoda primárního EAN kódu.
    Priorita 2 (`exact`): Přesná shoda normalizovaného názvu v `product_aliases`.
    Priorita 3 (`fuzzy`): Token-sort podobnost >= 0.88 ve stejné kategorii a základní
        jednotce při nekonfliktní značce (např. 'Madeta Jihočeské máslo 250g' v Albertu
        a 'Jihočeské máslo 250 g' v Bille se spojí do jednoho produktu, ale 'Olma'
        se nikdy nespojí s 'Madeta').
    """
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

    # --- PRIORITA 3: MATCHER V2 (ZNAČKA + DEDUPLIKOVANÉ TOKENY + BEZPEČNOSTNÍ POJISTKY) ---
    best_match: ProductRecord | None = None
    best_score: float = 0.0

    candidates = db.list_products_by_category(offer.category_slug)
    for candidate in candidates:
        score = score_product_match(
            name_a=offer.canonical_name,
            brand_a=offer.brand,
            category_a=offer.category_slug,
            base_unit_a=offer.base_unit,
            name_b=candidate.canonical_name,
            brand_b=candidate.brand,
            category_b=candidate.category_slug,
            base_unit_b=candidate.base_unit,
        )
        if score >= fuzzy_threshold and score > best_score:
            best_score = score
            best_match = candidate

    if best_match is not None:
        # Pokud nově přišel EAN nebo značka, obohatíme existující produkt
        if (offer.ean_primary and not best_match.ean_primary) or (
            offer.brand and not best_match.brand
        ):
            enriched = best_match.model_copy(
                update={
                    "brand": best_match.brand or offer.brand,
                    "ean_primary": best_match.ean_primary or offer.ean_primary,
                    "canonical_name": clean_canonical_name(
                        best_match.canonical_name,
                        brand=best_match.brand or offer.brand,
                    ),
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
        brand=offer.brand,
        category_slug=offer.category_slug,
        base_unit=offer.base_unit,
        ean_primary=offer.ean_primary,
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
        brand=offer.brand,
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
