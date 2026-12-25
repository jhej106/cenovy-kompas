"""Fáze 1 Quality Gate: Circuit Breaker (objemová pojistka proti výpadku čtení).

PROČ EXISTUJE FÁZE 1:
Kdyby obchodník nahrál poškozené nebo prázdné PDF (případně jen titulní obálku s 2
položkami místo obvyklých 120), slepý import by způsobil, že uživatelům zmizí nabídky
z jejich obchodu. Circuit Breaker (jistič) zastaví podezřele malý import hned u vchodu,
ponechá v platnosti předchozí funkční data a pošle upozornění správci.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from kompas.config import QG_MAX_ACTIVE_DROP_RATIO, QG_MIN_ITEMS_PER_FLYER
from kompas.db import KompasDB
from kompas.models import RawFlyerItem
from kompas.notifier import AlertNotifier


@dataclass(frozen=True, slots=True)
class Stage1CircuitResult:
    """Výsledek objemové kontroly celého letáku / cenové zóny."""

    passed: bool
    items_count: int
    avg_30d_approved: float | None
    reason: str | None = None


def check_stage1_circuit_breaker(
    db: KompasDB,
    *,
    chain_id: str,
    price_zone_id: str,
    raw_items: list[RawFlyerItem],
    notifier: AlertNotifier | None = None,
    as_of: date | None = None,
    min_items: int = QG_MIN_ITEMS_PER_FLYER,
    max_drop_ratio: float = QG_MAX_ACTIVE_DROP_RATIO,
) -> Stage1CircuitResult:
    """Ověří, že leták nemá méně než 5 položek ani propad > 50 % oproti 30dennímu průměru."""
    count = len(raw_items)
    today = as_of or date.today()
    since_iso = (today - timedelta(days=30)).isoformat()

    row = db.connection.execute(
        """
        SELECT AVG(items_approved) AS avg_approved
        FROM ingested_flyers
        WHERE price_zone_id = ?
          AND items_approved > 0
          AND substr(processed_at, 1, 10) >= ?
        """,
        (price_zone_id, since_iso),
    ).fetchone()

    avg_30d = (
        float(row["avg_approved"])
        if row is not None and row["avg_approved"] is not None
        else None
    )

    if count < min_items:
        reason = (
            f"Circuit Breaker ({price_zone_id}): leták obsahuje pouze {count} položek "
            f"(minimum je {min_items}). Ponechávám předchozí data."
        )
        if notifier is not None:
            notifier.send_alert(
                severity="error",
                title=f"Circuit Breaker zastavil import ({chain_id} / {price_zone_id})",
                message=reason,
            )
        return Stage1CircuitResult(
            passed=False,
            items_count=count,
            avg_30d_approved=avg_30d,
            reason=reason,
        )

    if avg_30d is not None and avg_30d >= min_items:
        min_expected = avg_30d * (1.0 - max_drop_ratio)
        if count < min_expected:
            reason = (
                f"Circuit Breaker ({price_zone_id}): počet položek ({count}) klesl "
                f"o více než {int(max_drop_ratio * 100)} % pod 30denní průměr "
                f"({avg_30d:.1f}). Ponechávám předchozí data."
            )
            if notifier is not None:
                notifier.send_alert(
                    severity="error",
                    title=f"Propad objemu letáku ({chain_id} / {price_zone_id})",
                    message=reason,
                )
            return Stage1CircuitResult(
                passed=False,
                items_count=count,
                avg_30d_approved=avg_30d,
                reason=reason,
            )

    return Stage1CircuitResult(
        passed=True,
        items_count=count,
        avg_30d_approved=avg_30d,
        reason=None,
    )
