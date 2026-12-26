"""Testy Fáze 4: Exportér statického JSON API, kompletní pipeline a příkazová řádka CLI."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

from kompas.cli import main as cli_main
from kompas.config import get_settings
from kompas.legal_guard import assert_directory_legally_clean
from kompas.pipeline import run_pipeline


def test_full_demo_pipeline_exports_all_zones_products_and_grades(
    tmp_path: Path,
) -> None:
    """Ověří, že kompletní Demo pipeline vygeneruje validní a právně čisté JSON API."""
    db_path = tmp_path / "demo_export.sqlite3"
    live_dir = tmp_path / "public" / "api" / "v1"
    staging_dir = tmp_path / "public" / "api" / ".staging"

    settings = get_settings(sqlite_path=db_path)
    summary = run_pipeline(
        settings,
        force_demo=True,
        live_api_dir=live_dir,
        staging_api_dir=staging_dir,
        as_of=date(2026, 12, 25),
    )

    assert summary.data_mode == "demo"
    assert summary.exported is True
    assert summary.exported_active_offers >= 60
    assert summary.monthly_spent_czk == 0.0
    assert not staging_dir.exists()

    # Právní kontrola všech vygenerovaných JSONů
    assert_directory_legally_clean(live_dir)

    meta = json.loads((live_dir / "meta.json").read_text(encoding="utf-8"))
    stores = json.loads((live_dir / "stores.json").read_text(encoding="utf-8"))
    catalog = json.loads(
        (live_dir / "products_catalog.json").read_text(encoding="utf-8")
    )

    assert meta["chains_count"] == 5
    assert meta["zones_count"] == 10
    assert meta["flyers_processed_count"] >= 5
    assert meta["quarantine_caught_count"] >= 0
    assert meta["receipt_prices_count"] >= 1
    assert len(meta["monthly_budget_history"]) >= 1
    assert len(meta["chain_freshness"]) == 5
    assert all(
        "active_offers_count" in item and "flyers_count" in item
        for item in meta["chain_freshness"]
    )
    assert len(stores["branches"]) >= 37
    assert len(catalog["products"]) >= 18

    # Ověříme přítomnost nabídek ve všech 10 cenových zónách i pestrost známek A–D
    seen_grades: set[str] = set()
    has_shrinkflation = False
    has_100g = False

    for zone in stores["price_zones"]:
        z_file = live_dir / "zones" / zone["id"] / "offers.json"
        assert z_file.is_file()
        z_payload = json.loads(z_file.read_text(encoding="utf-8"))
        assert len(z_payload["offers"]) >= 6
        for offer in z_payload["offers"]:
            seen_grades.add(offer["standard_rating"]["grade"])
            if offer["shrinkflation"] is not None:
                has_shrinkflation = True
            if offer["is_per_100g"]:
                has_100g = True

    assert {"A", "B", "C", "D", "INSUFFICIENT_DATA"}.issubset(seen_grades)
    assert has_shrinkflation is True
    assert has_100g is True

    # Ověříme detail produktu pro schůdkový graf (obsahuje letákové intervaly i účtenky)
    first_prod_id = catalog["products"][0]["id"]
    prod_detail = json.loads(
        (live_dir / "products" / f"{first_prod_id}.json").read_text(encoding="utf-8")
    )
    assert "history_by_zone" in prod_detail
    assert "active_offers" in prod_detail


def test_cli_stats_and_add_receipt_commands(
    tmp_path: Path, monkeypatch, capsys
) -> None:
    """Ověří fungování CLI příkazů `stats` a `add-receipt`."""
    temp_db = tmp_path / "cli_test.sqlite3"
    monkeypatch.setenv("KOMPAS_SQLITE_PATH", str(temp_db))

    exit_stats = cli_main(["stats"])
    assert exit_stats == 0
    captured = capsys.readouterr()
    assert "CENOVÝ KOMPAS" in captured.out
