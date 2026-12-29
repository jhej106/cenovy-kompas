"""Testy Fáze 1: Registr 5 českých řetězců, poboček, právní dokumentace a .gitignore."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from kompas.adapters.chains_registry import (
    CHAINS,
    DEFAULT_BRANCHES,
    PRICE_ZONES,
    export_registry_snapshot,
    get_chains_map,
    get_price_zones_map,
    load_all_branches,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_six_czech_chains_registered() -> None:
    """Ověří přítomnost všech 6 českých potravinových řetězců včetně Globusu."""
    chains_map = get_chains_map()
    assert set(chains_map.keys()) == {
        "albert",
        "lidl",
        "kaufland",
        "penny",
        "billa",
        "globus",
    }

    short_codes = {chain.short_code for chain in CHAINS}
    assert short_codes == {"AL", "LI", "KA", "PE", "BI", "GL"}

    for chain in CHAINS:
        assert chain.loyalty_program_name
        assert chain.accent_color.startswith("#")


def test_all_eleven_price_zones_covered() -> None:
    """Ověří existenci všech 11 cenových zón napříč 6 řetězci."""
    zones_map = get_price_zones_map()
    expected_zones = {
        "albert_hypermarket",
        "albert_supermarket",
        "lidl_national",
        "kaufland_praha",
        "kaufland_stredni_cechy",
        "kaufland_morava",
        "kaufland_zapad",
        "penny_national",
        "billa_standard",
        "billa_express_city",
        "globus_hypermarket",
    }
    assert len(PRICE_ZONES) == 11
    assert set(zones_map.keys()) == expected_zones


def test_branches_count_cities_and_referential_integrity() -> None:
    """Ověří minimálně 25 poboček, pokrytí 7 krajských měst a platnost vazeb."""
    branches = load_all_branches()
    assert len(DEFAULT_BRANCHES) >= 25
    assert len(branches) >= len(DEFAULT_BRANCHES)

    required_cities = {
        "Praha",
        "Brno",
        "Ostrava",
        "Plzeň",
        "Olomouc",
        "Liberec",
        "České Budějovice",
    }
    present_cities = {branch.city for branch in branches}
    assert required_cities.issubset(present_cities)

    # Každý z 5 řetězců i každá z 10 cenových zón má alespoň jednu reálnou pobočku
    assert {branch.chain_id for branch in branches} == set(get_chains_map().keys())
    assert {branch.price_zone_id for branch in branches} == set(
        get_price_zones_map().keys()
    )


def test_one_line_json_extra_branch_loading_and_validation(tmp_path: Path) -> None:
    """Ověří přidání nové pobočky jedním JSON záznamem i zachycení chybné zóny."""
    valid_json = tmp_path / "extra_valid.json"
    valid_json.write_text(
        json.dumps(
            [
                {
                    "id": "pe_pardubice_palackeho",
                    "chain_id": "penny",
                    "price_zone_id": "penny_national",
                    "name": "Penny Pardubice Palackého",
                    "street": "Palackého tř. 2748",
                    "city": "Pardubice",
                    "postal_code": "530 02",
                }
            ]
        ),
        encoding="utf-8",
    )
    snapshot = export_registry_snapshot(extra_branches_path=valid_json)
    branch_ids = {item["id"] for item in snapshot["branches"]}
    assert "pe_pardubice_palackeho" in branch_ids

    # Zóna patřící jinému řetězci musí vyvolat srozumitelnou chybu ValueError
    mismatch_json = tmp_path / "extra_mismatch.json"
    mismatch_json.write_text(
        json.dumps(
            [
                {
                    "id": "bad_branch",
                    "chain_id": "lidl",
                    "price_zone_id": "albert_hypermarket",
                    "name": "Neplatná kombinace",
                    "street": "Testovací 1",
                    "city": "Praha",
                    "postal_code": "110 00",
                }
            ]
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="albert_hypermarket"):
        load_all_branches(extra_branches_path=mismatch_json)


def test_required_legal_documents_and_gitignore_protections() -> None:
    """Ověří přítomnost povinných právních dokumentů a blokaci .env a *.pdf v .gitignore."""
    required_files = [
        "LICENSE",
        "README.md",
        "LEGAL_AND_DISCLAIMER.md",
        "METHODOLOGY.md",
        "PRIVACY.md",
        "ATTRIBUTION.md",
        "CONTRIBUTING.md",
        "CODE_OF_CONDUCT.md",
        "SECURITY.md",
        "docs/GLOSSARY_CZ.md",
        "backend/.env.example",
        ".github/PULL_REQUEST_TEMPLATE.md",
        ".github/ISSUE_TEMPLATE/bug_report.yml",
        ".github/ISSUE_TEMPLATE/feature_request.yml",
        ".github/ISSUE_TEMPLATE/data_correction.yml",
    ]
    for rel_path in required_files:
        file_path = REPO_ROOT / rel_path
        assert file_path.is_file(), f"Chybí povinný soubor Fáze 1: {rel_path}"
        assert file_path.stat().st_size > 50, f"Soubor {rel_path} je prázdný."

    gitignore_text = (REPO_ROOT / ".gitignore").read_text(encoding="utf-8")
    assert ".env" in gitignore_text
    assert "*.pdf" in gitignore_text
