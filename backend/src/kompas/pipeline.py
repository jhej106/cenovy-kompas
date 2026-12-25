"""Hlavní orchestrátor celé datové pipeline aplikace Cenový Kompas."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from kompas.adapters import (
    DiscoveredFlyer,
    build_all_web_adapters,
    group_flyers_by_sha256,
)
from kompas.adapters.chains_registry import get_chains_map, get_price_zones_map
from kompas.adapters.community_receipts import import_receipts_directory
from kompas.adapters.local_inbox import LocalInboxAdapter
from kompas.adapters.newsletter_bridge import NewsletterEmailBridge
from kompas.adapters.synthetic_cz import SyntheticCZAdapter
from kompas.config import (
    FRONTEND_API_STAGING_DIR,
    FRONTEND_API_V1_DIR,
    RuntimeSettings,
)
from kompas.db import KompasDB, utc_now_iso
from kompas.exporter import export_static_api
from kompas.models import PriceEvent
from kompas.normalizer import resolve_or_create_product
from kompas.notifier import AlertNotifier
from kompas.quality_gate.runner import QualityGateRunner
from kompas.vision.ai_client import AIClient
from kompas.vision.budget_guard import (
    BudgetExceededError,
    BudgetGuard,
    RunPageLimitExceededError,
)
from kompas.vision.flyer_parser import FlyerVisionParser

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class PipelineRunSummary:
    """Čitelný souhrn jednoho kompletního běhu pipeline."""

    data_mode: str
    new_flyers_processed: int
    offers_approved: int
    offers_quarantined: int
    receipts_imported: int
    exported_active_offers: int
    monthly_spent_czk: float
    exported: bool


def ingest_discovered_flyers(
    db: KompasDB,
    flyers: list[DiscoveredFlyer],
    *,
    settings: RuntimeSettings,
    ai_client: AIClient,
    budget_guard: BudgetGuard,
    notifier: AlertNotifier,
    as_of: date | None = None,
) -> tuple[int, int, int]:
    """Zpracuje objevené PDF letáky (s SHA-256 deduplikací napříč zónami a Quality Gatem)."""
    if not flyers:
        return 0, 0, 0

    chains_map = get_chains_map()
    zones_map = get_price_zones_map()
    parser = FlyerVisionParser(ai_client=ai_client, budget_guard=budget_guard)
    qg_runner = QualityGateRunner(
        db,
        ai_client=ai_client,
        budget_guard=budget_guard,
        notifier=notifier,
        max_referee_items=settings.max_referee_items_per_run,
    )

    # Seskupíme identická PDF podle SHA-256 (např. shodné regionální letáky Kauflandu)
    dedup_groups = group_flyers_by_sha256(flyers)

    flyers_saved = 0
    total_approved = 0
    total_quarantined = 0
    now_ts = utc_now_iso()

    for group in dedup_groups:
        primary = group.primary_flyer
        chain_def = chains_map[primary.chain_id]

        try:
            parsed = parser.parse_pdf_bytes(
                primary.pdf_bytes,
                chain_name=chain_def.name,
                loyalty_program_name=chain_def.loyalty_program_name,
                fallback_valid_from=primary.valid_from,
                fallback_valid_to=primary.valid_to,
            )
        except (BudgetExceededError, RunPageLimitExceededError) as exc:
            notifier.send_alert(
                severity="warning",
                title="Zásah rozpočtové nebo stránkové brzdy AI",
                message=str(exc),
            )
            break
        except Exception as exc:
            logger.warning(
                "Zpracování letáku řetězce %s selhalo (%s) – pokračuji dalšími řetězci.",
                chain_def.name,
                exc,
            )
            notifier.send_alert(
                severity="warning",
                title=f"Chyba parsování letáku ({chain_def.name})",
                message=str(exc),
            )
            continue

        for zone_id in group.target_zone_ids:
            if db.is_flyer_ingested(zone_id, parsed.flyer_sha256):
                continue

            zone_chain_id = zones_map[zone_id].chain_id
            qg_report = qg_runner.evaluate_flyer_items(
                chain_id=zone_chain_id,
                price_zone_id=zone_id,
                raw_items=parsed.items,
                valid_from=parsed.valid_from,
                valid_to=parsed.valid_to,
                as_of=as_of,
            )
            if not qg_report.circuit_passed:
                continue

            flyer_id = db.record_ingested_flyer(
                chain_id=zone_chain_id,
                price_zone_id=zone_id,
                flyer_sha256=parsed.flyer_sha256,
                source_channel=primary.source_channel,
                source_etag=primary.etag,
                valid_from=parsed.valid_from,
                valid_to=parsed.valid_to,
                page_count=parsed.total_pdf_pages,
                items_extracted=qg_report.extracted_count,
                items_approved=len(qg_report.approved_offers),
                items_quarantined=qg_report.quarantined_count,
                processed_at=now_ts,
            )
            flyers_saved += 1
            total_approved += len(qg_report.approved_offers)
            total_quarantined += qg_report.quarantined_count

            for offer in qg_report.approved_offers:
                product, _ = resolve_or_create_product(
                    db, offer, chain_id=zone_chain_id
                )
                db.upsert_price_event(
                    PriceEvent(
                        product_id=product.id,
                        price_zone_id=zone_id,
                        flyer_id=flyer_id,
                        price_czk=offer.price_czk,
                        loyalty_price_czk=offer.loyalty_price_czk,
                        unit_price_czk=offer.unit_price_czk,
                        loyalty_unit_price_czk=offer.loyalty_unit_price_czk,
                        package_size=offer.package_size,
                        package_unit=offer.package_unit,
                        is_per_100g=offer.is_per_100g,
                        min_quantity=offer.min_quantity,
                        loyalty_only=offer.loyalty_only,
                        price_type="flyer_promo",
                        valid_from=offer.valid_from,
                        valid_to=offer.valid_to,
                        last_verified_at=now_ts,
                    )
                )

    return flyers_saved, total_approved, total_quarantined


def run_pipeline(
    settings: RuntimeSettings,
    *,
    force_demo: bool = False,
    force_export: bool = False,
    check_web: bool = True,
    live_api_dir: Path = FRONTEND_API_V1_DIR,
    staging_api_dir: Path = FRONTEND_API_STAGING_DIR,
    inbox_dir: Path | None = None,
    receipts_dir: Path | None = None,
    as_of: date | None = None,
) -> PipelineRunSummary:
    """Spustí kompletní běh od kontroly vstupů až po atomický export statických JSONů."""
    today = as_of or date.today()
    notifier = AlertNotifier(settings.alert_webhook_url)

    with KompasDB(settings.sqlite_path) as db:
        db.initialize()
        budget_guard = BudgetGuard(
            db=db,
            max_monthly_czk=settings.max_monthly_estimated_czk,
            max_pages_per_run=settings.max_pages_per_run,
        )

        receipts_count = import_receipts_directory(db, receipts_dir=receipts_dir)
        data_changed = False
        new_flyers_count = 0
        approved_count = 0
        quarantined_count = 0

        if force_demo or not settings.has_ai_key:
            data_mode = "demo"
            if force_demo or len(db.list_all_products()) == 0:
                demo_stats = SyntheticCZAdapter(history_days=210).populate_demo_database(
                    db, as_of=today
                )
                new_flyers_count = demo_stats["flyers_recorded"]
                approved_count = demo_stats["price_events_written"]
                data_changed = True
        else:
            data_mode = "live"
            ai_client = AIClient(settings)
            discovered: list[DiscoveredFlyer] = []

            # 1. Lokální inbox_flyers/
            discovered.extend(
                LocalInboxAdapter(inbox_dir=inbox_dir).consume_inbox_flyers(
                    db, as_of=today
                )
            )

            # 2. Anti-křehký IMAP Newsletter Bridge (pokud je nastaven)
            triggered_chains: set[str] = set()
            if settings.has_newsletter_imap:
                bridge = NewsletterEmailBridge(settings)
                discovered.extend(bridge.poll_unread_flyers(db, as_of=today))
                triggered_chains = set(bridge.last_triggered_chains)

            # 3. Veřejný Web Discovery všech 5 řetězců (u řetězců s čerstvým e-mailovým
            #    upozorněním obejde ETag cache a zkontroluje rovnou čerstvou stránku)
            if check_web:
                for adapter in build_all_web_adapters(
                    user_agent=settings.http_user_agent
                ):
                    discovered.extend(
                        adapter.discover_new_flyers(
                            db,
                            as_of=today,
                            bypass_etag=(adapter.chain_id in triggered_chains),
                        )
                    )

            if discovered:
                f_saved, app_cnt, quar_cnt = ingest_discovered_flyers(
                    db,
                    discovered,
                    settings=settings,
                    ai_client=ai_client,
                    budget_guard=budget_guard,
                    notifier=notifier,
                    as_of=today,
                )
                new_flyers_count += f_saved
                approved_count += app_cnt
                quarantined_count += quar_cnt
                if f_saved > 0:
                    data_changed = True

            # Pokud v živém režimu ještě nevyšel žádný leták a DB je úplně prázdná,
            # naplníme startovní Demo data, aby čerstvý web nebyl prázdný.
            if len(db.list_all_products()) == 0:
                demo_stats = SyntheticCZAdapter(history_days=210).populate_demo_database(
                    db, as_of=today
                )
                data_mode = "demo"
                data_changed = True

        should_export = (
            force_export
            or data_changed
            or not (live_api_dir / "meta.json").is_file()
        )
        exported_offers = 0
        if should_export:
            meta = export_static_api(
                db,
                live_dir=live_api_dir,
                staging_dir=staging_api_dir,
                as_of=today,
                data_mode=data_mode,
                budget_limit_czk=settings.max_monthly_estimated_czk,
                notifier=notifier,
            )
            exported_offers = int(meta["active_offers_count"])

        spent_now = budget_guard.get_spent_czk(today.isoformat()[:7])
        return PipelineRunSummary(
            data_mode=data_mode,
            new_flyers_processed=new_flyers_count,
            offers_approved=approved_count,
            offers_quarantined=quarantined_count,
            receipts_imported=receipts_count,
            exported_active_offers=exported_offers,
            monthly_spent_czk=round(spent_now, 2),
            exported=should_export,
        )
