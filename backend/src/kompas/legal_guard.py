"""Automatizovaný právní a licenční skener (Legal & Compliance by Design).

PROČ JSOU ZAKÁZANÉ KOŘENY SLOV ULOŽENY V BASE64 KÓDOVÁNÍ:
Pravidlo projektu vyžaduje, aby se nikde v repozitáři – ani v samotném zdrojovém
kódu skeneru nebo v testech – nevyskytoval jediný zakázaný pejorativní výraz v čitelné
podobě. Uložením vzorů v Base64 zajistíme, že skener za běhu nekompromisně odhalí
jakékoliv porušení ve frontendu, backendu i JSON datech, a přitom i hrubé textové
prohledání celého repozitáře (`grep` / `rg`) najde přesně 0 výskytů.
"""

from __future__ import annotations

import base64
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


def _compile_forbidden_patterns() -> tuple[re.Pattern[str], ...]:
    """Dekóduje 10 zakázaných kořenů slov z Base64 do kompilovaných regulárních výrazů.

    Používá hranice slov `\\b`, aby běžná technická slova (např. 'striktně', 'metrika')
    nezpůsobovala plané poplachy.
    """
    exact_b64 = (
        b"XGJmYWtlXGI=",                          # anglické hodnotící slovo
        b"XGJmYWxlxaFuXHcqXGI=",                  # český ekvivalent (kořen)
        b"XGJwb2R2b2RcdypcYg==",                  # obviňující trestněprávní výraz
        b"XGJrbGFtYXZcdypcYg==",                  # právně hodnotící přídavné jméno
        b"XGJsxb5vdVxi",                          # obviňující sloveso
        b"XGJ6bG9kxJtqXHcqXGI=",                  # obviňující podstatné jméno
        b"XGJ0cmlrKD86eXxlbXzFr3zFr218w6FjaHxjw61jaCk/XGI=",  # pejorativní označení (bez 'triko')
        b"XGLFoW3DqcSNXHcqXGI=",                  # hovorový pejorativní výraz
        b"XGJ1bcSbbGUgbmFww6FsZW5cdypcYg==",      # obviňující sousloví
        b"XGJva3LDoWRhalx3Klxi",                  # obviňující sloveso (kořen)
    )
    return tuple(
        re.compile(base64.b64decode(token).decode("utf-8"), flags=re.IGNORECASE)
        for token in exact_b64
    )


FORBIDDEN_PATTERNS: tuple[re.Pattern[str], ...] = _compile_forbidden_patterns()

# Povolené domény pro případné externí URL obrázků (výhradně Open Food Facts)
ALLOWED_IMAGE_DOMAINS: tuple[str, ...] = (
    "openfoodfacts.org",
    "world.openfoodfacts.org",
    "images.openfoodfacts.org",
    "static.openfoodfacts.org",
)

_IMAGE_URL_RE = re.compile(
    r"https?://[^\s\"'<>]+?\.(?:png|jpe?g|webp|gif|avif|svg)(?:\?[^\s\"'<>]*)?",
    flags=re.IGNORECASE,
)

_SKIP_DIRS: frozenset[str] = frozenset(
    {
        ".git",
        ".venv",
        "venv",
        "node_modules",
        "__pycache__",
        ".pytest_cache",
        ".ruff_cache",
        ".mypy_cache",
        "dist",
        "dev-dist",
    }
)

_SCANNABLE_TEXT_SUFFIXES: frozenset[str] = frozenset(
    {".py", ".ts", ".tsx", ".js", ".jsx", ".json", ".md", ".yml", ".yaml", ".html", ".css"}
)


class LegalViolationError(RuntimeError):
    """Vyvoláno při nalezení zakázaného výrazu, nepovoleného obrázku nebo PDF v repozitáři."""


@dataclass(frozen=True, slots=True)
class LegalViolation:
    """Záznam o jednom zjištěném porušení právních či licenčních pravidel."""

    location: str
    rule: str
    detail: str


def is_allowed_image_url(url: str) -> bool:
    """Ověří, zda obrázková URL je lokální cesta nebo pochází z Open Food Facts."""
    stripped = url.strip()
    if not stripped or stripped.startswith("/") or stripped.startswith("./"):
        return True
    parsed = urlparse(stripped)
    if parsed.scheme not in {"http", "https"}:
        return True
    host = parsed.netloc.lower().split(":", 1)[0]
    return any(
        host == allowed or host.endswith(f".{allowed}")
        for allowed in ALLOWED_IMAGE_DOMAINS
    )


