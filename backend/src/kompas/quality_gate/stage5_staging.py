"""Fáze 5 Quality Gate: Zkušební sestavení (Staging), Legal Lint a Atomický Swap.

PROČ NIKDY NEPŘEPISUJEME ŽIVOU SLOŽKU `api/v1/` NAPŘÍMO:
Kdyby během zapisování souborů došla paměť nebo se do jednoho JSONu dostalo zakázané
slovo či rozbitý znak, uživatelům by přestala fungovat aplikace. Proto Fáze 5 nejprve
vygeneruje celé API vedle do `.staging/`, prověří strukturu JSONů i `legal_guard.py`
a teprve po 100% úspěchu bleskově prohodí složku `.staging/` za živou `v1/`.
Při jakémkoliv selhání zůstane původní `v1/` netknutá (automatický Rollback).
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from kompas.legal_guard import LegalViolationError, assert_directory_legally_clean
from kompas.notifier import AlertNotifier


class StagingGateError(RuntimeError):
    """Vyvoláno, když staging sestavení neprojde integritní nebo právní kontrolou."""


def validate_staging_directory(staging_dir: Path) -> None:
    """Ověří, že ve `.staging/` existují validní JSON soubory a nenulový počet nabídek."""
    meta_path = staging_dir / "meta.json"
    stores_path = staging_dir / "stores.json"
    zones_dir = staging_dir / "zones"

    if not meta_path.is_file() or not stores_path.is_file() or not zones_dir.is_dir():
        raise StagingGateError(
            "Ve staging složce chybí povinné soubory meta.json, stores.json nebo zones/."
        )

    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        stores = json.loads(stores_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise StagingGateError(f"Poškozený JSON ve staging složce: {exc}") from exc

    if int(meta.get("active_offers_count", 0)) <= 0:
        raise StagingGateError("Staging API obsahuje 0 aktivních nabídek – publikace zastavena.")

    if len(stores.get("chains", [])) < 5:
        raise StagingGateError("Soubor stores.json neobsahuje všech 5 českých řetězců.")

    zone_files = list(zones_dir.glob("*/offers.json"))
    if not zone_files:
        raise StagingGateError("Staging složka neobsahuje žádný soubor zones/*/offers.json.")

    total_zone_offers = 0
    for zf in zone_files:
        try:
            z_data = json.loads(zf.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise StagingGateError(f"Neplatný JSON v {zf}: {exc}") from exc
        total_zone_offers += len(z_data.get("offers", []))

    if total_zone_offers <= 0:
        raise StagingGateError("Součet nabídek napříč všemi zónami je 0.")

    # Tvrdá právní kontrola všech vygenerovaných JSON souborů
    try:
        assert_directory_legally_clean(staging_dir)
    except LegalViolationError as exc:
        raise StagingGateError(str(exc)) from exc


def atomic_swap_staging_to_live(
    *,
    staging_dir: Path,
    live_dir: Path,
    notifier: AlertNotifier | None = None,
) -> None:
    """Ověří `.staging/` a atomicky ji prohodí za živou složku `v1/` s podporou rollbacku."""
    backup_dir = live_dir.parent / ".backup"

    try:
        validate_staging_directory(staging_dir)
    except StagingGateError as exc:
        shutil.rmtree(staging_dir, ignore_errors=True)
        if notifier is not None:
            notifier.send_alert(
                severity="critical",
                title="Fáze 5 Quality Gate zablokovala publikaci API (Rollback)",
                message=str(exc),
            )
        raise

    shutil.rmtree(backup_dir, ignore_errors=True)
    live_dir.parent.mkdir(parents=True, exist_ok=True)

    had_live = live_dir.exists()
    try:
        if had_live:
            live_dir.rename(backup_dir)
        staging_dir.rename(live_dir)
    except Exception as exc:
        # Rollback: pokud by selhalo přejmenování, vrátíme původní živou složku zpět
        if not live_dir.exists() and backup_dir.exists():
            backup_dir.rename(live_dir)
        shutil.rmtree(staging_dir, ignore_errors=True)
        if notifier is not None:
            notifier.send_alert(
                severity="critical",
                title="Selhání atomického swapu API složky",
                message=str(exc),
            )
        raise StagingGateError(f"Selhal atomický swap API: {exc}") from exc
    finally:
        shutil.rmtree(backup_dir, ignore_errors=True)
