"""Adaptér pro obchodní řetězec Globus (hypermarkety ČR + věrnostní program Můj Globus).

PROČ STAHUJEME STRÁNKY PŘES CLOUDFLARE CDN (`action-offers.globus.cz`) SE ZÁLOHOU `pdfAsset`:
Přímý PDF endpoint `gapi.globus.cz` běží na lokálním českém serveru bez Cloudflare a z
datacenterových IP adres GitHub Actions (US Azure) vyprší na `robots.txt` timeout.
Naopak samotná stránka `www.globus.cz` i předrenderované stránky letáku `jpgAssetsProcessed`
(`action-offers.globus.cz/<hash>-1218`) jsou dostupné přes globální Cloudflare CDN, jsou
menší (~7,5 MB místo 30 MB PDF) a umožňují okamžitou deduplikaci přes `offer_etag` ještě
před stažením jediného obrázku.
"""

from __future__ import annotations

import hashlib
import io
import json
import logging
import re
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

import httpx
import pymupdf
from PIL import Image

from kompas.adapters.base import BaseFlyerAdapter, DiscoveredFlyer
from kompas.db import KompasDB
from kompas.vision.pdf_renderer import compute_sha256

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class GlobusNuxtFlyerSpec:
    """Metadata hlavního kompletního letáku Globusu vytažená z `__NUXT_DATA__`."""

    action_offer_id: str
    modified: str
    offer_name: str
    valid_from: str
    valid_to: str
    pdf_url: str
    page_image_urls: tuple[str, ...]
    offer_etag: str


def _assemble_jpegs_to_pdf_in_memory(image_blobs: list[bytes]) -> bytes:
    """Sestaví stažené JPEG stránky výhradně v RAM do validního PDF (Zero-Retention)."""
    doc = pymupdf.open()
    try:
        for blob in image_blobs:
            with Image.open(io.BytesIO(blob)) as img:
                width, height = img.size
            page = doc.new_page(width=float(width), height=float(height))
            page.insert_image(page.rect, stream=blob)
        doc.set_metadata({})
        return doc.tobytes(garbage=3)
    finally:
        doc.close()


