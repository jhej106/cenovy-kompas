"""Testy Fáze 3: Zero-Retention PDF, Vision AI parser, finanční brzda a adaptéry 5 řetězců."""

from __future__ import annotations

import json
from datetime import date
from email.message import EmailMessage
from pathlib import Path
from typing import Any

import httpx
import pymupdf as fitz
import pytest

from kompas.adapters import (
    LidlFlyerAdapter,
    PoliteRateLimiter,
    RobotsGuard,
    build_all_web_adapters,
    group_flyers_by_sha256,
)
from kompas.adapters.base import DiscoveredFlyer
from kompas.adapters.community_receipts import import_receipts_directory
from kompas.adapters.local_inbox import LocalInboxAdapter
from kompas.adapters.newsletter_bridge import NewsletterEmailBridge
from kompas.adapters.synthetic_cz import SyntheticCZAdapter
from kompas.config import RuntimeSettings, get_settings
from kompas.db import KompasDB
from kompas.shrinkflation import detect_shrinkflation_for_product
from kompas.vision.ai_client import AIClient
from kompas.vision.budget_guard import (
    BudgetExceededError,
    BudgetGuard,
    RunPageLimitExceededError,
)
from kompas.vision.flyer_parser import FlyerVisionParser
from kompas.vision.pdf_renderer import compute_sha256, render_pdf_pages_ephemeral


def _build_synthetic_pdf_bytes(page_texts: list[str]) -> bytes:
    """Vytvoří malý testovací PDF dokument v paměti pomocí PyMuPDF."""
    doc = fitz.open()
    try:
        for text in page_texts:
            page = doc.new_page(width=1400, height=2000)
            page.insert_text((72, 120), text, fontsize=18)
        return doc.tobytes()
    finally:
        doc.close()


def _test_settings(tmp_path: Path, **overrides: Any) -> RuntimeSettings:
    base = get_settings(sqlite_path=tmp_path / "phase3.sqlite3")
    merged = {
        "sqlite_path": base.sqlite_path,
        "ai_provider": "gemini",
        "ai_api_key": "test-secret-key-not-real",
        "ai_model_vision": "gemini-2.5-flash",
        "ai_model_referee": "gemini-2.5-flash-lite",
        "ai_base_url": "",
        "max_monthly_estimated_czk": 80.0,
        "max_pages_per_run": 180,
        "max_referee_items_per_run": 60,
        "newsletter_imap_host": "",
        "newsletter_imap_port": 993,
        "newsletter_imap_user": "",
        "newsletter_imap_pass": "",
        "alert_webhook_url": "",
        "http_user_agent": base.http_user_agent,
    }
    merged.update(overrides)
    return RuntimeSettings(**merged)


def test_zero_retention_pdf_renderer_resizes_skips_non_food_and_deletes_files() -> None:
    """Ověří zmenšení na <=1150 px, přeskočení módy/nábytku a 100% smazání souborů."""
    pdf_bytes = _build_synthetic_pdf_bytes(
        [
            "Madeta Jihoceske maslo 250 g za 44,90 Kc",
            "Damska moda a zahradni nabytek kolekce podzim",
        ]
    )

    captured_dir: Path | None = None
    captured_img: Path | None = None

    with render_pdf_pages_ephemeral(pdf_bytes) as batch:
        captured_dir = batch.temp_dir_path
        assert batch.total_pdf_pages == 2
        assert batch.skipped_page_numbers == [2]
        assert len(batch.rendered_pages) == 1

        page1 = batch.rendered_pages[0]
        captured_img = page1.temp_image_path
        assert captured_img.is_file()
        assert max(page1.width_px, page1.height_px) <= 1150
        assert page1.jpeg_bytes.startswith(b"\xff\xd8")
        # Zdrojové PDF už musí být smazané ještě uvnitř bloku `with`
        assert not (captured_dir / "source_ephemeral.pdf").exists()

    # Po opuštění bloku `with` nesmí na disku zůstat vůbec nic
    assert captured_dir is not None and not captured_dir.exists()
    assert captured_img is not None and not captured_img.exists()

    # I při vyhození chyby uvnitř zpracování musí blok `finally` vše smazat
    err_dir: Path | None = None
    with pytest.raises(RuntimeError, match="simulovana chyba"):
        with render_pdf_pages_ephemeral(pdf_bytes) as err_batch:
            err_dir = err_batch.temp_dir_path
            assert err_dir.exists()
            raise RuntimeError("simulovana chyba")
    assert err_dir is not None and not err_dir.exists()


