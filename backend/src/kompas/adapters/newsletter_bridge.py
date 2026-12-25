"""Anti-křehký příjem oficiálních letáků přes vyhrazenou IMAP e-mailovou schránku.

PROČ JE NEWSLETTER BRIDGE NEJSPOLEHLIVĚJŠÍ ZÁLOHOU PROTI BLOKOVÁNÍ WEBŮ:
Weby obchodních řetězců občas mění strukturu HTML nebo přes Cloudflare blokují
datacentrové IP adresy GitHub Actions. Ty samé řetězce ale každému přihlášenému
odběrateli dobrovolně posílají e-mail s odkazem na nový leták (nebo přímo PDF
přílohu) v okamžiku vydání. Čtení vlastní e-mailové schránky přes protokol IMAP
je 100% imunní vůči změnám šablon webu i blokaci IP adres.
"""

from __future__ import annotations

import email
import imaplib
import logging
import re
from collections.abc import Callable
from datetime import date, timedelta
from email.message import Message
from email.utils import parseaddr
from typing import Any, Protocol

import httpx

from kompas.adapters.base import (
    DiscoveredFlyer,
    PoliteRateLimiter,
    RobotsGuard,
    load_chains_sources_config,
)
from kompas.config import RuntimeSettings
from kompas.db import KompasDB
from kompas.vision.pdf_renderer import compute_sha256

logger = logging.getLogger(__name__)
_EMAIL_PDF_URL_RE = re.compile(r'https?://[^\s"\'<>]+\.pdf(?:\?[^\s"\'<>]*)?', re.I)
_EMAIL_WEB_URL_RE = re.compile(r'https?://[^\s"\'<>]+', re.I)
_SCHWARZ_VIEWER_SLUG_RE = re.compile(
    r'(?:flyer_identifier=|/l/cs/[^/"\'<>]+/|leaflets\.kaufland\.com/[^/"\'<>]+/|/prolistovat/|/letak/view/)([A-Za-z0-9_-]{6,})',
    re.I,
)


class IMAPConnectionProtocol(Protocol):
    """Minimální rozhraní IMAP klienta umožňující snadné mockování v unit testech."""

    def login(self, user: str, password: str) -> tuple[str, list[Any]]: ...
    def select(self, mailbox: str = "INBOX") -> tuple[str, list[Any]]: ...
    def search(self, charset: str | None, *criteria: str) -> tuple[str, list[bytes]]: ...
    def fetch(self, message_set: str, message_parts: str) -> tuple[str, list[Any]]: ...
    def store(self, message_set: str, command: str, flags: str) -> tuple[str, list[Any]]: ...
    def logout(self) -> tuple[str, list[Any]]: ...


