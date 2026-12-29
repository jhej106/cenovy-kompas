"""SQLite databáze projektu Cenový Kompas (WAL režim, Delta ukládání, rozpočtová kniha).

PROČ POUŽÍVÁME SQLITE + DELTA UKLÁDÁNÍ:
1. SQLite je jeden obyčejný soubor na disku – nevyžaduje žádný placený databázový server
   v cloudu (provoz 0 Kč) a lze ho bezpečně verzovat či kešovat v GitHub Actions.
2. Režim WAL (Write-Ahead Logging) zrychluje zápisy a brání poškození souboru.
3. Delta ukládání (Run-Length Encoding intervalů) znamená, že když robot běží 2× denně
   a vidí stále týž leták se stejnou cenou, nevytváří zbytečné duplicitní řádky,
   ale jen potvrdí `last_verified_at` (případně prodlouží `valid_to`).
"""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any, Literal

from kompas.models import MatchMethod, PriceEvent, ProductRecord, SourceChannel

DeltaAction = Literal["inserted", "merged", "inserted_after_closing"]

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS chains (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_code TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    loyalty_program_name TEXT
);

CREATE TABLE IF NOT EXISTS price_zones (
    id TEXT PRIMARY KEY,
    chain_id TEXT NOT NULL REFERENCES chains(id) ON DELETE CASCADE,
    zone_name TEXT NOT NULL,
    format_type TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
    id TEXT PRIMARY KEY,
    chain_id TEXT NOT NULL REFERENCES chains(id) ON DELETE CASCADE,
    price_zone_id TEXT NOT NULL REFERENCES price_zones(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    street TEXT NOT NULL,
    city TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    lat REAL,
    lon REAL
);

CREATE TABLE IF NOT EXISTS ingested_flyers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chain_id TEXT NOT NULL REFERENCES chains(id) ON DELETE CASCADE,
    price_zone_id TEXT NOT NULL REFERENCES price_zones(id) ON DELETE CASCADE,
    flyer_sha256 TEXT NOT NULL,
    source_channel TEXT NOT NULL,
    source_etag TEXT,
    valid_from TEXT NOT NULL,
    valid_to TEXT NOT NULL,
    page_count INTEGER NOT NULL,
    items_extracted INTEGER NOT NULL,
    items_approved INTEGER NOT NULL,
    items_quarantined INTEGER NOT NULL,
    processed_at TEXT NOT NULL,
    UNIQUE(price_zone_id, flyer_sha256)
);

CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    canonical_name TEXT NOT NULL,
    brand TEXT,
    category_slug TEXT NOT NULL,
    ean_primary TEXT,
    current_package_size REAL NOT NULL,
    current_package_unit TEXT NOT NULL,
    base_unit TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_aliases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chain_id TEXT NOT NULL REFERENCES chains(id) ON DELETE CASCADE,
    raw_name_normalized TEXT NOT NULL,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    match_method TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 1.0,
    UNIQUE(chain_id, raw_name_normalized)
);

CREATE TABLE IF NOT EXISTS price_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    price_zone_id TEXT NOT NULL REFERENCES price_zones(id) ON DELETE CASCADE,
    flyer_id INTEGER REFERENCES ingested_flyers(id) ON DELETE SET NULL,
    price_czk REAL NOT NULL CHECK (price_czk > 0),
    loyalty_price_czk REAL CHECK (loyalty_price_czk > 0),
    unit_price_czk REAL NOT NULL CHECK (unit_price_czk > 0),
    loyalty_unit_price_czk REAL CHECK (loyalty_unit_price_czk > 0),
    package_size REAL NOT NULL CHECK (package_size > 0),
    package_unit TEXT NOT NULL,
    is_per_100g INTEGER NOT NULL DEFAULT 0,
    min_quantity INTEGER NOT NULL DEFAULT 1,
    loyalty_only INTEGER NOT NULL DEFAULT 0,
    price_type TEXT NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    last_verified_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_budget_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_timestamp TEXT NOT NULL,
    month_key TEXT NOT NULL,
    stage TEXT NOT NULL,
    model_name TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    estimated_cost_czk REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS quarantine_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    chain_id TEXT NOT NULL,
    price_zone_id TEXT NOT NULL,
    raw_payload_json TEXT NOT NULL,
    stage_failed TEXT NOT NULL,
    reason TEXT NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_price_events_lookup
    ON price_events(product_id, price_zone_id, valid_from DESC);