def test_flyer_vision_parser_and_budget_guard_hard_stop(tmp_path: Path) -> None:
    """Ověří parsování letáku přes mockované Gemini API a zastavení při stropu v Kč."""
    settings = _test_settings(tmp_path, max_monthly_estimated_czk=5.0)
    pdf_bytes = _build_synthetic_pdf_bytes(
        ["Jihoceske maslo 250 g 42,90 Kc, s aplikaci 39,90 Kc"]
    )

    seen_urls: list[str] = []
    seen_headers: list[dict[str, str]] = []

    def mock_gemini_handler(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        seen_headers.append(dict(request.headers))
        mock_payload = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "page_validity_from": "2026-12-24",
                                        "page_validity_to": "2026-12-30",
                                        "items": [
                                            {
                                                "raw_name": "Madeta Jihočeské máslo",
                                                "brand": "Madeta",
                                                "category_slug": "dairy",
                                                "package_text": "250 g",
                                                "regular_promo_price_czk": 42.90,
                                                "loyalty_price_czk": 39.90,
                                                "is_per_100g": False,
                                                "min_quantity": 1,
                                                "price_is_per_single_piece": False,
                                                "deposit_excluded_note": False,
                                                "confidence": 0.95,
                                            }
                                        ],
                                    }
                                )
                            }
                        ]
                    }
                }
            ],
            "usageMetadata": {
                "promptTokenCount": 1200,
                "candidatesTokenCount": 250,
            },
        }
        return httpx.Response(200, json=mock_payload)

    transport = httpx.MockTransport(mock_gemini_handler)

    with KompasDB(settings.sqlite_path) as db:
        db.initialize()
        guard = BudgetGuard(
            db=db,
            max_monthly_czk=settings.max_monthly_estimated_czk,
            max_pages_per_run=2,
        )
        client = AIClient(settings, transport=transport)
        parser = FlyerVisionParser(ai_client=client, budget_guard=guard)

        result = parser.parse_pdf_bytes(
            pdf_bytes,
            chain_name="Albert",
            loyalty_program_name="Můj Albert",
            fallback_valid_from="2026-12-24",
            fallback_valid_to="2026-12-30",
        )
        assert len(result.items) == 1
        assert result.items[0].regular_promo_price_czk == 42.90
        assert result.total_estimated_cost_czk > 0
        # API klíč nesmí nikdy uniknout do URL adresy, musí být v x-goog-api-key
        assert "test-secret-key" not in seen_urls[0]
        assert seen_headers[0].get("x-goog-api-key") == "test-secret-key-not-real"

        # Test limitu stránek na jeden běh (max_pages_per_run=2, už máme 1, přidáme 2 -> STOP)
        two_page_pdf = _build_synthetic_pdf_bytes(
            ["Mleko 1 l 16,90 Kc", "Chleb 500 g 24,90 Kc"]
        )
        with pytest.raises(RunPageLimitExceededError):
            parser.parse_pdf_bytes(
                two_page_pdf,
                chain_name="Lidl",
                loyalty_program_name="Lidl Plus",
                fallback_valid_from="2026-12-24",
                fallback_valid_to="2026-12-27",
            )

        # Nasimulujeme vyčerpání měsíčního limitu 5,00 Kč -> další volání vyhodí BudgetExceededError
        db.record_ai_usage(
            stage="vision_flyer",
            model_name="gemini-2.5-flash",
            input_tokens=500_000,
            output_tokens=200_000,
            estimated_cost_czk=5.10,
        )
        guard_fresh_run = BudgetGuard(db=db, max_monthly_czk=5.0, max_pages_per_run=180)
        parser_capped = FlyerVisionParser(ai_client=client, budget_guard=guard_fresh_run)

        calls_before = len(seen_urls)
        with pytest.raises(BudgetExceededError):
            parser_capped.parse_pdf_bytes(
                pdf_bytes,
                chain_name="Penny",
                loyalty_program_name="PENNY karta",
                fallback_valid_from="2026-12-24",
                fallback_valid_to="2026-12-30",
            )
        # Žádný síťový dotaz se po dosažení finančního stropu nesměl odeslat!
        assert len(seen_urls) == calls_before


