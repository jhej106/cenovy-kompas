"""Exportér statických JSON souborů pro mobilní PWA (s Fází 5 Staging + Atomický Swap).

PROČ ROZDĚLUJEME JSON API PO CENOVÝCH ZÓNÁCH A DETAILECH PRODUKTŮ:
Mobilní uživatel, který nakupuje v Albertu a Lidlu ve svém městě, stahuje při otevření
aplikace pouze dva malé soubory `zones/albert_hypermarket/offers.json` a
`zones/lidl_national/offers.json` (řádově desítky kilobajtů). Celá 210denní historie
pro schůdkový graf se dotáhne z `products/{product_id}.json` teprve ve chvíli, kdy
uživatel konkrétní produkt rozklikne. Hosting na GitHub Pages je tak bleskový a za 0 Kč.
"""

from __future__ import annotations

import json
import shutil
from datetime import date
from pathlib import Path
from typing import Any

from kompas.adapters.chains_registry import (
    export_registry_snapshot,
    get_price_zones_map,
)
from kompas.config import (
    DEFAULT_MAX_MONTHLY_ESTIMATED_CZK,
    FRONTEND_API_STAGING_DIR,
    FRONTEND_API_V1_DIR,
)
from kompas.db import KompasDB, utc_now_iso
from kompas.models import PriceEvent, ProductRecord
from kompas.notifier import AlertNotifier
from kompas.quality_gate.stage5_staging import atomic_swap_staging_to_live
from kompas.rating import compute_offer_rating, effective_event_unit_price
from kompas.shrinkflation import (
    detect_shrinkflation_for_product,
    detect_shrinkflation_in_events,
)
from kompas.subcategories import classify_subcategory