CREATE INDEX IF NOT EXISTS idx_price_events_active
    ON price_events(price_zone_id, valid_to);
CREATE INDEX IF NOT EXISTS idx_budget_month
    ON ai_budget_ledger(month_key);
CREATE INDEX IF NOT EXISTS idx_products_ean
    ON products(ean_primary);
"""


def utc_now_iso() -> str:
    """Vrátí aktuální UTC čas v čitelném ISO-8601 formátu."""
    return datetime.now(UTC).replace(microsecond=0).isoformat()


def _floats_equal(a: float | None, b: float | None, tol: float = 0.01) -> bool:
    """Porovná dvě volitelné ceny nebo gramáže s tolerancí 1 haléře."""
    if a is None and b is None:
        return True
    if a is None or b is None:
        return False
    return abs(a - b) < tol


def _parse_iso_date(value: str | None) -> date | None:
    if value is None:
        return None
    return date.fromisoformat(value[:10])


def _intervals_overlap_or_touch(
    old_from_str: str,
    old_to_str: str | None,
    new_from_str: str,
    new_to_str: str | None,
) -> bool:
    """Zjistí, zda se dva intervaly překrývají nebo na sebe plynule navazují (+1 den)."""
    old_from = date.fromisoformat(old_from_str[:10])
    old_to = _parse_iso_date(old_to_str) or date.max
    new_from = date.fromisoformat(new_from_str[:10])
    new_to = _parse_iso_date(new_to_str) or date.max

    old_to_plus_one = old_to if old_to == date.max else old_to + timedelta(days=1)
    new_to_plus_one = new_to if new_to == date.max else new_to + timedelta(days=1)
    return old_from <= new_to_plus_one and new_from <= old_to_plus_one


def _intervals_strictly_overlap(
    old_from_str: str,
    old_to_str: str | None,
    new_from_str: str,
    new_to_str: str | None,
) -> bool:
    """Zjistí, zda se dva intervaly skutečně kryjí alespoň v jednom kalendářním dni."""
    old_from = date.fromisoformat(old_from_str[:10])
    old_to = _parse_iso_date(old_to_str) or date.max
    new_from = date.fromisoformat(new_from_str[:10])
    new_to = _parse_iso_date(new_to_str) or date.max
    return old_from <= new_to and new_from <= old_to


class KompasDB:
    """Bezpečná obálka nad SQLite databází s cizími klíči, WAL režimem a Delta zápisem."""

    def __init__(self, db_path: Path | str) -> None:
        self.db_path = Path(db_path)
        if str(self.db_path) != ":memory:":
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(self.db_path))
        self._conn.row_factory = sqlite3.Row
        self._configure_pragmas()

    def _configure_pragmas(self) -> None:
        self._conn.execute("PRAGMA foreign_keys = ON;")
        self._conn.execute("PRAGMA journal_mode = WAL;")
        self._conn.execute("PRAGMA synchronous = NORMAL;")
        self._conn.execute("PRAGMA busy_timeout = 5000;")

    @property
    def connection(self) -> sqlite3.Connection:
        return self._conn

    def close(self) -> None:
        if str(self.db_path) != ":memory:":
            try:
                self._conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
            except sqlite3.Error:
                pass
        self._conn.close()

    def __enter__(self) -> KompasDB:
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        """Atomická transakce – při chybě vše automaticky vrátí zpět (ROLLBACK)."""
        try:
            yield self._conn
            self._conn.commit()
        except Exception:
            self._conn.rollback()
            raise

    def initialize(self, extra_branches_path: Path | None = None) -> None:
        """Vytvoří tabulky, indexy a naplní číselníky 5 řetězců, zón a poboček."""
        with self.transaction() as conn:
            conn.executescript(SCHEMA_SQL)
        self.seed_registry(extra_branches_path=extra_branches_path)

    def seed_registry(self, extra_branches_path: Path | None = None) -> None:
        """Idempotentně synchronizuje řetězce, cenové zóny a pobočky do SQLite."""
        from kompas.adapters.chains_registry import CHAINS, PRICE_ZONES, load_all_branches

        branches = load_all_branches(extra_branches_path=extra_branches_path)
        with self.transaction() as conn:
            for chain in CHAINS:
                conn.execute(
                    """
                    INSERT INTO chains (id, name, short_code, accent_color, loyalty_program_name)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name = excluded.name,
                        short_code = excluded.short_code,
                        accent_color = excluded.accent_color,
                        loyalty_program_name = excluded.loyalty_program_name
                    """,
                    (
                        chain.id,
                        chain.name,
                        chain.short_code,
                        chain.accent_color,
                        chain.loyalty_program_name,
                    ),
                )
            for zone in PRICE_ZONES:
                conn.execute(
                    """
                    INSERT INTO price_zones (id, chain_id, zone_name, format_type)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        chain_id = excluded.chain_id,
                        zone_name = excluded.zone_name,
                        format_type = excluded.format_type
                    """,
                    (zone.id, zone.chain_id, zone.zone_name, zone.format_type),
                )
            for branch in branches:
                conn.execute(
                    """
                    INSERT INTO branches (
                        id, chain_id, price_zone_id, name, street, city, postal_code, lat, lon
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        chain_id = excluded.chain_id,
                        price_zone_id = excluded.price_zone_id,
                        name = excluded.name,
                        street = excluded.street,
                        city = excluded.city,
                        postal_code = excluded.postal_code,
                        lat = excluded.lat,
                        lon = excluded.lon
                    """,
                    (
                        branch.id,
                        branch.chain_id,
                        branch.price_zone_id,
                        branch.name,
                        branch.street,
                        branch.city,
                        branch.postal_code,
                        branch.lat,
                        branch.lon,
                    ),
                )

    # ------------------------------------------------------------------
    # EVIDENCE ZPRACOVANÝCH LETÁKŮ (ochrana před duplicitním voláním AI)
    # ------------------------------------------------------------------
    def is_flyer_ingested(self, price_zone_id: str, flyer_sha256: str) -> bool:
        """Zjistí, zda už byl leták se stejným SHA-256 otiskem pro tuto zónu zpracován."""
        row = self._conn.execute(
            """
            SELECT 1 FROM ingested_flyers
            WHERE price_zone_id = ? AND flyer_sha256 = ?
            LIMIT 1
            """,
            (price_zone_id, flyer_sha256),
        ).fetchone()
        return row is not None

    def find_ingested_flyer_by_hash(self, flyer_sha256: str) -> dict[str, Any] | None:
        """Najde libovolný již zpracovaný leták se stejným SHA-256 (např. jiný region Kauflandu)."""
        row = self._conn.execute(
            """
            SELECT * FROM ingested_flyers
            WHERE flyer_sha256 = ?
            ORDER BY id ASC
            LIMIT 1
            """,
            (flyer_sha256,),
        ).fetchone()
        return dict(row) if row is not None else None

    def record_ingested_flyer(
        self,
        *,
        chain_id: str,
        price_zone_id: str,
        flyer_sha256: str,
        source_channel: SourceChannel,
        valid_from: str,
        valid_to: str,
        page_count: int,
        items_extracted: int,
        items_approved: int,
        items_quarantined: int,
        source_etag: str | None = None,
        processed_at: str | None = None,
    ) -> int:
        """Zapíše metadata zpracovaného letáku (nikdy samotný PDF soubor!)."""
        ts = processed_at or utc_now_iso()
        with self.transaction() as conn:
            cur = conn.execute(
                """
                INSERT INTO ingested_flyers (
                    chain_id, price_zone_id, flyer_sha256, source_channel, source_etag,
                    valid_from, valid_to, page_count, items_extracted,
                    items_approved, items_quarantined, processed_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    chain_id,
                    price_zone_id,
                    flyer_sha256,
                    source_channel,
                    source_etag,
                    valid_from,
                    valid_to,
                    page_count,
                    items_extracted,
                    items_approved,
                    items_quarantined,
                    ts,
                ),
            )
            return int(cur.lastrowid)

    # ------------------------------------------------------------------
    # KATALOG PRODUKTŮ A ALIASŮ
    # ------------------------------------------------------------------
    def upsert_product(self, product: ProductRecord) -> None:
        with self.transaction() as conn:
            conn.execute(
                """
                INSERT INTO products (
                    id, canonical_name, brand, category_slug, ean_primary,
                    current_package_size, current_package_unit, base_unit,
                    created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    canonical_name = excluded.canonical_name,
                    brand = COALESCE(excluded.brand, products.brand),
                    ean_primary = COALESCE(excluded.ean_primary, products.ean_primary),
                    current_package_size = excluded.current_package_size,
                    current_package_unit = excluded.current_package_unit,
                    base_unit = excluded.base_unit,
                    updated_at = excluded.updated_at
                """,
                (
                    product.id,
                    product.canonical_name,
                    product.brand,
                    product.category_slug,
                    product.ean_primary,
                    product.current_package_size,
                    product.current_package_unit,
                    product.base_unit,
                    product.created_at,
                    product.updated_at,
                ),
            )

    def get_product_by_id(self, product_id: str) -> ProductRecord | None:
        row = self._conn.execute(
            "SELECT * FROM products WHERE id = ?", (product_id,)
        ).fetchone()
        return ProductRecord(**dict(row)) if row is not None else None

    def get_product_by_ean(self, ean: str) -> ProductRecord | None:
        row = self._conn.execute(
            "SELECT * FROM products WHERE ean_primary = ? LIMIT 1", (ean,)
        ).fetchone()
        return ProductRecord(**dict(row)) if row is not None else None

    def list_products_by_category(self, category_slug: str) -> list[ProductRecord]:
        rows = self._conn.execute(
            "SELECT * FROM products WHERE category_slug = ? ORDER BY canonical_name ASC",
            (category_slug,),
        ).fetchall()
        return [ProductRecord(**dict(row)) for row in rows]

    def list_products_by_categories(
        self, category_slugs: list[str] | tuple[str, ...]
    ) -> list[ProductRecord]:
        unique = tuple(dict.fromkeys(category_slugs))
        if not unique:
            return []
        if len(unique) == 1:
            return self.list_products_by_category(unique[0])
        placeholders = ", ".join("?" for _ in unique)
        rows = self._conn.execute(
            f"SELECT * FROM products WHERE category_slug IN ({placeholders}) "
            "ORDER BY canonical_name ASC",
            unique,
        ).fetchall()
        return [ProductRecord(**dict(row)) for row in rows]

    def get_product_chains_map(
        self, product_ids: list[str] | None = None
    ) -> dict[str, set[str]]:
        """Vrátí mapu `product_id -> množina chain_id` z aliasů i cenových událostí."""
        result: dict[str, set[str]] = {}
        if product_ids is not None:
            unique_ids = list(dict.fromkeys(product_ids))
            if not unique_ids:
                return result
            # Rozdělíme na dávky kvůli limitu počtu SQLite parametrů
            for start in range(0, len(unique_ids), 500):
                chunk = unique_ids[start : start + 500]
                placeholders = ", ".join("?" for _ in chunk)
                for row in self._conn.execute(
                    f"SELECT product_id, chain_id FROM product_aliases "
                    f"WHERE product_id IN ({placeholders})",
                    chunk,
                ).fetchall():
                    result.setdefault(str(row["product_id"]), set()).add(
                        str(row["chain_id"])
                    )
                for row in self._conn.execute(
                    f"""
                    SELECT DISTINCT pe.product_id, pz.chain_id
                    FROM price_events pe
                    JOIN price_zones pz ON pz.id = pe.price_zone_id
                    WHERE pe.product_id IN ({placeholders})
                    """,
                    chunk,
                ).fetchall():
                    result.setdefault(str(row["product_id"]), set()).add(
                        str(row["chain_id"])
                    )
            return result

        for row in self._conn.execute(
            "SELECT product_id, chain_id FROM product_aliases"
        ).fetchall():
            result.setdefault(str(row["product_id"]), set()).add(str(row["chain_id"]))
        for row in self._conn.execute(
            """
            SELECT DISTINCT pe.product_id, pz.chain_id
            FROM price_events pe
            JOIN price_zones pz ON pz.id = pe.price_zone_id
            """
        ).fetchall():
            result.setdefault(str(row["product_id"]), set()).add(str(row["chain_id"]))
        return result

    def list_all_products(self) -> list[ProductRecord]:
        rows = self._conn.execute(
            "SELECT * FROM products ORDER BY canonical_name ASC"
        ).fetchall()
        return [ProductRecord(**dict(row)) for row in rows]

    def find_alias_product_id(
        self, chain_id: str, raw_name_normalized: str
    ) -> str | None:
        row = self._conn.execute(
            """
            SELECT product_id FROM product_aliases
            WHERE chain_id = ? AND raw_name_normalized = ?
            LIMIT 1
            """,
            (chain_id, raw_name_normalized),
        ).fetchone()
        return str(row["product_id"]) if row is not None else None

    def upsert_alias(
        self,
        *,
        chain_id: str,
        raw_name_normalized: str,
        product_id: str,
        match_method: MatchMethod,
        confidence: float = 1.0,
    ) -> None:
        with self.transaction() as conn:
            conn.execute(
                """
                INSERT INTO product_aliases (
                    chain_id, raw_name_normalized, product_id, match_method, confidence
                )
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(chain_id, raw_name_normalized) DO UPDATE SET
                    product_id = excluded.product_id,
                    match_method = excluded.match_method,
                    confidence = excluded.confidence
                """,
                (
                    chain_id,
                    raw_name_normalized,
                    product_id,
                    match_method,
                    confidence,
                ),
            )

    # ------------------------------------------------------------------
    # DELTA UKLÁDÁNÍ CENOVÝCH UDÁLOSTÍ (Run-Length Encoding)
    # ------------------------------------------------------------------
    def upsert_price_event(self, event: PriceEvent) -> tuple[int, DeltaAction]:
        """Uloží cenovou událost s Delta slučováním totožných navazujících cen.

        1. Pokud pro stejný produkt, zónu a typ ceny existuje překrývající se nebo
           bezprostředně navazující interval s totožnou cenou, věrnostní cenou,
           gramáží i minimálním počtem kusů, nový řádek se NEVKLÁDÁ – pouze se
           aktualizuje `last_verified_at` a případně rozšíří `valid_from` / `valid_to`.
        2. Pokud se v překrývajícím se období cena nebo gramáž změnila (a nový interval
           začíná později než starý), starý interval se čistě uzavře ke dni před
           začátkem nového a vloží se nový záznam.
        """
        existing_rows = self._conn.execute(
            """
            SELECT * FROM price_events
            WHERE product_id = ? AND price_zone_id = ? AND price_type = ?
            ORDER BY valid_from DESC, id DESC
            """,
            (event.product_id, event.price_zone_id, event.price_type),
        ).fetchall()

        for row in existing_rows:
            same_values = (
                _floats_equal(float(row["price_czk"]), event.price_czk)
                and _floats_equal(
                    float(row["loyalty_price_czk"])
                    if row["loyalty_price_czk"] is not None
                    else None,
                    event.loyalty_price_czk,
                )
                and _floats_equal(float(row["package_size"]), event.package_size)
                and str(row["package_unit"]) == event.package_unit
                and int(row["is_per_100g"]) == int(event.is_per_100g)
                and int(row["min_quantity"]) == event.min_quantity
                and int(row["loyalty_only"]) == int(event.loyalty_only)
            )

            if same_values and _intervals_overlap_or_touch(
                str(row["valid_from"]),
                row["valid_to"],
                event.valid_from,
                event.valid_to,
            ):
                merged_from = min(str(row["valid_from"])[:10], event.valid_from[:10])
                if row["valid_to"] is None or event.valid_to is None:
                    merged_to: str | None = None
                else:
                    merged_to = max(str(row["valid_to"])[:10], event.valid_to[:10])

                with self.transaction() as conn:
                    conn.execute(
                        """
                        UPDATE price_events
                        SET valid_from = ?,
                            valid_to = ?,
                            last_verified_at = ?,
                            flyer_id = COALESCE(?, flyer_id)
                        WHERE id = ?
                        """,
                        (
                            merged_from,
                            merged_to,
                            event.last_verified_at,
                            event.flyer_id,
                            int(row["id"]),
                        ),
                    )
                return int(row["id"]), "merged"

        # Zjistíme, zda některý starší otevřený/překrývající se interval s JINOU cenou
        # nepotřebuje uzavřít ke dni před nástupem nové ceny
        closed_any = False
        new_start = date.fromisoformat(event.valid_from[:10])
        with self.transaction() as conn:
            for row in existing_rows:
                old_start = date.fromisoformat(str(row["valid_from"])[:10])
                if old_start < new_start and _intervals_strictly_overlap(
                    str(row["valid_from"]),
                    row["valid_to"],
                    event.valid_from,
                    event.valid_to,
                ):
                    closed_until = (new_start - timedelta(days=1)).isoformat()
                    conn.execute(
                        """
                        UPDATE price_events
                        SET valid_to = ?, last_verified_at = ?
                        WHERE id = ?
                        """,
                        (closed_until, event.last_verified_at, int(row["id"])),
                    )
                    closed_any = True

            cur = conn.execute(
                """
                INSERT INTO price_events (
                    product_id, price_zone_id, flyer_id,
                    price_czk, loyalty_price_czk, unit_price_czk, loyalty_unit_price_czk,
                    package_size, package_unit, is_per_100g, min_quantity, loyalty_only,
                    price_type, valid_from, valid_to, last_verified_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event.product_id,
                    event.price_zone_id,
                    event.flyer_id,
                    event.price_czk,
                    event.loyalty_price_czk,
                    event.unit_price_czk,
                    event.loyalty_unit_price_czk,
                    event.package_size,
                    event.package_unit,
                    int(event.is_per_100g),
                    event.min_quantity,
                    int(event.loyalty_only),
                    event.price_type,
                    event.valid_from[:10],
                    event.valid_to[:10] if event.valid_to else None,
                    event.last_verified_at,
                ),
            )
            new_id = int(cur.lastrowid)

            # Pokud nejde o 100g pultový výsek a jde o nejnovější záznam produktu,
            # aktualizujeme aktuální velikost balení v tabulce `products`.
            if not event.is_per_100g:
                latest_row = conn.execute(
                    """
                    SELECT valid_from FROM price_events
                    WHERE product_id = ? AND is_per_100g = 0
                    ORDER BY valid_from DESC, id DESC
                    LIMIT 1
                    """,
                    (event.product_id,),
                ).fetchone()
                if latest_row and str(latest_row["valid_from"]) <= event.valid_from[:10]:
                    conn.execute(
                        """
                        UPDATE products
                        SET current_package_size = ?,
                            current_package_unit = ?,
                            updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            event.package_size,
                            event.package_unit,
                            event.last_verified_at,
                            event.product_id,
                        ),
                    )

        return new_id, ("inserted_after_closing" if closed_any else "inserted")

    def get_price_history(
        self,
        product_id: str,
        *,
        price_zone_id: str | None = None,
        since_date: str | None = None,
    ) -> list[PriceEvent]:
        """Vrátí chronologickou historii cen produktu (od nejstarší po nejnovější)."""
        clauses = ["product_id = ?"]
        params: list[Any] = [product_id]
        if price_zone_id is not None:
            clauses.append("price_zone_id = ?")
            params.append(price_zone_id)
        if since_date is not None:
            clauses.append("(valid_to IS NULL OR valid_to >= ?)")
            params.append(since_date[:10])

        where_sql = " AND ".join(clauses)
        rows = self._conn.execute(
            f"""
            SELECT * FROM price_events
            WHERE {where_sql}
            ORDER BY valid_from ASC, id ASC
            """,
            params,
        ).fetchall()
        return [
            PriceEvent(
                id=int(r["id"]),
                product_id=str(r["product_id"]),
                price_zone_id=str(r["price_zone_id"]),
                flyer_id=int(r["flyer_id"]) if r["flyer_id"] is not None else None,
                price_czk=float(r["price_czk"]),
                loyalty_price_czk=(
                    float(r["loyalty_price_czk"])
                    if r["loyalty_price_czk"] is not None
                    else None
                ),
                unit_price_czk=float(r["unit_price_czk"]),
                loyalty_unit_price_czk=(
                    float(r["loyalty_unit_price_czk"])
                    if r["loyalty_unit_price_czk"] is not None
                    else None
                ),
                package_size=float(r["package_size"]),
                package_unit=r["package_unit"],
                is_per_100g=bool(r["is_per_100g"]),
                min_quantity=int(r["min_quantity"]),
                loyalty_only=bool(r["loyalty_only"]),
                price_type=r["price_type"],
                valid_from=str(r["valid_from"]),
                valid_to=str(r["valid_to"]) if r["valid_to"] is not None else None,
                last_verified_at=str(r["last_verified_at"]),
            )
            for r in rows
        ]

    # ------------------------------------------------------------------
    # ROZPOČTOVÁ KNIHA AI A KARANTÉNA
    # ------------------------------------------------------------------
    def record_ai_usage(
        self,
        *,
        stage: Literal["vision_flyer", "quality_referee"],
        model_name: str,
        input_tokens: int,
        output_tokens: int,
        estimated_cost_czk: float,
        run_timestamp: str | None = None,
    ) -> int:
        ts = run_timestamp or utc_now_iso()
        month_key = ts[:7]
        with self.transaction() as conn:
            cur = conn.execute(
                """
                INSERT INTO ai_budget_ledger (
                    run_timestamp, month_key, stage, model_name,
                    input_tokens, output_tokens, estimated_cost_czk
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ts,
                    month_key,
                    stage,
                    model_name,
                    input_tokens,
                    output_tokens,
                    estimated_cost_czk,
                ),
            )
            return int(cur.lastrowid)

    def get_monthly_ai_cost_czk(self, month_key: str) -> float:
        row = self._conn.execute(
            """
            SELECT COALESCE(SUM(estimated_cost_czk), 0.0) AS total_czk
            FROM ai_budget_ledger
            WHERE month_key = ?
            """,
            (month_key,),
        ).fetchone()
        return float(row["total_czk"]) if row is not None else 0.0

    def enqueue_quarantine(
        self,
        *,
        chain_id: str,
        price_zone_id: str,
        raw_payload: dict[str, Any],
        stage_failed: str,
        reason: str,
        created_at: str | None = None,
    ) -> int:
        ts = created_at or utc_now_iso()
        payload_json = json.dumps(raw_payload, ensure_ascii=False, sort_keys=True)
        with self.transaction() as conn:
            cur = conn.execute(
                """
                INSERT INTO quarantine_queue (
                    created_at, chain_id, price_zone_id,
                    raw_payload_json, stage_failed, reason, resolved
                )
                VALUES (?, ?, ?, ?, ?, ?, 0)
                """,
                (ts, chain_id, price_zone_id, payload_json, stage_failed, reason),
            )
            return int(cur.lastrowid)

    def list_quarantine(self, *, unresolved_only: bool = True) -> list[dict[str, Any]]:
        sql = "SELECT * FROM quarantine_queue"
        if unresolved_only:
            sql += " WHERE resolved = 0"
        sql += " ORDER BY id DESC"
        rows = self._conn.execute(sql).fetchall()
        return [dict(r) for r in rows]
