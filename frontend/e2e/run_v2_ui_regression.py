#!/usr/bin/env python3
"""Regresní UI/layout/motion testy pro Cenový Kompas V2 (headless Chrome, bez TCP serveru)."""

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
    ("phone-412", 412, 915),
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
        content_type = (
            MIME_MAP.get(ext)
            or mimetypes.guess_type(str(file_path))[0]
            or "application/octet-stream"
        )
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


def assert_popover_aligned(page, trigger_sel: str, menu_sel: str, label: str, dialog_sel: str | None = None) -> None:
    tbox = page.locator(trigger_sel).bounding_box()
    mbox = page.locator(menu_sel).bounding_box()
    assert tbox and mbox, f"Missing trigger/menu bbox for {label}: {tbox}, {mbox}"
    left_diff = abs(mbox["x"] - tbox["x"])
    right_diff = abs((mbox["x"] + mbox["width"]) - (tbox["x"] + tbox["width"]))
    assert min(left_diff, right_diff) <= 3, (
        f"Popover misaligned horizontally at {label}: trigger={tbox}, menu={mbox}, left_diff={left_diff}, right_diff={right_diff}"
    )
    gap_below = mbox["y"] - (tbox["y"] + tbox["height"])
    gap_above = tbox["y"] - (mbox["y"] + mbox["height"])
    assert (2 <= gap_below <= 12) or (2 <= gap_above <= 12), (
        f"Popover vertical gap wrong at {label}: gap_below={gap_below}, gap_above={gap_above}"
    )
    vw = page.viewport_size["width"]
    assert mbox["x"] >= 0 and mbox["x"] + mbox["width"] <= vw + 1, (
        f"Popover clipped by viewport at {label}: {mbox}, vw={vw}"
    )
    if dialog_sel:
        dbox = page.locator(dialog_sel).bounding_box()
        assert dbox, f"Missing dialog bbox for {label}"
        assert mbox["x"] >= dbox["x"] - 1 and mbox["x"] + mbox["width"] <= dbox["x"] + dbox["width"] + 1, (
            f"Popover escaped modal bounds at {label}: menu={mbox}, dialog={dbox}"
        )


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
            # 1. Lazy ECharts split + viewport matrix across 320px..1280px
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
            print("[OK] Lazy ECharts split verified")

            for name, w, h in VIEWPORTS:
                page.set_viewport_size({"width": w, "height": h})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(120)
                assert_no_overflow(page, f"{name}:feed")
                assert page.locator("select").count() == 0, f"Native <select> found on {name}:feed"

                if name in ("small-320", "compact-360", "desktop-1280"):
                    h1_check = page.locator("header h1").first.evaluate(
                        "(el) => ({ text: el.textContent?.trim(), sw: el.scrollWidth, cw: el.clientWidth })"
                    )
                    assert h1_check["text"] == "Cenový Kompas", f"Unexpected title at {name}: {h1_check}"
                    assert h1_check["sw"] <= h1_check["cw"] + 1, f"Header title truncated at {name}: {h1_check}"

                if name in ("compact-360", "phone-412"):
                    # Content-first check: first product card visible high on screen
                    first_card_box = page.locator("[data-offer-card='true']").first.bounding_box()
                    assert first_card_box and 0 < first_card_box["y"] < 460, (
                        f"First card position unexpected on {name}: {first_card_box}"
                    )
                    # Search label not truncated
                    lbl_check = page.locator("label[for='input-offer-search']").evaluate(
                        "(el) => ({ sw: el.scrollWidth, cw: el.clientWidth })"
                    )
                    assert lbl_check["sw"] <= lbl_check["cw"] + 1, (
                        f"Search label truncated at {name}: {lbl_check}"
                    )
                    # Stores strip full width with NO results counter beside it
                    strip_box = page.locator("[data-strip='chains']").bounding_box()
                    assert strip_box and strip_box["width"] >= w - 36, (
                        f"Stores strip not full width at {name}: {strip_box}"
                    )
                    strip_text = page.locator("[data-strip='chains']").inner_text()
                    assert "nabídek" not in strip_text and "produktů" not in strip_text, (
                        f"Results count leaked into stores strip at {name}: {strip_text}"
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
                                f"Header button {btn_sel} < 44px at {name}: {hbox}"
                            )
                    print(f"[OK] Mobile content-first layout verified at {name} (first card y={first_card_box['y']:.0f}px)")

                if name in ("desktop-1024", "desktop-1280"):
                    sbox = page.locator("#input-offer-search").bounding_box()
                    assert sbox and sbox["width"] >= 240, f"Desktop search too narrow at {name}: {sbox}"
                    print(f"[OK] Desktop search input width {sbox['width']:.0f}px >= 240px at {name}")

                # CustomSelect alignment & zero "Řadit:" prefix
                if name in ("compact-360", "desktop-1280"):
                    sort_sel = "#select-sort-mode-desktop" if w >= 1024 else "#select-sort-mode"
                    page.locator(sort_sel).click()
                    page.wait_for_selector("[role='listbox']", timeout=4000)
                    page.wait_for_timeout(360)
                    assert_no_overflow(page, f"{name}:custom-select-open")
                    if w >= 768:
                        assert_popover_aligned(page, sort_sel, "[role='listbox']", f"{name}:sort-popover")
                    opt_texts = page.locator("[role='option']").all_inner_texts()
                    assert opt_texts and all("Řadit:" not in txt for txt in opt_texts), (
                        f"Redundant 'Řadit:' prefix in CustomSelect at {name}: {opt_texts}"
                    )
                    page.locator("[role='option']").nth(1).click()
                    page.wait_for_timeout(240)
                    page.locator(sort_sel).click()
                    page.wait_for_selector("[role='option']", timeout=4000)
                    page.locator("[role='option']").first.click()
                    page.wait_for_timeout(220)
                    print(f"[OK] CustomSelect alignment & options verified at {name}")

                # Card Flip + dual-wave SVG Liquid Fill on back face
                if name in ("compact-360", "desktop-1280"):
                    page.locator("[data-flip-toggle='true']").first.click()
                    page.wait_for_timeout(360)
                    assert page.locator(".v2-flip-inner[data-flipped='true']").count() >= 1
                    assert page.locator(".v2-liquid-wave-front").count() >= 1
                    assert page.locator(".v2-liquid-wave-back").count() >= 1
                    assert_no_overflow(page, f"{name}:card-flipped")
                    page.locator("[data-flip-back='true']").first.click()
                    page.wait_for_timeout(360)
                    print(f"[OK] Card Flip & SVG Liquid Fill verified at {name}")

                # Advanced filters (+ mobile Věrnostní/Seskupit inside panel)
                page.click("#btn-toggle-advanced-filters")
                page.wait_for_timeout(360)
                assert_no_overflow(page, f"{name}:advanced-filters")
                if name == "compact-360":
                    assert page.locator("#btn-toggle-loyalty-mode-mob").is_visible()
                    assert "Seskupit" in page.locator("#btn-toggle-grouping-mob").inner_text()
                page.click("#btn-toggle-advanced-filters")
                page.wait_for_timeout(260)

                # BranchSelectorModal
                page.click("#btn-open-branch-selector")
                page.wait_for_selector("#btn-close-branch-modal", timeout=5000)
                page.wait_for_timeout(480)
                assert_no_overflow(page, f"{name}:branch-modal")
                close_box = page.locator("#btn-close-branch-modal").bounding_box()
                assert close_box and close_box["width"] >= 44 and close_box["height"] >= 44
                assert close_box["x"] + close_box["width"] <= w + 1
                page.click("#btn-close-branch-modal")
                page.wait_for_timeout(280)

                # ProductDetailModal (Watch accordion collapsed BELOW chart + aligned #select-chart-zone)
                page.locator("[data-offer-card='true']").first.click()
                page.wait_for_selector("#btn-close-product-detail", timeout=8000)
                page.wait_for_timeout(520)
                assert_no_overflow(page, f"{name}:detail-modal")
                assert page.locator("select").count() == 0, f"Native <select> inside detail at {name}"
                dclose_box = page.locator("#btn-close-product-detail").bounding_box()
                assert dclose_box and dclose_box["width"] >= 44 and dclose_box["height"] >= 44
                assert dclose_box["x"] + dclose_box["width"] <= w + 1

                if name in ("compact-360", "desktop-1280"):
                    watch_btn = page.locator("#btn-toggle-watch-panel")
                    assert watch_btn.get_attribute("aria-expanded") == "false", (
                        "Watch panel should start collapsed!"
                    )
                    chart_box = page.locator("#detail-price-chart-section").bounding_box()
                    watch_box = watch_btn.bounding_box()
                    assert chart_box and watch_box and watch_box["y"] > chart_box["y"], (
                        f"Watch accordion not below chart at {name}: chart={chart_box}, watch={watch_box}"
                    )
                    watch_btn.click()
                    page.wait_for_timeout(360)
                    assert watch_btn.get_attribute("aria-expanded") == "true"
                    assert page.locator("#input-target-price").is_visible()
                    assert page.locator("#btn-detail-watch .v2-liquid-wave-front").count() == 1
                    assert page.locator("#btn-detail-save-limit .v2-liquid-wave-front").count() == 1
                    assert_no_overflow(page, f"{name}:detail-watch-open")
                    # Close watch accordion again
                    watch_btn.click()
                    page.wait_for_timeout(300)

                    # Chart zone CustomSelect alignment inside modal on desktop
                    if w >= 1024 and page.locator("#select-chart-zone").is_visible():
                        page.locator("#select-chart-zone").click()
                        page.wait_for_selector("[role='listbox']", timeout=4000)
                        page.wait_for_timeout(360)
                        assert_popover_aligned(
                            page,
                            "#select-chart-zone",
                            "[role='listbox']",
                            f"{name}:chart-zone-popover",
                            dialog_sel="[role='dialog']",
                        )
                        page.keyboard.press("Escape")
                        page.wait_for_timeout(260)
                        assert page.locator("#btn-close-product-detail").is_visible(), (
                            "Esc on chart zone popover unexpectedly closed ProductDetailModal!"
                        )
                        print(f"[OK] Watch accordion below chart, LiquidFill & chart-zone popover verified at {name}")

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
                assert lclose_box and lclose_box["width"] >= 44 and lclose_box["height"] >= 44
                if name == "small-320":
                    page.click("#btn-toggle-about-me")
                    page.wait_for_timeout(250)
                    assert_no_overflow(page, f"{name}:about-me")
                    page.click("#btn-toggle-about-app")
                    page.wait_for_timeout(250)
                    assert_no_overflow(page, f"{name}:about-app")
                page.click("#btn-close-legal-modal")
                page.wait_for_timeout(260)

                print(f"[OK] Viewport matrix passed: {name} ({w}x{h})")

            # 2. Desktop cursor flicker, 9x9 tilted hit-test grid (81/81 inside <article>) & real off-center click + ECharts canvas
            page.set_viewport_size({"width": 1280, "height": 800})
            page.evaluate("() => window.scrollTo(0, 0)")
            page.wait_for_timeout(560)
            host = page.locator(".v2-card-tilt-host").first
            hbox = host.bounding_box()
            assert hbox, "Missing card tilt host bbox"
            # Check spotlight pseudo pointer-events: none + user-select: none
            card_styles = page.locator("[data-offer-card='true']").first.evaluate(
                """(el) => ({
                    userSelect: getComputedStyle(el).userSelect,
                    spotPE: getComputedStyle(el, '::after').pointerEvents
                })"""
            )
            assert card_styles["userSelect"] == "none", f"Expected user-select:none, got {card_styles}"
            assert card_styles["spotPE"] == "none", f"Spotlight ::after blocks pointer: {card_styles}"

            # Full 9x9 grid hit-test (81 points across tilted 3D card): 0 points may land on .v2-flip-inner
            dead_points = []
            for row_i in range(9):
                for col_i in range(9):
                    fx = 0.08 + (0.84 * col_i / 8.0)
                    fy = 0.08 + (0.84 * row_i / 8.0)
                    px = hbox["x"] + hbox["width"] * fx
                    py = hbox["y"] + hbox["height"] * fy
                    page.mouse.move(px, py)
                    page.wait_for_timeout(14)
                    hit = page.evaluate(
                        """([x, y]) => {
                            const el = document.elementFromPoint(x, y);
                            if (!el) return { ok: false, cls: 'null', cur: '' };
                            return {
                                ok: Boolean(el.closest("article[data-offer-card='true']")),
                                cls: el.className || el.tagName,
                                cur: getComputedStyle(el).cursor
                            };
                        }""",
                        [px, py],
                    )
                    if not hit["ok"] or hit["cur"] != "pointer":
                        dead_points.append((round(fx, 2), round(fy, 2), hit))
                    assert host.get_attribute("data-tilting") == "true", (
                        f"Tilt dropped while inside card at ({fx:.2f},{fy:.2f})"
                    )
            assert not dead_points, f"Dead/flicker points found on tilted card: {dead_points[:6]}"
            page.mouse.move(0, 0)
            page.wait_for_timeout(80)
            assert host.get_attribute("data-tilting") == "false"

            # Real mouse click at off-center quadrant (0.30, 0.40) while tilted -> MUST open detail + render ECharts canvas
            click_x = hbox["x"] + hbox["width"] * 0.30
            click_y = hbox["y"] + hbox["height"] * 0.40
            page.mouse.move(click_x, click_y)
            page.wait_for_timeout(40)
            page.mouse.click(click_x, click_y)
            page.wait_for_selector("#btn-close-product-detail", timeout=6000)
            page.wait_for_selector("#detail-price-chart-section canvas", timeout=6000)
            page.wait_for_timeout(320)
            canvas_dim = page.locator("#detail-price-chart-section canvas").first.evaluate(
                "(c) => ({ w: c.width, h: c.height })"
            )
            assert canvas_dim["w"] > 0 and canvas_dim["h"] > 0, (
                f"ECharts canvas did not render dimensions: {canvas_dim}"
            )
            page.click("#btn-close-product-detail")
            page.wait_for_timeout(280)

            # Secondary buttons on card (flip) must NOT open ProductDetailModal
            page.locator("[data-offer-card='true'] [data-flip-toggle='true']").first.click()
            page.wait_for_timeout(220)
            assert not page.locator("#btn-close-product-detail").is_visible(), (
                "Flip button leaked click and opened ProductDetailModal!"
            )
            page.locator("[data-flip-back='true']").first.click()
            page.wait_for_timeout(260)

            # Also verify SingleOfferCard (when Seskupit is toggled off) opens detail + ECharts canvas on off-center click
            page.click("#btn-toggle-grouping")
            page.wait_for_timeout(520)
            s_host = page.locator(".v2-card-tilt-host").first
            s_box = s_host.bounding_box()
            assert s_box, "Missing SingleOfferCard tilt host bbox"
            sx = s_box["x"] + s_box["width"] * 0.30
            sy = s_box["y"] + s_box["height"] * 0.40
            page.mouse.move(sx, sy)
            page.wait_for_timeout(40)
            page.mouse.click(sx, sy)
            page.wait_for_selector("#btn-close-product-detail", timeout=6000)
            page.wait_for_selector("#detail-price-chart-section canvas", timeout=6000)
            page.click("#btn-close-product-detail")
            page.wait_for_timeout(280)
            page.click("#btn-toggle-grouping")
            page.wait_for_timeout(420)

            print("[OK] Desktop 81/81 tilted card hit-test, off-center click -> ECharts canvas & SingleOfferCard verified")

            # 3. Tuned Mexican Wave on chains and categories (720ms sine wave, 75ms neighbor step, zero clipping)
            chain_items = page.locator("[data-strip='chains'] [data-wave-item='true']")
            assert chain_items.count() >= 3
            chain_strip_box = page.locator("[data-strip='chains']").bounding_box()
            chain_items.nth(1).locator("button").click()
            page.wait_for_timeout(120)
            delays = chain_items.evaluate_all(
                """(els) => els.map((e) => ({
                    cls: e.className,
                    d: e.style.getPropertyValue('--wave-delay'),
                    dur: getComputedStyle(e).animationDuration
                }))"""
            )
            assert "v2-mexican-wave-a" in delays[0]["cls"], f"Chain wave A missing: {delays[:4]}"
            assert delays[0]["dur"] == "0.72s", f"Expected 0.72s wave duration, got {delays[0]}"
            assert delays[0]["d"] == "75ms" and delays[1]["d"] == "0ms" and delays[2]["d"] == "75ms", (
                f"Unexpected chain wave delays: {delays[:4]}"
            )
            pill_box = chain_items.nth(1).bounding_box()
            assert pill_box and chain_strip_box and pill_box["y"] >= chain_strip_box["y"] - 2, (
                f"Chain wave pill clipped at top: pill={pill_box}, strip={chain_strip_box}"
            )
            assert_no_overflow(page, "desktop-1280:chain-wave")
            chain_items.nth(1).locator("button").click()
            page.wait_for_timeout(80)
            cls2 = chain_items.nth(0).get_attribute("class") or ""
            assert "v2-mexican-wave-b" in cls2, f"Chain wave did not restart to B: {cls2}"

            cat_items = page.locator("[data-strip='categories'] [data-wave-item='true']")
            assert cat_items.count() >= 3
            cat_items.nth(2).locator("button").click()
            page.wait_for_timeout(120)
            cdelays = cat_items.evaluate_all(
                """(els) => els.map((e) => ({
                    cls: e.className,
                    d: e.style.getPropertyValue('--wave-delay'),
                    dur: getComputedStyle(e).animationDuration
                }))"""
            )
            assert "v2-mexican-wave-a" in cdelays[0]["cls"]
            assert cdelays[0]["dur"] == "0.72s", f"Expected 0.72s category wave duration, got {cdelays[0]}"
            assert cdelays[0]["d"] == "150ms" and cdelays[1]["d"] == "75ms" and cdelays[2]["d"] == "0ms", (
                f"Unexpected category wave delays: {cdelays[:4]}"
            )
            cat_items.nth(0).locator("button").click()
            chain_items.nth(0).locator("button").click()
            page.wait_for_timeout(120)
            assert_no_overflow(page, "desktop-1280:category-wave")
            print("[OK] Tuned Mexican Wave (720ms / 75ms step) verified on chains and categories with restart & zero clipping")

            # 4. Dark Mode high-contrast view-mode toggle + Mobile no-banner jump + Opaque Watchlist (0px red swipe bleed)
            page.set_viewport_size({"width": 360, "height": 740})
            page.click("#btn-toggle-dark-mode")
            page.wait_for_timeout(150)
            active_pill_bg = page.locator("#btn-view-cards-mob").evaluate(
                "(el) => getComputedStyle(el.parentElement.querySelector('span[aria-hidden=\"true\"]')).backgroundColor"
            )
            assert active_pill_bg in ("rgb(16, 185, 129)", "rgb(5, 150, 105)"), (
                f"Low-contrast Dark Mode view toggle pill background: {active_pill_bg}"
            )
            print(f"[OK] Dark Mode view-mode toggle contrast verified ({active_pill_bg})")

            # Bookmark first card so watchlistHits >= 1 (watch toggle must NOT open detail modal)
            page.locator("[data-offer-card='true'] [data-watch-toggle='true']").first.click()
            page.wait_for_timeout(220)
            assert not page.locator("#btn-close-product-detail").is_visible(), (
                "Bookmark toggle on card unexpectedly opened ProductDetailModal!"
            )
            assert page.locator("#watchlist-price-drop-banner").count() == 0, (
                "Old green alert banner still rendered on main feed!"
            )
            assert page.locator("#tab-watchlist .v2-badge-pop-glow").count() == 1, (
                "Watchlist tab badge missing v2-badge-pop-glow!"
            )
            # Confirm zero page jump when toggling Loyalty on desktop (no alert banner mount/unmount)
            page.set_viewport_size({"width": 1280, "height": 800})
            page.evaluate("() => window.scrollTo(0, 0)")
            page.wait_for_timeout(150)
            sec_sel = "main section[aria-label]"
            sec_y_before = page.locator(sec_sel).nth(1).bounding_box()["y"]
            y_before = page.locator("[data-offer-card='true']").first.bounding_box()["y"]
            page.click("#btn-toggle-loyalty-mode")
            page.wait_for_timeout(80)
            sec_y_mid = page.locator(sec_sel).nth(1).bounding_box()["y"]
            assert abs(sec_y_mid - sec_y_before) <= 1.0, (
                f"Feed section jumped when toggling Loyalty: before={sec_y_before}, mid={sec_y_mid}"
            )
            page.wait_for_timeout(440)
            y_after = page.locator("[data-offer-card='true']").first.bounding_box()["y"]
            assert abs(y_after - y_before) <= 1.5, (
                f"First card shifted after Loyalty stagger settled: y_before={y_before}, y_after={y_after}"
            )
            page.click("#btn-toggle-loyalty-mode")
            page.wait_for_timeout(150)

            # Verify Watchlist opaque card bg, 0px hidden SwipeToActionRow, zero control collision in Dark & Light on Desktop & Mobile
            page.click("#tab-watchlist")
            page.wait_for_selector("#watchlist-hits-panel", timeout=5000)

            for wl_mode in ("dark", "light"):
                if wl_mode == "light":
                    page.click("#btn-toggle-dark-mode")
                    page.wait_for_timeout(160)
                for wl_label, wl_w, wl_h in (("desktop-1280", 1280, 800), ("compact-360", 360, 740)):
                    page.set_viewport_size({"width": wl_w, "height": wl_h})
                    page.wait_for_timeout(160)
                    assert_no_overflow(page, f"watchlist:{wl_mode}:{wl_label}")
                    wl_check = page.evaluate(
                        """() => {
                            const swipe = document.querySelector("[data-swipe-action='true']");
                            const article = swipe ? swipe.parentElement.querySelector("article") : null;
                            const hits = document.querySelector("#watchlist-hits-panel");
                            const trashBtns = Array.from(document.querySelectorAll("[data-watchlist-trash='true']"))
                                .filter((b) => b.offsetParent !== null);
                            if (!swipe || !article || trashBtns.length !== 1) {
                                return { err: `missing elements: swipe=${Boolean(swipe)} article=${Boolean(article)} trash=${trashBtns.length}` };
                            }
                            const swipeCS = getComputedStyle(swipe);
                            const swipeRect = swipe.getBoundingClientRect();
                            const artBg = getComputedStyle(article).backgroundColor;
                            const hitsBg = hits ? getComputedStyle(hits).backgroundColor : "rgb(0, 0, 0)";
                            const trashRect = trashBtns[0].getBoundingClientRect();
                            const sliderWrap = article.querySelector("input[type='range']")?.closest(".space-y-1");
                            const sliderRect = sliderWrap ? sliderWrap.getBoundingClientRect() : null;
                            const overlap = sliderRect
                                ? !(trashRect.right <= sliderRect.left + 1 ||
                                    trashRect.left >= sliderRect.right - 1 ||
                                    trashRect.bottom <= sliderRect.top + 1 ||
                                    trashRect.top >= sliderRect.bottom - 1)
                                : false;
                            return {
                                err: null,
                                swipeWidth: swipeRect.width,
                                swipeVis: swipeCS.visibility,
                                swipeOp: swipeCS.opacity,
                                artBg,
                                hitsBg,
                                overlap
                            };
                        }"""
                    )
                    assert not wl_check["err"], f"Watchlist DOM error ({wl_mode}/{wl_label}): {wl_check}"
                    assert wl_check["swipeWidth"] == 0 and wl_check["swipeVis"] == "hidden" and wl_check["swipeOp"] == "0", (
                        f"Red Swipe-to-Action panel visible at rest ({wl_mode}/{wl_label}): {wl_check}"
                    )
                    assert not wl_check["artBg"].startswith("rgba("), (
                        f"Watchlist card background is translucent ({wl_mode}/{wl_label}): {wl_check['artBg']}"
                    )
                    assert not wl_check["hitsBg"].startswith("rgba("), (
                        f"Watchlist hits panel background is translucent ({wl_mode}/{wl_label}): {wl_check['hitsBg']}"
                    )
                    assert not wl_check["overlap"], (
                        f"Trash button overlaps slider controls ({wl_mode}/{wl_label}): {wl_check}"
                    )

            # Clicking product icon in Watchlist opens ProductDetailModal + renders ECharts canvas
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(160)
            wl_article = page.locator("[data-swipe-action='true']").first.locator("..").locator("article")
            wl_article.locator("button").first.click()
            page.wait_for_selector("#btn-close-product-detail", timeout=6000)
            page.wait_for_selector("#detail-price-chart-section canvas", timeout=6000)
            page.click("#btn-close-product-detail")
            page.wait_for_timeout(280)

            # Invalid target price shake/alert check
            limit_input = page.locator("input[id^='watch-limit-']").first
            limit_input.fill("-5")
            page.locator("form button[type='submit']").first.click()
            page.wait_for_selector("[role='alert']", timeout=3000)
            alert_text = page.locator("[role='alert']").first.inner_text()
            assert "kladnou" in alert_text.lower() or "positive" in alert_text.lower()
            page.click("#tab-offers")
            page.wait_for_selector("#btn-toggle-advanced-filters", timeout=5000)
            print("[OK] Watchlist opaque bg, 0px hidden swipe action, zero overlap (Light & Dark, Desktop & Mobile) & detail open verified")

            # 5. Empty state + CompactOfferRow click opens detail & chart + Load More SVG Liquid Fill
            page.set_viewport_size({"width": 360, "height": 740})
            if page.locator("#btn-load-more .v2-liquid-wave-front").count() >= 1:
                print("[OK] #btn-load-more dual-wave SVG Liquid Fill verified")
            page.fill("#input-offer-search", "zzzz_nenajde_nic_123")
            page.wait_for_timeout(300)
            page.wait_for_selector("text=Žádná nabídka neodpovídá zvoleným filtrům", timeout=5000)
            page.locator("button:has-text('Zrušit všechny filtry')").first.click()
            page.wait_for_selector("[data-offer-card='true']", timeout=5000)
            page.click("#btn-view-rows-mob")
            page.wait_for_timeout(280)
            assert_no_overflow(page, "360:rows-view")
            # Clicking CompactOfferRow opens ProductDetailModal + ECharts canvas
            page.locator("[data-offer-row='true']").first.click()
            page.wait_for_selector("#btn-close-product-detail", timeout=6000)
            page.wait_for_selector("#detail-price-chart-section canvas", timeout=6000)
            page.click("#btn-close-product-detail")
            page.wait_for_timeout(260)
            page.click("#btn-view-cards-mob")
            page.wait_for_timeout(200)
            print("[OK] Empty state reset & CompactOfferRow click -> ECharts canvas verified")
            ctx.close()

            # 6. Dirty data + 404 image fallback + 150%/200% font scaling at 320px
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
            assert "1\u00A0499,90\u00A0Kč" in body_text or "1 499,90 Kč" in body_text
            assert "Test & produkt s entitami" in body_text
            assert "NaN" not in body_text
            assert_no_overflow(dpage, "dirty-320:100%")
            dpage.evaluate("() => { document.documentElement.style.fontSize = '24px'; }")
            dpage.wait_for_timeout(180)
            assert_no_overflow(dpage, "dirty-320:150%")
            dpage.evaluate("() => { document.documentElement.style.fontSize = '32px'; }")
            dpage.wait_for_timeout(180)
            assert_no_overflow(dpage, "dirty-320:200%")
            print("[OK] Dirty data, 404 fallback & 150%/200% font scaling verified")
            dirty_ctx.close()

            # 7. Network failure retry recovery
            fail_state = {"done": False}
            err_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            epage = err_ctx.new_page()
            epage.route("**/*", make_dist_router(fail_meta_once=fail_state))
            epage.goto(BASE_URL, wait_until="networkidle")
            epage.wait_for_selector("#btn-retry-load", timeout=10000)
            epage.click("#btn-retry-load")
            epage.wait_for_selector("[data-offer-card='true']", timeout=10000)
            print("[OK] Network error recovery verified")
            err_ctx.close()

            # 8. prefers-reduced-motion: reduce check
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
            print("[OK] prefers-reduced-motion: reduce verified")
            rm_ctx.close()

        finally:
            browser.close()

    assert not errors, "Uncaught page errors detected:\n" + "\n".join(errors)
    print("\nALL V2 UI REGRESSION & PRO-MOTION CHECKS PASSED!")


if __name__ == "__main__":
    try:
        run_all()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        raise
