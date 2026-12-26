"""Import běžných (neakčních regálových) cen z uživatelských účtenek (`receipt_regular`).

PROČ PODPORUJEME BĚŽNÉ CENY Z ÚČTENEK:
Samotné letáky ukazují jen akční nabídky. Když ale uživatel (nebo komunita) zadá
z vlastní papírové účtenky i běžnou neakční cenu z regálu (`price_type = "receipt_regular"`),
rating engine se automaticky přepne do režimu „Kombinovaná historie“ a v grafu ukáže
jak srovnání s předchozími letáky, tak skutečný rozdíl oproti běžné regálové ceně.
"""

from __future__ import annotations

import json
from pathlib import Path

from kompas.adapters.chains_registry import get_price_zones_map
from kompas.config import DATA_DIR
from kompas.db import KompasDB, utc_now_iso
from kompas.models import CategorySlug, PriceEvent, RawFlyerItem
from kompas.normalizer import normalize_raw_flyer_item, resolve_or_create_product

DEFAULT_RECEIPTS_DIR = DATA_DIR / "community_receipts"


def ingest_single_receipt_price(
    db: KompasDB,
    *,
    price_zone_id: str,
    raw_name: str,
    package_text: str,
    price_czk: float,
    observed_date: str,
    category_slug: CategorySlug = "other",
    brand: str | None = None,
    ean: str | None = None,
    is_per_100g: bool = False,
) -> tuple[str, int]:
    """Znormalizuje a uloží jednu běžnou cenu z účtenky do SQLite (`receipt_regular`)."""
    zones_map = get_price_zones_map()
    if price_zone_id not in zones_map:
        raise ValueError(f"Neznámá cenová zóna '{price_zone_id}'.")
    chain_id = zones_map[price_zone_id].chain_id

    raw_item = RawFlyerItem(
        raw_name=raw_name,
        brand=brand,
        category_slug=category_slug,
        package_text=package_text,
        regular_promo_price_czk=price_czk,
        is_per_100g=is_per_100g,
        confidence=1.0,
        ean=ean,
    )
    offer = normalize_raw_flyer_item(
        raw_item,
        valid_from=observed_date[:10],
        valid_to=observed_date[:10],
        price_type="receipt_regular",
    )
    product, _ = resolve_or_create_product(db, offer, chain_id=chain_id)

    event_id, _ = db.upsert_price_event(
        PriceEvent(
            product_id=product.id,
            price_zone_id=price_zone_id,
            price_czk=offer.price_czk,
            unit_price_czk=offer.unit_price_czk,
            package_size=offer.package_size,
            package_unit=offer.package_unit,
            is_per_100g=offer.is_per_100g,
            min_quantity=1,
            loyalty_only=False,
            price_type="receipt_regular",
            valid_from=offer.valid_from,
            valid_to=offer.valid_to,
            last_verified_at=utc_now_iso(),
        )
    )
    return product.id, event_id


def import_receipts_directory(
    db: KompasDB,
    receipts_dir: Path | None = None,
) -> int:
    """Načte všechny `.json` soubory s běžnými cenami z účtenek a vrátí počet položek."""
    target_dir = receipts_dir or DEFAULT_RECEIPTS_DIR
    if not target_dir.is_dir():
        return 0

    imported_count = 0
    for json_file in sorted(target_dir.glob("*.json")):
        if json_file.name.startswith("_") or json_file.name.upper().startswith("TEMPLATE"):
            continue
        payload = json.loads(json_file.read_text(encoding="utf-8"))
        entries = payload if isinstance(payload, list) else payload.get("items", [])
        for entry in entries:
            ingest_single_receipt_price(
                db,
                price_zone_id=str(entry["price_zone_id"]),
                raw_name=str(entry["raw_name"]),
                package_text=str(entry.get("package_text", "1 ks")),
                price_czk=float(entry["price_czk"]),
                observed_date=str(entry["observed_date"])[:10],
                category_slug=entry.get("category_slug", "other"),
                brand=entry.get("brand"),
                ean=entry.get("ean"),
                is_per_100g=bool(entry.get("is_per_100g", False)),
            )
            imported_count += 1

    return imported_count
