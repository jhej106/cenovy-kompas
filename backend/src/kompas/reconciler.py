"""Nulonákladový čistič a sjednocovač SQLite databáze pro Matcher v3 (0 Kč, 0 AI volání).

PROČ TENTO MODUL EXISTUJE:
Starší verze Matcheru (v1/v2) občas omylem sloučily různé produkty (např. privátní značky
jako "Královské" s neznačkovým zbožím, "vepřovou plec" s "pečení", "Ostravskou" s "Moravskou",
sud 5 l s lahví 0,5 l) nebo nespojily zjevné duplicity ("Red Bull" vs. "Red Bull Energetický
nápoj", cross-category kávu/čaj). Tento modul bezpečně a atomicky opraví již existující
záznamy v SQLite, aniž by znovu volal Vision AI.
"""

from __future__ import annotations

import re
import sqlite3
from dataclasses import dataclass, field

from kompas.config import FUZZY_MATCH_THRESHOLD
from kompas.db import KompasDB, utc_now_iso
from kompas.models import BaseUnit, PackageUnit
from kompas.normalizer import (
    _extract_multi_brand_key,
    build_deterministic_product_id,
    clean_canonical_name,
    extract_roll_meter_count,
    get_private_label_owner,
    infer_or_clean_brand,
    is_large_single_keg,
    is_private_label_brand,
    normalize_brand_key,
    normalize_key_for_alias,
    score_product_match,
)

# Slovník čitelných českých názvů pro rekonstrukci nejčastějších odpojených aliasů bez diakritiky
_READABLE_DISPLAY_WORDS: dict[str, str] = {
    "veprova": "vepřová",
    "veprove": "vepřové",
    "veprovy": "vepřový",
    "pecene": "pečeně",
    "kure": "kuře",
    "kureci": "kuřecí",
    "prsni": "prsní",
    "rizky": "řízky",
    "rizek": "řízek",
    "zebra": "žebra",
    "zebirka": "žebírka",
    "chlazene": "chlazené",
    "ostravska": "ostravská",
    "moravska": "moravská",
    "klobasa": "klobása",
    "klobasky": "klobásky",
    "sunkova": "šunková",
    "sunka": "šunka",
    "vyberova": "výběrová",
    "salat": "salát",
    "ledovy": "ledový",
    "bramborovy": "bramborový",
    "salatove": "salátové",
    "kesu": "kešu",
    "nesolene": "nesolené",
    "solene": "solené",
    "prazene": "pražené",
    "arasidy": "arašídy",
    "pistacie": "pistácie",
    "kysane": "kysané",
    "zeli": "zelí",
    "tunakova": "tuňáková",
    "pomazanka": "pomazánka",
    "kapsicky": "kapsičky",
    "kocky": "kočky",
    "toskansky": "toskánský",
    "tokajsky": "tokajský",
    "salam": "salám",
    "rapikaty": "řapíkatý",
    "tatarsky": "tatarský",
    "tatarska": "tatarská",
    "omacka": "omáčka",
    "majoneza": "majonéza",
    "vanocka": "vánočka",
    "maslova": "máslová",
    "cesnekova": "česneková",
    "syrova": "sýrová",
    "spicka": "špička",
    "krusovice": "Krušovice",
    "dobre": "dobré",
    "kralovske": "Královské",
    "bily": "bílý",
    "bile": "bílé",
    "bila": "bílá",
    "cerna": "černá",
    "cerne": "černé",
    "cervena": "červená",
    "hrozny": "hrozny",
    "mleta": "mletá",
    "zrnkova": "zrnková",
    "instantni": "instantní",
    "kava": "káva",
    "caj": "čaj",
    "svetly": "světlý",
    "svetle": "světlé",
    "lezak": "ležák",
    "vycepni": "výčepní",
    "nealkoholicke": "nealkoholické",
    "ochucene": "ochucené",
    "platky": "plátky",
    "tradicni": "tradiční",
    "reznikuv": "Řezníkův",
    "talir": "talíř",
    "anglicka": "anglická",
    "vysocina": "Vysočina",
    "limonada": "limonáda",
    "pivo": "pivo",
    "maslo": "máslo",
    "mleko": "mléko",
    "tvaroh": "tvaroh",
    "syr": "sýr",
    "hermelin": "hermelín",
    "chleb": "chléb",
    "toustovy": "toustový",
    "rajcata": "rajčata",
    "okurky": "okurky",
    "citrony": "citrony",
    "pomerance": "pomeranče",
}

# Odstranění znormalizovaných rozměrů z konce aliasu (kde tečky a čárky nahradila mezera)
_ALIAS_PKG_TAIL_RE = re.compile(
    r"(?:\s+(?:"
    r"\d+\s*x\s*\d+(?:\s+\d+)?\s*(?:kg|dkg|dag|g|ml|cl|dl|l|m|ks|kusu|kus|roli|role)"
    r"|\d+\s*x\s*\d+\s*m"
    r"|\d+(?:\s+\d+)?\s*(?:kg|dkg|dag|g|ml|cl|dl|l|m|ks|kusu|kus|roli|role|pracich\s+davek|davek|kapsli|tablet)"
    r"|\d+x\d+\s*m"
    r"|\d+x\d+(?:\s+\d+)?\s*(?:kg|g|ml|cl|dl|l)"
    r"|od\s+\d+\s*(?:g|kg|ml|l)"
    r"|xxl"
    r"))+$",
    flags=re.IGNORECASE,
)

