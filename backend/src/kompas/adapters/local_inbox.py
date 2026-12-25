"""Zpracování ručně vložených PDF letáků ze složky `inbox_flyers/` (Zero-Retention).

PROČ SOUBOR ZE SLOŽKY `inbox_flyers/` HNED PO NAČTENÍ DO PAMĚTI MAŽEME:
Aby na disku ani omylem nezůstávaly trvale uložené autorsky chráněné PDF soubory
obchodníků. Jakmile adaptér načte bajty PDF do RAM (pro předání Vision AI parseru),
v bloku `finally` původní soubor ze složky `inbox_flyers/` okamžitě smaže.
"""

from __future__ import annotations

import logging
import re
from datetime import date, timedelta
from pathlib import Path

from kompas.adapters.base import DiscoveredFlyer
from kompas.adapters.chains_registry import get_price_zones_map
from kompas.config import INBOX_FLYERS_DIR
from kompas.db import KompasDB
from kompas.vision.pdf_renderer import compute_sha256

logger = logging.getLogger(__name__)
_ISO_DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")


def _parse_inbox_filename(
    stem: str,
    *,
    as_of: date | None = None,
) -> tuple[str, str, str, str]:
    """Rozpozná `(chain_id, price_zone_id, valid_from, valid_to)` z názvu PDF souboru."""
    zones_map = get_price_zones_map()
    lowered = stem.lower()

    matched_zone_id: str | None = None
    # Hledáme nejdelší shodný prefix cenové zóny (např. 'albert_hypermarket')
    for zone_id in sorted(zones_map.keys(), key=len, reverse=True):
        if lowered.startswith(zone_id):
            matched_zone_id = zone_id
            break

    if matched_zone_id is None:
        # Fallback: pokud uživatel pojmenoval soubor jen 'lidl_2026-12-24.pdf'
        for zone_id, zone_def in zones_map.items():
            if lowered.startswith(zone_def.chain_id):
                matched_zone_id = zone_id
                break

    if matched_zone_id is None:
        raise ValueError(
            f"Ze jména souboru '{stem}.pdf' nelze poznat cenovou zónu. "
            "Pojmenujte soubor např. 'albert_hypermarket_2026-12-24_2026-12-30.pdf'."
        )

    dates = _ISO_DATE_RE.findall(stem)
    today = as_of or date.today()
    if len(dates) >= 2:
        valid_from, valid_to = dates[0], dates[1]
    elif len(dates) == 1:
        valid_from = dates[0]
        valid_to = (date.fromisoformat(valid_from) + timedelta(days=6)).isoformat()
    else:
        valid_from = today.isoformat()
        valid_to = (today + timedelta(days=6)).isoformat()

    chain_id = zones_map[matched_zone_id].chain_id
    return chain_id, matched_zone_id, valid_from, valid_to


class LocalInboxAdapter:
    """Načte PDF letáky vložené do `inbox_flyers/` a po přečtení do RAM je ihned smaže."""

    def __init__(self, inbox_dir: Path | None = None) -> None:
        self.inbox_dir = inbox_dir or INBOX_FLYERS_DIR

    def consume_inbox_flyers(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
    ) -> list[DiscoveredFlyer]:
        if not self.inbox_dir.is_dir():
            return []

        pdf_files = sorted(
            p
            for p in self.inbox_dir.iterdir()
            if p.is_file() and p.suffix.lower() == ".pdf"
        )
        discovered: list[DiscoveredFlyer] = []

        for pdf_path in pdf_files:
            try:
                pdf_bytes = pdf_path.read_bytes()
                chain_id, zone_id, valid_from, valid_to = _parse_inbox_filename(
                    pdf_path.stem, as_of=as_of
                )
                if not pdf_bytes.startswith(b"%PDF-"):
                    logger.warning("Soubor %s není platné PDF – mažu.", pdf_path.name)
                    continue

                sha = compute_sha256(pdf_bytes)
                if db.is_flyer_ingested(zone_id, sha):
                    logger.info(
                        "Lokální leták %s už byl dříve zpracován (SHA-256 shoda).",
                        pdf_path.name,
                    )
                    continue

                discovered.append(
                    DiscoveredFlyer(
                        chain_id=chain_id,
                        price_zone_id=zone_id,
                        source_channel="local_inbox",
                        valid_from=valid_from,
                        valid_to=valid_to,
                        pdf_bytes=pdf_bytes,
                        flyer_sha256=sha,
                        title=pdf_path.name,
                    )
                )
            finally:
                # Zero-Retention: PDF soubor v inbox_flyers/ se po převzetí do RAM vždy smaže
                pdf_path.unlink(missing_ok=True)

        return discovered
