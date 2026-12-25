# Developer Setup & Adaptation Guide (EN)

> **Language / Jazyk:** [Čeština](../SETUP_FOR_BEGINNERS.md) | **English**

This guide helps developers run **Cenový Kompas** locally in 5 minutes (at **0 CZK** using synthetic demo data), deploy a personal fork to GitHub Pages with twice-daily Vision AI updates, or adapt the modular adapter engine to another country or set of grocery chains.

---

## 1. Prerequisites

- **Python 3.12+**
- **Node.js 20 LTS or 22 LTS**
- **Git**

Verify your environment:

```bash
python3 --version
node --version
git --version
```

---

## 2. Quick Start in 5 Minutes (0 CZK Demo Mode)

Clone the repository and run the full pipeline on the built-in 210-day synthetic dataset covering all 5 Czech chains (no API key required):

```bash
git clone https://github.com/jhej106/cenovy-kompas.git
cd cenovy-kompas

# 1. Create virtual environment and install backend with dev tools
python3 -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .\.venv\Scripts\Activate.ps1
python -m pip install -e "./backend[dev]"

# 2. Run the full test suite (including Legal Lint & Quality Gate tests)
python -m ruff check backend
python -m pytest backend/tests -v

# 3. Generate demo SQLite history + static JSON API
python -m kompas run-pipeline --demo

# 4. Start the Vite React PWA locally
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173/`).

---

## 3. Enabling Live Vision AI Flyer Parsing (< 80 CZK / ~3.3 EUR per month)

End-users of your published GitHub Pages site **never need an API key** — they only read static JSON files. Only the automated GitHub Actions pipeline needs an API key to read newly released PDF flyers.

### 3.1 Configure API Provider & Hard Budget Guard
Copy the environment template to `backend/.env` (ignored by `.gitignore` — never commit secrets):

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

```env
AI_PROVIDER=gemini
AI_API_KEY=your_api_key_here
AI_MODEL_VISION=gemini-3.1-flash-lite
AI_MODEL_REFEREE=gemini-3.1-flash-lite
MAX_MONTHLY_ESTIMATED_CZK=80.0
MAX_PAGES_PER_RUN=180
```

- **Google Gemini (default):** Create a key at https://aistudio.google.com/apikey. Uses native Structured Outputs (`responseSchema`).
- **OpenAI-compatible APIs:** Set `AI_PROVIDER=openai_compatible` and `AI_BASE_URL=https://...` along with your vision/text model names.
- **Built-in cost brake:** Every call is logged to SQLite (`ai_budget_ledger`). Once the conservative monthly estimate hits `MAX_MONTHLY_ESTIMATED_CZK` (`80.0 CZK` by default), `BudgetGuard` halts further AI calls until next month.

### 3.2 Run Live Locally or via Manual PDF Inbox
- Run live discovery across all 5 chains:
  ```bash
  python -m kompas run-pipeline
  python -m kompas stats
  ```
- Process a manually downloaded PDF locally (auto-deleted after extraction under Zero-Retention):
  1. Drop a file named `<chain>_<zone>_YYYY-MM-DD.pdf` into `inbox_flyers/`.
  2. Run `python -m kompas ingest-inbox`.
- Record a regular (non-promotional) shelf price from your own grocery receipt:
  ```bash
  python -m kompas add-receipt --chain albert --zone albert_hypermarket --name "Madeta Jihočeské máslo" --package "250 g" --price 59.90
  ```

---

## 4. Deploying Your Own Fork to GitHub Pages (0 CZK Infrastructure)

1. **Fork** the repository on GitHub.
2. Enable **GitHub Pages** (`Settings -> Pages -> Source: GitHub Actions`).
3. Enable write permissions for workflows (`Settings -> Actions -> General -> Workflow permissions -> Read and write permissions`) so the twice-daily job can commit updated JSON prices.
4. Add repository secrets (`Settings -> Secrets and variables -> Actions`):
   - `AI_API_KEY` *(required for live Vision AI parsing)*
   - `NEWSLETTER_IMAP_HOST`, `NEWSLETTER_IMAP_USER`, `NEWSLETTER_IMAP_PASS` *(optional — enables the resilient IMAP Newsletter Bridge; supports both `INBOX` and `newsletters` folders)*
   - `ALERT_WEBHOOK_URL` *(optional — Discord/Telegram/Slack alerts for Circuit Breaker or budget stops)*
5. Trigger **Kontrola letáků 2× denně** manually once from the **Actions** tab, or wait for the automatic `04:30 UTC` / `14:30 UTC` schedule.

---

## 5. Adapting Cenový Kompas to Another Country or Chain

The acquisition engine is intentionally data-driven so adapting it requires minimal code changes:

1. **Retailer & Branch Registry:** Edit `backend/src/kompas/adapters/chains_registry.py` (or append branches in one line via `data/extra_branches.json`).
2. **Flyer Sources:** Edit `backend/src/kompas/adapters/chains_sources.yaml` — supports:
   - Direct PDF links & JSON-escaped SSR URLs (`extract_pdf_links`),
   - Public Schwarz Group `v4/overview` JSON API (`source_format: "schwarz_overview"`),
   - HTML tile attributes (`source_format: "kaufland_tiles"`),
   - HTML5 FlippingBook viewers (`flippingbook_url_regex`),
   - 1-hop subpage following (`subpage_url_regex`),
   - Resilient IMAP email attachments & alert-only web triggers (`newsletter_bridge.py`).
3. **Subcategories (Zero-Cost Method A):** Customize keyword rules in `backend/src/kompas/subcategories.py` and matching labels in `frontend/src/constants/subcategories.ts`.
4. **Compliance First:** Always run `python -m pytest backend/tests/test_legal_compliance.py` before pushing — all adapters must obey `RobotsGuard`, `PoliteRateLimiter`, and Zero-Retention (never commit PDFs, retailer logos, or third-party product photos).