# Vytažení přesné velikosti balení z normalizovaného aliasu (kvůli dělení same-chain konfliktů)
_ALIAS_SINGLE_SIZE_RE = re.compile(
    r"(?:(?P<mp>\d{1,3})\s*x\s*)?(?P<whole>\d+)(?:\s+(?P<frac>\d{1,3}))?\s*"
    r"(?P<unit>kg|g|ml|cl|dl|l)\s*$",
    flags=re.IGNORECASE,
)


@dataclass(slots=True)
class ReconcileReport:
    """Přehled všech změn provedených při sjednocování databáze Matcherem v3."""

    dry_run: bool
    roll_events_fixed: int = 0
    chains_split: int = 0
    same_chain_events_split: int = 0
    stale_aliases_removed: int = 0
    brands_canonicalized: int = 0
    names_repaired: int = 0
    duplicates_merged: int = 0
    orphans_deleted: int = 0
    products_before: int = 0
    products_after: int = 0
    receipt_events_before: int = 0
    receipt_events_after: int = 0
    details: list[str] = field(default_factory=list)


def _strip_alias_package(alias_norm: str) -> str:
    cleaned = _ALIAS_PKG_TAIL_RE.sub("", alias_norm).strip()
    # Ošetření případů jako "coca cola 1 5 l", "tento 16x18 m" nebo "staropramen 12 pivo 8x0 5 l"
    cleaned = re.sub(
        r"\b(?:\d{1,2}\s*x\s*)?\d+\s+(?:\d+\s+)?(?:kg|g|ml|cl|dl|l)\b",
        " ",
        cleaned,
    )
    cleaned = re.sub(r"\b\d{1,3}\s*x\s*\d+\s*m\b", " ", cleaned)
    cleaned = re.sub(r"\b\d+\s+(?:roli|role|ks|kus|kusu)\b", " ", cleaned)
    cleaned = re.sub(r"\bxxl\b", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or alias_norm.strip()


def _parse_size_from_alias(alias_norm: str) -> tuple[float, PackageUnit, BaseUnit] | None:
    match = _ALIAS_SINGLE_SIZE_RE.search(alias_norm.strip())
    if not match:
        return None
    mp = int(match.group("mp")) if match.group("mp") else 1
    whole = match.group("whole")
    frac = match.group("frac")
    num = float(f"{whole}.{frac}") if frac else float(whole)
    unit = match.group("unit").lower()
    if unit == "kg":
        return round(mp * num * 1000.0, 4), "g", "kg"
    if unit == "g":
        return round(mp * num, 4), "g", "kg"
    if unit == "l":
        return round(mp * num * 1000.0, 4), "ml", "l"
    if unit == "dl":
        return round(mp * num * 100.0, 4), "ml", "l"
    if unit == "cl":
        return round(mp * num * 10.0, 4), "ml", "l"
    if unit == "ml":
        return round(mp * num, 4), "ml", "l"
    return None


def _alias_to_display_name(alias_norm: str, brand: str | None) -> str:
    base = _strip_alias_package(alias_norm)
    words = base.split()
    if not words:
        return alias_norm.capitalize()
    rendered: list[str] = []
    for idx, w in enumerate(words):
        mapped = _READABLE_DISPLAY_WORDS.get(w, w)
        if idx == 0 and mapped:
            mapped = mapped[0].upper() + mapped[1:]
        rendered.append(mapped)
    text = " ".join(rendered)
    return clean_canonical_name(text, brand=brand)


def _get_zone_to_chain(conn: sqlite3.Connection) -> dict[str, str]:
    rows = conn.execute("SELECT id, chain_id FROM price_zones").fetchall()
    return {str(r["id"]): str(r["chain_id"]) for r in rows}


def _ensure_split_target_product(
    conn: sqlite3.Connection,
    *,
    source_prod: sqlite3.Row,
    alias_norm: str,
    target_chain_id: str,
    target_brand: str | None,
    package_size: float,
    package_unit: PackageUnit,
    base_unit: BaseUnit,
    now_ts: str,
    preferred_name: str | None = None,
) -> tuple[str, str]:
    """Vytvoří nebo najde čistý cílový produkt pro odpojený řetězec/alias."""
    clean_name = preferred_name or _alias_to_display_name(alias_norm, target_brand)
    det_id = build_deterministic_product_id(
        canonical_name=clean_name,
        brand=target_brand,
        category_slug=str(source_prod["category_slug"]),
        base_unit=base_unit,
        chain_id=target_chain_id,
    )
    existing = conn.execute("SELECT * FROM products WHERE id = ?", (det_id,)).fetchone()
    if existing is not None:
        # Ověříme, že nejde o nekompatibilní produkt se stejným hashem
        if str(existing["id"]) != str(source_prod["id"]):
            ex_brand_key = normalize_brand_key(existing["brand"])
            tg_brand_key = normalize_brand_key(target_brand)
            if ex_brand_key == tg_brand_key:
                return str(existing["id"]), str(existing["canonical_name"])
        # Pokud by došlo ke kolizi se zdrojovým produktem, přidáme deterministický suffix
        suffix = normalize_key_for_alias(f"{target_chain_id} {alias_norm}")
        import hashlib

        digest = hashlib.sha256(suffix.encode("utf-8")).hexdigest()[:6]
        det_id = f"{det_id}_{digest}"
        existing2 = conn.execute(
            "SELECT id, canonical_name FROM products WHERE id = ?", (det_id,)
        ).fetchone()
        if existing2 is not None:
            return str(existing2["id"]), str(existing2["canonical_name"])

    conn.execute(
        """
        INSERT INTO products (
            id, canonical_name, brand, category_slug, ean_primary,
            current_package_size, current_package_unit, base_unit,
            created_at, updated_at
        )
        VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)
        """,
        (
            det_id,
            clean_name,
            target_brand,
            str(source_prod["category_slug"]),
            package_size,
            package_unit,
            base_unit,
            now_ts,
            now_ts,
        ),
    )
    return det_id, clean_name


def _phase1_fix_roll_meter_events(
    conn: sqlite3.Connection,
    zone_to_chain: dict[str, str],
    report: ReconcileReport,
) -> None:
    """Opraví události rolí `NxY m` (např. Tento 16x18 m -> 16 ks místo 1 ks)."""
    aliases = conn.execute(
        "SELECT id, product_id, chain_id, raw_name_normalized FROM product_aliases"
    ).fetchall()
    by_prod_chain: dict[tuple[str, str], set[int]] = {}
    for row in aliases:
        cnt = extract_roll_meter_count(str(row["raw_name_normalized"]))
        if cnt is not None and cnt >= 2:
            by_prod_chain.setdefault((str(row["product_id"]), str(row["chain_id"])), set()).add(cnt)

    for (prod_id, chain_id), counts_set in sorted(by_prod_chain.items()):
        chain_zones = [z for z, c in zone_to_chain.items() if c == chain_id]
        if not chain_zones:
            continue
        placeholders = ", ".join("?" for _ in chain_zones)
        evs = conn.execute(
            f"""
            SELECT id, price_czk, loyalty_price_czk, price_zone_id
            FROM price_events
            WHERE product_id = ? AND package_unit = 'ks' AND ABS(package_size - 1.0) < 0.001
              AND price_zone_id IN ({placeholders})
            ORDER BY price_czk ASC, id ASC
            """,
            (prod_id, *chain_zones),
        ).fetchall()
        if not evs:
            continue

        sorted_counts = sorted(counts_set)
        distinct_prices = sorted({round(float(e["price_czk"]), 2) for e in evs})
        price_to_count: dict[float, int] = {}
        if len(sorted_counts) == 1:
            for p in distinct_prices:
                price_to_count[p] = sorted_counts[0]
        elif len(sorted_counts) == len(distinct_prices):
            for p, c in zip(distinct_prices, sorted_counts, strict=True):
                price_to_count[p] = c
        else:
            # Nedeterministické párování přeskočíme raději než hádat
            continue

        prod_row = conn.execute(
            "SELECT canonical_name FROM products WHERE id = ?", (prod_id,)
        ).fetchone()
        prod_name = str(prod_row["canonical_name"]) if prod_row else prod_id

        fixed_here = 0
        for ev in evs:
            price = round(float(ev["price_czk"]), 2)
            roll_cnt = price_to_count[price]
            new_unit = round(price / roll_cnt, 2)
            loy_price = ev["loyalty_price_czk"]
            new_loy_unit = (
                round(float(loy_price) / roll_cnt, 2) if loy_price is not None else None
            )
            conn.execute(
                """
                UPDATE price_events
                SET package_size = ?, unit_price_czk = ?, loyalty_unit_price_czk = ?
                WHERE id = ?
                """,
                (float(roll_cnt), new_unit, new_loy_unit, int(ev["id"])),
            )
            fixed_here += 1

        report.roll_events_fixed += fixed_here
        report.details.append(
            f"[ROLL] {prod_name} ({chain_id}): opraveno {fixed_here} záznamů "
            f"(mapování cena->rolí: {price_to_count})"
        )


def _brand_in_alias_matches(alias_norm: str, target_brand_key: str) -> bool:
    if not target_brand_key:
        return False
    stripped = _strip_alias_package(alias_norm)
    inferred = infer_or_clean_brand(stripped, None)
    if inferred and normalize_brand_key(inferred) == target_brand_key:
        return True
    # Ošetří značky s apostrofem/tečkou/ampersandem (např. "hellmann s", "head shoulders",
    # "jack daniel s", "tullamore d e w", "le co") i značky mimo `_KNOWN_BRANDS` ("Galbani").
    compact_alias = normalize_brand_key(stripped)
    if len(target_brand_key) >= 3 and target_brand_key in compact_alias:
        return True
    # Sjednocení tokenů s mezerou místo tečky (např. "d e w" == "dew")
    tokens = stripped.split()
    for start in range(len(tokens)):
        acc = ""
        for end in range(start, min(start + 5, len(tokens))):
            acc += tokens[end]
            if acc == target_brand_key:
                return True
    return False


def _alias_decimal_to_comma(text: str) -> str:
    """Převede mezerou oddělená procenta z aliasu ('1 5%' -> '1,5%') pro porovnání."""
    return re.sub(r"\b(\d+)\s+(\d+)\s*%", r"\1,\2%", text)


def _move_chain_to_new_product(
    conn: sqlite3.Connection,
    *,
    prod: sqlite3.Row,
    chain_id: str,
    aliases_for_chain: list[sqlite3.Row],
    zone_to_chain: dict[str, str],
    now_ts: str,
    reason: str,
    report: ReconcileReport,
    force_brand: str | None = None,
    use_inferred_brand: bool = True,
) -> None:
    chain_zones = [z for z, c in zone_to_chain.items() if c == chain_id]
    if not chain_zones or not aliases_for_chain:
        return
    primary_alias = str(aliases_for_chain[0]["raw_name_normalized"])
    inferred_brand = (
        infer_or_clean_brand(_strip_alias_package(primary_alias), None)
        if use_inferred_brand
        else None
    )
    target_brand = force_brand if force_brand is not None else inferred_brand

    placeholders = ", ".join("?" for _ in chain_zones)
    ev_row = conn.execute(
        f"""
        SELECT package_size, package_unit FROM price_events
        WHERE product_id = ? AND price_zone_id IN ({placeholders})
        ORDER BY valid_from DESC, id DESC LIMIT 1
        """,
        (str(prod["id"]), *chain_zones),
    ).fetchone()
    pkg_sz = float(ev_row["package_size"]) if ev_row else float(prod["current_package_size"])
    pkg_u: PackageUnit = (
        ev_row["package_unit"] if ev_row else prod["current_package_unit"]  # type: ignore[assignment]
    )
    base_u: BaseUnit = prod["base_unit"]  # type: ignore[assignment]

    new_id, new_name = _ensure_split_target_product(
        conn,
        source_prod=prod,
        alias_norm=primary_alias,
        target_chain_id=chain_id,
        target_brand=target_brand,
        package_size=pkg_sz,
        package_unit=pkg_u,
        base_unit=base_u,
        now_ts=now_ts,
    )

    for a in aliases_for_chain:
        conn.execute(
            "UPDATE product_aliases SET product_id = ?, match_method = 'exact', confidence = 1.0 "
            "WHERE id = ?",
            (new_id, int(a["id"])),
        )
    conn.execute(
        f"UPDATE price_events SET product_id = ? "
        f"WHERE product_id = ? AND price_zone_id IN ({placeholders})",
        (new_id, str(prod["id"]), *chain_zones),
    )
    report.chains_split += 1
    report.details.append(
        f"[SPLIT/{reason}] '{prod['canonical_name']}' -> odpojen '{chain_id}' "
        f"jako '{new_name}' (brand={target_brand}, id={new_id})"
    )


def _repair_source_name_if_stale(
    conn: sqlite3.Connection,
    prod_id: str,
    now_ts: str,
    report: ReconcileReport,
) -> None:
    """Pokud po odpojení aliasů název produktu neodpovídá zbývajícím aliasům, opraví jej."""
    prod = conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone()
    if prod is None:
        return
    aliases = conn.execute(
        "SELECT raw_name_normalized, match_method FROM product_aliases WHERE product_id = ?",
        (prod_id,),
    ).fetchall()
    if not aliases:
        return
    if any(str(a["match_method"]) == "ean" for a in aliases):
        return
    prod_name = str(prod["canonical_name"])
    prod_brand = infer_or_clean_brand(prod_name, prod["brand"])
    prod_brand_key = _extract_multi_brand_key(prod_name, prod_brand)

    # U kombo nabídek ("Kofola/Vinea", "Coca-Cola/Fanta/Sprite") zachováme původní
    # interpunkci a velká písmena, pokud alias obsahuje všechny značky komba.
    if ("/" in prod_name or "," in prod_name) and "+" in prod_brand_key:
        combo_keys = [k for k in prod_brand_key.split("+") if k]
        for a in aliases:
            alias_compact = normalize_brand_key(_strip_alias_package(str(a["raw_name_normalized"])))
            if combo_keys and all(k in alias_compact for k in combo_keys):
                return

    for a in aliases:
        alias_norm = str(a["raw_name_normalized"])
        alias_clean = _alias_decimal_to_comma(_strip_alias_package(alias_norm))
        alias_brand = infer_or_clean_brand(alias_clean, None)
        if alias_brand is None and prod_brand and (
            is_private_label_brand(prod_brand)
            or _brand_in_alias_matches(alias_norm, prod_brand_key)
        ):
            alias_brand = prod_brand
        sc = score_product_match(
            name_a=prod_name,
            brand_a=prod_brand,
            category_a=str(prod["category_slug"]),
            base_unit_a=prod["base_unit"],  # type: ignore[arg-type]
            name_b=alias_clean,
            brand_b=alias_brand,
            category_b=str(prod["category_slug"]),
            base_unit_b=prod["base_unit"],  # type: ignore[arg-type]
        )
        if sc >= FUZZY_MATCH_THRESHOLD:
            return
    # Zbývající aliasy už neodpovídají starému názvu (např. Bohemia Kešu nesolené -> solené)
    first_alias = str(aliases[0]["raw_name_normalized"])
    inferred_b = infer_or_clean_brand(_strip_alias_package(first_alias), None)
    new_brand = inferred_b if inferred_b is not None else prod["brand"]
    new_name = _alias_to_display_name(first_alias, new_brand)
    if new_name != str(prod["canonical_name"]) or new_brand != prod["brand"]:
        conn.execute(
            "UPDATE products SET canonical_name = ?, brand = ?, updated_at = ? WHERE id = ?",
            (new_name, new_brand, now_ts, prod_id),
        )
        report.names_repaired += 1
        report.details.append(
            f"[RENAME] '{prod['canonical_name']}' (b={prod['brand']}) "
            f"-> '{new_name}' (b={new_brand})"
        )


def _phase2_split_false_merges(
    conn: sqlite3.Connection,
    zone_to_chain: dict[str, str],
    now_ts: str,
    report: ReconcileReport,
) -> None:
    """Rozdělí chybně sloučené produkty: privátní značky, ukradené neznačkové, varianty i sudy."""
    prod_ids = [
        str(r["id"]) for r in conn.execute("SELECT id FROM products ORDER BY id ASC").fetchall()
    ]

    for prod_id in prod_ids:
        prod = conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone()
        if prod is None:
            continue
        aliases = conn.execute(
            "SELECT * FROM product_aliases WHERE product_id = ? ORDER BY id ASC",
            (prod_id,),
        ).fetchall()
        if len(aliases) < 2:
            continue

        resolved_brand = infer_or_clean_brand(str(prod["canonical_name"]), prod["brand"])
        brand_key = normalize_brand_key(resolved_brand)
        multi_brand_key = _extract_multi_brand_key(str(prod["canonical_name"]), resolved_brand)
        by_chain: dict[str, list[sqlite3.Row]] = {}
        for a in aliases:
            by_chain.setdefault(str(a["chain_id"]), []).append(a)

        # --- 2A: Izolace privátních značek napříč řetězci ---
        if len(by_chain) >= 2 and is_private_label_brand(resolved_brand):
            owner_chain = get_private_label_owner(resolved_brand)
            if owner_chain not in by_chain:
                candidates = [
                    ch
                    for ch, alist in by_chain.items()
                    if any(
                        _brand_in_alias_matches(str(a["raw_name_normalized"]), brand_key)
                        for a in alist
                    )
                ]
                if not candidates:
                    candidates = [
                        ch
                        for ch, alist in by_chain.items()
                        if any(str(a["match_method"]) == "exact" for a in alist)
                    ]
                owner_chain = sorted(candidates)[0] if candidates else sorted(by_chain.keys())[0]

            for ch in sorted(by_chain.keys()):
                if ch == owner_chain:
                    continue
                if all(str(a["match_method"]) == "ean" for a in by_chain[ch]):
                    continue
                _move_chain_to_new_product(
                    conn,
                    prod=prod,
                    chain_id=ch,
                    aliases_for_chain=by_chain[ch],
                    zone_to_chain=zone_to_chain,
                    now_ts=now_ts,
                    reason="private_label",
                    report=report,
                )
            _repair_source_name_if_stale(conn, prod_id, now_ts, report)
            continue

        # --- 2B: Značkový produkt ukradl neznačkový řetězec ---
        if len(by_chain) >= 2 and brand_key:
            chains_with_brand = [
                ch
                for ch, alist in by_chain.items()
                if any(
                    str(a["match_method"]) == "ean"
                    or _brand_in_alias_matches(str(a["raw_name_normalized"]), brand_key)
                    for a in alist
                )
            ]
            # Vlastní-li alespoň jeden řetězec značku, odpojíme neznačkové řetězce
            if chains_with_brand:
                for ch in sorted(by_chain.keys()):
                    if ch in chains_with_brand:
                        continue
                    alist = by_chain[ch]
                    if all(str(a["match_method"]) == "ean" for a in alist):
                        continue
                    _move_chain_to_new_product(
                        conn,
                        prod=prod,
                        chain_id=ch,
                        aliases_for_chain=alist,
                        zone_to_chain=zone_to_chain,
                        now_ts=now_ts,
                        reason="brand_wall",
                        report=report,
                        use_inferred_brand=True,
                    )
                _repair_source_name_if_stale(conn, prod_id, now_ts, report)

        # --- 2C: Sémantické, variantní a sudové konflikty na zbývajících aliasech ---
        prod = conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone()
        if prod is None:
            continue
        aliases = conn.execute(
            "SELECT * FROM product_aliases WHERE product_id = ? ORDER BY id ASC",
            (prod_id,),
        ).fetchall()
        if len(aliases) < 2:
            continue

        resolved_brand = infer_or_clean_brand(str(prod["canonical_name"]), prod["brand"])
        brand_key = normalize_brand_key(resolved_brand)
        multi_brand_key = _extract_multi_brand_key(str(prod["canonical_name"]), resolved_brand)
        prod_name = str(prod["canonical_name"])
        prod_cat = str(prod["category_slug"])
        prod_base: BaseUnit = prod["base_unit"]  # type: ignore[assignment]
        prod_is_keg = is_large_single_keg(prod_name, prod_cat, prod_base, None)

        by_chain = {}
        for a in aliases:
            by_chain.setdefault(str(a["chain_id"]), []).append(a)

        for ch, alist in sorted(by_chain.items()):
            conflicting: list[sqlite3.Row] = []
            keeping: list[sqlite3.Row] = []
            for a in alist:
                if str(a["match_method"]) == "ean":
                    keeping.append(a)
                    continue
                alias_norm = str(a["raw_name_normalized"])
                alias_clean = _alias_decimal_to_comma(_strip_alias_package(alias_norm))
                alias_brand = infer_or_clean_brand(alias_clean, None)
                parsed_sz = _parse_size_from_alias(alias_norm)
                alias_pkg_sz = parsed_sz[0] if parsed_sz and parsed_sz[2] == prod_base else None
                # V aliasu jsou kolem `x` mezery ("4 x 2 l") – převedeme na `4x2 l`, aby
                # detektor sudu bezpečně poznal multipack lahví.
                alias_for_keg = re.sub(r"(\d)\s+x\s+(\d)", r"\1x\2", alias_norm)
                alias_is_keg = is_large_single_keg(
                    alias_for_keg, prod_cat, prod_base, alias_pkg_sz
                )

                if alias_is_keg != prod_is_keg:
                    conflicting.append(a)
                    continue

                if alias_brand is not None:
                    cand_brand = alias_brand
                elif resolved_brand and (
                    is_private_label_brand(resolved_brand)
                    or _brand_in_alias_matches(alias_norm, brand_key)
                    or (multi_brand_key != brand_key and "+" in multi_brand_key)
                ):
                    cand_brand = resolved_brand
                else:
                    cand_brand = None

                # `package_size_b=None`, protože alias_is_keg už jsme ověřili výše nad původním
                # aliasem se zachovaným zápisem multipacku (`4 x 2 l`).
                sc = score_product_match(
                    name_a=prod_name,
                    brand_a=resolved_brand,
                    category_a=prod_cat,
                    base_unit_a=prod_base,
                    name_b=alias_clean,
                    brand_b=cand_brand,
                    category_b=prod_cat,
                    base_unit_b=prod_base,
                    package_size_a=None,
                    package_size_b=None,
                )
                if sc >= FUZZY_MATCH_THRESHOLD:
                    keeping.append(a)
                else:
                    conflicting.append(a)

            if not conflicting:
                continue

            if not keeping and len(by_chain) >= 2:
                _move_chain_to_new_product(
                    conn,
                    prod=prod,
                    chain_id=ch,
                    aliases_for_chain=conflicting,
                    zone_to_chain=zone_to_chain,
                    now_ts=now_ts,
                    reason="semantic_cross_chain",
                    report=report,
                )
                continue

            chain_zones = [z for z, c in zone_to_chain.items() if c == ch]
            placeholders = ", ".join("?" for _ in chain_zones) if chain_zones else ""
            keeping_sizes: set[float] = set()
            for ka in keeping:
                ksz = _parse_size_from_alias(str(ka["raw_name_normalized"]))
                if ksz and ksz[2] == prod_base:
                    keeping_sizes.add(round(ksz[0], 1))

            for ca in conflicting:
                ca_norm = str(ca["raw_name_normalized"])
                csz = _parse_size_from_alias(ca_norm)
                if (
                    csz
                    and csz[2] == prod_base
                    and round(csz[0], 1) not in keeping_sizes
                    and chain_zones
                ):
                    matched_evs = conn.execute(
                        f"""
                        SELECT id FROM price_events
                        WHERE product_id = ? AND price_zone_id IN ({placeholders})
                          AND package_unit = ? AND ABS(package_size - ?) < 0.5
                        """,
                        (prod_id, *chain_zones, csz[1], csz[0]),
                    ).fetchall()
                    if matched_evs:
                        ca_brand = infer_or_clean_brand(_strip_alias_package(ca_norm), None)
                        if ca_brand is None and resolved_brand and (
                            is_private_label_brand(resolved_brand)
                            or _brand_in_alias_matches(ca_norm, brand_key)
                        ):
                            ca_brand = resolved_brand
                        ca_for_keg = re.sub(r"(\d)\s+x\s+(\d)", r"\1x\2", ca_norm)
                        keg_name = (
                            f"{prod_name} ({round(csz[0] / 1000.0)} l sud)"
                            if is_large_single_keg(ca_for_keg, prod_cat, prod_base, csz[0])
                            else None
                        )
                        new_id, new_name = _ensure_split_target_product(
                            conn,
                            source_prod=prod,
                            alias_norm=ca_norm,
                            target_chain_id=ch,
                            target_brand=ca_brand,
                            package_size=csz[0],
                            package_unit=csz[1],
                            base_unit=csz[2],
                            now_ts=now_ts,
                            preferred_name=keg_name,
                        )
                        conn.execute(
                            "UPDATE product_aliases SET product_id = ?, match_method = 'exact', "
                            "confidence = 1.0 WHERE id = ?",
                            (new_id, int(ca["id"])),
                        )
                        ev_ids = [int(r["id"]) for r in matched_evs]
                        ev_ph = ", ".join("?" for _ in ev_ids)
                        conn.execute(
                            f"UPDATE price_events SET product_id = ? WHERE id IN ({ev_ph})",
                            (new_id, *ev_ids),
                        )
                        report.same_chain_events_split += len(ev_ids)
                        report.details.append(
                            f"[SPLIT/size] '{prod_name}' ({ch}): alias '{ca_norm}' "
                            f"({len(ev_ids)} událostí) -> '{new_name}'"
                        )
                        continue

                conn.execute("DELETE FROM product_aliases WHERE id = ?", (int(ca["id"]),))
                report.stale_aliases_removed += 1
                report.details.append(
                    f"[DROP_ALIAS] '{prod_name}' ({ch}): odstraněn konfliktní alias '{ca_norm}'"
                )

        _repair_source_name_if_stale(conn, prod_id, now_ts, report)


def _phase3_canonicalize_brands(
    conn: sqlite3.Connection,
    now_ts: str,
    report: ReconcileReport,
) -> None:
    """Sjednotí názvy značek v tabulce `products` podle rozšířeného slovníku Matcheru v3."""
    rows = conn.execute("SELECT id, canonical_name, brand FROM products").fetchall()
    for row in rows:
        old_name = str(row["canonical_name"])
        old_brand = row["brand"]
        new_brand = infer_or_clean_brand(old_name, old_brand)
        if new_brand == old_brand:
            continue
        new_name = clean_canonical_name(old_name, brand=new_brand)
        conn.execute(
            "UPDATE products SET brand = ?, canonical_name = ?, updated_at = ? WHERE id = ?",
            (new_brand, new_name, now_ts, str(row["id"])),
        )
        report.brands_canonicalized += 1
        if report.brands_canonicalized <= 40:
            report.details.append(
                f"[BRAND] '{old_name}' ({old_brand!r} -> {new_brand!r})"
            )


def _pick_survivor(
    prods: list[sqlite3.Row],
    event_counts: dict[str, int],
) -> sqlite3.Row:
    return max(
        prods,
        key=lambda p: (
            1 if str(p["id"]).startswith("ean_") else 0,
            event_counts.get(str(p["id"]), 0),
            1 if str(p["canonical_name"]) != str(p["canonical_name"]).upper() else 0,
            -len(str(p["canonical_name"])),
            str(p["id"]),
        ),
    )


def _phase4_merge_true_duplicates(
    conn: sqlite3.Connection,
    now_ts: str,
    report: ReconcileReport,
) -> None:
    """Sloučí skutečné duplicity zachycené Matcherem v3 (včetně cross-category značek)."""
    rows = conn.execute("SELECT * FROM products ORDER BY id ASC").fetchall()
    ev_counts = {
        str(r["product_id"]): int(r["cnt"])
        for r in conn.execute(
            "SELECT product_id, COUNT(*) AS cnt FROM price_events GROUP BY product_id"
        ).fetchall()
    }
    chains_map: dict[str, set[str]] = {}
    for r in conn.execute("SELECT product_id, chain_id FROM product_aliases").fetchall():
        chains_map.setdefault(str(r["product_id"]), set()).add(str(r["chain_id"]))
    for r in conn.execute(
        """
        SELECT DISTINCT pe.product_id, pz.chain_id
        FROM price_events pe JOIN price_zones pz ON pz.id = pe.price_zone_id
        """
    ).fetchall():
        chains_map.setdefault(str(r["product_id"]), set()).add(str(r["chain_id"]))

    buckets: dict[tuple[str, str], list[sqlite3.Row]] = {}
    for row in rows:
        b_key = _extract_multi_brand_key(str(row["canonical_name"]), row["brand"])
        buckets.setdefault((str(row["base_unit"]), b_key), []).append(row)

    parent: dict[str, str] = {str(r["id"]): str(r["id"]) for r in rows}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: str, b: str) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    by_id = {str(r["id"]): r for r in rows}

    for (_base_unit, _brand_key), group in buckets.items():
        if len(group) < 2:
            continue
        n = len(group)
        for i in range(n):
            pa = group[i]
            id_a = str(pa["id"])
            chains_a = chains_map.get(id_a, set())
            for j in range(i + 1, n):
                pb = group[j]
                id_b = str(pb["id"])
                if find(id_a) == find(id_b):
                    continue
                chains_b = chains_map.get(id_b, set())
                # U privátních značek nesmíme sloučit dva různé řetězce
                if is_private_label_brand(pa["brand"]):
                    if chains_a and chains_b and chains_a != chains_b:
                        continue
                # Dva různé EAN kódy nikdy neslučujeme
                if (
                    pa["ean_primary"]
                    and pb["ean_primary"]
                    and str(pa["ean_primary"]) != str(pb["ean_primary"])
                ):
                    continue

                ch_a = next(iter(chains_a)) if chains_a else None
                ch_b = (
                    next(iter(chains_b - {ch_a}))
                    if (ch_a and (chains_b - {ch_a}))
                    else (next(iter(chains_b)) if chains_b else None)
                )
                sc = score_product_match(
                    name_a=str(pa["canonical_name"]),
                    brand_a=pa["brand"],
                    category_a=str(pa["category_slug"]),
                    base_unit_a=pa["base_unit"],  # type: ignore[arg-type]
                    name_b=str(pb["canonical_name"]),
                    brand_b=pb["brand"],
                    category_b=str(pb["category_slug"]),
                    base_unit_b=pb["base_unit"],  # type: ignore[arg-type]
                    chain_a=ch_a,
                    chain_b=ch_b,
                    package_size_a=float(pa["current_package_size"]),
                    package_size_b=float(pb["current_package_size"]),
                )
                if sc >= FUZZY_MATCH_THRESHOLD:
                    union(id_a, id_b)

    clusters: dict[str, list[sqlite3.Row]] = {}
    for row in rows:
        pid = str(row["id"])
        clusters.setdefault(find(pid), []).append(by_id[pid])

    for members in clusters.values():
        if len(members) < 2:
            continue
        survivor = _pick_survivor(members, ev_counts)
        surv_id = str(survivor["id"])
        surv_ean = survivor["ean_primary"]
        for dup in members:
            dup_id = str(dup["id"])
            if dup_id == surv_id:
                continue
            if not surv_ean and dup["ean_primary"]:
                surv_ean = dup["ean_primary"]
                conn.execute(
                    "UPDATE products SET ean_primary = NULL WHERE id = ?", (dup_id,)
                )
                conn.execute(
                    "UPDATE products SET ean_primary = ?, updated_at = ? WHERE id = ?",
                    (surv_ean, now_ts, surv_id),
                )
            # Přesuneme aliasy (při konfliktu UNIQUE ponecháme ten u přeživšího)
            dup_aliases = conn.execute(
                "SELECT id, chain_id, raw_name_normalized FROM product_aliases "
                "WHERE product_id = ?",
                (dup_id,),
            ).fetchall()
            for da in dup_aliases:
                conflict = conn.execute(
                    "SELECT 1 FROM product_aliases "
                    "WHERE chain_id = ? AND raw_name_normalized = ? AND product_id = ?",
                    (str(da["chain_id"]), str(da["raw_name_normalized"]), surv_id),
                ).fetchone()
                if conflict:
                    conn.execute("DELETE FROM product_aliases WHERE id = ?", (int(da["id"]),))
                else:
                    conn.execute(
                        "UPDATE product_aliases SET product_id = ? WHERE id = ?",
                        (surv_id, int(da["id"])),
                    )
            # Přesuneme všechny cenové události (včetně všech účtenkových záznamů beze ztráty)
            conn.execute(
                "UPDATE price_events SET product_id = ? WHERE product_id = ?",
                (surv_id, dup_id),
            )
            conn.execute("DELETE FROM products WHERE id = ?", (dup_id,))
            report.duplicates_merged += 1
            report.details.append(
                f"[MERGE] '{dup['canonical_name']}' ({dup['category_slug']}, {dup_id}) "
                f"-> '{survivor['canonical_name']}' ({survivor['category_slug']}, {surv_id})"
            )