class GlobusFlyerAdapter(BaseFlyerAdapter):
    """Získává hlavní týdenní akční leták Globus přes Nuxt SSR (`jpgAssetsProcessed`).

    PROČ ČTEME POUZE HLAVNÍ KOMPLETNÍ LETÁK (`MainFlyer` + `isComplete=true`):
    Globus na stránce `/letaky` zároveň zveřejňuje krátké jídelní lístky restaurací
    a sezónní tématické katalogy. Zpracováním výhradně hlavního potravinového letáku
    držíme dodatečné náklady Vision AI kolem +5 až +8 Kč měsíčně při plném pokrytí akcí.
    """

    chain_id = "globus"

    def extract_globus_nuxt_flyer_specs(
        self,
        html: str,
        *,
        default_from: str,
        default_to: str,
        as_of: date | None = None,
        max_flyers: int = 1,
    ) -> list[GlobusNuxtFlyerSpec]:
        """Extrahuje specifikace hlavních kompletních letáků včetně URL stránek na CDN."""
        match = re.search(
            r'<script[^>]+id=["\']__NUXT_DATA__["\'][^>]*>(.*?)</script>',
            html,
            flags=re.S | re.I,
        )
        if not match:
            return []

        try:
            payload = json.loads(match.group(1))
        except json.JSONDecodeError:
            return []

        if not isinstance(payload, list):
            return []

        def _resolve(val: Any) -> Any:
            if isinstance(val, int) and 0 <= val < len(payload):
                return payload[val]
            return val

        today = as_of or date.today()
        candidates: list[tuple[int, str, GlobusNuxtFlyerSpec]] = []
        seen_keys: set[str] = set()

        for node in payload:
            if not isinstance(node, dict):
                continue
            if "offerType" not in node or (
                "pdfAsset" not in node and "jpgAssetsProcessed" not in node
            ):
                continue

            offer_type = str(_resolve(node.get("offerType")) or "").strip()
            is_complete = _resolve(node.get("isComplete"))
            if offer_type != "MainFlyer" or is_complete is not True:
                continue

            offer_name = str(_resolve(node.get("actionOfferName")) or "")
            slug = str(_resolve(node.get("slug")) or "")
            pdf_url = str(_resolve(node.get("pdfAsset")) or "").strip()
            if not pdf_url.startswith("http"):
                pdf_url = ""

            if self.should_skip_catalog_url(f"{offer_name} {slug} {pdf_url}"):
                continue

            raw_processed = _resolve(node.get("jpgAssetsProcessed"))
            page_urls: list[str] = []
            if isinstance(raw_processed, list):
                for entry_ref in raw_processed:
                    entry = _resolve(entry_ref)
                    if not isinstance(entry, dict):
                        continue
                    opt = _resolve(entry.get("optimized"))
                    chosen_url = ""
                    if isinstance(opt, dict):
                        for pref_key in ("1218", "866", "original"):
                            raw_u = _resolve(opt.get(pref_key))
                            if isinstance(raw_u, str) and raw_u.startswith("http"):
                                chosen_url = raw_u.strip()
                                break
                    if not chosen_url:
                        raw_orig = _resolve(entry.get("original"))
                        if isinstance(raw_orig, str) and raw_orig.startswith("http"):
                            chosen_url = raw_orig.strip()
                    if chosen_url:
                        page_urls.append(chosen_url)

            if not page_urls and not pdf_url:
                continue

            raw_from = str(_resolve(node.get("validFrom")) or "")[:10]
            raw_to = str(_resolve(node.get("validTo")) or "")[:10]
            v_from = raw_from if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_from) else default_from
            v_to = raw_to if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_to) else default_to

            try:
                start_d = date.fromisoformat(v_from)
                end_d = date.fromisoformat(v_to)
            except ValueError:
                start_d = date.fromisoformat(default_from)
                end_d = date.fromisoformat(default_to)
                v_from, v_to = default_from, default_to

            # Přeskočíme již expirované letáky a příliš vzdálené budoucí letáky (> 7 dní)
            if end_d < today - timedelta(days=1):
                continue
            if start_d > today + timedelta(days=7):
                continue

            action_offer_id = str(_resolve(node.get("actionOfferId")) or "").strip()
            modified = str(_resolve(node.get("modified")) or "").strip()
            if action_offer_id or modified:
                offer_etag = f"globus:{action_offer_id}:{modified}"
            else:
                fingerprint = hashlib.sha256(
                    "|".join(page_urls or [pdf_url]).encode("utf-8")
                ).hexdigest()[:16]
                offer_etag = f"globus:{fingerprint}"

            if offer_etag in seen_keys:
                continue
            seen_keys.add(offer_etag)

            priority = 0 if start_d <= today <= end_d else 1
            spec = GlobusNuxtFlyerSpec(
                action_offer_id=action_offer_id,
                modified=modified,
                offer_name=offer_name,
                valid_from=v_from,
                valid_to=v_to,
                pdf_url=pdf_url,
                page_image_urls=tuple(page_urls),
                offer_etag=offer_etag,
            )
            candidates.append((priority, v_from, spec))

        candidates.sort(key=lambda item: (item[0], item[1]))
        return [spec for _, _, spec in candidates[:max_flyers]]

    def _is_etag_already_ingested(
        self, db: KompasDB, price_zone_id: str, offer_etag: str
    ) -> bool:
        row = db.connection.execute(
            """
            SELECT 1 FROM ingested_flyers
            WHERE price_zone_id = ? AND source_etag = ?
            LIMIT 1
            """,
            (price_zone_id, offer_etag),
        ).fetchone()
        return row is not None

    def discover_new_flyers(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
        bypass_etag: bool = False,
    ) -> list[DiscoveredFlyer]:
        """Stáhne nový hlavní leták Globusu přes Cloudflare CDN (se zálohou `pdfAsset`)."""
        discovered: list[DiscoveredFlyer] = []
        zones_cfg: dict[str, Any] = self.chain_config.get("zones") or {}
        default_from, default_to = self.compute_default_validity(as_of=as_of)

        with httpx.Client(
            transport=self._transport,
            timeout=self._timeout,
            headers={"User-Agent": self.user_agent},
            follow_redirects=True,
        ) as client:
            for zone_id, z_cfg in zones_cfg.items():
                discovery_url = str(z_cfg.get("discovery_url", "")).strip()
                if not discovery_url:
                    continue

                if not self.robots_guard.is_allowed(discovery_url):
                    logger.info(
                        "[%s/%s] Přeskakuji %s – zakázáno v robots.txt.",
                        self.chain_id,
                        zone_id,
                        discovery_url,
                    )
                    continue

                self.rate_limiter.wait_for_url(discovery_url)
                try:
                    resp = client.get(discovery_url)
                except httpx.HTTPError as exc:
                    logger.warning(
                        "[%s/%s] Síťová chyba při kontrole %s: %s",
                        self.chain_id,
                        zone_id,
                        discovery_url,
                        exc,
                    )
                    continue

                if resp.status_code >= 400:
                    logger.warning(
                        "[%s/%s] Neočekávaný HTTP status %s na %s.",
                        self.chain_id,
                        zone_id,
                        resp.status_code,
                        discovery_url,
                    )
                    continue

                max_flyers = int(z_cfg.get("max_flyers", 1))
                specs = self.extract_globus_nuxt_flyer_specs(
                    resp.text,
                    default_from=default_from,
                    default_to=default_to,
                    as_of=as_of,
                    max_flyers=max_flyers,
                )

                for spec in specs:
                    if not bypass_etag and self._is_etag_already_ingested(
                        db, zone_id, spec.offer_etag
                    ):
                        logger.info(
                            "[%s/%s] Leták %s už je v DB (offer_etag shoda) "
                            "– 0 stahování, 0 tokenů.",
                            self.chain_id,
                            zone_id,
                            spec.offer_etag,
                        )
                        continue

                    # 1. Primární cesta: předrenderované stránky přes Cloudflare CDN
                    if spec.page_image_urls and self.robots_guard.is_allowed(
                        spec.page_image_urls[0]
                    ):
                        image_blobs: list[bytes] = []
                        for img_url in spec.page_image_urls:
                            if not self.robots_guard.is_allowed(img_url):
                                logger.info(
                                    "[%s/%s] Stránka %s zakázána v robots.txt – přeskakuji.",
                                    self.chain_id,
                                    zone_id,
                                    img_url,
                                )
                                continue
                            self.rate_limiter.wait_for_url(img_url)
                            try:
                                img_resp = client.get(img_url)
                            except httpx.HTTPError as exc:
                                logger.warning(
                                    "[%s/%s] Nelze stáhnout stránku %s: %s",
                                    self.chain_id,
                                    zone_id,
                                    img_url,
                                    exc,
                                )
                                continue
                            content_type = (
                                img_resp.headers.get("content-type") or ""
                            ).lower()
                            if (
                                img_resp.status_code < 400
                                and img_resp.content
                                and (
                                    content_type.startswith("image/")
                                    or img_resp.content.startswith(b"\xff\xd8")
                                )
                            ):
                                image_blobs.append(img_resp.content)

                        min_required = max(1, len(spec.page_image_urls) // 2)
                        if len(image_blobs) >= min_required:
                            pdf_bytes = _assemble_jpegs_to_pdf_in_memory(image_blobs)
                            pdf_hash = compute_sha256(pdf_bytes)
                            if db.is_flyer_ingested(zone_id, pdf_hash):
                                logger.info(
                                    "[%s/%s] Leták %s už je v DB (SHA-256 shoda) – 0 AI tokenů.",
                                    self.chain_id,
                                    zone_id,
                                    pdf_hash[:12],
                                )
                                continue
                            logger.info(
                                "[%s/%s] Staženo %d/%d stránek z Cloudflare CDN (%s).",
                                self.chain_id,
                                zone_id,
                                len(image_blobs),
                                len(spec.page_image_urls),
                                spec.offer_etag,
                            )
                            discovered.append(
                                DiscoveredFlyer(
                                    chain_id=self.chain_id,
                                    price_zone_id=zone_id,
                                    source_channel="web_discovery",
                                    valid_from=spec.valid_from,
                                    valid_to=spec.valid_to,
                                    pdf_bytes=pdf_bytes,
                                    flyer_sha256=pdf_hash,
                                    source_url=spec.page_image_urls[0],
                                    etag=spec.offer_etag,
                                    title=spec.offer_name or "Globus Hlavní leták",
                                )
                            )
                            continue
                        logger.warning(
                            "[%s/%s] Z Cloudflare CDN se podařilo stáhnout jen "
                            "%d/%d stránek – zkouším záložní pdfAsset.",
                            self.chain_id,
                            zone_id,
                            len(image_blobs),
                            len(spec.page_image_urls),
                        )

                    # 2. Záložní cesta: přímé `pdfAsset` (např. při lokálním běhu mimo Azure)
                    if not spec.pdf_url:
                        continue
                    if not self.robots_guard.is_allowed(spec.pdf_url):
                        logger.info(
                            "[%s/%s] PDF %s zakázáno v robots.txt – přeskakuji.",
                            self.chain_id,
                            zone_id,
                            spec.pdf_url,
                        )
                        continue

                    self.rate_limiter.wait_for_url(spec.pdf_url)
                    try:
                        pdf_resp = client.get(spec.pdf_url)
                    except httpx.HTTPError as exc:
                        logger.warning(
                            "[%s/%s] Nelze stáhnout PDF %s: %s",
                            self.chain_id,
                            zone_id,
                            spec.pdf_url,
                            exc,
                        )
                        continue

                    if pdf_resp.status_code >= 400 or not pdf_resp.content.startswith(
                        b"%PDF-"
                    ):
                        continue

                    pdf_hash = compute_sha256(pdf_resp.content)
                    if db.is_flyer_ingested(zone_id, pdf_hash):
                        logger.info(
                            "[%s/%s] Leták %s už je v DB (SHA-256 shoda) – 0 AI tokenů.",
                            self.chain_id,
                            zone_id,
                            pdf_hash[:12],
                        )
                        continue

                    discovered.append(
                        DiscoveredFlyer(
                            chain_id=self.chain_id,
                            price_zone_id=zone_id,
                            source_channel="web_discovery",
                            valid_from=spec.valid_from,
                            valid_to=spec.valid_to,
                            pdf_bytes=pdf_resp.content,
                            flyer_sha256=pdf_hash,
                            source_url=spec.pdf_url,
                            etag=spec.offer_etag,
                            title=spec.offer_name or "Globus Hlavní leták",
                        )
                    )

        return discovered