def test_robots_guard_etag_304_lidl_filter_and_kaufland_hash_dedup(
    tmp_path: Path,
) -> None:
    """Ověří respektování robots.txt, ETag 304, filtr nepotravin a SHA-256 deduplikaci."""
    sample_pdf = _build_synthetic_pdf_bytes(["Potraviny Lidl 250 g 39,90 Kc"])
    etag_counter = {"calls": 0}

    def mock_web_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url.endswith("/robots.txt"):
            return httpx.Response(
                200,
                text="User-agent: *\nDisallow: /zakazano/\nAllow: /\n",
            )
        if "/zakazano/" in url:
            raise AssertionError("Adaptér nikdy nesmí přistoupit na cestu zakázanou v robots.txt!")
        if "lidl.cz/c/akcni-letak" in url or "endpoints.leaflets.schwarz/v4/overview" in url:
            etag_counter["calls"] += 1
            if request.headers.get("If-None-Match") == '"lidl-v1"':
                return httpx.Response(304)
            html = """
            <html><body>
              <a href="https://www.lidl.cz/letak/parkside-dilna.pdf">Nářadí</a>
              <a href="https://www.lidl.cz/zakazano/interni.pdf">Zakázáno</a>
              <a href="https://www.lidl.cz/letak/potraviny-ctvrtek.pdf">Potraviny</a>
            </body></html>
            """
            return httpx.Response(200, text=html, headers={"ETag": '"lidl-v1"'})
        if url.endswith("potraviny-ctvrtek.pdf"):
            return httpx.Response(200, content=sample_pdf, headers={"ETag": '"pdf-1"'})
        return httpx.Response(404)

    transport = httpx.MockTransport(mock_web_handler)
    fast_limiter = PoliteRateLimiter(
        min_delay_seconds=0.0, jitter_seconds=0.0, sleep_fn=lambda _: None
    )
    robots = RobotsGuard(transport=transport)

    with KompasDB(tmp_path / "adapters.sqlite3") as db:
        db.initialize()
        adapters = build_all_web_adapters(
            rate_limiter=fast_limiter,
            robots_guard=robots,
            transport=transport,
        )
        assert len(adapters) == 6

        lidl = LidlFlyerAdapter(
            rate_limiter=fast_limiter,
            robots_guard=robots,
            transport=transport,
        )
        found_1 = lidl.discover_new_flyers(db, as_of=date(2026, 12, 25))
        assert len(found_1) == 1
        assert found_1[0].source_url == "https://www.lidl.cz/letak/potraviny-ctvrtek.pdf"
        assert found_1[0].valid_from == "2026-12-24"
        assert found_1[0].valid_to == "2026-12-27"

        # Druhá kontrola o pár hodin později -> ETag "lidl-v1" vrátí HTTP 304 -> 0 letáků
        found_2 = lidl.discover_new_flyers(db, as_of=date(2026, 12, 25))
        assert found_2 == []

    # Kaufland SHA-256 deduplikace: 3 regiony mají shodné PDF, 1 region odlišné -> jen 2 skupiny
    shared_bytes = b"%PDF-1.4-kaufland-national"
    shared_sha = compute_sha256(shared_bytes)
    morava_bytes = b"%PDF-1.4-kaufland-morava-special"
    morava_sha = compute_sha256(morava_bytes)

    regional_flyers = [
        DiscoveredFlyer(
            "kaufland",
            "kaufland_praha",
            "web_discovery",
            "2026-12-24",
            "2026-12-30",
            shared_bytes,
            shared_sha,
        ),
        DiscoveredFlyer(
            "kaufland",
            "kaufland_stredni_cechy",
            "web_discovery",
            "2026-12-24",
            "2026-12-30",
            shared_bytes,
            shared_sha,
        ),
        DiscoveredFlyer(
            "kaufland",
            "kaufland_zapad",
            "web_discovery",
            "2026-12-24",
            "2026-12-30",
            shared_bytes,
            shared_sha,
        ),
        DiscoveredFlyer(
            "kaufland",
            "kaufland_morava",
            "web_discovery",
            "2026-12-24",
            "2026-12-30",
            morava_bytes,
            morava_sha,
        ),
    ]
    groups = group_flyers_by_sha256(regional_flyers)
    assert len(groups) == 2
    assert groups[0].target_zone_ids == [
        "kaufland_praha",
        "kaufland_stredni_cechy",
        "kaufland_zapad",
    ]
    assert groups[1].target_zone_ids == ["kaufland_morava"]