def _refresh_sizes_and_prune_orphans(
    conn: sqlite3.Connection,
    now_ts: str,
    report: ReconcileReport,
) -> None:
    """Smaže prázdné produkty bez událostí a obnoví `current_package_size` z poslední události."""
    orphans = conn.execute(
        """
        SELECT id, canonical_name FROM products p
        WHERE NOT EXISTS (SELECT 1 FROM price_events pe WHERE pe.product_id = p.id)
        """
    ).fetchall()
    for orph in orphans:
        conn.execute("DELETE FROM products WHERE id = ?", (str(orph["id"]),))
        report.orphans_deleted += 1

    # Aktualizace aktuální velikosti balení u přeživších produktů
    for row in conn.execute("SELECT id FROM products").fetchall():
        pid = str(row["id"])
        latest = conn.execute(
            """
            SELECT package_size, package_unit FROM price_events
            WHERE product_id = ? AND is_per_100g = 0
            ORDER BY valid_from DESC, id DESC LIMIT 1
            """,
            (pid,),
        ).fetchone()
        if latest is None:
            latest = conn.execute(
                """
                SELECT package_size, package_unit FROM price_events
                WHERE product_id = ?
                ORDER BY valid_from DESC, id DESC LIMIT 1
                """,
                (pid,),
            ).fetchone()
        if latest is not None:
            conn.execute(
                """
                UPDATE products SET current_package_size = ?, current_package_unit = ?,
                    updated_at = ?
                WHERE id = ?
                """,
                (float(latest["package_size"]), str(latest["package_unit"]), now_ts, pid),
            )


