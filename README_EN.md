# Cenový Kompas

> **Language / Jazyk:** [Čeština](./README.md) | **English**

**An open-source, non-commercial web & installable mobile app (PWA) for objective grocery price tracking across 6 major Czech supermarket chains (Albert, Lidl, Kaufland, Penny, Billa, Globus).**

**Live app (mobile & desktop PWA):** https://jhej106.github.io/cenovy-kompas/

> **Disclaimer:** Cenový Kompas is an independent, community-built, educational open-source project. It is not affiliated with, endorsed by, or sponsored by any grocery retailer. All displayed prices are strictly informational — the binding price is always the shelf label in the physical store. See [LEGAL_AND_DISCLAIMER.md](./LEGAL_AND_DISCLAIMER.md) for full details and Notice & Takedown instructions.

---

## Why Cenový Kompas?

Standard promotional flyers show only this week's headline price, without long-term context: how often the same price repeats, what the normalized unit price (`CZK/kg`, `CZK/l`, `CZK/pc`) looks like across nearby stores, or whether the package size quietly shrank over time.

**Cenový Kompas** focuses purely on verifiable numbers, historical charts, and zero visual clutter:

1. **Resilient Flyer-First + Vision AI Pipeline (Zero-Retention):**
   - Runs automatically **twice a day** via GitHub Actions (`ETag` / `If-Modified-Since` conditional checks, public retailer JSON/FlippingBook endpoints, plus an optional IMAP Newsletter Bridge).
   - When nothing changed, the workflow exits in seconds at **0 CZK**.
   - When a new flyer arrives, pages are rendered in a temporary directory (`tempfile.TemporaryDirectory`), extracted into clean structured facts (product name, weight/volume, price, validity) via low-cost multimodal Vision AI (`gemini-3.1-flash-lite` with a hard monthly budget guard under **80 CZK / ~3.3 EUR**), and the source PDF + page images are **permanently deleted immediately** (Zero-Retention — no third-party copyrighted flyers or product photos are ever stored).
2. **5-Stage Quality Gate:**
   No raw AI output is ever published directly. Every import passes 5 automated gates:
   - *Stage 1 (Circuit Breaker):* Volume guard against broken sources or sudden >50% drops.
   - *Stage 2 (Schema & Bounds):* Strict validation of dates, positive prices, loyalty prices, realistic category unit-price bounds, and per-item legal filtering.
   - *Stage 3 (Mathematical Anomaly Detector):* Compares each price against its 180-day SQLite history (normal items pass at 0 extra AI tokens).
   - *Stage 4 (Batch AI Referee):* Reviews only flagged outliers in a single compact batch (`APPROVE`, `QUARANTINE`, or `FIX_PARSE` — strictly forbidden from altering prices).
   - *Stage 5 (Staging, Legal Lint & Atomic Swap):* Builds static JSON files in `.staging/`, runs `legal_guard.py`, and atomically swaps live data (or rolls back untouched on failure).
3. **Clean Mobile-First PWA (`V2`):**
   - **Smart Grouping:** Combines identical products across your selected chains into a single card (toggleable to individual store cards).
   - **Loyalty Mode Toggle:** Switches prices and ratings globally between standard prices and loyalty-app prices (*Můj Albert, Lidl Plus, Kaufland Card, PENNY karta, BILLA Klub, Můj Globus*).
   - **Collapsible Advanced Filters & Subcategories (0 CZK):** Deterministic Czech subcategory classifier (*Frozen -> Ice Cream / Ready Meals*, *Dairy -> Cheese / Butter / Yogurts*, etc.) tucked into an expandable drawer so the interface stays uncluttered.
   - **Step-Line Charts & Transparent Rating (`A`–`D`):** Built with Apache ECharts, showing the 180-day median line, receipt regular prices, and package-size change markers.
4. **0 CZK Infrastructure & 100% Privacy (GDPR-Clean):**
   - Hosted statically on **GitHub Pages** (`0 CZK/month` for servers).
   - Zero user accounts, zero analytics trackers, zero cookies — selected branches, watchlist, and preferences stay strictly in your browser (`localStorage`) with 1-click JSON export/import and wipe.

---

## Supported Chains & Data Acquisition (2026)

| Chain | Neutral Badge | Price Zones | Loyalty Program | Verified Public Acquisition |
| :--- | :---: | :--- | :--- | :--- |
| **Albert** | `AL` | Hypermarket, Supermarket | Můj Albert | Official flyer hub (`albert.cz/aktualni-letaky`) + Newsletter Bridge |
| **Lidl** | `LI` | National | Lidl Plus | Public Schwarz `v4/overview` JSON API (filters out non-food catalogs) |
| **Kaufland** | `KA` | Prague, Central Bohemia, Moravia, West | Kaufland Card | Food-only `m-flyer-tile` PDFs + `SHA-256` cross-region deduplication + Alert-to-Web email trigger |
| **Penny** | `PE` | National | PENNY karta | Official REWE FlippingBook viewer (`files.rewe.co.at`) — works automatically without a newsletter |
| **Billa** | `BI` | Standard, Express/City | BILLA Klub | Official Kontent.ai SSR JSON (`billa.cz/letaky-billa/velky-letak-aktualni`) |
| **Globus** | `GL` | Hypermarket (16 CZ stores) | Můj Globus | Nuxt SSR payload (`__NUXT_DATA__` `MainFlyer`) + `gapi.globus.cz` PDF endpoint |

---

## Documentation

### English
- **Mathematical Rating & Shrinkflation Methodology:** [docs/en/METHODOLOGY_EN.md](./docs/en/METHODOLOGY_EN.md)
- **Developer Setup & Adaptation Guide (Forking / New Markets):** [docs/en/SETUP_EN.md](./docs/en/SETUP_EN.md)

### Czech (Primary)
- **Czech README:** [README.md](./README.md)
- **Complete Beginner Setup Guide:** [docs/SETUP_FOR_BEGINNERS.md](./docs/SETUP_FOR_BEGINNERS.md)
- **Project Handbook:** [docs/PROJECT_HANDBOOK_CZ.md](./docs/PROJECT_HANDBOOK_CZ.md)
- **Architecture Diagram:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- **Real-World Production Findings Journal:** [docs/REAL_WORLD_FINDINGS_CZ.md](./docs/REAL_WORLD_FINDINGS_CZ.md)
- **Project Status & History (Feature-Complete V2, Active Daily Maintenance):** [docs/ROADMAP.md](./docs/ROADMAP.md)
- **Legal & Compliance:** [LEGAL_AND_DISCLAIMER.md](./LEGAL_AND_DISCLAIMER.md) · [PRIVACY.md](./PRIVACY.md) · [ATTRIBUTION.md](./ATTRIBUTION.md)

---

## License & Author

Released under the [MIT License](./LICENSE).
Built and maintained in my spare time as a Czech IT high-school student (**[jhej106](https://jhej106.github.io/)**). The app is and will always remain free, open-source, and ad-free. If you find it useful and would like to help cover the modest Vision AI token budget (~55–65 CZK / ~2.5 EUR per month), voluntary support via [Liberapay](https://liberapay.com/jhej106) is deeply appreciated.
