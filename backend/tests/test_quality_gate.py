"""Testy Fáze 4: Všech 5 stupňů Quality Gate (Circuit, Schéma, Anomálie, Referee, Swap)."""

from __future__ import annotations

import json
from dataclasses import replace
from datetime import date
from pathlib import Path

import httpx
import pytest

from kompas.config import get_settings
from kompas.db import KompasDB
from kompas.models import PriceEvent, ProductRecord, RawFlyerItem
from kompas.notifier import AlertNotifier
from kompas.quality_gate.runner import QualityGateRunner
from kompas.quality_gate.stage5_staging import (
    StagingGateError,
    atomic_swap_staging_to_live,
)
from kompas.vision.ai_client import AIClient
from kompas.vision.budget_guard import BudgetGuard


def _make_valid_items(count: int = 6) -> list[RawFlyerItem]:
    return [
        RawFlyerItem(
            raw_name=f"Tatra Mléko polotučné 1,5 % varianta {i}",
            brand="Tatra",
            category_slug="dairy",
            package_text="1 l",
            regular_promo_price_czk=17.90 + i * 0.5,
            loyalty_price_czk=15.90 + i * 0.5,
            confidence=0.94,
        )
        for i in range(count)
    ]


def test_stage1_circuit_breaker_blocks_tiny_flyer_and_50pct_volume_drop(
    tmp_path: Path,
) -> None:
    """Ověří zastavení importu při < 5 položkách i při propadu > 50 % pod 30d průměr."""
    notifier = AlertNotifier()
    with KompasDB(tmp_path / "qg1.sqlite3") as db:
        db.initialize()
        runner = QualityGateRunner(db, notifier=notifier)

        # 1. Pouze 3 položky (< 5) -> Circuit Breaker zasáhne
        rep_small = runner.evaluate_flyer_items(
            chain_id="albert",
            price_zone_id="albert_hypermarket",
            raw_items=_make_valid_items(3),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
            as_of=date(2026, 12, 25),
        )
        assert not rep_small.circuit_passed
        assert len(notifier.events) == 1

        # 2. V DB máme předchozí leták se 40 schválenými položkami; přijde leták s 10 (< 20)
        db.record_ingested_flyer(
            chain_id="albert",
            price_zone_id="albert_hypermarket",
            flyer_sha256="b" * 64,
            source_channel="web_discovery",
            valid_from="2026-12-10",
            valid_to="2026-12-16",
            page_count=20,
            items_extracted=42,
            items_approved=40,
            items_quarantined=2,
            processed_at="2026-12-10T06:00:00+00:00",
        )
        rep_drop = runner.evaluate_flyer_items(
            chain_id="albert",
            price_zone_id="albert_hypermarket",
            raw_items=_make_valid_items(10),
            valid_from="2026-12-24",
            valid_to="2026-12-30",
            as_of=date(2026, 12, 25),
        )
        assert not rep_drop.circuit_passed
        assert len(notifier.events) == 2


def test_stage2_schema_quarantines_zero_price_milk_900czk_and_bad_loyalty(
    tmp_path: Path,
) -> None:
    """Ověří zachycení 100% slevy (0 Kč), mléka za 900 Kč/l, nízké jistoty a chybné karty."""
    with KompasDB(tmp_path / "qg2.sqlite3") as db:
        db.initialize()
        runner = QualityGateRunner(db, min_items_per_flyer=5)

        items = _make_valid_items(5) + [
            # 100% sleva / nulová cena
            RawFlyerItem(
                raw_name="Káva zdarma chyba OCR",
                category_slug="pantry",
                package_text="250 g",
                regular_promo_price_czk=0.0,
                confidence=0.90,
            ),
            # Mléko za 900 Kč/l (nesmyslná jednotková cena pro tekuté dairy)
            RawFlyerItem(
                raw_name="Čerstvé mléko chyba čárky",
                category_slug="dairy",
                package_text="1 l",
                regular_promo_price_czk=900.0,
                confidence=0.92,
            ),
            # Věrnostní cena vyšší než cena bez karty
            RawFlyerItem(
                raw_name="Jogurt prohozené ceny",
                category_slug="dairy",
                package_text="150 g",
                regular_promo_price_czk=14.90,
                loyalty_price_czk=19.90,
                confidence=0.95,
            ),
            # Rozmazaná cenovka s nízkou jistotou < 0.65
            RawFlyerItem(
                raw_name="Rozmazaný sýr",
                category_slug="dairy",
                package_text="200 g",
                regular_promo_price_czk=39.90,
                confidence=0.42,
            ),
        ]

        report = runner.evaluate_flyer_items(
            chain_id="lidl",
            price_zone_id="lidl_national",
            raw_items=items,
            valid_from="2026-12-24",
            valid_to="2026-12-27",
        )
        assert report.circuit_passed
        assert len(report.approved_offers) == 5
        assert report.quarantined_count == 4
        assert len(db.list_quarantine()) == 4


