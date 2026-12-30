#!/usr/bin/env python3
"""Regresní UI/layout testy pro Cenový Kompas V2 (headless Chrome, bez TCP serveru)."""

from __future__ import annotations

import json
import mimetypes
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

DIST_DIR = Path(__file__).resolve().parent.parent / "dist"
BASE_URL = "https://kompas.local/"
CHROME_PATH = "/usr/bin/google-chrome"

VIEWPORTS = [
    ("small-320", 320, 568),
    ("compact-360", 360, 740),
    ("tall-22-9", 360, 880),
    ("phone-390", 390, 844),
    ("landscape", 844, 390),
    ("tablet", 768, 1024),
    ("desktop-1024", 1024, 768),
    ("desktop-1280", 1280, 800),
]

MIME_MAP = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webmanifest": "application/manifest+json",
    ".woff2": "font/woff2",
}


def make_dist_router(
    *,
    fail_meta_once: dict[str, bool] | None = None,
    inject_dirty_offer: bool = False,
):
    def handle(route):
        url = route.request.url
        if "world.openfoodfacts.org" in url:
            route.fulfill(status=404, body="not found", content_type="text/plain")
            return

        if not url.startswith(BASE_URL):
            route.abort()
            return

        rel = url[len(BASE_URL):].split("?", 1)[0].split("#", 1)[0]
        if rel == "" or rel.endswith("/"):
            rel = "index.html"

        if fail_meta_once and rel == "api/v1/meta.json" and not fail_meta_once.get("done"):
            fail_meta_once["done"] = True
            route.fulfill(status=500, body="Temporary error", content_type="text/plain")
            return

        file_path = (DIST_DIR / rel).resolve()
        if not str(file_path).startswith(str(DIST_DIR.resolve())) or not file_path.is_file():
            route.fulfill(status=404, body="Missing", content_type="text/plain")
            return

        ext = file_path.suffix.lower()
        content_type = MIME_MAP.get(ext) or mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
        body = file_path.read_bytes()

        if inject_dirty_offer and rel.startswith("api/v1/zones/") and rel.endswith("/offers.json"):
            payload = json.loads(body.decode("utf-8"))
            if payload.get("offers"):
                sample = dict(payload["offers"][0])
                long_offer = dict(sample)
                long_offer["offer_id"] = f"dirty-long-{sample['price_zone_id']}"
                long_offer["product_id"] = "dirty-long-prod"
                long_offer["canonical_name"] = (
                    "SuperDlouhyNazevProduktuBezMezerKteryNesmíRozbitLayoutAplikaceV2KompasX"
                )
                long_offer["price_czk"] = 1499.9
                long_offer["unit_price_czk"] = 2700.0
                long_offer["loyalty_price_czk"] = None
                long_offer["loyalty_unit_price_czk"] = None
                long_offer["ean_primary"] = "8590000000001"
                long_offer["standard_rating"] = {
                    **sample["standard_rating"],
                    "score": 99,
                    "grade": "A",
                }
                long_offer["loyalty_rating"] = long_offer["standard_rating"]

                null_offer = dict(sample)
                null_offer["offer_id"] = f"dirty-null-{sample['price_zone_id']}"
                null_offer["product_id"] = "dirty-null-prod"
                null_offer["canonical_name"] = "Test\n&amp;   produkt  s  entitami"
                null_offer["price_czk"] = None
                null_offer["unit_price_czk"] = None
                null_offer["loyalty_price_czk"] = None
                null_offer["loyalty_unit_price_czk"] = None
                null_offer["standard_rating"] = {
                    **sample["standard_rating"],
                    "score": 98,
                    "grade": "A",
                }
                null_offer["loyalty_rating"] = null_offer["standard_rating"]

                payload["offers"] = [long_offer, null_offer] + payload["offers"]
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

        route.fulfill(status=200, body=body, content_type=content_type)

    return handle


def assert_no_overflow(page, label: str) -> None:
    overflow = page.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
    assert overflow <= 0, f"Horizontal overflow {overflow}px at {label}"