def test_newsletter_bridge_local_inbox_cleanup_and_210d_synthetic_demo(
    tmp_path: Path,
) -> None:
    """Ověří IMAP Newsletter Bridge, smazání PDF z inbox_flyers/ a 210denní Demo mód."""
    sample_pdf = _build_synthetic_pdf_bytes(["Albert letak 250 g 44,90 Kc"])

    # 1. Mock IMAP zpráva od Albertu s PDF přílohou
    msg = EmailMessage()
    msg["From"] = "Albert Letáky <novinky@news.albert.cz>"
    msg["To"] = "moje-letaky@example.cz"
    msg["Subject"] = "Nový akční leták Albert"
    msg.set_content("Dobrý den, v příloze posíláme nový leták.")
    msg.add_attachment(
        sample_pdf,
        maintype="application",
        subtype="pdf",
        filename="albert_letak.pdf",
    )
    raw_rfc822 = msg.as_bytes()

    class FakeIMAP:
        def __init__(self) -> None:
            self.seen_marked: list[str] = []

        def login(self, user: str, password: str) -> tuple[str, list[Any]]:
            return "OK", []

        def select(self, mailbox: str = "INBOX") -> tuple[str, list[Any]]:
            if mailbox == "INBOX":
                return "OK", [b"1"]
            return "NO", []

        def search(self, charset: str | None, *criteria: str) -> tuple[str, list[bytes]]:
            return "OK", [b"42"]

        def fetch(self, message_set: str, message_parts: str) -> tuple[str, list[Any]]:
            return "OK", [(b"42 (RFC822)", raw_rfc822)]

        def store(self, message_set: str, command: str, flags: str) -> tuple[str, list[Any]]:
            self.seen_marked.append(message_set)
            return "OK", []

        def logout(self) -> tuple[str, list[Any]]:
            return "BYE", []

    fake_imap = FakeIMAP()
    imap_settings = _test_settings(
        tmp_path,
        newsletter_imap_host="imap.example.cz",
        newsletter_imap_user="letaky@example.cz",
        newsletter_imap_pass="app-password",
    )

    with KompasDB(imap_settings.sqlite_path) as db:
        db.initialize()

        bridge = NewsletterEmailBridge(
            imap_settings,
            imap_factory=lambda _h, _p: fake_imap,
        )
        mail_flyers = bridge.poll_unread_flyers(db, as_of=date(2026, 12, 25))
        assert len(mail_flyers) == 1
        assert mail_flyers[0].chain_id == "albert"
        assert mail_flyers[0].source_channel == "newsletter_bridge"
        assert fake_imap.seen_marked == ["42"]

        # 2. LocalInboxAdapter: po načtení PDF do paměti musí soubor na disku okamžitě zmizet
        temp_inbox = tmp_path / "inbox_flyers"
        temp_inbox.mkdir()
        dropped_pdf = temp_inbox / "billa_standard_2026-12-24_2026-12-30.pdf"
        dropped_pdf.write_bytes(sample_pdf)

        inbox_adapter = LocalInboxAdapter(inbox_dir=temp_inbox)
        inbox_flyers = inbox_adapter.consume_inbox_flyers(db)
        assert len(inbox_flyers) == 1
        assert inbox_flyers[0].price_zone_id == "billa_standard"
        assert not dropped_pdf.exists()

        # 3. Ukázkové účtenky + 210denní syntetický Demo generátor pro všech 5 řetězců
        receipts_count = import_receipts_directory(db)
        assert receipts_count >= 6

        demo_stats = SyntheticCZAdapter(history_days=210).populate_demo_database(
            db, as_of=date(2026, 12, 25)
        )
        assert demo_stats["flyers_recorded"] == 11
        assert demo_stats["products_count"] >= 18
        assert demo_stats["price_events_written"] >= 200

        # Ověříme, že v Demo datech funguje detekce shrinkflace (Studentská pečeť 200g -> 170g)
        all_products = db.list_all_products()
        shrink_found = sum(
            len(detect_shrinkflation_for_product(db, p.id)) for p in all_products
        )
        assert shrink_found >= 2


def test_globus_nuxt_adapter_extracts_only_complete_main_flyer(tmp_path: Path) -> None:
    """Ověří výběr hlavního kompletního letáku Globus bez katalogů a vkladů restaurací."""
    from kompas.adapters import GlobusFlyerAdapter

    sample_pdf = _build_synthetic_pdf_bytes(["Globus Poctiva vyroba Maslo 250 g 44,90 Kc"])
    nuxt_payload = [
        {"actionOffersDocuments": 1},
        [2, 9, 16],
        # 2: Hlavní kompletní leták (MUSÍ vybrat)
        {
            "actionOfferName": 3,
            "offerType": 4,
            "isComplete": 5,
            "validFrom": 6,
            "validTo": 7,
            "pdfAsset": 8,
        },
        "52_26_L1",
        "MainFlyer",
        True,
        "2026-12-27T00:00:00.000+01:00",
        "2026-12-31T23:59:59.000+01:00",
        "https://gapi.globus.cz/OnlineAsset/3/asset?assetID=11111111-1111-1111-1111-111111111111",
        # 9: Katalog Gourmet (MUSÍ přeskočit)
        {
            "actionOfferName": 10,
            "offerType": 11,
            "isComplete": 12,
            "validFrom": 13,
            "validTo": 14,
            "pdfAsset": 15,
        },
        "48_26_K3_Gourmet",
        "Catalogue",
        True,
        "2026-11-25T00:00:00.000+01:00",
        "2026-12-31T23:59:59.000+01:00",
        "https://gapi.globus.cz/OnlineAsset/3/asset?assetID=22222222-2222-2222-2222-222222222222",
        # 16: Nekompletní vklad restaurace (MUSÍ přeskočit)
        {
            "actionOfferName": 17,
            "offerType": 18,
            "isComplete": 19,
            "validFrom": 20,
            "validTo": 21,
            "pdfAsset": 22,
        },
        "52_26_L1",
        "MainFlyer",
        False,
        "2026-12-27T00:00:00.000+01:00",
        "2026-12-31T23:59:59.000+01:00",
        "https://gapi.globus.cz/OnlineAsset/3/asset?assetID=33333333-3333-3333-3333-333333333333",
    ]
    fake_html = (
        '<html><body><script id="__NUXT_DATA__" type="application/json">'
        f"{json.dumps(nuxt_payload)}"
        "</script></body></html>"
    )

    def mock_globus_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url == "https://www.globus.cz/robots.txt":
            return httpx.Response(200, text="User-agent: *\nAllow: /\n")
        if url == "https://gapi.globus.cz/robots.txt":
            return httpx.Response(404)
        if url == "https://www.globus.cz/praha-cakovice/letaky":
            return httpx.Response(200, text=fake_html, headers={"ETag": '"globus-v1"'})
        if "assetID=11111111-1111-1111-1111-111111111111" in url:
            return httpx.Response(200, content=sample_pdf)
        return httpx.Response(404)

    transport = httpx.MockTransport(mock_globus_handler)
    fast_limiter = PoliteRateLimiter(
        min_delay_seconds=0.0, jitter_seconds=0.0, sleep_fn=lambda _: None
    )
    robots = RobotsGuard(transport=transport)

    with KompasDB(tmp_path / "globus.sqlite3") as db:
        db.initialize()
        adapter = GlobusFlyerAdapter(
            rate_limiter=fast_limiter,
            robots_guard=robots,
            transport=transport,
        )
        found = adapter.discover_new_flyers(db, as_of=date(2026, 12, 26))
        assert len(found) == 1
        assert found[0].chain_id == "globus"
        assert found[0].price_zone_id == "globus_hypermarket"
        assert found[0].valid_from == "2026-12-27"
        assert found[0].valid_to == "2026-12-31"
        assert "11111111-1111-1111-1111-111111111111" in (found[0].source_url or "")


