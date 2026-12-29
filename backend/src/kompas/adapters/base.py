"""Základní třída letákových adaptérů: RobotsGuard, PoliteRateLimiter, ETag a SHA-256.

PROČ KAŽDÝ SÍŤOVÝ DOTAZ PROCHÁZÍ TÍMTO MODULEM:
1. Právní slušnost (`RobotsGuard`): Před stažením jakékoliv stránky zkontrolujeme
   `/robots.txt`. Pokud web automatický přístup zakazuje, adaptér cestu okamžitě
   a tiše přeskočí (žádné obcházení, žádné maskování).
2. Šetrnost k serverům (`PoliteRateLimiter` + `ETag`): Mezi dotazy na stejnou doménu
   čekáme min. 3 sekundy + náhodný rozptyl a posíláme hlavičku `If-None-Match`.
   Když se leták nezměnil, server odpoví `304 Not Modified` bez stahování souboru.
3. Úspora AI rozpočtu (`SHA-256` deduplikace): Pokud už v tabulce `ingested_flyers`
   leží stejný otisk souboru, Vision AI se vůbec nevolá (0 Kč).
"""

from __future__ import annotations

import json
import logging
import random
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any
from urllib.parse import unquote, urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
import yaml

from kompas.config import (
    DEFAULT_USER_AGENT,
    POLITE_JITTER_SECONDS,
    POLITE_MIN_DELAY_SECONDS,
)
from kompas.models import SourceChannel
from kompas.normalizer import strip_diacritics
from kompas.vision.pdf_renderer import compute_sha256

if TYPE_CHECKING:
    from kompas.db import KompasDB

logger = logging.getLogger(__name__)

SOURCES_YAML_PATH = Path(__file__).resolve().parent / "chains_sources.yaml"
_GENERIC_PDF_LINK_RE = re.compile(r'https?://[^\s"\'<>]+\.pdf(?:\?[^\s"\'<>]*)?', re.I)
_HREF_PDF_RE = re.compile(r'href=["\']([^"\']+\.pdf(?:\?[^"\']*)?)["\']', re.I)