def run_all() -> None:
    if not DIST_DIR.is_dir():
        raise SystemExit(f"Missing dist dir: {DIST_DIR}. Run npm run build first.")

    errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH,
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )

        try:
            # 1. Lazy ECharts split check + full viewport matrix
            ctx = browser.new_context(viewport={"width": 390, "height": 844})
            page = ctx.new_page()
            requested_urls: list[str] = []
            page.on("request", lambda req: requested_urls.append(req.url))
            page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
            page.route("**/*", make_dist_router())

            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_selector("#btn-toggle-advanced-filters", timeout=10000)

            echarts_before = [u for u in requested_urls if "vendor-echarts" in u]
            assert not echarts_before, f"ECharts loaded eagerly before opening detail: {echarts_before}"
            print("[OK] Lazy ECharts split verified (not loaded on initial feed)")

            # Check viewport matrix across screens
            for name, w, h in VIEWPORTS:
                page.set_viewport_size({"width": w, "height": h})
                page.wait_for_timeout(120)
                assert_no_overflow(page, f"{name}:feed")

                # Zero native <select> elements anywhere on feed
                native_selects = page.locator("select").count()
                assert native_selects == 0, f"Found {native_selects} native <select> on {name}:feed"

                # Full brand title "Cenový Kompas" never truncated (320px, 360px, 1280px+)
                if name in ("small-320", "compact-360", "desktop-1280"):
                    h1_check = page.locator("header h1").first.evaluate(
                        "(el) => ({ text: el.textContent?.trim(), sw: el.scrollWidth, cw: el.clientWidth })"
                    )
                    assert h1_check["text"] == "Cenový Kompas", (
                        f"Unexpected header title at {name}: {h1_check}"
                    )
                    assert h1_check["sw"] <= h1_check["cw"] + 1, (
                        f"Header title truncated at {name}: {h1_check}"
                    )

                if name == "compact-360":
                    for btn_sel in (
                        "#btn-open-branch-selector",
                        "#btn-toggle-language",
                        "#btn-toggle-dark-mode",
                        "#btn-open-settings",
                    ):
                        hbox = page.locator(btn_sel).bounding_box()
                        assert hbox and hbox["width"] >= 44 and hbox["height"] >= 44, (
                            f"Header button {btn_sel} touch target < 44px at {name}: {hbox}"
                        )
                    grp_text = page.locator("#btn-toggle-grouping").inner_text()
                    assert "Seskupit" in grp_text, (
                        f"Expected visible 'Seskupit' label on mobile toggle at {name}, got: {grp_text!r}"
                    )
                    print("[OK] Header 44x44 touch targets, untruncated title, and mobile Seskupit label verified at compact-360")

                if name in ("desktop-1024", "desktop-1280"):
                    sbox = page.locator("#input-offer-search").bounding_box()
                    assert sbox and sbox["width"] >= 240, (
                        f"Desktop search input too narrow at {name}: {sbox}"
                    )
                    print(f"[OK] Desktop search input width {sbox['width']:.0f}px >= 240px at {name}")

                # CustomSelect sort menu (no native <select>, no redundant "Řadit:" prefix in options)
                if name in ("compact-360", "desktop-1280"):
                    sort_sel = "#select-sort-mode-desktop" if w >= 1024 else "#select-sort-mode"
                    sort_btn = page.locator(sort_sel)
                    sort_btn.click()
                    page.wait_for_selector("[role='option']", timeout=4000)
                    page.wait_for_timeout(240)
                    assert_no_overflow(page, f"{name}:custom-select-open")
                    opt_texts = page.locator("[role='option']").all_inner_texts()
                    assert opt_texts and all("Řadit:" not in txt for txt in opt_texts), (
                        f"Redundant 'Řadit:' prefix found in CustomSelect options at {name}: {opt_texts}"
                    )
                    page.locator("[role='option']").nth(1).click()
                    page.wait_for_timeout(240)
                    assert_no_overflow(page, f"{name}:custom-select-closed")
                    sort_btn.click()
                    page.wait_for_selector("[role='option']", timeout=4000)
                    page.locator("[role='option']").first.click()
                    page.wait_for_timeout(200)
                    print(f"[OK] CustomSelect sort menu verified at {name}")

                # #8 Card Flip check on first card (without opening ProductDetailModal)
                if name in ("compact-360", "desktop-1280"):
                    flip_btn = page.locator("[data-flip-toggle='true']").first
                    flip_btn.click()
                    page.wait_for_timeout(320)
                    assert page.locator(".v2-flip-inner[data-flipped='true']").count() >= 1, (
                        f"Card did not flip at {name}"
                    )
                    assert page.locator("#btn-close-product-detail").count() == 0, (
                        f"Flip click unexpectedly opened ProductDetailModal at {name}"
                    )
                    assert_no_overflow(page, f"{name}:card-flipped")
                    page.locator("[data-flip-back='true']").first.click()
                    page.wait_for_timeout(320)
                    assert page.locator(".v2-flip-inner[data-flipped='true']").count() == 0, (
                        f"Card did not flip back at {name}"
                    )
                    print(f"[OK] Card Flip toggle & back verified at {name}")

                # Advanced filters
                page.click("#btn-toggle-advanced-filters")
                page.wait_for_timeout(280)
                assert_no_overflow(page, f"{name}:advanced-filters")
                page.click("#btn-toggle-advanced-filters")
                page.wait_for_timeout(240)

                # BranchSelectorModal
                page.click("#btn-open-branch-selector")
                page.wait_for_selector("#btn-close-branch-modal", timeout=5000)
                page.wait_for_timeout(480)
                assert_no_overflow(page, f"{name}:branch-modal")
                close_box = page.locator("#btn-close-branch-modal").bounding_box()
                assert close_box and close_box["width"] >= 44 and close_box["height"] >= 44, (
                    f"Branch close button touch target < 44px at {name}: {close_box}"
                )
                assert close_box["x"] + close_box["width"] <= w + 1, (
                    f"Branch close button clipped at {name}: {close_box}"
                )
                page.click("#btn-close-branch-modal")
                page.wait_for_timeout(280)

                # ProductDetailModal (first card)
                page.locator("[data-offer-card='true']").first.click()
                page.wait_for_selector("#btn-close-product-detail", timeout=8000)
                page.wait_for_timeout(520)
                assert_no_overflow(page, f"{name}:detail-modal")
                assert page.locator("select").count() == 0, (
                    f"Found native <select> inside ProductDetailModal at {name}"
                )
                dclose_box = page.locator("#btn-close-product-detail").bounding_box()
                assert dclose_box and dclose_box["width"] >= 44 and dclose_box["height"] >= 44, (
                    f"Detail close button touch target < 44px at {name}: {dclose_box}"
                )
                assert dclose_box["x"] + dclose_box["width"] <= w + 1, (
                    f"Detail close button clipped at {name}: {dclose_box}"
                )
                if name == "small-320":
                    if page.locator("#btn-toggle-rating-breakdown").is_visible():
                        page.click("#btn-toggle-rating-breakdown")
                        page.wait_for_timeout(280)
                        assert_no_overflow(page, f"{name}:detail-breakdown")
                    if page.locator("#btn-toggle-all-stores").is_visible():
                        page.click("#btn-toggle-all-stores")
                        page.wait_for_timeout(280)
                        assert_no_overflow(page, f"{name}:detail-stores")
                page.click("#btn-close-product-detail")
                page.wait_for_timeout(280)

                # LegalMethodologyModal
                page.locator("footer button").last.click()
                page.wait_for_selector("#btn-close-legal-modal", timeout=5000)
                page.wait_for_timeout(480)
                assert_no_overflow(page, f"{name}:legal-modal")
                lclose_box = page.locator("#btn-close-legal-modal").bounding_box()
                assert lclose_box and lclose_box["width"] >= 44 and lclose_box["height"] >= 44, (
                    f"Legal close button touch target < 44px at {name}: {lclose_box}"
                )
                if name == "small-320":
                    page.click("#btn-toggle-about-me")
                    page.wait_for_timeout(250)
                    assert_no_overflow(page, f"{name}:about-me")
                    page.click("#btn-toggle-about-app")
                    page.wait_for_timeout(250)
                    assert_no_overflow(page, f"{name}:about-app")
                    if page.locator("#btn-toggle-detailed-stats").is_visible():
                        page.click("#btn-toggle-detailed-stats")
                        page.wait_for_timeout(250)
                        assert_no_overflow(page, f"{name}:detailed-stats")
                page.click("#btn-close-legal-modal")
                page.wait_for_timeout(260)

                # Roadmap view (via Legal modal -> About app -> Roadmap on first pass only to save time)
                if name in ("small-320", "phone-390"):
                    page.locator("footer button").last.click()
                    page.wait_for_selector("#btn-toggle-about-app", timeout=5000)
                    page.click("#btn-toggle-about-app")
                    page.wait_for_selector("#btn-open-roadmap", timeout=5000)
                    page.click("#btn-open-roadmap")
                    page.wait_for_selector("#btn-roadmap-back", timeout=5000)
                    page.wait_for_timeout(240)
                    assert_no_overflow(page, f"{name}:roadmap")
                    page.click("#btn-roadmap-back")
                    page.wait_for_selector("#btn-toggle-advanced-filters", timeout=5000)

                print(f"[OK] Viewport matrix passed: {name} ({w}x{h})")

            # 2. Empty state + reset CTA
            page.set_viewport_size({"width": 360, "height": 740})
            page.fill("#input-offer-search", "zzzz_nenajde_nic_123")
            page.wait_for_timeout(300)
            page.wait_for_selector("text=Žádná nabídka neodpovídá zvoleným filtrům", timeout=5000)
            page.locator("button:has-text('Zrušit všechny filtry')").first.click()
            page.wait_for_selector("[data-offer-card='true']", timeout=5000)
            print("[OK] Empty state search & reset CTA verified")

            # 3. Watchlist invalid target price shake validation + scroll preservation
            first_card_bm = page.locator("[data-offer-card='true'] [data-watch-toggle='true']").first
            first_card_bm.click()
            page.wait_for_timeout(200)
            page.click("#tab-watchlist")
            page.wait_for_selector("input[id^='watch-limit-']", timeout=5000)
            assert_no_overflow(page, "360:watchlist")
            limit_input = page.locator("input[id^='watch-limit-']").first
            limit_input.fill("-5")
            page.locator("form button[type='submit']").first.click()
            page.wait_for_selector("[role='alert']", timeout=3000)
            alert_text = page.locator("[role='alert']").first.inner_text()
            assert "kladnou" in alert_text.lower() or "positive" in alert_text.lower(), (
                f"Unexpected validation alert: {alert_text}"
            )
            page.click("#tab-offers")
            page.wait_for_selector("#btn-toggle-advanced-filters", timeout=5000)
            page.wait_for_selector("#watchlist-price-drop-accordion", timeout=5000)
            for _ in range(2):
                page.click("#btn-toggle-loyalty-mode")
                page.wait_for_timeout(360)
                assert_no_overflow(page, "360:loyalty-banner-toggle")
            print("[OK] Watchlist invalid target validation & smooth alert accordion verified")

            # 4. Compact row view check (mobile controls visible below lg)
            page.click("#btn-view-rows-mob")
            page.wait_for_timeout(250)
            assert_no_overflow(page, "360:rows-view")
            page.click("#btn-view-cards-mob")
            page.wait_for_timeout(200)
            print("[OK] CompactOfferRow view verified with zero overflow")
            ctx.close()

            # 5. Dirty data + 404 image fallback + 150%/200% font scaling at 320px
            dirty_ctx = browser.new_context(viewport={"width": 320, "height": 568})
            dpage = dirty_ctx.new_page()
            dpage.on("pageerror", lambda err: errors.append(f"dirty pageerror: {err}"))
            dpage.route("**/*", make_dist_router(inject_dirty_offer=True))
            dpage.add_init_script(
                "localStorage.setItem('cenovy_kompas_openfoodfacts_v1', 'true');"
            )
            dpage.goto(BASE_URL, wait_until="networkidle")
            dpage.wait_for_selector("[data-offer-card='true']", timeout=10000)
            dpage.wait_for_timeout(420)
            body_text = dpage.inner_text("body")
            assert "1\u00A0499,90\u00A0Kč" in body_text or "1 499,90 Kč" in body_text, (
                "Formatted high price 1 499,90 Kč not found"
            )
            assert "Test & produkt s entitami" in body_text, (
                "Sanitized OCR text not found"
            )
            assert "NaN" not in body_text, "NaN leaked into rendered UI!"
            assert_no_overflow(dpage, "dirty-320:100%")

            dpage.evaluate("() => { document.documentElement.style.fontSize = '24px'; }")
            dpage.wait_for_timeout(180)
            assert_no_overflow(dpage, "dirty-320:150%")

            dpage.evaluate("() => { document.documentElement.style.fontSize = '32px'; }")
            dpage.wait_for_timeout(180)
            assert_no_overflow(dpage, "dirty-320:200%")
            print("[OK] Dirty data, 404 image fallback, and 150%/200% font scaling verified at 320px")
            dirty_ctx.close()

            # 6. Network failure retry recovery
            fail_state = {"done": False}
            err_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            epage = err_ctx.new_page()
            epage.route("**/*", make_dist_router(fail_meta_once=fail_state))
            epage.goto(BASE_URL, wait_until="networkidle")
            epage.wait_for_selector("#btn-retry-load", timeout=10000)
            epage.click("#btn-retry-load")
            epage.wait_for_selector("[data-offer-card='true']", timeout=10000)
            print("[OK] Network error #btn-retry-load recovery verified")
            err_ctx.close()

            # 7. prefers-reduced-motion: reduce check
            rm_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                reduced_motion="reduce",
            )
            rpage = rm_ctx.new_page()
            rpage.route("**/*", make_dist_router())
            rpage.goto(BASE_URL, wait_until="networkidle")
            rpage.wait_for_selector("#btn-toggle-advanced-filters", timeout=10000)
            trans_dur = rpage.locator("#btn-toggle-advanced-filters").evaluate(
                "(el) => getComputedStyle(el).transitionDuration"
            )
            assert trans_dur == "0s", f"Expected 0s transitionDuration with reduced motion, got {trans_dur}"
            print("[OK] prefers-reduced-motion: reduce verified (transitionDuration === 0s)")
            rm_ctx.close()

        finally:
            browser.close()

    assert not errors, "Uncaught page errors detected:\n" + "\n".join(errors)
    print("\nALL V2 UI REGRESSION CHECKS PASSED!")


if __name__ == "__main__":
    try:
        run_all()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        raise