def _write_json(target_path: Path, data: Any) -> None:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def _get_active_flyer_events(db: KompasDB, as_of_iso: str) -> list[PriceEvent]:
    """Načte všechny aktuálně platné letákové nabídky napříč všemi zónami."""
    rows = db.connection.execute(
        """
        SELECT * FROM price_events
        WHERE price_type = 'flyer_promo'
          AND valid_from <= ?
          AND (valid_to IS NULL OR valid_to >= ?)
        ORDER BY price_zone_id ASC, id DESC
        """,
        (as_of_iso, as_of_iso),
    ).fetchall()

    # Pokud pro (product_id, price_zone_id) běží souběžně týdenní i víkendová akce,
    # vybereme tu s nižší jednotkovou cenou.
    best_by_pair: dict[tuple[str, str], PriceEvent] = {}
    for r in rows:
        ev = PriceEvent(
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
        key = (ev.product_id, ev.price_zone_id)
        if key not in best_by_pair or ev.unit_price_czk < best_by_pair[key].unit_price_czk:
            best_by_pair[key] = ev

    return list(best_by_pair.values())


def export_static_api(
    db: KompasDB,
    *,
    live_dir: Path = FRONTEND_API_V1_DIR,
    staging_dir: Path = FRONTEND_API_STAGING_DIR,
    as_of: date | None = None,
    data_mode: str = "demo",
    budget_limit_czk: float = DEFAULT_MAX_MONTHLY_ESTIMATED_CZK,
    extra_branches_path: Path | None = None,
    notifier: AlertNotifier | None = None,
) -> dict[str, Any]:
    """Vygeneruje kompletní statické JSON API do `.staging/` a provede Fázi 5 swap."""
    today = as_of or date.today()
    today_iso = today.isoformat()
    generated_at = utc_now_iso()
    month_key = today_iso[:7]

    shutil.rmtree(staging_dir, ignore_errors=True)
    staging_dir.mkdir(parents=True, exist_ok=True)

    registry = export_registry_snapshot(extra_branches_path=extra_branches_path)
    zones_map = get_price_zones_map()
    products_list = db.list_all_products()
    products_by_id: dict[str, ProductRecord] = {p.id: p for p in products_list}

    active_events = _get_active_flyer_events(db, today_iso)

    # Seskupíme aktuální nabídky podle product_id pro výpočet Složky 4 (market_score)
    active_by_product: dict[str, list[PriceEvent]] = {}
    for ev in active_events:
        active_by_product.setdefault(ev.product_id, []).append(ev)

    offers_by_zone: dict[str, list[dict[str, Any]]] = {
        z_id: [] for z_id in zones_map
    }
    active_payloads_by_product: dict[str, list[dict[str, Any]]] = {}

    for ev in active_events:
        product = products_by_id.get(ev.product_id)
        zone_def = zones_map.get(ev.price_zone_id)
        if product is None or zone_def is None:
            continue

        current_chain_id = zone_def.chain_id
        zone_history = db.get_price_history(
            product.id, price_zone_id=ev.price_zone_id
        )

        # Najdeme nejnižší aktivní jednotkovou cenu v KAŽDÉM OSTATNÍM řetězci
        other_std_by_chain: dict[str, float] = {}
        other_loy_by_chain: dict[str, float] = {}
        for peer_ev in active_by_product.get(product.id, []):
            peer_zone = zones_map.get(peer_ev.price_zone_id)
            if peer_zone is None or peer_zone.chain_id == current_chain_id:
                continue
            p_std = effective_event_unit_price(peer_ev, use_loyalty=False)
            p_loy = effective_event_unit_price(peer_ev, use_loyalty=True)
            c_id = peer_zone.chain_id
            if c_id not in other_std_by_chain or p_std < other_std_by_chain[c_id]:
                other_std_by_chain[c_id] = p_std
            if c_id not in other_loy_by_chain or p_loy < other_loy_by_chain[c_id]:
                other_loy_by_chain[c_id] = p_loy

        std_rating = compute_offer_rating(
            ev,
            zone_history=zone_history,
            base_unit=product.base_unit,
            other_chains_active_unit_prices=list(other_std_by_chain.values()),
            use_loyalty=False,
            as_of=today,
        )
        loy_rating = compute_offer_rating(
            ev,
            zone_history=zone_history,
            base_unit=product.base_unit,
            other_chains_active_unit_prices=list(other_loy_by_chain.values()),
            use_loyalty=True,
            as_of=today,
        )

        shrink_in_zone = detect_shrinkflation_in_events(
            zone_history, base_unit=product.base_unit
        )
        latest_shrink = (
            shrink_in_zone[-1].model_dump() if shrink_in_zone else None
        )

        offer_payload: dict[str, Any] = {
            "offer_id": f"{ev.price_zone_id}:{product.id}:{ev.id or 0}",
            "product_id": product.id,
            "canonical_name": product.canonical_name,
            "brand": product.brand,
            "category_slug": product.category_slug,
            "subcategory_slug": classify_subcategory(
                product.canonical_name, product.category_slug, product.brand
            ),
            "ean_primary": product.ean_primary,
            "chain_id": current_chain_id,
            "price_zone_id": ev.price_zone_id,
            "price_czk": ev.price_czk,
            "loyalty_price_czk": ev.loyalty_price_czk,
            "loyalty_only": ev.loyalty_only,
            "unit_price_czk": ev.unit_price_czk,
            "loyalty_unit_price_czk": ev.loyalty_unit_price_czk,
            "package_size": ev.package_size,
            "package_unit": ev.package_unit,
            "base_unit": product.base_unit,
            "is_per_100g": ev.is_per_100g,
            "min_quantity": ev.min_quantity,
            "valid_from": ev.valid_from,
            "valid_to": ev.valid_to,
            "last_verified_at": ev.last_verified_at,
            "standard_rating": std_rating.model_dump(),
            "loyalty_rating": loy_rating.model_dump(),
            "shrinkflation": latest_shrink,
        }
        offers_by_zone[ev.price_zone_id].append(offer_payload)
        active_payloads_by_product.setdefault(product.id, []).append(offer_payload)

    # 1. Zápis nabídek po jednotlivých zónách (`zones/{zone_id}/offers.json`)
    total_exported_offers = 0
    for zone_id, z_def in zones_map.items():
        zone_offers = sorted(
            offers_by_zone[zone_id],
            key=lambda item: (
                -(item["standard_rating"]["score"] or -1.0),
                item["unit_price_czk"],
            ),
        )
        total_exported_offers += len(zone_offers)
        _write_json(
            staging_dir / "zones" / zone_id / "offers.json",
            {
                "price_zone_id": zone_id,
                "chain_id": z_def.chain_id,
                "zone_name": z_def.zone_name,
                "format_type": z_def.format_type,
                "as_of_date": today_iso,
                "offers_count": len(zone_offers),
                "offers": zone_offers,
            },
        )

    # 2. Zápis detailů produktů a jejich kompletní historie pro schůdkové grafy
    catalog_entries: list[dict[str, Any]] = []
    for product in products_list:
        full_history = db.get_price_history(product.id)
        history_by_zone: dict[str, list[dict[str, Any]]] = {}
        for h_ev in full_history:
            history_by_zone.setdefault(h_ev.price_zone_id, []).append(
                h_ev.model_dump()
            )

        shrink_all = [
            s.model_dump()
            for s in detect_shrinkflation_for_product(db, product.id)
        ]
        prod_active_offers = sorted(
            active_payloads_by_product.get(product.id, []),
            key=lambda o: o["unit_price_czk"],
        )

        _write_json(
            staging_dir / "products" / f"{product.id}.json",
            {
                "product": product.model_dump(),
                "history_by_zone": history_by_zone,
                "active_offers": prod_active_offers,
                "shrinkflation_events": shrink_all,
            },
        )
        catalog_entries.append(
            {
                "id": product.id,
                "canonical_name": product.canonical_name,
                "brand": product.brand,
                "category_slug": product.category_slug,
                "subcategory_slug": classify_subcategory(
                    product.canonical_name, product.category_slug, product.brand
                ),
                "ean_primary": product.ean_primary,
                "current_package_size": product.current_package_size,
                "current_package_unit": product.current_package_unit,
                "base_unit": product.base_unit,
            }
        )

    # 3. Zápis katalogu produktů, registrů obchodů a metadat (včetně transparentních statistik)
    _write_json(
        staging_dir / "products_catalog.json",
        {"products": catalog_entries},
    )
    _write_json(staging_dir / "stores.json", registry)

    active_offers_by_chain: dict[str, int] = {}
    for zone_id, zone_list in offers_by_zone.items():
        z_def = zones_map.get(zone_id)
        if z_def is not None:
            active_offers_by_chain[z_def.chain_id] = (
                active_offers_by_chain.get(z_def.chain_id, 0) + len(zone_list)
            )

    transparency = _collect_transparency_stats(
        db=db,
        chains=registry["chains"],
        active_offers_by_chain=active_offers_by_chain,
        current_month_key=month_key,
    )

    spent_czk = round(db.get_monthly_ai_cost_czk(month_key), 2)
    meta_payload: dict[str, Any] = {
        "api_version": "v1",
        "generated_at": generated_at,
        "as_of_date": today_iso,
        "data_mode": data_mode,
        "chains_count": len(registry["chains"]),
        "zones_count": len(registry["price_zones"]),
        "branches_count": len(registry["branches"]),
        "products_count": len(products_list),
        "active_offers_count": total_exported_offers,
        "budget_month_key": month_key,
        "budget_spent_czk": spent_czk,
        "budget_limit_czk": budget_limit_czk,
        "flyers_processed_count": transparency["flyers_processed_count"],
        "quarantine_caught_count": transparency["quarantine_caught_count"],
        "receipt_prices_count": transparency["receipt_prices_count"],
        "monthly_budget_history": transparency["monthly_budget_history"],
        "chain_freshness": transparency["chain_freshness"],
    }
    _write_json(staging_dir / "meta.json", meta_payload)

    # 4. Fáze 5 Quality Gate: validace JSONů + Legal Guard + Atomický Swap do `v1/`
    atomic_swap_staging_to_live(
        staging_dir=staging_dir,
        live_dir=live_dir,
        notifier=notifier,
    )
    return meta_payload


def _collect_transparency_stats(
    *,
    db: KompasDB,
    chains: list[dict[str, Any]],
    active_offers_by_chain: dict[str, int],
    current_month_key: str,
) -> dict[str, Any]:
    """Vytáhne transparentní provozní statistiky z již existujících tabulek SQLite (0 Kč)."""
    conn = db.connection
    flyers_processed = int(
        conn.execute("SELECT COUNT(*) FROM ingested_flyers").fetchone()[0]
    )
    quarantine_rows = int(
        conn.execute("SELECT COUNT(*) FROM quarantine_queue").fetchone()[0]
    )
    flyers_quarantined = int(
        conn.execute(
            "SELECT COALESCE(SUM(items_quarantined), 0) FROM ingested_flyers"
        ).fetchone()[0]
    )
    receipt_prices = int(
        conn.execute(
            """
            SELECT COUNT(*) FROM price_events
            WHERE price_type IN ('receipt_regular', 'community_verified')
            """
        ).fetchone()[0]
    )

    budget_rows = conn.execute(
        """
        SELECT
            month_key,
            ROUND(COALESCE(SUM(estimated_cost_czk), 0.0), 2) AS spent_czk,
            COALESCE(SUM(input_tokens), 0) AS input_tokens,
            COALESCE(SUM(output_tokens), 0) AS output_tokens,
            COUNT(*) AS api_calls
        FROM ai_budget_ledger
        GROUP BY month_key
        ORDER BY month_key DESC
        LIMIT 6
        """
    ).fetchall()
    monthly_budget_history = [
        {
            "month_key": str(r["month_key"]),
            "spent_czk": round(float(r["spent_czk"]), 2),
            "input_tokens": int(r["input_tokens"]),
            "output_tokens": int(r["output_tokens"]),
            "api_calls": int(r["api_calls"]),
        }
        for r in budget_rows
    ]
    if not monthly_budget_history:
        monthly_budget_history = [
            {
                "month_key": current_month_key,
                "spent_czk": 0.0,
                "input_tokens": 0,
                "output_tokens": 0,
                "api_calls": 0,
            }
        ]

    freshness_rows = conn.execute(
        """
        SELECT
            chain_id,
            COUNT(*) AS flyers_count,
            MAX(valid_from) AS last_flyer_valid_from,
            MAX(valid_to) AS last_flyer_valid_to,
            MAX(processed_at) AS last_processed_at
        FROM ingested_flyers
        GROUP BY chain_id
        """
    ).fetchall()
    freshness_by_chain = {str(r["chain_id"]): r for r in freshness_rows}

    chain_freshness: list[dict[str, Any]] = []
    for chain in chains:
        c_id = str(chain["id"])
        row = freshness_by_chain.get(c_id)
        chain_freshness.append(
            {
                "chain_id": c_id,
                "name": str(chain["name"]),
                "short_code": str(chain["short_code"]),
                "accent_color": str(chain["accent_color"]),
                "flyers_count": int(row["flyers_count"]) if row else 0,
                "active_offers_count": int(active_offers_by_chain.get(c_id, 0)),
                "last_flyer_valid_from": (
                    str(row["last_flyer_valid_from"])
                    if row and row["last_flyer_valid_from"]
                    else None
                ),
                "last_flyer_valid_to": (
                    str(row["last_flyer_valid_to"])
                    if row and row["last_flyer_valid_to"]
                    else None
                ),
                "last_processed_at": (
                    str(row["last_processed_at"])
                    if row and row["last_processed_at"]
                    else None
                ),
            }
        )

    return {
        "flyers_processed_count": flyers_processed,
        "quarantine_caught_count": max(quarantine_rows, flyers_quarantined),
        "receipt_prices_count": receipt_prices,
        "monthly_budget_history": monthly_budget_history,
        "chain_freshness": chain_freshness,
    }
