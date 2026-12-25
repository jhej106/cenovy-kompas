"""Převod stránek PDF letáku na dočasné komprimované obrázky (Zero-Retention).

PROČ JE TENTO MODUL NAVRŽEN JAKO KONTEXTOVÝ MANAŽER (`with ... as pages`):
1. Právní ochrana (Zero-Retention): Zdrojové PDF ani vyrenderované JPEG obrázky
   se NIKDY neukládají do složky projektu. Žijí výhradně pár sekund v izolovaném
   systémovém dočasném adresáři (`tempfile.TemporaryDirectory`) a v bloku `finally`
   jsou okamžitě a nenávratně smazány z disku – i kdyby uprostřed čtení vypadl internet
   nebo AI vrátila chybu.
2. Finanční úspora: Každá stránka je zmenšena tak, aby delší strana měla maximálně
   `1150 px` a uložena jako JPEG s kvalitou `80`. Cenovky a gramáže zůstávají perfektně
   čitelné, ale spotřeba vstupních Vision tokenů klesne o 60–75 %.
"""

from __future__ import annotations

import hashlib
import io
import shutil
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

import pymupdf as fitz
from PIL import Image

from kompas.config import IMAGE_JPEG_QUALITY, IMAGE_MAX_SIDE_PX
from kompas.normalizer import strip_diacritics

# Klíčová slova na stránkách, které neobsahují potraviny ani drogerii (úspora tokenů)
DEFAULT_NON_FOOD_KEYWORDS: tuple[str, ...] = (
    "zahradni nabytek",
    "dilna a naradi",
    "elektricke naradi",
    "damska moda",
    "panska moda",
    "detska moda",
    "oteviraci doba prodejen",
    "seznam prodejen",
    "pravidla souteze",
)

# Znaky typické pro běžnou stránku s potravinami – pokud stránka obsahuje gramáže,
# nikdy ji nepřeskakujeme, i kdyby na okraji zmiňovala soutěž.
_FOOD_UNIT_HINTS: tuple[str, ...] = ("100 g", "250 g", "500 g", "1 kg", "1 l", "1,5 l", "ml")


@dataclass(frozen=True, slots=True)
class RenderedFlyerPage:
    """Metadata a komprimované bajty jedné dočasně vyrenderované stránky letáku."""

    page_number: int  # 1-indexované číslo stránky v původním PDF
    temp_image_path: Path
    jpeg_bytes: bytes
    width_px: int
    height_px: int


@dataclass(frozen=True, slots=True)
class EphemeralRenderBatch:
    """Výsledek dočasného vyrenderování PDF letáku uvnitř TemporaryDirectory."""

    flyer_sha256: str
    total_pdf_pages: int
    skipped_page_numbers: list[int]
    rendered_pages: list[RenderedFlyerPage]
    temp_dir_path: Path


def compute_sha256(data: bytes) -> str:
    """Spočítá otisk SHA-256 souboru pro 100% spolehlivou deduplikaci letáků."""
    return hashlib.sha256(data).hexdigest()


def _should_skip_non_food_page(
    page_text: str,
    non_food_keywords: tuple[str, ...],
) -> bool:
    """Rychlý předfiltr nad textovou vrstvou PDF (pokud v PDF existuje)."""
    if not page_text or len(page_text.strip()) < 20:
        # Skenované PDF bez textové vrstvy nikdy naslepo nepřeskakujeme
        return False

    ascii_low = strip_diacritics(page_text.lower())
    if any(unit_hint in ascii_low for unit_hint in _FOOD_UNIT_HINTS):
        return False

    hits = sum(1 for kw in non_food_keywords if kw in ascii_low)
    return hits >= 1


