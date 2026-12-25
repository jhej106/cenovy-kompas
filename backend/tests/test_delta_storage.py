"""Testy Fáze 2: SQLite schéma, WAL režim, Delta ukládání, evidence letáků a rozpočtu."""

from __future__ import annotations

from pathlib import Path

from kompas.config import get_settings
from kompas.db import KompasDB
from kompas.models import PriceEvent, ProductRecord


def _seed_sample_product(db: KompasDB, product_id: str = "prod_maslo_250") -> None:
    db.upsert_product(
        ProductRecord(
            id=product_id,
            canonical_name="Madeta Jihočeské máslo",
            brand="Madeta",
            category_slug="dairy",
            ean_primary="8593807234501",
            current_package_size=250.0,
            current_package_unit="g",
            base_unit="kg",
            created_at="2026-06-01T08:00:00+00:00",
            updated_at="2026-06-01T08:00:00+00:00",
        )
    )


def test_sqlite_wal_mode_and_registry_seeding(tmp_path: Path) -> None:
    """Ověří WAL žurnálování, cizí klíče a naplnění 5 řetězců, 10 zón a poboček."""
    db_file = tmp_path / "test_kompas.sqlite3"
    with KompasDB(db_file) as db:
        db.initialize()
        journal_mode = db.connection.execute("PRAGMA journal_mode;").fetchone()[0]
        fk_enabled = db.connection.execute("PRAGMA foreign_keys;").fetchone()[0]
        assert str(journal_mode).lower() == "wal"
        assert int(fk_enabled) == 1

        chains_count = db.connection.execute("SELECT COUNT(*) FROM chains").fetchone()[0]
        zones_count = db.connection.execute("SELECT COUNT(*) FROM price_zones").fetchone()[0]
        branches_count = db.connection.execute("SELECT COUNT(*) FROM branches").fetchone()[0]
        assert chains_count == 5
        assert zones_count == 10
        assert branches_count >= 37


def test_delta_storage_merges_duplicate_and_adjacent_runs(tmp_path: Path) -> None:
    """Ověří, že 2× denní běh se stejnou cenou nevytváří duplicitní řádky."""
    with KompasDB(tmp_path / "delta.sqlite3") as db:
        db.initialize()
        _seed_sample_product(db)

        first_event = PriceEvent(
            product_id="prod_maslo_250",
            price_zone_id="albert_hypermarket",
            price_czk=49.90,
            loyalty_price_czk=44.90,
            unit_price_czk=199.60,
            loyalty_unit_price_czk=179.60,
            package_size=250.0,
            package_unit="g",
            valid_from="2026-12-17",
            valid_to="2026-12-23",
            last_verified_at="2026-12-17T05:30:00+00:00",
        )
        row_id_1, action_1 = db.upsert_price_event(first_event)
        assert action_1 == "inserted"

        # Odpolední běh téhož dne se zcela shodnými daty -> MERGED (stále 1 řádek)
        same_day_rerun = first_event.model_copy(
            update={"last_verified_at": "2026-12-17T15:30:00+00:00"}
        )
        row_id_2, action_2 = db.upsert_price_event(same_day_rerun)
        assert action_2 == "merged"
        assert row_id_2 == row_id_1

        # Navazující týdenní leták se stejnou cenou (od 24. 12. do 30. 12.) -> rozšíří valid_to
        adjacent_week = first_event.model_copy(
            update={
                "valid_from": "2026-12-24",
                "valid_to": "2026-12-30",
                "last_verified_at": "2026-12-24T05:30:00+00:00",
            }
        )
        row_id_3, action_3 = db.upsert_price_event(adjacent_week)
        assert action_3 == "merged"
        assert row_id_3 == row_id_1

        history = db.get_price_history("prod_maslo_250", price_zone_id="albert_hypermarket")
        assert len(history) == 1
        assert history[0].valid_from == "2026-12-17"
        assert history[0].valid_to == "2026-12-30"
        assert history[0].last_verified_at == "2026-12-24T05:30:00+00:00"