def test_stage3_and_stage4_graceful_degradation_and_ai_referee_fix_parse(
    tmp_path: Path,
) -> None:
    """Ověří karanténu bez API klíče i dávkového AI Rozhodčího (FIX_PARSE se zámkem ceny)."""
    with KompasDB(tmp_path / "qg34.sqlite3") as db:
        db.initialize()
        # Vytvoříme historický produkt Pražská šunka (240 Kč/kg) a Jihočeské máslo (54,90 Kč / 250g)
        db.upsert_product(
            ProductRecord(
                id="prod_sunka",
                canonical_name="Kostelecké uzeniny Pražská šunka",
                brand="Kostelecké uzeniny",
                category_slug="meat",
                current_package_size=100.0,
                current_package_unit="g",
                base_unit="kg",
                created_at="2026-08-01T00:00:00+00:00",
                updated_at="2026-08-01T00:00:00+00:00",
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_sunka",
                price_zone_id="billa_standard",
                price_czk=24.90,
                unit_price_czk=249.00,
                package_size=100.0,
                package_unit="g",
                is_per_100g=True,
                valid_from="2026-11-10",
                valid_to="2026-11-16",
                last_verified_at="2026-11-10T06:00:00+00:00",
            )
        )
        db.upsert_product(
            ProductRecord(
                id="prod_maslo",
                canonical_name="Madeta Jihočeské máslo",
                brand="Madeta",
                category_slug="dairy",
                current_package_size=250.0,
                current_package_unit="g",
                base_unit="kg",
                created_at="2026-08-01T00:00:00+00:00",
                updated_at="2026-08-01T00:00:00+00:00",
            )
        )
        db.upsert_price_event(
            PriceEvent(
                product_id="prod_maslo",
                price_zone_id="billa_standard",
                price_czk=54.90,
                unit_price_czk=219.60,
                package_size=250.0,
                package_unit="g",
                valid_from="2026-11-10",
                valid_to="2026-11-16",
                last_verified_at="2026-11-10T06:00:00+00:00",
            )
        )

        # Položka A: Šunka 21,90 Kč, ale AI omylem přečetla "500 g" místo "100 g" (skok > 5x!)
        misread_ham = RawFlyerItem(
            raw_name="Kostelecké uzeniny Pražská šunka (100 g)",
            brand="Kostelecké uzeniny",
            category_slug="meat",
            package_text="500 g",
            regular_promo_price_czk=21.90,
            is_per_100g=False,
            confidence=0.90,
        )
        # Položka B: Uříznutá první číslice u másla: 4,90 Kč místo 49,90 Kč (pokles > 90 %!)
        truncated_butter = RawFlyerItem(
            raw_name="Madeta Jihočeské máslo",
            brand="Madeta",
            category_slug="dairy",
            package_text="250 g",
            regular_promo_price_czk=4.90,
            confidence=0.91,
        )
        incoming = _make_valid_items(5) + [misread_ham, truncated_butter]

        # 1. BEZ API KLÍČE (Graceful Degradation) -> obě podezřelé položky jdou do karantény
        runner_no_key = QualityGateRunner(db, ai_client=None)
        rep_no_key = runner_no_key.evaluate_flyer_items(
            chain_id="billa",
            price_zone_id="billa_standard",
            raw_items=incoming,
            valid_from="2026-12-24",
            valid_to="2026-12-30",
            as_of=date(2026, 12, 25),
        )
        assert rep_no_key.suspicious_count == 2
        assert len(rep_no_key.approved_offers) == 5
        assert rep_no_key.quarantined_count == 2

        # 2. S API KLÍČEM: AI Rozhodčí opraví balení na 100 g (FIX_PARSE) a máslo 4,90 zamítne
        base_s = get_settings(sqlite_path=tmp_path / "qg34.sqlite3")
        live_settings = replace(
            base_s, ai_api_key="mock-key", ai_provider="gemini"
        )

        def mock_referee_transport(request: httpx.Request) -> httpx.Response:
            decisions = {
                "decisions": [
                    {
                        "index": 0,
                        "verdict": "FIX_PARSE",
                        "reason": "V názvu je pultový prodej za 100 g.",
                        "fixed_package_text": "100 g",
                        "fixed_is_per_100g": True,
                        "fixed_price_is_per_single_piece": False,
                        # I kdyby LLM zkusilo podstrčit jinou cenu, náš kód ji ignoruje!
                        "regular_promo_price_czk": 999.0,
                    },
                    {
                        "index": 1,
                        "verdict": "QUARANTINE",
                        "reason": "Očividně chybějící číslice u ceny 4,90 Kč za 250 g másla.",
                    },
                ]
            }
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": json.dumps(decisions)}]}}
                    ],
                    "usageMetadata": {
                        "promptTokenCount": 400,
                        "candidatesTokenCount": 120,
                    },
                },
            )

        ai_client = AIClient(
            live_settings, transport=httpx.MockTransport(mock_referee_transport)
        )
        guard = BudgetGuard(db=db, max_monthly_czk=80.0)
        runner_with_ai = QualityGateRunner(
            db, ai_client=ai_client, budget_guard=guard
        )
        rep_ai = runner_with_ai.evaluate_flyer_items(
            chain_id="billa",
            price_zone_id="billa_standard",
            raw_items=incoming,
            valid_from="2026-12-24",
            valid_to="2026-12-30",
            as_of=date(2026, 12, 25),
        )
        assert rep_ai.fixed_parse_count == 1
        assert rep_ai.quarantined_count == 1
        assert len(rep_ai.approved_offers) == 6

        fixed_ham = next(
            o for o in rep_ai.approved_offers if "šunka" in o.canonical_name.lower()
        )
        # Cena 21,90 Kč zůstala zamčená, jednotková cena se opravila na 219,00 Kč/kg!
        assert fixed_ham.price_czk == pytest.approx(21.90)
        assert fixed_ham.is_per_100g is True
        assert fixed_ham.unit_price_czk == pytest.approx(219.00)