def test_globus_cloudflare_jpg_pages_assembly_and_etag_dedup(tmp_path: Path) -> None:
    """Ověří stažení stránek z Cloudflare CDN, složení PDF v RAM a offer_etag dedup."""
    import io

    import pymupdf
    from PIL import Image

    from kompas.adapters import GlobusFlyerAdapter

    def _make_jpeg(color: tuple[int, int, int]) -> bytes:
        buf = io.BytesIO()
        Image.new("RGB", (200, 300), color).save(buf, format="JPEG", quality=80)
        return buf.getvalue()

    page1_jpg = _make_jpeg((255, 255, 255))
    page2_jpg = _make_jpeg((240, 240, 240))
    nuxt_payload = [
        {"actionOffersDocuments": 1},
        [2],
        {
            "actionOfferId": 3,
            "actionOfferName": 4,
            "offerType": 5,
            "isComplete": 6,
            "validFrom": 7,
            "validTo": 8,
            "modified": 9,
            "pdfAsset": 10,
            "jpgAssetsProcessed": 11,
        },
        "6b2455119410cc8d220ceae3",
        "52_26_L1",
        "MainFlyer",
        True,
        "2026-12-27T00:00:00.000+01:00",
        "2026-12-31T23:59:59.000+01:00",
        "2026-12-17T22:33:12.000+01:00",
        "https://gapi.globus.cz/OnlineAsset/3/asset?assetID=99999999-9999-9999-9999-999999999999",
        [12, 15],
        {"optimized": 13},
        {"1218": 14},
        "https://action-offers.globus.cz/page1hash-1218",
        {"optimized": 16},
        {"1218": 17},
        "https://action-offers.globus.cz/page2hash-1218",
    ]
    fake_html = (
        '<html><body><script id="__NUXT_DATA__" type="application/json">'
        f"{json.dumps(nuxt_payload)}"
        "</script></body></html>"
    )
    cdn_image_requests: list[str] = []

    def mock_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url == "https://www.globus.cz/robots.txt":
            return httpx.Response(200, text="User-agent: *\nAllow: /\n")
        if url == "https://action-offers.globus.cz/robots.txt":
            return httpx.Response(404)
        if "gapi.globus.cz" in url:
            raise httpx.ConnectTimeout("Simulated US Azure timeout on gapi.globus.cz")
        if url == "https://www.globus.cz/praha-cakovice/letaky":
            return httpx.Response(200, text=fake_html)
        if url == "https://action-offers.globus.cz/page1hash-1218":
            cdn_image_requests.append(url)
            return httpx.Response(
                200, content=page1_jpg, headers={"content-type": "image/jpeg"}
            )
        if url == "https://action-offers.globus.cz/page2hash-1218":
            cdn_image_requests.append(url)
            return httpx.Response(
                200, content=page2_jpg, headers={"content-type": "image/jpeg"}
            )
        return httpx.Response(404)

    transport = httpx.MockTransport(mock_handler)
    fast_limiter = PoliteRateLimiter(
        min_delay_seconds=0.0, jitter_seconds=0.0, sleep_fn=lambda _: None
    )
    robots = RobotsGuard(transport=transport)

    with KompasDB(tmp_path / "globus_cdn.sqlite3") as db:
        db.initialize()
        adapter = GlobusFlyerAdapter(
            rate_limiter=fast_limiter,
            robots_guard=robots,
            transport=transport,
        )
        found = adapter.discover_new_flyers(db, as_of=date(2026, 12, 29))
        assert len(found) == 1
        assert found[0].chain_id == "globus"
        assert found[0].price_zone_id == "globus_hypermarket"
        assert found[0].pdf_bytes.startswith(b"%PDF-")
        assert (found[0].etag or "").startswith("globus:")
        assert len(cdn_image_requests) == 2

        doc = pymupdf.open(stream=found[0].pdf_bytes, filetype="pdf")
        try:
            assert doc.page_count == 2
        finally:
            doc.close()

        # Zaevidujeme leták se stejným offer_etag -> 2. běh nesmí stáhnout jediný obrázek
        db.record_ingested_flyer(
            chain_id="globus",
            price_zone_id="globus_hypermarket",
            flyer_sha256=found[0].flyer_sha256,
            source_channel="web_discovery",
            source_etag=found[0].etag,
            valid_from=found[0].valid_from,
            valid_to=found[0].valid_to,
            page_count=2,
            items_extracted=20,
            items_approved=18,
            items_quarantined=2,
            processed_at="2026-12-29T19:00:00+00:00",
        )
        cdn_image_requests.clear()
        found_second = adapter.discover_new_flyers(db, as_of=date(2026, 12, 29))
        assert found_second == []
        assert cdn_image_requests == []