def reconcile_database_with_matcher_v3(
    db: KompasDB,
    *,
    dry_run: bool = True,
) -> ReconcileReport:
    """Spustí bezpečné, atomické sjednocení databáze Matcherem v3 (v `dry_run` provede ROLLBACK)."""
    conn = db.connection
    now_ts = utc_now_iso()
    report = ReconcileReport(dry_run=dry_run)
    report.products_before = int(conn.execute("SELECT COUNT(*) FROM products").fetchone()[0])
    report.receipt_events_before = int(
        conn.execute(
            "SELECT COUNT(*) FROM price_events WHERE price_type = 'receipt_regular'"
        ).fetchone()[0]
    )

    zone_to_chain = _get_zone_to_chain(conn)
    try:
        conn.execute("BEGIN")
        _phase1_fix_roll_meter_events(conn, zone_to_chain, report)
        _phase2_split_false_merges(conn, zone_to_chain, now_ts, report)
        _phase3_canonicalize_brands(conn, now_ts, report)
        _phase4_merge_true_duplicates(conn, now_ts, report)
        _refresh_sizes_and_prune_orphans(conn, now_ts, report)

        report.products_after = int(conn.execute("SELECT COUNT(*) FROM products").fetchone()[0])
        report.receipt_events_after = int(
            conn.execute(
                "SELECT COUNT(*) FROM price_events WHERE price_type = 'receipt_regular'"
            ).fetchone()[0]
        )

        if dry_run:
            conn.rollback()
        else:
            conn.commit()
    except Exception:
        conn.rollback()
        raise

    return report