class NewsletterEmailBridge:
    """Čte nepřečtené letákové newslettery a e-mailová upozornění z dedikované schránky.

    Podporuje 3 reálné formáty českých řetězců:
    1. Přímá PDF příloha v e-mailu.
    2. Přímý `.pdf` odkaz v těle e-mailu.
    3. Pouhé upozornění „Vyšel nový leták“ s webovým odkazem (např. Kaufland / Lidl) –
       následuje oficiální odkaz (1 hop přes RobotsGuard) a zároveň označí řetězec v
       `last_triggered_chains`, aby Web Discovery udělal čerstvou kontrolu bez ETag cache.
    """

    def __init__(
        self,
        settings: RuntimeSettings,
        *,
        sources_config: dict[str, Any] | None = None,
        imap_factory: Callable[[str, int], IMAPConnectionProtocol] | None = None,
        robots_guard: RobotsGuard | None = None,
        rate_limiter: PoliteRateLimiter | None = None,
        http_transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.settings = settings
        self.sources_config = sources_config or load_chains_sources_config()
        self._imap_factory = imap_factory or (
            lambda host, port: imaplib.IMAP4_SSL(host=host, port=port)
        )
        self._http_transport = http_transport
        self.robots_guard = robots_guard or RobotsGuard(
            user_agent=settings.http_user_agent, transport=http_transport
        )
        self.rate_limiter = rate_limiter or PoliteRateLimiter()
        self.last_triggered_chains: set[str] = set()

    def _match_chain_by_sender(self, from_header: str) -> tuple[str, str] | None:
        """Podle domény odesílatele vrátí `(chain_id, výchozí_price_zone_id)`."""
        _, addr = parseaddr(from_header)
        if "@" not in addr:
            return None
        sender_domain = addr.split("@", 1)[1].lower().strip()

        for chain_id, cfg in self.sources_config.items():
            allowed_domains: list[str] = cfg.get("newsletter_domains") or []
            for dom in allowed_domains:
                clean_dom = dom.lower().strip()
                if sender_domain == clean_dom or sender_domain.endswith(f".{clean_dom}"):
                    zones: dict[str, Any] = cfg.get("zones") or {}
                    first_zone = next(iter(zones.keys()), "")
                    if first_zone:
                        return chain_id, first_zone
        return None

    def _is_relevant_flyer_web_link(self, url: str, chain_id: str) -> bool:
        low = url.lower()
        if any(skip in low for skip in ("unsubscribe", "odhlas", "privacy", "ochrana", "cookie")):
            return False
        cfg = self.sources_config.get(chain_id) or {}
        domains = list(cfg.get("newsletter_domains") or []) + [
            "leaflets.schwarz",
            "leaflets.kaufland.com",
        ]
        host = url.split("://", 1)[-1].split("/", 1)[0].lower()
        domain_ok = any(host == d or host.endswith(f".{d}") for d in domains)
        keyword_ok = any(
            kw in low for kw in ("letak", "flyer", "akc", "nabidk", "katalog", "leaflets")
        )
        return domain_ok and keyword_ok

    def _try_download_pdf(
        self, pdf_url: str, *, http_client: httpx.Client
    ) -> tuple[bytes, str] | None:
        if not self.robots_guard.is_allowed(pdf_url):
            return None
        self.rate_limiter.wait_for_url(pdf_url)
        try:
            resp = http_client.get(pdf_url)
        except httpx.HTTPError:
            return None
        if resp.status_code < 400 and resp.content.startswith(b"%PDF-"):
            return resp.content, pdf_url
        return None

    def _extract_pdfs_from_message(
        self,
        msg: Message,
        *,
        chain_id: str,
        http_client: httpx.Client,
    ) -> list[tuple[bytes, str | None]]:
        """Vrátí `(pdf_bytes, source_url)` z příloh, PDF odkazů nebo 1-hop webového odkazu."""
        found: list[tuple[bytes, str | None]] = []
        body_texts: list[str] = []

        for part in msg.walk():
            content_type = part.get_content_type().lower()
            filename = (part.get_filename() or "").lower()

            if content_type == "application/pdf" or filename.endswith(".pdf"):
                payload = part.get_payload(decode=True)
                if isinstance(payload, bytes) and payload.startswith(b"%PDF-"):
                    found.append((payload, None))
            elif content_type in {"text/plain", "text/html"}:
                raw_bytes = part.get_payload(decode=True)
                if isinstance(raw_bytes, bytes):
                    charset = part.get_content_charset() or "utf-8"
                    body_texts.append(raw_bytes.decode(charset, errors="replace"))

        if found:
            return found

        combined_body = "\n".join(body_texts).replace(r"\/", "/")

        # 2. Přímé odkazy na PDF v těle e-mailu
        seen_urls: set[str] = set()
        for pdf_url in _EMAIL_PDF_URL_RE.findall(combined_body):
            if pdf_url in seen_urls:
                continue
            seen_urls.add(pdf_url)
            downloaded = self._try_download_pdf(pdf_url, http_client=http_client)
            if downloaded is not None:
                found.append(downloaded)

        if found:
            return found

        # 3. Upozorňovací e-maily bez PDF přílohy (např. Kaufland / Lidl):
        #    následujeme max. 2 oficiální odkazy na stránku letáku a hledáme PDF / Schwarz JSON
        web_links = [
            u.rstrip(".,);\"'")
            for u in _EMAIL_WEB_URL_RE.findall(combined_body)
            if self._is_relevant_flyer_web_link(u, chain_id)
        ]
        for web_url in list(dict.fromkeys(web_links))[:2]:
            if not self.robots_guard.is_allowed(web_url):
                continue
            self.rate_limiter.wait_for_url(web_url)
            try:
                page_resp = http_client.get(web_url)
            except httpx.HTTPError:
                continue
            if page_resp.status_code >= 400:
                continue

            page_text = page_resp.text.replace(r"\/", "/")
            for pdf_url in _EMAIL_PDF_URL_RE.findall(page_text)[:3]:
                if pdf_url in seen_urls:
                    continue
                seen_urls.add(pdf_url)
                downloaded = self._try_download_pdf(pdf_url, http_client=http_client)
                if downloaded is not None:
                    found.append(downloaded)

            if not found:
                for slug in _SCHWARZ_VIEWER_SLUG_RE.findall(
                    f"{page_resp.url}\n{page_text}"
                )[:2]:
                    api_url = f"https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier={slug}"
                    if not self.robots_guard.is_allowed(api_url):
                        continue
                    self.rate_limiter.wait_for_url(api_url)
                    try:
                        api_resp = http_client.get(api_url)
                        data = api_resp.json() if api_resp.status_code < 400 else {}
                    except (httpx.HTTPError, ValueError):
                        continue
                    flyer_obj = data.get("flyer") if isinstance(data, dict) else None
                    pdf_url = (
                        flyer_obj.get("pdfUrl") or flyer_obj.get("hiResPdfUrl")
                        if isinstance(flyer_obj, dict)
                        else None
                    )
                    if isinstance(pdf_url, str) and pdf_url.startswith("http"):
                        downloaded = self._try_download_pdf(
                            pdf_url, http_client=http_client
                        )
                        if downloaded is not None:
                            found.append(downloaded)

        return found

    def poll_unread_flyers(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
    ) -> list[DiscoveredFlyer]:
        """Zkontroluje nepřečtené e-maily (INBOX i Hromadné/newsletters) a vrátí PDF v RAM."""
        self.last_triggered_chains = set()
        if not self.settings.has_newsletter_imap:
            return []

        today = as_of or date.today()
        valid_from = today.isoformat()
        valid_to = (today + timedelta(days=6)).isoformat()
        discovered: list[DiscoveredFlyer] = []
        seen_shas: set[tuple[str, str]] = set()

        try:
            conn = self._imap_factory(
                self.settings.newsletter_imap_host,
                self.settings.newsletter_imap_port,
            )
        except Exception as exc:
            logger.warning("Nepodařilo se připojit k IMAP serveru: %s", exc)
            return []

        try:
            conn.login(
                self.settings.newsletter_imap_user,
                self.settings.newsletter_imap_pass,
            )

            # Prohledáváme INBOX i složku `newsletters` (Seznam.cz „Hromadné“), kam padají letáky
            with httpx.Client(
                transport=self._http_transport,
                timeout=25.0,
                headers={"User-Agent": self.settings.http_user_agent},
                follow_redirects=True,
            ) as http_client:
                for mailbox in ("INBOX", "newsletters"):
                    try:
                        sel_status, _ = conn.select(mailbox)
                    except Exception:
                        continue
                    if sel_status != "OK":
                        continue

                    status, msg_nums = conn.search(None, "UNSEEN")
                    if status != "OK" or not msg_nums or not msg_nums[0]:
                        continue

                    uid_list = [u.decode("ascii") for u in msg_nums[0].split() if u]
                    for uid in uid_list:
                        f_status, msg_data = conn.fetch(uid, "(RFC822)")
                        if f_status != "OK" or not msg_data:
                            continue
                        raw_email: bytes | None = None
                        for item in msg_data:
                            if (
                                isinstance(item, tuple)
                                and len(item) >= 2
                                and isinstance(item[1], bytes)
                            ):
                                raw_email = item[1]
                                break
                        if not raw_email:
                            continue

                        parsed_msg = email.message_from_bytes(raw_email)
                        matched = self._match_chain_by_sender(parsed_msg.get("From", ""))
                        if matched is None:
                            continue

                        chain_id, default_zone_id = matched
                        # E-mail od známého řetězce slouží zároveň jako signál čerstvosti (trigger)
                        self.last_triggered_chains.add(chain_id)

                        extracted_pdfs = self._extract_pdfs_from_message(
                            parsed_msg,
                            chain_id=chain_id,
                            http_client=http_client,
                        )
                        for pdf_bytes, src_url in extracted_pdfs:
                            sha = compute_sha256(pdf_bytes)
                            key = (default_zone_id, sha)
                            if key in seen_shas or db.is_flyer_ingested(default_zone_id, sha):
                                continue
                            seen_shas.add(key)
                            discovered.append(
                                DiscoveredFlyer(
                                    chain_id=chain_id,
                                    price_zone_id=default_zone_id,
                                    source_channel="newsletter_bridge",
                                    valid_from=valid_from,
                                    valid_to=valid_to,
                                    pdf_bytes=pdf_bytes,
                                    flyer_sha256=sha,
                                    source_url=src_url,
                                    title=parsed_msg.get("Subject"),
                                )
                            )

                        # Označíme newsletter jako přečtený, aby se příště nezpracovával znovu
                        conn.store(uid, "+FLAGS", r"(\Seen)")
        except Exception as exc:
            logger.warning("IMAP čtení letákové schránky selhalo: %s", exc)
        finally:
            try:
                conn.logout()
            except Exception:
                pass

        return discovered