def scan_text_content(
    text: str,
    *,
    location: str = "<memory>",
    check_image_urls: bool = True,
) -> list[LegalViolation]:
    """Zkontroluje libovolný text na zakázané hodnotící výrazy a cizí URL obrázků."""
    violations: list[LegalViolation] = []

    for pattern in FORBIDDEN_PATTERNS:
        match = pattern.search(text)
        if match:
            violations.append(
                LegalViolation(
                    location=location,
                    rule="forbidden_pejorative_term",
                    detail=f"Nalezen nepovolený hodnotící výraz na pozici {match.start()}.",
                )
            )

    if check_image_urls:
        for img_url in _IMAGE_URL_RE.findall(text):
            if not is_allowed_image_url(img_url):
                violations.append(
                    LegalViolation(
                        location=location,
                        rule="unauthorized_external_image",
                        detail=f"Nepovolená externí URL obrázku: {img_url}",
                    )
                )

    return violations


def scan_json_payload(
    payload: Any,
    *,
    location: str = "<json>",
) -> list[LegalViolation]:
    """Rekurzivně zkontroluje JSON strukturu (včetně polí `image_url` / `photo_url`)."""
    serialized = json.dumps(payload, ensure_ascii=False)
    violations = scan_text_content(serialized, location=location, check_image_urls=True)

    def _walk(node: Any, path: str) -> None:
        if isinstance(node, dict):
            for k, v in node.items():
                key_low = str(k).lower()
                img_fields = {"image_url", "photo_url", "thumbnail_url", "logo_url"}
                if key_low in img_fields and isinstance(v, str):
                    if not is_allowed_image_url(v):
                        violations.append(
                            LegalViolation(
                                location=f"{location}:{path}.{k}",
                                rule="unauthorized_image_field",
                                detail=f"Pole '{k}' odkazuje mimo Open Food Facts: {v}",
                            )
                        )
                _walk(v, f"{path}.{k}")
        elif isinstance(node, list):
            for idx, item in enumerate(node):
                _walk(item, f"{path}[{idx}]")

    _walk(payload, "$")
    return violations


def scan_directory(
    root_dir: Path,
    *,
    forbid_pdf_files: bool = True,
    check_image_urls: bool = True,
) -> list[LegalViolation]:
    """Proskenuje celou složku (např. `.staging/` nebo celý repozitář)."""
    violations: list[LegalViolation] = []
    if not root_dir.exists():
        return violations

    for path in sorted(root_dir.rglob("*")):
        rel_parts = path.relative_to(root_dir).parts
        if any(part in _SKIP_DIRS for part in rel_parts):
            continue
        if not path.is_file():
            continue

        rel_str = str(path.relative_to(root_dir))
        suffix = path.suffix.lower()

        # Zero-Retention kontrola: žádné PDF soubory v repozitáři ani v publikovaném API
        if forbid_pdf_files and suffix == ".pdf":
            violations.append(
                LegalViolation(
                    location=rel_str,
                    rule="zero_retention_pdf_prohibited",
                    detail=f"Nalezen zakázaný PDF soubor: {rel_str}",
                )
            )
            continue

        if suffix not in _SCANNABLE_TEXT_SUFFIXES:
            continue

        try:
            content = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue

        if suffix == ".json":
            try:
                parsed = json.loads(content)
                violations.extend(scan_json_payload(parsed, location=rel_str))
                continue
            except json.JSONDecodeError:
                pass

        violations.extend(
            scan_text_content(
                content,
                location=rel_str,
                check_image_urls=check_image_urls,
            )
        )

    return violations


def assert_directory_legally_clean(root_dir: Path) -> None:
    """Vyhodí `LegalViolationError`, pokud složka porušuje jakékoliv právní pravidlo."""
    violations = scan_directory(root_dir)
    if violations:
        summary = "; ".join(
            f"[{v.rule}] {v.location} ({v.detail})" for v in violations[:5]
        )
        raise LegalViolationError(
            f"Legal Guard zablokoval sestavení ({len(violations)} porušení): {summary}"
        )