def test_gemini_list_json_normalization_and_resilient_item_coercion() -> None:
    """Ověří normalizaci kořenového JSON pole z Gemini a odolné parsování položek."""
    from kompas.vision.ai_client import _parse_json_safely
    from kompas.vision.flyer_parser import _extract_resilient_items

    # 1. Prázdné pole ze stránky bez potravin -> prázdný seznam položek
    assert _parse_json_safely("[]") == {"items": []}

    # 2. Pole dvou stránek -> sloučí položky a zachová platnost
    multi_page = json.dumps(
        [
            {
                "page_validity_from": "2026-12-24",
                "page_validity_to": "2026-12-30",
                "items": [
                    {
                        "raw_name": "Máslo 250 g",
                        "category_slug": "unknown_cat",
                        "package_text": None,
                        "regular_promo_price_czk": "42,90 Kč",
                        "min_quantity": 0,
                        "confidence": 0.9,
                    }
                ],
            },
            {
                "items": [
                    {
                        "raw_name": "Mléko 1 l",
                        "category_slug": "dairy",
                        "package_text": "1 l",
                        "regular_promo_price_czk": 14.9,
                        "confidence": 0.95,
                    }
                ]
            },
        ]
    )
    normalized = _parse_json_safely(multi_page)
    assert normalized["page_validity_from"] == "2026-12-24"
    items = _extract_resilient_items(normalized)
    assert len(items) == 2
    assert items[0].category_slug == "other"
    assert items[0].regular_promo_price_czk == 42.9
    assert items[0].min_quantity == 1
    assert items[0].package_text == "1 ks"