def test_stage5_staging_rolls_back_on_legal_or_integrity_failure(
    tmp_path: Path,
) -> None:
    """Ověří, že při selhání kontroly ve `.staging/` zůstane živá složka `v1/` netknutá."""
    live_dir = tmp_path / "api" / "v1"
    staging_dir = tmp_path / "api" / ".staging"
    live_dir.mkdir(parents=True)
    (live_dir / "meta.json").write_text('{"status": "healthy_previous_live"}', encoding="utf-8")

    # Vytvoříme neplatný staging (0 aktivních nabídek)
    staging_dir.mkdir(parents=True)
    (staging_dir / "zones").mkdir()
    (staging_dir / "meta.json").write_text('{"active_offers_count": 0}', encoding="utf-8")
    (staging_dir / "stores.json").write_text('{"chains": [1,2,3,4,5]}', encoding="utf-8")

    notifier = AlertNotifier()
    with pytest.raises(StagingGateError):
        atomic_swap_staging_to_live(
            staging_dir=staging_dir,
            live_dir=live_dir,
            notifier=notifier,
        )

    # Živá data zůstala 100% nedotčená a staging byl uklizen
    assert not staging_dir.exists()
    assert "healthy_previous_live" in (live_dir / "meta.json").read_text(encoding="utf-8")
    assert len(notifier.events) == 1
