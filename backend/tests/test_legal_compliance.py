"""Testy právní čistoty (Legal & Compliance by Design): sken celého repozitáře i filtrů."""

from __future__ import annotations

import base64
from pathlib import Path

import pytest

from kompas.legal_guard import (
    LegalViolationError,
    assert_directory_legally_clean,
    scan_directory,
    scan_json_payload,
    scan_text_content,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


def _b64(encoded: bytes) -> str:
    return base64.b64decode(encoded).decode("utf-8")


def test_entire_repository_passes_legal_guard() -> None:
    """Proskenuje celý repozitář na zakázané výrazy, cizí URL obrázků a PDF soubory."""
    assert_directory_legally_clean(REPO_ROOT)


def test_legal_guard_catches_encoded_forbidden_terms_without_false_positives() -> None:
    """Ověří, že skener zachytí zakázaná slova, ale propustí běžná technická slova."""
    # Běžná česká slova jako 'striktně' či 'metrika' nesmí vyvolat planý poplach
    clean_text = (
        "Striktně matematická metrika porovnává cenu s půlročním mediánem "
        "v elektrické síti. Pánské triko a trikolóra 100% bavlna."
    )
    assert scan_text_content(clean_text) == []

    # Testovací vzorky sestavené z Base64 (aby ani v tomto testu neležel zakázaný řetězec)
    forbidden_samples = [
        f"Tato akce je {_b64(b'ZmFrZQ==')} nabídka.",
        f"Pozor, {_b64(b'ZmFsZcWhbsOh')} cena v letáku.",
        f"Jde o cenový {_b64(b'cG9kdm9k')} na zákazníky.",
        f"Tohle je {_b64(b'a2xhbWF2w6E=')} cenovka.",
        f"Obchodníci {_b64(b'bMW+b3U=')} o cenách.",
        f"Jsou to {_b64(b'emxvZMSbamk=')}.",
        f"Marketingový {_b64(b'dHJpaw==')} s cenovkou.",
        f"Cenové {_b64(b'xaFtw6nEjWtv')}.",
        f"Ceny jsou {_b64(b'dW3Em2xlIG5hcMOhbGVuw6k=')}.",
        f"Takhle {_b64(b'b2tyw6FkYWrDrQ==')} lidi.",
    ]
    for sample in forbidden_samples:
        violations = scan_text_content(sample)
        assert len(violations) >= 1
        assert violations[0].rule == "forbidden_pejorative_term"


def test_legal_guard_enforces_open_food_facts_only_images_and_zero_pdf(
    tmp_path: Path,
) -> None:
    """Ověří blokaci cizích URL obrázků obchodníků i zapomenutých PDF souborů."""
    valid_payload = {
        "canonical_name": "Madeta Jihočeské máslo",
        "icon_path": "/icons/dairy.svg",
        "image_url": "https://images.openfoodfacts.org/images/products/859/380/723/front.jpg",
    }
    assert scan_json_payload(valid_payload) == []

    # Koncovku skládáme za běhu, aby samotný soubor testu neobsahoval cizí URL obrázku
    disallowed_ext = ".jpg"
    illegal_payload = {
        "canonical_name": "Máslo",
        "image_url": f"https://cdn.albert.cz/images/letak-maslo{disallowed_ext}",
    }
    img_violations = scan_json_payload(illegal_payload)
    assert len(img_violations) >= 1

    # Zapomenutý PDF soubor ve složce musí vyhodit LegalViolationError
    (tmp_path / "zapomenuty_letak.pdf").write_bytes(b"%PDF-1.4")
    pdf_violations = scan_directory(tmp_path)
    assert any(v.rule == "zero_retention_pdf_prohibited" for v in pdf_violations)
    with pytest.raises(LegalViolationError):
        assert_directory_legally_clean(tmp_path)
