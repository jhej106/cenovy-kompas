"""Orchestrátor Fází 1 až 4 Quality Gate pro import jednoho letáku / cenové zóny."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from kompas.config import DEFAULT_MAX_REFEREE_ITEMS_PER_RUN, QG_MIN_ITEMS_PER_FLYER
from kompas.db import KompasDB
from kompas.models import NormalizedOffer, RawFlyerItem
from kompas.notifier import AlertNotifier
from kompas.quality_gate.stage1_circuit import check_stage1_circuit_breaker
from kompas.quality_gate.stage2_schema import run_stage2_schema_validation
from kompas.quality_gate.stage3_anomaly import run_stage3_anomaly_detection
from kompas.quality_gate.stage4_ai_referee import run_stage4_ai_referee
from kompas.vision.ai_client import AIClient
from kompas.vision.budget_guard import BudgetGuard


@dataclass(frozen=True, slots=True)
class ZoneQualityGateReport:
    """Souhrnná zpráva o průchodu letáku Fázemi 1 až 4."""

    circuit_passed: bool
    circuit_reason: str | None
    extracted_count: int
    approved_offers: list[NormalizedOffer]
    quarantined_count: int
    suspicious_count: int
    fixed_parse_count: int


class QualityGateRunner:
    """Provádí Fáze 1 -> 2 -> 3 -> 4 nad surovými položkami přečteného letáku."""

    def __init__(
        self,
        db: KompasDB,
        *,
        ai_client: AIClient | None = None,
        budget_guard: BudgetGuard | None = None,
        notifier: AlertNotifier | None = None,
        min_items_per_flyer: int = QG_MIN_ITEMS_PER_FLYER,
        max_referee_items: int = DEFAULT_MAX_REFEREE_ITEMS_PER_RUN,
    ) -> None:
        self.db = db
        self.ai_client = ai_client
        self.budget_guard = budget_guard
        self.notifier = notifier
        self.min_items_per_flyer = min_items_per_flyer
        self.max_referee_items = max_referee_items

    def evaluate_flyer_items(
        self,
        *,
        chain_id: str,
        price_zone_id: str,
        raw_items: list[RawFlyerItem],
        valid_from: str,
        valid_to: str,
        as_of: date | None = None,
    ) -> ZoneQualityGateReport:
        # Fáze 1: Circuit Breaker
        s1 = check_stage1_circuit_breaker(
            self.db,
            chain_id=chain_id,
            price_zone_id=price_zone_id,
            raw_items=raw_items,
            notifier=self.notifier,
            as_of=as_of,
            min_items=self.min_items_per_flyer,
        )
        if not s1.passed:
            return ZoneQualityGateReport(
                circuit_passed=False,
                circuit_reason=s1.reason,
                extracted_count=len(raw_items),
                approved_offers=[],
                quarantined_count=0,
                suspicious_count=0,
                fixed_parse_count=0,
            )

        # Fáze 2: Validace schématu a jednotkových cen
        s2 = run_stage2_schema_validation(
            self.db,
            chain_id=chain_id,
            price_zone_id=price_zone_id,
            raw_items=raw_items,
            valid_from=valid_from,
            valid_to=valid_to,
        )

        # Fáze 3: Matematický detektor anomálií oproti 180d historii
        s3 = run_stage3_anomaly_detection(
            self.db,
            chain_id=chain_id,
            valid_pairs=s2.valid_pairs,
            as_of=as_of,
        )

        # Fáze 4: Dávkový AI Rozhodčí jen pro podezřelé položky z Fáze 3
        s4 = run_stage4_ai_referee(
            self.db,
            chain_id=chain_id,
            price_zone_id=price_zone_id,
            candidates=s3.suspicious_candidates,
            ai_client=self.ai_client,
            budget_guard=self.budget_guard,
            max_items_per_run=self.max_referee_items,
        )

        approved = list(s3.clean_offers) + list(s4.approved_offers)
        return ZoneQualityGateReport(
            circuit_passed=True,
            circuit_reason=None,
            extracted_count=len(raw_items),
            approved_offers=approved,
            quarantined_count=s2.quarantined_count + s4.quarantined_count,
            suspicious_count=len(s3.suspicious_candidates),
            fixed_parse_count=s4.fixed_parse_count,
        )