def test_delta_storage_closes_old_interval_on_price_change_and_keeps_gaps(
    tmp_path: Path,
) -> None:
    """Ověří uzavření starého intervalu při změně ceny a oddělené řádky po pauze."""
    with KompasDB(tmp_path / "delta_change.sqlite3") as db:
        db.initialize()
        _seed_sample_product(db)

        november_promo = PriceEvent(
            product_id="prod_maslo_250",
            price_zone_id="lidl_national",
            price_czk=49.90,
            unit_price_czk=199.60,
            package_size=250.0,
            package_unit="g",
            valid_from="2026-11-02",
            valid_to="2026-11-08",
            last_verified_at="2026-11-02T05:00:00+00:00",
        )
        _, act1 = db.upsert_price_event(november_promo)
        assert act1 == "inserted"

        # Stejná cena o měsíc později (po pauze) -> musí vzniknout samostatný 2. výskyt!
        december_promo = november_promo.model_copy(
            update={
                "valid_from": "2026-12-10",
                "valid_to": "2026-12-20",
                "last_verified_at": "2026-12-10T05:00:00+00:00",
            }
        )
        _, act2 = db.upsert_price_event(december_promo)
        assert act2 == "inserted"

        # Během prosincové akce přijde od 17. 12. mimořádné zlevnění na 39,90 Kč
        flash_discount = december_promo.model_copy(
            update={
                "price_czk": 39.90,
                "unit_price_czk": 159.60,
                "valid_from": "2026-12-17",
                "valid_to": "2026-12-23",
                "last_verified_at": "2026-12-17T05:00:00+00:00",
            }
        )
        _, act3 = db.upsert_price_event(flash_discount)
        assert act3 == "inserted_after_closing"

        history = db.get_price_history("prod_maslo_250", price_zone_id="lidl_national")
        assert len(history) == 3
        assert history[1].valid_from == "2026-12-10"
        assert history[1].valid_to == "2026-12-16"
        assert history[2].price_czk == 39.90


def test_flyer_deduplication_budget_ledger_and_quarantine(tmp_path: Path) -> None:
    """Ověří evidenci SHA-256 otisků letáků, součet rozpočtu v Kč a karanténu."""
    with KompasDB(tmp_path / "ledger.sqlite3") as db:
        db.initialize()

        sample_hash = "a" * 64
        assert not db.is_flyer_ingested("kaufland_praha", sample_hash)

        flyer_id = db.record_ingested_flyer(
            chain_id="kaufland",
            price_zone_id="kaufland_praha",
            flyer_sha256=sample_hash,
            source_channel="web_discovery",
            valid_from="2026-12-24",
            valid_to="2026-12-30",
            page_count=32,
            items_extracted=140,
            items_approved=137,
            items_quarantined=3,
        )
        assert flyer_id > 0
        assert db.is_flyer_ingested("kaufland_praha", sample_hash)
        assert db.find_ingested_flyer_by_hash(sample_hash) is not None

        db.record_ai_usage(
            stage="vision_flyer",
            model_name="gemini-2.5-flash",
            input_tokens=18_000,
            output_tokens=4_200,
            estimated_cost_czk=1.45,
            run_timestamp="2026-12-24T05:30:00+00:00",
        )
        db.record_ai_usage(
            stage="quality_referee",
            model_name="gemini-2.5-flash-lite",
            input_tokens=1_500,
            output_tokens=300,
            estimated_cost_czk=0.10,
            run_timestamp="2026-12-24T05:31:00+00:00",
        )
        assert abs(db.get_monthly_ai_cost_czk("2026-12") - 1.55) < 1e-6
        assert db.get_monthly_ai_cost_czk("2026-11") == 0.0

        q_id = db.enqueue_quarantine(
            chain_id="penny",
            price_zone_id="penny_national",
            raw_payload={"raw_name": "Káva 500 g", "regular_promo_price_czk": 0.10},
            stage_failed="stage2_schema",
            reason="Cena pod minimální hranicí 0,50 Kč",
        )
        assert q_id > 0
        quarantined = db.list_quarantine()
        assert len(quarantined) == 1
        assert quarantined[0]["stage_failed"] == "stage2_schema"


def test_dotenv_settings_loader(tmp_path: Path, monkeypatch) -> None:
    """Ověří načtení lokálního .env souboru bez přepsání systémových proměnných."""
    monkeypatch.delenv("MAX_MONTHLY_ESTIMATED_CZK", raising=False)
    env_file = tmp_path / ".env"
    env_file.write_text("MAX_MONTHLY_ESTIMATED_CZK=65.5\n", encoding="utf-8")

    settings = get_settings(
        sqlite_path=tmp_path / "custom.db",
        dotenv_path=env_file,
    )
    assert settings.max_monthly_estimated_czk == 65.5