def _pixmap_to_optimized_jpeg(
    pix: fitz.Pixmap,
    *,
    max_side_px: int,
    jpeg_quality: int,
) -> tuple[bytes, int, int]:
    """Převede PyMuPDF Pixmap na zmenšený RGB JPEG s maximální stranou `max_side_px`."""
    mode = "RGBA" if pix.alpha else "RGB"
    img = Image.frombytes(mode, (pix.width, pix.height), pix.samples)
    if img.mode != "RGB":
        img = img.convert("RGB")

    width, height = img.size
    longest = max(width, height)
    if longest > max_side_px:
        scale = max_side_px / float(longest)
        new_size = (max(1, int(round(width * scale))), max(1, int(round(height * scale))))
        img = img.resize(new_size, Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=jpeg_quality, optimize=True)
    final_w, final_h = img.size
    return buf.getvalue(), final_w, final_h


@contextmanager
def render_pdf_pages_ephemeral(
    pdf_bytes: bytes,
    *,
    max_side_px: int = IMAGE_MAX_SIDE_PX,
    jpeg_quality: int = IMAGE_JPEG_QUALITY,
    max_pages: int | None = None,
    skip_non_food_pages: bool = True,
    non_food_keywords: tuple[str, ...] = DEFAULT_NON_FOOD_KEYWORDS,
) -> Iterator[EphemeralRenderBatch]:
    """Bezpečně převede PDF bajty na dočasné JPEG stránky a v `finally` vše smaže.

    Garantuje pravidlo Zero-Retention: po opuštění bloku `with` neexistuje na disku
    ani dočasný PDF soubor, ani žádný JPEG obrázek stránky.
    """
    if not pdf_bytes:
        raise ValueError("Prázdný obsah PDF letáku (0 bajtů).")

    flyer_hash = compute_sha256(pdf_bytes)
    tmp_dir_obj = tempfile.TemporaryDirectory(prefix="kompas_flyer_")
    tmp_dir = Path(tmp_dir_obj.name)

    try:
        temp_pdf_path = tmp_dir / "source_ephemeral.pdf"
        temp_pdf_path.write_bytes(pdf_bytes)

        rendered: list[RenderedFlyerPage] = []
        skipped: list[int] = []

        doc = fitz.open(str(temp_pdf_path))
        try:
            total_pages = doc.page_count
            limit = min(total_pages, max_pages) if max_pages is not None else total_pages

            for idx in range(limit):
                page_num = idx + 1
                page = doc.load_page(idx)

                if skip_non_food_pages:
                    raw_text = page.get_text("text") or ""
                    if _should_skip_non_food_page(raw_text, non_food_keywords):
                        skipped.append(page_num)
                        continue

                # Zvolíme počáteční škálování PyMuPDF tak, aby se renderovalo rychle a ostře
                rect = page.rect
                page_longest_pt = max(rect.width, rect.height, 1.0)
                zoom = min(2.5, max(1.0, (max_side_px * 1.15) / page_longest_pt))
                pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)

                jpeg_data, w_px, h_px = _pixmap_to_optimized_jpeg(
                    pix,
                    max_side_px=max_side_px,
                    jpeg_quality=jpeg_quality,
                )
                img_path = tmp_dir / f"page_{page_num:03d}.flyer_page.jpg"
                img_path.write_bytes(jpeg_data)

                rendered.append(
                    RenderedFlyerPage(
                        page_number=page_num,
                        temp_image_path=img_path,
                        jpeg_bytes=jpeg_data,
                        width_px=w_px,
                        height_px=h_px,
                    )
                )
        finally:
            doc.close()

        # Zdrojové dočasné PDF smažeme ještě PŘED předáním obrázků AI parseru
        temp_pdf_path.unlink(missing_ok=True)

        yield EphemeralRenderBatch(
            flyer_sha256=flyer_hash,
            total_pdf_pages=total_pages,
            skipped_page_numbers=skipped,
            rendered_pages=rendered,
            temp_dir_path=tmp_dir,
        )
    finally:
        # Dvojitá pojistka Zero-Retention: uklidí TemporaryDirectory i případné zbytky
        try:
            tmp_dir_obj.cleanup()
        finally:
            if tmp_dir.exists():
                shutil.rmtree(tmp_dir, ignore_errors=True)