def load_chains_sources_config(yaml_path: Path | None = None) -> dict[str, Any]:
    """Načte YAML konfiguraci URL vzorů a pravidel pro všech 5 řetězců."""
    target = yaml_path or SOURCES_YAML_PATH
    data = yaml.safe_load(target.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or "chains" not in data:
        raise ValueError(f"Neplatná struktura konfiguračního souboru {target}.")
    return data["chains"]


class PoliteRateLimiter:
    """Zajišťuje šetrnou pauzu mezi HTTP požadavky na stejnou doménu."""

    def __init__(
        self,
        *,
        min_delay_seconds: float = POLITE_MIN_DELAY_SECONDS,
        jitter_seconds: float = POLITE_JITTER_SECONDS,
        sleep_fn: Callable[[float], None] = time.sleep,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        self.min_delay_seconds = max(0.0, min_delay_seconds)
        self.jitter_seconds = max(0.0, jitter_seconds)
        self._sleep_fn = sleep_fn
        self._clock_fn = clock_fn
        self._last_request_by_host: dict[str, float] = {}

    def wait_for_url(self, url: str) -> float:
        """Počká potřebnou dobu před dotazem na daný host a vrátí délku pauzy v sekundách."""
        host = urlparse(url).netloc.lower()
        now = self._clock_fn()
        slept = 0.0
        if host in self._last_request_by_host:
            elapsed = now - self._last_request_by_host[host]
            target_delay = self.min_delay_seconds + (
                random.uniform(0.0, self.jitter_seconds)
                if self.jitter_seconds > 0
                else 0.0
            )
            if elapsed < target_delay:
                slept = target_delay - elapsed
                self._sleep_fn(slept)
        self._last_request_by_host[host] = self._clock_fn()
        return slept


class RobotsGuard:
    """Ověřuje a kešuje pravidla `/robots.txt` pro každou cílovou doménu."""

    def __init__(
        self,
        *,
        user_agent: str = DEFAULT_USER_AGENT,
        transport: httpx.BaseTransport | None = None,
        timeout_seconds: float = 15.0,
    ) -> None:
        self.user_agent = user_agent
        self._transport = transport
        self._timeout = timeout_seconds
        self._parsers_by_origin: dict[str, RobotFileParser | None] = {}
        self._blocked_origins: set[str] = set()

    def is_allowed(self, url: str) -> bool:
        """Vrátí True pouze pokud `robots.txt` danou cestu pro našeho bota nezakazuje."""
        parsed = urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            return False

        origin = f"{parsed.scheme}://{parsed.netloc}"
        if origin in self._blocked_origins:
            return False

        if origin not in self._parsers_by_origin:
            self._load_robots_for_origin(origin)

        if origin in self._blocked_origins:
            return False

        rp = self._parsers_by_origin.get(origin)
        if rp is None:
            # Podle RFC 9309 neexistující robots.txt (HTTP 404) znamená povolený přístup
            return True
        return rp.can_fetch(self.user_agent, url)

    def _load_robots_for_origin(self, origin: str) -> None:
        robots_url = f"{origin}/robots.txt"
        try:
            with httpx.Client(
                transport=self._transport,
                timeout=self._timeout,
                headers={"User-Agent": self.user_agent},
                follow_redirects=True,
            ) as client:
                resp = client.get(robots_url)
        except httpx.HTTPError as exc:
            logger.warning("Nelze načíst %s (%s) – doménu preventivně přeskakuji.", robots_url, exc)
            self._blocked_origins.add(origin)
            return

        if resp.status_code in {401, 403}:
            # S3/object-storage CDN buckety (např. assets.leaflets.schwarz, onstackit.cloud)
            # vrací při neexistujícím /robots.txt XML chybu AccessDenied/NoSuchKey (403).
            # Podle RFC 9309 §2.3.1.3 znamená nedostupný robots.txt povolený přístup;
            # skutečný webový 401/403 (WAF/autentizace) ale nadále striktně blokujeme.
            body_head = resp.text[:400]
            is_s3_missing_robots = (
                resp.status_code == 403
                and "<Error>" in body_head
                and (
                    "<Code>AccessDenied</Code>" in body_head
                    or "<Code>NoSuchKey</Code>" in body_head
                )
                and "robots.txt" in body_head
            )
            if is_s3_missing_robots:
                self._parsers_by_origin[origin] = None
                return
            self._blocked_origins.add(origin)
            return
        if resp.status_code == 404 or resp.status_code >= 500:
            self._parsers_by_origin[origin] = None
            return

        rp = RobotFileParser()
        rp.parse(resp.text.splitlines())
        self._parsers_by_origin[origin] = rp


@dataclass(frozen=True, slots=True)
class DiscoveredFlyer:
    """Nově objevený PDF leták držený pouze v paměti RAM (Zero-Retention)."""

    chain_id: str
    price_zone_id: str
    source_channel: SourceChannel
    valid_from: str
    valid_to: str
    pdf_bytes: bytes
    flyer_sha256: str
    source_url: str | None = None
    etag: str | None = None
    title: str | None = None


class BaseFlyerAdapter:
    """Společný základ pro všech 5 českých obchodních řetězců."""

    chain_id: str = ""

    def __init__(
        self,
        *,
        sources_config: dict[str, Any] | None = None,
        user_agent: str = DEFAULT_USER_AGENT,
        rate_limiter: PoliteRateLimiter | None = None,
        robots_guard: RobotsGuard | None = None,
        transport: httpx.BaseTransport | None = None,
        timeout_seconds: float = 45.0,
    ) -> None:
        if not self.chain_id:
            raise ValueError("Potomek BaseFlyerAdapter musí definovat `chain_id`.")
        all_cfg = sources_config or load_chains_sources_config()
        if self.chain_id not in all_cfg:
            raise KeyError(f"Řetězec '{self.chain_id}' chybí v chains_sources.yaml.")

        self.chain_config: dict[str, Any] = all_cfg[self.chain_id]
        self.user_agent = user_agent
        self._transport = transport
        self._timeout = timeout_seconds
        self.rate_limiter = rate_limiter or PoliteRateLimiter()
        self.robots_guard = robots_guard or RobotsGuard(
            user_agent=user_agent, transport=transport
        )
        self._etag_cache: dict[str, str] = {}
        self._last_modified_cache: dict[str, str] = {}

    @property
    def chain_name(self) -> str:
        return str(self.chain_config.get("name", self.chain_id.capitalize()))

    @property
    def loyalty_program_name(self) -> str:
        return str(self.chain_config.get("loyalty_program", ""))

    def compute_default_validity(self, as_of: date | None = None) -> tuple[str, str]:
        """Vypočítá typické období platnosti aktuálního letáku podle cyklu řetězce."""
        today = as_of or date.today()
        start_weekday = int(self.chain_config.get("cycle_start_weekday", 2))
        validity_days = int(self.chain_config.get("default_validity_days", 7))

        days_since_start = (today.weekday() - start_weekday) % 7
        valid_from = today - timedelta(days=days_since_start)
        valid_to = valid_from + timedelta(days=max(1, validity_days - 1))
        return valid_from.isoformat(), valid_to.isoformat()

    def should_skip_catalog_url(self, url_or_title: str) -> bool:
        """Vrátí True, pokud odkaz patří nepotravinovému katalogu (např. zahradní nábytek)."""
        decoded = unquote(url_or_title)
        ascii_low = strip_diacritics(decoded.lower())
        skip_keywords: list[str] = self.chain_config.get("skip_keywords") or []
        return any(strip_diacritics(kw.lower()) in ascii_low for kw in skip_keywords)

    def extract_pdf_links(
        self,
        html_or_text: str,
        *,
        base_url: str,
        zone_pdf_regex: str | None = None,
    ) -> list[str]:
        """Najde v HTML i vloženém SSR JSONu odkazy na PDF letáky a odfiltruje šum."""
        # Moderní SSR weby (Billa, Penny, Albert) často vkládají PDF URL jako `https:\/\/...`
        normalized_text = html_or_text.replace(r"\/", "/")

        candidates: list[str] = []
        if zone_pdf_regex:
            for match in re.findall(zone_pdf_regex, normalized_text, flags=re.IGNORECASE):
                candidates.append(str(match))

        for rel_or_abs in _HREF_PDF_RE.findall(normalized_text):
            candidates.append(urljoin(base_url, rel_or_abs))

        for abs_link in _GENERIC_PDF_LINK_RE.findall(normalized_text):
            candidates.append(abs_link)

        unique_filtered: list[str] = []
        seen: set[str] = set()
        for url in candidates:
            clean_url = url.strip().rstrip("\\\"'")
            if clean_url in seen or self.should_skip_catalog_url(clean_url):
                continue
            seen.add(clean_url)
            unique_filtered.append(clean_url)
        return unique_filtered

    def resolve_schwarz_pdf_urls(
        self,
        html_or_text: str,
        *,
        client: httpx.Client,
        schwarz_slug_regex: str | None,
        max_slugs: int = 3,
    ) -> list[tuple[str, str | None, str | None]]:
        """Převede veřejné identifikátory letáků Schwarz (Lidl/Kaufland) na oficiální PDF URL."""
        if not schwarz_slug_regex:
            return []

        normalized_text = html_or_text.replace(r"\/", "/")
        raw_slugs = re.findall(schwarz_slug_regex, normalized_text, flags=re.IGNORECASE)
        unique_slugs: list[str] = []
        for slug in raw_slugs:
            s = str(slug).strip().strip("/")
            if not s or s in unique_slugs or self.should_skip_catalog_url(s):
                continue
            unique_slugs.append(s)

        resolved: list[tuple[str, str | None, str | None]] = []
        for slug in unique_slugs[:max_slugs]:
            api_url = f"https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier={slug}"
            if not self.robots_guard.is_allowed(api_url):
                continue
            self.rate_limiter.wait_for_url(api_url)
            try:
                api_resp = client.get(api_url)
            except httpx.HTTPError:
                continue
            if api_resp.status_code >= 400:
                continue
            try:
                data = api_resp.json()
            except ValueError:
                continue

            flyer_obj = data.get("flyer") if isinstance(data, dict) else None
            if not isinstance(flyer_obj, dict):
                continue

            title = str(flyer_obj.get("title") or flyer_obj.get("name") or slug)
            if self.should_skip_catalog_url(title):
                continue

            pdf_url = flyer_obj.get("pdfUrl") or flyer_obj.get("hiResPdfUrl")
            if isinstance(pdf_url, str) and pdf_url.startswith("http"):
                start_d = flyer_obj.get("offerStartDate") or flyer_obj.get("startDate")
                end_d = flyer_obj.get("offerEndDate") or flyer_obj.get("endDate")
                v_from = (
                    str(start_d)[:10] if isinstance(start_d, str) and len(start_d) >= 10 else None
                )
                v_to = str(end_d)[:10] if isinstance(end_d, str) and len(end_d) >= 10 else None
                resolved.append((pdf_url, v_from, v_to))
        return resolved

    def _extract_subpage_links(
        self,
        html_or_text: str,
        *,
        base_url: str,
        subpage_url_regex: str | None,
        max_links: int = 3,
    ) -> list[str]:
        if not subpage_url_regex:
            return []
        normalized_text = html_or_text.replace(r"\/", "/")
        found: list[str] = []
        for match in re.findall(subpage_url_regex, normalized_text, flags=re.IGNORECASE):
            url = urljoin(base_url, str(match).strip().rstrip("\\\"'"))
            if url == base_url or url in found or self.should_skip_catalog_url(url):
                continue
            found.append(url)
            if len(found) >= max_links:
                break
        return found

    def extract_schwarz_overview_entries(
        self,
        json_text: str,
        *,
        default_from: str,
        default_to: str,
        as_of: date | None = None,
        max_flyers: int = 2,
    ) -> list[tuple[str, str, str]]:
        """Vybere aktuální/budoucí potravinové PDF letáky ze Schwarz v4/overview JSONu (Lidl)."""
        try:
            payload = json.loads(json_text)
        except ValueError:
            return []
        if not isinstance(payload, dict):
            return []

        today = as_of or date.today()
        entries: list[tuple[str, str, str]] = []
        seen_urls: set[str] = set()

        for cat in payload.get("categories") or []:
            if not isinstance(cat, dict):
                continue
            for sub in cat.get("subcategories") or []:
                if not isinstance(sub, dict):
                    continue
                sub_name = str(sub.get("name") or "")
                for flyer in sub.get("flyers") or []:
                    if not isinstance(flyer, dict):
                        continue
                    pdf_url = flyer.get("pdfUrl") or flyer.get("hiResPdfUrl")
                    if not isinstance(pdf_url, str) or not pdf_url.startswith("http"):
                        continue
                    if pdf_url in seen_urls:
                        continue

                    label = " ".join(
                        str(flyer.get(k) or "") for k in ("name", "title")
                    ) + f" {sub_name}"
                    if self.should_skip_catalog_url(label) or self.should_skip_catalog_url(pdf_url):
                        continue

                    raw_from = str(flyer.get("offerStartDate") or flyer.get("startDate") or "")[:10]
                    raw_to = str(flyer.get("offerEndDate") or flyer.get("endDate") or "")[:10]
                    v_from = raw_from if len(raw_from) == 10 else default_from
                    v_to = raw_to if len(raw_to) == 10 else default_to

                    # Přeskočíme dlouhodobé sezónní brožury (> 21 dní) i již skončené letáky
                    try:
                        d_from = date.fromisoformat(v_from)
                        d_to = date.fromisoformat(v_to)
                        if (d_to - d_from).days > 21 or d_to < today:
                            continue
                    except ValueError:
                        pass

                    seen_urls.add(pdf_url)
                    entries.append((pdf_url, v_from, v_to))
                    if len(entries) >= max_flyers:
                        return entries
        return entries

    def extract_kaufland_tile_entries(
        self,
        html_text: str,
        *,
        default_from: str,
        default_to: str,
        as_of: date | None = None,
        max_flyers: int = 2,
    ) -> list[tuple[str, str, str]]:
        """Vybere jen potravinové letáky z HTML dlaždic `m-flyer-tile` (Kaufland)."""
        today = as_of or date.today()
        normalized = html_text.replace(r"\/", "/")
        tile_re = re.compile(r'<div\b[^>]*class="[^"]*m-flyer-tile[^"]*"[^>]*>', re.I)
        attr_re = re.compile(r'([a-z0-9-]+)="([^"]*)"', re.I)
        date_span_re = re.compile(r"(\d{2})-(\d{2})-(\d{4})-(\d{2})-(\d{2})-(\d{4})")

        entries: list[tuple[str, str, str]] = []
        seen_urls: set[str] = set()
        for match in tile_re.finditer(normalized):
            attrs = {k.lower(): v for k, v in attr_re.findall(match.group(0))}
            pdf_url = attrs.get("data-download-url", "").strip()
            if not pdf_url.startswith("http") or not pdf_url.lower().endswith(".pdf"):
                continue
            if pdf_url in seen_urls:
                continue

            param = attrs.get("data-parameter", "").lower()
            subcat = attrs.get("data-subcategory", "").lower()
            # Přeskočíme nepotravinové katalogy (`aktualni-nf`, `Hyper1`) kvůli úspoře AI tokenů
            if param.endswith("-nf") or subcat == "hyper1":
                continue
            if self.should_skip_catalog_url(pdf_url):
                continue

            v_from = attrs.get("data-offer-start-date", "").strip()[:10] or default_from
            v_to = default_to
            dm = date_span_re.search(pdf_url)
            if dm:
                d1, m1, y1, d2, m2, y2 = dm.groups()
                v_from = f"{y1}-{m1}-{d1}"
                v_to = f"{y2}-{m2}-{d2}"
            try:
                if date.fromisoformat(v_to) < today:
                    continue
            except ValueError:
                pass

            seen_urls.add(pdf_url)
            entries.append((pdf_url, v_from, v_to))
            if len(entries) >= max_flyers:
                break
        return entries

    def resolve_flippingbook_pdf_urls(
        self,
        html_text: str,
        *,
        client: httpx.Client,
        flippingbook_url_regex: str | None,
        default_from: str,
        default_to: str,
        as_of: date | None = None,
        max_flyers: int = 2,
    ) -> list[tuple[str, str, str]]:
        """Převede odkazy na FlippingBook prohlížeč (Penny / REWE) na přímé PDF URL."""
        if not flippingbook_url_regex:
            return []

        today = as_of or date.today()
        normalized = html_text.replace(r"\/", "/")
        viewer_urls: list[str] = []
        for match in re.findall(flippingbook_url_regex, normalized, flags=re.I):
            u = str(match).strip().rstrip("\\\"'")
            if not u.endswith("/"):
                u += "/"
            if u not in viewer_urls and not self.should_skip_catalog_url(u):
                viewer_urls.append(u)

        title_re = re.compile(r"<title>([^<]+)</title>", re.I)
        dmy_re = re.compile(r"(\d{2})_(\d{2})_(\d{4})")
        entries: list[tuple[str, str, str]] = []

        for viewer_url in viewer_urls[: max_flyers + 2]:
            if not self.robots_guard.is_allowed(viewer_url):
                continue
            self.rate_limiter.wait_for_url(viewer_url)
            try:
                v_resp = client.get(viewer_url)
            except httpx.HTTPError:
                continue
            if v_resp.status_code >= 400:
                continue
            tm = title_re.search(v_resp.text)
            if not tm:
                continue
            title_stem = tm.group(1).strip()
            if not title_stem or "/" in title_stem:
                continue

            v_from, v_to = default_from, default_to
            dm = dmy_re.search(title_stem)
            if dm:
                dd, mm, yyyy = dm.groups()
                try:
                    start_d = date(int(yyyy), int(mm), int(dd))
                    end_d = start_d + timedelta(
                        days=max(1, int(self.chain_config.get("default_validity_days", 7)) - 1)
                    )
                    # Přeskočíme už neaktuální staré letáky (úspora AI tokenů)
                    if end_d < today - timedelta(days=1):
                        continue
                    v_from, v_to = start_d.isoformat(), end_d.isoformat()
                except ValueError:
                    pass

            pdf_url = f"{viewer_url}files/assets/common/downloads/{title_stem}.pdf"
            entries.append((pdf_url, v_from, v_to))
            if len(entries) >= max_flyers:
                break
        return entries

    def extract_globus_nuxt_entries(
        self,
        html: str,
        *,
        default_from: str,
        default_to: str,
        as_of: date | None = None,
        max_flyers: int = 1,
    ) -> list[tuple[str, str, str]]:
        """Extrahuje hlavní kompletní PDF leták Globusu z Nuxt SSR payloadu (`__NUXT_DATA__`).

        PROČ FILTRUJEME `offerType == 'MainFlyer'` A `isComplete is True`:
        Na stránce `/letaky` zveřejňuje Globus i dílčí vkladové letáky restaurací
        (`isComplete=false`) a sezónní katalogy (`offerType='Catalogue'`).
        Výběrem pouze hlavního kompletního potravinového letáku držíme rozpočet
        Vision AI v nízkých jednotkách korun měsíčně.
        """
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
        # (priority, valid_from, pdf_url, valid_to)
        candidates: list[tuple[int, str, str, str]] = []
        seen_urls: set[str] = set()

        for node in payload:
            if not isinstance(node, dict):
                continue
            if "pdfAsset" not in node or "offerType" not in node:
                continue

            offer_type = str(_resolve(node.get("offerType")) or "").strip()
            is_complete = _resolve(node.get("isComplete"))
            if offer_type != "MainFlyer" or is_complete is not True:
                continue

            pdf_url = str(_resolve(node.get("pdfAsset")) or "").strip()
            if not pdf_url.startswith("http") or pdf_url in seen_urls:
                continue

            offer_name = str(_resolve(node.get("actionOfferName")) or "")
            slug = str(_resolve(node.get("slug")) or "")
            if self.should_skip_catalog_url(f"{offer_name} {slug} {pdf_url}"):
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

            # Aktuálně platný leták má přednost (0) před brzy začínajícím nadcházejícím (1)
            priority = 0 if start_d <= today <= end_d else 1
            seen_urls.add(pdf_url)
            candidates.append((priority, v_from, pdf_url, v_to))

        candidates.sort(key=lambda item: (item[0], item[1]))
        return [(pdf_url, v_from, v_to) for _, v_from, pdf_url, v_to in candidates[:max_flyers]]

    def _get_latest_db_etag(self, db: KompasDB, price_zone_id: str) -> str | None:
        row = db.connection.execute(
            """
            SELECT source_etag FROM ingested_flyers
            WHERE price_zone_id = ? AND source_etag IS NOT NULL
            ORDER BY id DESC LIMIT 1
            """,
            (price_zone_id,),
        ).fetchone()
        return str(row["source_etag"]) if row is not None else None

    def discover_new_flyers(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
        bypass_etag: bool = False,
    ) -> list[DiscoveredFlyer]:
        """Projde všechny cenové zóny řetězce a vrátí jen skutečně nové PDF letáky."""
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
                cond_headers: dict[str, str] = {}
                if not bypass_etag:
                    cached_etag = self._etag_cache.get(
                        discovery_url
                    ) or self._get_latest_db_etag(db, zone_id)
                    if cached_etag:
                        cond_headers["If-None-Match"] = cached_etag
                    if discovery_url in self._last_modified_cache:
                        cond_headers["If-Modified-Since"] = self._last_modified_cache[
                            discovery_url
                        ]

                try:
                    resp = client.get(discovery_url, headers=cond_headers)
                except httpx.HTTPError as exc:
                    logger.warning(
                        "[%s/%s] Síťová chyba při kontrole %s: %s",
                        self.chain_id,
                        zone_id,
                        discovery_url,
                        exc,
                    )
                    continue

                if resp.status_code == 304:
                    logger.info(
                        "[%s/%s] 304 Not Modified – žádný nový leták (0 tokenů).",
                        self.chain_id,
                        zone_id,
                    )
                    continue

                if resp.status_code >= 400:
                    logger.warning(
                        "[%s/%s] Server vrátil HTTP %s pro %s – přeskakuji.",
                        self.chain_id,
                        zone_id,
                        resp.status_code,
                        discovery_url,
                    )
                    continue

                if "ETag" in resp.headers:
                    self._etag_cache[discovery_url] = resp.headers["ETag"]
                if "Last-Modified" in resp.headers:
                    self._last_modified_cache[discovery_url] = resp.headers[
                        "Last-Modified"
                    ]

                source_format = str(z_cfg.get("source_format", "")).strip().lower()
                max_flyers = int(z_cfg.get("max_flyers", 4))
                candidate_entries: list[tuple[str, str, str]] = []

                if source_format == "schwarz_overview":
                    # Lidl: oficiální veřejné Schwarz v4/overview JSON API
                    candidate_entries.extend(
                        self.extract_schwarz_overview_entries(
                            resp.text,
                            default_from=default_from,
                            default_to=default_to,
                            as_of=as_of,
                            max_flyers=max_flyers,
                        )
                    )
                elif source_format == "kaufland_tiles":
                    # Kaufland: potravinové dlaždice `m-flyer-tile` (bez spotřebních -nf katalogů)
                    candidate_entries.extend(
                        self.extract_kaufland_tile_entries(
                            resp.text,
                            default_from=default_from,
                            default_to=default_to,
                            as_of=as_of,
                            max_flyers=max_flyers,
                        )
                    )
                elif source_format == "globus_nuxt":
                    # Globus: Nuxt SSR payload (`__NUXT_DATA__`) s hlavním letákem (`MainFlyer`)
                    candidate_entries.extend(
                        self.extract_globus_nuxt_entries(
                            resp.text,
                            default_from=default_from,
                            default_to=default_to,
                            as_of=as_of,
                            max_flyers=max_flyers,
                        )
                    )

                # Fallback / standardní přímé PDF odkazy na stránce (Albert, Billa, JSON SSR)
                if not candidate_entries:
                    candidate_entries.extend(
                        (url, default_from, default_to)
                        for url in self.extract_pdf_links(
                            resp.text,
                            base_url=discovery_url,
                            zone_pdf_regex=z_cfg.get("pdf_url_regex"),
                        )[:max_flyers]
                    )

                # FlippingBook prohlížeč (Penny / REWE -> files/assets/common/downloads/<title>.pdf)
                if z_cfg.get("flippingbook_url_regex"):
                    candidate_entries.extend(
                        self.resolve_flippingbook_pdf_urls(
                            resp.text,
                            client=client,
                            flippingbook_url_regex=z_cfg.get("flippingbook_url_regex"),
                            default_from=default_from,
                            default_to=default_to,
                            as_of=as_of,
                            max_flyers=max_flyers,
                        )
                    )

                # Veřejný Schwarz prohlížeč letáků podle slugu (záloha)
                if not candidate_entries and z_cfg.get("schwarz_slug_regex"):
                    for pdf_url, v_from, v_to in self.resolve_schwarz_pdf_urls(
                        resp.text,
                        client=client,
                        schwarz_slug_regex=z_cfg.get("schwarz_slug_regex"),
                    ):
                        candidate_entries.append(
                            (pdf_url, v_from or default_from, v_to or default_to)
                        )

                # 1-hop následování podstránek letáku (pokud na přehledu nebyl přímý PDF)
                if not candidate_entries:
                    subpages = self._extract_subpage_links(
                        resp.text,
                        base_url=discovery_url,
                        subpage_url_regex=z_cfg.get("subpage_url_regex"),
                    )
                    for sub_url in subpages:
                        if not self.robots_guard.is_allowed(sub_url):
                            continue
                        self.rate_limiter.wait_for_url(sub_url)
                        try:
                            sub_resp = client.get(sub_url)
                        except httpx.HTTPError:
                            continue
                        if sub_resp.status_code >= 400:
                            continue
                        for pdf_url in self.extract_pdf_links(
                            sub_resp.text,
                            base_url=sub_url,
                            zone_pdf_regex=z_cfg.get("pdf_url_regex"),
                        ):
                            candidate_entries.append((pdf_url, default_from, default_to))

                seen_pdf_urls: set[str] = set()
                for pdf_url, v_from, v_to in candidate_entries:
                    if pdf_url in seen_pdf_urls:
                        continue
                    seen_pdf_urls.add(pdf_url)

                    if not self.robots_guard.is_allowed(pdf_url):
                        logger.info(
                            "[%s/%s] PDF %s zakázáno v robots.txt – přeskakuji.",
                            self.chain_id,
                            zone_id,
                            pdf_url,
                        )
                        continue

                    self.rate_limiter.wait_for_url(pdf_url)
                    try:
                        pdf_resp = client.get(pdf_url)
                    except httpx.HTTPError as exc:
                        logger.warning(
                            "[%s/%s] Nelze stáhnout PDF %s: %s",
                            self.chain_id,
                            zone_id,
                            pdf_url,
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

                    etag_val = pdf_resp.headers.get("ETag") or resp.headers.get("ETag")
                    discovered.append(
                        DiscoveredFlyer(
                            chain_id=self.chain_id,
                            price_zone_id=zone_id,
                            source_channel="web_discovery",
                            valid_from=v_from,
                            valid_to=v_to,
                            pdf_bytes=pdf_resp.content,
                            flyer_sha256=pdf_hash,
                            source_url=pdf_url,
                            etag=etag_val,
                        )
                    )

        return discovered