def test_alert_only_newsletter_and_json_escaped_pdf_discovery(tmp_path: Path) -> None:
    """Ověří upozorňovací e-mail bez PDF (Kaufland -> Schwarz API) a JSON-escaped Kontent.ai PDF."""
    sample_pdf = _build_synthetic_pdf_bytes(["Kaufland maslo 250 g 41,90 Kc"])

    # 1. JSON-escaped SSR URL (Billa / Penny Kontent.ai CDN)
    fast_limiter = PoliteRateLimiter(
        min_delay_seconds=0.0, jitter_seconds=0.0, sleep_fn=lambda _: None
    )
    ssr_html = (
        '<script id="__NEXT_DATA__">{"pdf":"https:\\/\\/assets-eu-01.kc-usercontent.com'
        '\\/abc\\/51KW_weekly_leaflet.pdf","rules":"https:\\/\\/assets-eu-01.kc-usercontent.com'
        '\\/abc\\/pravidla_souteze.pdf"}</script>'
    )
    from kompas.adapters.penny import PennyFlyerAdapter

    penny = PennyFlyerAdapter(rate_limiter=fast_limiter)
    extracted = penny.extract_pdf_links(
        ssr_html, base_url="https://www.penny.cz/nabidky/letaky"
    )
    assert extracted == [
        "https://assets-eu-01.kc-usercontent.com/abc/51KW_weekly_leaflet.pdf"
    ]

    # 2. Kaufland upozorňovací e-mail (jen odkaz na web, bez PDF přílohy) -> Schwarz JSON -> PDF
    alert_msg = EmailMessage()
    alert_msg["From"] = "Kaufland <akce@newsletter.kaufland.cz>"
    alert_msg["To"] = "kompas.letaky@seznam.cz"
    alert_msg["Subject"] = "Nový leták Kaufland je venku!"
    alert_msg.set_content(
        "Prohlédněte si náš nový leták: https://prodejny.kaufland.cz/letak.html"
    )
    raw_alert = alert_msg.as_bytes()

    def mock_http(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url.endswith("/robots.txt"):
            return httpx.Response(200, text="User-agent: *\nAllow: /\n")
        if url == "https://prodejny.kaufland.cz/letak.html":
            return httpx.Response(
                200,
                text='<a href="https://leaflets.kaufland.com/cz-cs/CZ_KW52_FOOD/view">Letak</a>',
            )
        if "endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=CZ_KW52_FOOD" in url:
            return httpx.Response(
                200,
                json={
                    "flyer": {
                        "title": "Akční leták potraviny",
                        "pdfUrl": "https://cdn.leaflets.schwarz/cz_kw52_food.pdf",
                    }
                },
            )
        if url == "https://cdn.leaflets.schwarz/cz_kw52_food.pdf":
            return httpx.Response(200, content=sample_pdf)
        return httpx.Response(404)

    class AlertFakeIMAP:
        def login(self, user: str, password: str) -> tuple[str, list[Any]]:
            return "OK", []

        def select(self, mailbox: str = "INBOX") -> tuple[str, list[Any]]:
            return ("OK", [b"1"]) if mailbox == "newsletters" else ("NO", [])

        def search(self, charset: str | None, *criteria: str) -> tuple[str, list[bytes]]:
            return "OK", [b"7"]

        def fetch(self, message_set: str, message_parts: str) -> tuple[str, list[Any]]:
            return "OK", [(b"7 (RFC822)", raw_alert)]

        def store(self, message_set: str, command: str, flags: str) -> tuple[str, list[Any]]:
            return "OK", []

        def logout(self) -> tuple[str, list[Any]]:
            return "BYE", []

    transport = httpx.MockTransport(mock_http)
    settings = _test_settings(
        tmp_path,
        newsletter_imap_host="imap.seznam.cz",
        newsletter_imap_user="kompas.letaky@seznam.cz",
        newsletter_imap_pass="secret",
    )
    with KompasDB(settings.sqlite_path) as db:
        db.initialize()
        bridge = NewsletterEmailBridge(
            settings,
            imap_factory=lambda _h, _p: AlertFakeIMAP(),
            robots_guard=RobotsGuard(transport=transport),
            rate_limiter=fast_limiter,
            http_transport=transport,
        )
        found = bridge.poll_unread_flyers(db, as_of=date(2026, 12, 25))
        assert bridge.last_triggered_chains == {"kaufland"}
        assert len(found) == 1
        assert found[0].chain_id == "kaufland"
        assert found[0].source_url == "https://cdn.leaflets.schwarz/cz_kw52_food.pdf"

    # Všech 5 řetězcových adaptérů musí přijímat `bypass_etag` (trigger po alert e-mailu)
    import inspect

    from kompas.adapters import (
        AlbertFlyerAdapter,
        BillaFlyerAdapter,
        KauflandFlyerAdapter,
        LidlFlyerAdapter,
        PennyFlyerAdapter,
    )

    for adapter_cls in (
        AlbertFlyerAdapter,
        LidlFlyerAdapter,
        KauflandFlyerAdapter,
        PennyFlyerAdapter,
        BillaFlyerAdapter,
    ):
        params = inspect.signature(adapter_cls.discover_new_flyers).parameters
        assert "bypass_etag" in params, f"{adapter_cls.__name__} postrádá parametr bypass_etag"


def test_schwarz_overview_kaufland_tiles_penny_flippingbook_and_s3_robots(tmp_path: Path) -> None:
    """Ověří Lidl Schwarz v4/overview, Kaufland m-flyer-tile, Penny FlippingBook a S3 RFC 9309."""
    fast_limiter = PoliteRateLimiter(
        min_delay_seconds=0.0, jitter_seconds=0.0, sleep_fn=lambda _: None
    )
    sample_pdf = _build_synthetic_pdf_bytes(["Maslo 250 g 39,90 Kc"])

    # 1. RobotsGuard: S3 XML AccessDenied pro chybějící robots.txt -> povoleno (RFC 9309),
    #    ale skutečný HTML 403 WAF -> zablokováno
    def robots_handler(request: httpx.Request) -> httpx.Response:
        if "assets.leaflets.schwarz" in str(request.url):
            return httpx.Response(
                403,
                text=(
                    '<?xml version="1.0" encoding="UTF-8"?>'
                    "<Error><Code>AccessDenied</Code><Resource>/robots.txt</Resource></Error>"
                ),
            )
        return httpx.Response(403, text="<html><body>Forbidden by WAF</body></html>")

    rg = RobotsGuard(transport=httpx.MockTransport(robots_handler))
    assert rg.is_allowed("https://assets.leaflets.schwarz/leaflets/pdfs/abc/Kaufland.pdf") is True
    assert rg.is_allowed("https://blocked-waf.example/letaky") is False

    # 2. Lidl Schwarz v4/overview JSON: zachová potravinový leták, vyřadí spotřební a >21d brožury
    lidl_json = json.dumps(
        {
            "categories": [
                {
                    "subcategories": [
                        {
                            "name": "Akční letáky",
                            "flyers": [
                                {
                                    "name": "Akční leták OD PONDĚLÍ",
                                    "title": "28. 12. 2026 - 3. 1. 2027",
                                    "offerStartDate": "2026-12-28",
                                    "offerEndDate": "2027-01-03",
                                    "pdfUrl": "https://object.storage.eu01.onstackit.cloud/food.pdf",
                                },
                                {
                                    "name": "Spotřební zboží",
                                    "title": "28. 12. 2026 - 3. 1. 2027",
                                    "offerStartDate": "2026-12-28",
                                    "offerEndDate": "2027-01-03",
                                    "pdfUrl": "https://object.storage.eu01.onstackit.cloud/nf.pdf",
                                },
                                {
                                    "name": "Dlouhodobá brožura",
                                    "title": "Celý podzim",
                                    "offerStartDate": "2026-09-07",
                                    "offerEndDate": "2027-01-31",
                                    "pdfUrl": "https://object.storage.eu01.onstackit.cloud/long.pdf",
                                },
                            ],
                        }
                    ]
                }
            ]
        }
    )
    lidl = LidlFlyerAdapter(rate_limiter=fast_limiter)
    lidl_entries = lidl.extract_schwarz_overview_entries(
        lidl_json,
        default_from="2026-12-25",
        default_to="2026-12-31",
        as_of=date(2026, 12, 25),
    )
    assert lidl_entries == [
        ("https://object.storage.eu01.onstackit.cloud/food.pdf", "2026-12-28", "2027-01-03")
    ]

    # 3. Kaufland m-flyer-tile: zachová KDZ potraviny, zahodí aktualni-nf / Hyper1
    kaufland_html = """
    <div class="m-flyer-tile" data-parameter="aktualni" data-subcategory="KDZ"
         data-offer-start-date="2026-12-21"
         data-download-url="https://assets.leaflets.schwarz/leaflets/pdfs/1/Kaufland-21-12-2026-27-12-2026-00.pdf"></div>
    <div class="m-flyer-tile" data-parameter="aktualni-nf" data-subcategory="Hyper1"
         data-offer-start-date="2026-12-21"
         data-download-url="https://assets.leaflets.schwarz/leaflets/pdfs/2/Kaufland-21-12-2026-27-12-2026-00.pdf"></div>
    """
    from kompas.adapters.kaufland import KauflandFlyerAdapter

    kaufland = KauflandFlyerAdapter(rate_limiter=fast_limiter)
    kf_entries = kaufland.extract_kaufland_tile_entries(
        kaufland_html,
        default_from="2026-12-25",
        default_to="2026-12-31",
        as_of=date(2026, 12, 25),
    )
    assert kf_entries == [
        (
            "https://assets.leaflets.schwarz/leaflets/pdfs/1/Kaufland-21-12-2026-27-12-2026-00.pdf",
            "2026-12-21",
            "2026-12-27",
        )
    ]

    # 4. Penny: vyřadí URL-kódovanou Zprávu o udržitelnosti a přeloží FlippingBook na PDF
    def penny_http(request: httpx.Request) -> httpx.Response:
        u = str(request.url)
        if u.endswith("/robots.txt"):
            return httpx.Response(404)
        if u == "https://www.penny.cz/nabidky/letaky":
            return httpx.Response(
                200,
                text=(
                    '<a href="https://assets-eu-01.kc-usercontent.com/x/'
                    'Zpra%CC%81va%20o%20udrz%CC%8Citelnosti%202023.pdf">ESG</a>'
                    '<a href="https://files.rewe.co.at/PennyIntLeaflet/CZ/27_12_2026_silvestr/">L</a>'
                ),
            )
        if u == "https://files.rewe.co.at/PennyIntLeaflet/CZ/27_12_2026_silvestr/":
            return httpx.Response(200, text="<html><head><title>27_12_2026</title></head></html>")
        if u.endswith("/files/assets/common/downloads/27_12_2026.pdf"):
            return httpx.Response(200, content=sample_pdf)
        return httpx.Response(404)

    penny_transport = httpx.MockTransport(penny_http)
    from kompas.adapters.penny import PennyFlyerAdapter

    penny = PennyFlyerAdapter(
        rate_limiter=fast_limiter,
        robots_guard=RobotsGuard(transport=penny_transport),
        transport=penny_transport,
    )
    with KompasDB(tmp_path / "penny_test.sqlite3") as db:
        db.initialize()
        flyers = penny.discover_new_flyers(db, as_of=date(2026, 12, 25))
        assert len(flyers) == 1
        assert flyers[0].source_url == (
            "https://files.rewe.co.at/PennyIntLeaflet/CZ/27_12_2026_silvestr/"
            "files/assets/common/downloads/27_12_2026.pdf"
        )
        assert flyers[0].valid_from == "2026-12-27"

