"""Ověření GitHub Actions workflow souborů, dokumentace pro začátečníky a čistoty repozitáře."""

from __future__ import annotations

import yaml

from kompas.config import REPO_ROOT


def test_github_actions_workflows_valid_yaml_and_twice_daily_cron() -> None:
    workflows_dir = REPO_ROOT / ".github" / "workflows"
    ci_path = workflows_dir / "ci.yml"
    flyer_path = workflows_dir / "flyer-check-twice-daily.yml"
    pages_path = workflows_dir / "deploy-pages.yml"

    for wf in (ci_path, flyer_path, pages_path):
        assert wf.is_file(), f"Chybí GitHub Actions workflow: {wf}"

    ci_data = yaml.safe_load(ci_path.read_text(encoding="utf-8"))
    flyer_text = flyer_path.read_text(encoding="utf-8")
    flyer_data = yaml.safe_load(flyer_text)
    pages_data = yaml.safe_load(pages_path.read_text(encoding="utf-8"))

    assert "jobs" in ci_data and "backend-and-legal-audit" in ci_data["jobs"]
    assert "frontend-build" in ci_data["jobs"]

    # PyYAML parsuje klíč `on` jako boolean True (YAML 1.1) nebo "on"
    on_block = flyer_data.get("on") or flyer_data.get(True)
    assert isinstance(on_block, dict)
    schedules = on_block.get("schedule", [])
    assert any(item.get("cron") == "30 4,14 * * *" for item in schedules)
    assert "workflow_dispatch" in on_block

    # Kontrola bezpečného čtení z GitHub Secrets (nikdy natvrdo zapsaný klíč)
    assert "secrets.AI_API_KEY" in flyer_text
    assert "secrets.NEWSLETTER_IMAP_HOST" in flyer_text
    assert "AIza" not in flyer_text

    assert "jobs" in pages_data and "build-and-deploy" in pages_data["jobs"]


def test_complete_beginner_and_architecture_documentation_present() -> None:
    required_docs = [
        REPO_ROOT / "docs" / "PROJECT_HANDBOOK_CZ.md",
        REPO_ROOT / "docs" / "ROADMAP.md",
        REPO_ROOT / "docs" / "SETUP_FOR_BEGINNERS.md",
        REPO_ROOT / "docs" / "GLOSSARY_CZ.md",
        REPO_ROOT / "docs" / "ARCHITECTURE.md",
        REPO_ROOT / "docs" / "ADAPTER_AND_NEWSLETTER_GUIDE.md",
        REPO_ROOT / "docs" / "REAL_WORLD_FINDINGS_CZ.md",
        REPO_ROOT / "docs" / "en" / "METHODOLOGY_EN.md",
        REPO_ROOT / "docs" / "en" / "SETUP_EN.md",
        REPO_ROOT / "README.md",
        REPO_ROOT / "README_EN.md",
        REPO_ROOT / "LICENSE",
        REPO_ROOT / "LEGAL_AND_DISCLAIMER.md",
        REPO_ROOT / "METHODOLOGY.md",
        REPO_ROOT / "PRIVACY.md",
        REPO_ROOT / "ATTRIBUTION.md",
        REPO_ROOT / "CONTRIBUTING.md",
        REPO_ROOT / "CODE_OF_CONDUCT.md",
        REPO_ROOT / "SECURITY.md",
    ]
    for doc_path in required_docs:
        assert doc_path.is_file(), f"Chybí povinný dokument: {doc_path}"
        content = doc_path.read_text(encoding="utf-8").strip()
        assert len(content) > 200, f"Dokument je podezřele krátký: {doc_path}"
