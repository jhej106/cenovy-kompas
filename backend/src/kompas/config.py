"""Centrální konfigurace aplikace Cenový Kompas.

PROČ MÁME VŠECHNY PRAHY A LIMITY NA JEDNOM MÍSTĚ:
Začátečník ani správce projektu nemusí při úpravě měsíčního rozpočtu (např. z 80 Kč
na 50 Kč) nebo při ladění citlivosti detektoru anomálií prohledávat desítky souborů.
Modul zároveň bezpečně načte lokální soubor `.env` (pokud existuje) i proměnné
z GitHub Secrets, aniž by vyžadoval další externí knihovnu.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "backend"
DATA_DIR = REPO_ROOT / "data"
INBOX_FLYERS_DIR = REPO_ROOT / "inbox_flyers"
FRONTEND_API_V1_DIR = REPO_ROOT / "frontend" / "public" / "api" / "v1"
FRONTEND_API_STAGING_DIR = REPO_ROOT / "frontend" / "public" / "api" / ".staging"
DEFAULT_SQLITE_PATH = DATA_DIR / "kompas.sqlite3"


def load_dotenv_file(dotenv_path: Path | None = None) -> None:
    """Načte klíče z lokálního `.env` souboru do `os.environ` (nepřepisuje již nastavené).

    PROČ NEPŘEPISUJEME EXISTUJÍCÍ PROMĚNNÉ (`os.environ.setdefault`):
    V GitHub Actions přicházejí tajné klíče z trezoru GitHub Secrets přímo jako
    systémové proměnné prostředí a mají vždy nejvyšší přednost.
    """
    candidates = (
        [dotenv_path]
        if dotenv_path is not None
        else [BACKEND_ROOT / ".env", REPO_ROOT / ".env"]
    )
    for path in candidates:
        if not path.is_file():
            continue
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            clean_key = key.strip()
            clean_val = value.strip().strip("'").strip('"')
            if clean_key:
                os.environ.setdefault(clean_key, clean_val)


# --- 1. VÁHY A PRAHY MATEMATICKÉHO RATINGU (viz METHODOLOGY.md) ---
WEIGHT_MEDIAN: float = 0.45
WEIGHT_RARITY: float = 0.25
WEIGHT_PERCENTILE: float = 0.20
WEIGHT_MARKET: float = 0.10

# Pokud je dnešní cena >= 180denní medián, celkové skóre nesmí překročit 35 bodů
SANITY_CAP_SCORE: float = 35.0

# Minimální historie pro udělení známky A–D (jinak INSUFFICIENT_DATA)
MIN_OCCURRENCES_FOR_RATING: int = 3
MIN_HISTORY_DAYS_FOR_RATING: int = 21

# --- 2. FINANČNÍ BRZDA A NASTAVENÍ VISION AI (< 100 Kč / měsíc) ---
DEFAULT_MAX_MONTHLY_ESTIMATED_CZK: float = 80.0
DEFAULT_MAX_PAGES_PER_RUN: int = 180
DEFAULT_MAX_REFEREE_ITEMS_PER_RUN: int = 60

# Optimalizace obrázků stránek letáku pro minimální spotřebu vstupních AI tokenů
IMAGE_MAX_SIDE_PX: int = 1150
IMAGE_JPEG_QUALITY: int = 80

# --- 3. PRAHY PĚTIFÁZOVÉHO QUALITY GATE ---
# Fáze 1 – Circuit Breaker (objemová pojistka)
QG_MIN_ITEMS_PER_FLYER: int = 5
QG_MAX_ACTIVE_DROP_RATIO: float = 0.50

# Fáze 2 – Tvrdá validace schématu a rozumných cen
QG_MIN_PRICE_CZK: float = 0.50
QG_MAX_PRICE_CZK: float = 25_000.0
QG_MAX_FLYER_VALIDITY_DAYS: int = 31
QG_MIN_VISION_CONFIDENCE: float = 0.65

# Rozumné hranice jednotkové ceny (min_czk, max_czk) za základní jednotku (kg / l / ks)
# Chrání proti záměně jednotek (např. mléko za 950 Kč/l nebo maso za 1,50 Kč/kg).
CATEGORY_UNIT_PRICE_BOUNDS: dict[str, tuple[float, float]] = {
    "dairy": (8.0, 1_500.0),
    "bakery": (2.0, 900.0),
    "beverages": (4.0, 2_500.0),
    "meat": (35.0, 2_800.0),
    "produce": (5.0, 1_500.0),
    "pantry": (5.0, 3_500.0),
    "drugstore": (0.8, 4_000.0),
    "frozen": (15.0, 2_200.0),
    "other": (0.5, 10_000.0),
}

# Fáze 3 – Detektor anomálií oproti 180denní historii produktu
QG_ANOMALY_MAX_DROP_RATIO: float = 0.70  # pokles ceny o více než 70 % pod medián
QG_ANOMALY_MAX_RISE_RATIO: float = 1.20  # nárůst ceny o více než 120 % nad medián
QG_ANOMALY_UNIT_JUMP_FACTOR: float = 2.8  # skok jednotkové ceny > 2.8x nahoru či dolů

# --- 4. NORMALIZACE PRODUKTŮ A DETEKCE SHRINKFLACE ---
FUZZY_MATCH_THRESHOLD: float = 0.88
SHRINKFLATION_LOOKBACK_DAYS: int = 365
SHRINKFLATION_MIN_SIZE_DROP_RATIO: float = 0.03  # zmenšení balení alespoň o 3 %
SHRINKFLATION_MIN_UNIT_PRICE_RETENTION: float = 0.99  # jednotková cena >= 99 % původní

# --- 5. ŠETRNÝ SÍŤOVÝ PŘÍSTUP (PoliteRateLimiter) ---
POLITE_MIN_DELAY_SECONDS: float = 3.0
POLITE_JITTER_SECONDS: float = 1.2
DEFAULT_USER_AGENT: str = (
    "CenovyKompasBot/1.0 (+https://github.com/jhej106/cenovy-kompas; "
    "non-commercial open-source)"
)


@dataclass(frozen=True, slots=True)
class RuntimeSettings:
    """Běhové nastavení načtené z proměnných prostředí nebo výchozích konstant."""

    sqlite_path: Path
    ai_provider: str
    ai_api_key: str
    ai_model_vision: str
    ai_model_referee: str
    ai_base_url: str
    max_monthly_estimated_czk: float
    max_pages_per_run: int
    max_referee_items_per_run: int
    newsletter_imap_host: str
    newsletter_imap_port: int
    newsletter_imap_user: str
    newsletter_imap_pass: str
    alert_webhook_url: str
    http_user_agent: str

    @property
    def has_ai_key(self) -> bool:
        """Vrací True, pokud uživatel nastavil API klíč (jinak běží Demo/Fallback mód)."""
        return bool(self.ai_api_key.strip())

    @property
    def has_newsletter_imap(self) -> bool:
        """Vrací True, pokud jsou nastaveny údaje pro e-mailový Newsletter Bridge."""
        return bool(
            self.newsletter_imap_host.strip()
            and self.newsletter_imap_user.strip()
            and self.newsletter_imap_pass.strip()
        )


def get_settings(
    *,
    sqlite_path: Path | None = None,
    dotenv_path: Path | None = None,
) -> RuntimeSettings:
    """Načte aktuální běhové nastavení včetně případného `.env` souboru."""
    load_dotenv_file(dotenv_path)
    db_file = (
        sqlite_path
        if sqlite_path is not None
        else Path(os.environ.get("KOMPAS_SQLITE_PATH", str(DEFAULT_SQLITE_PATH)))
    )
    return RuntimeSettings(
        sqlite_path=db_file,
        ai_provider=os.environ.get("AI_PROVIDER", "gemini").strip().lower(),
        ai_api_key=os.environ.get("AI_API_KEY", "").strip(),
        ai_model_vision=os.environ.get(
            "AI_MODEL_VISION", "gemini-3.1-flash-lite"
        ).strip(),
        ai_model_referee=os.environ.get(
            "AI_MODEL_REFEREE", "gemini-3.1-flash-lite"
        ).strip(),
        ai_base_url=os.environ.get("AI_BASE_URL", "").strip(),
        max_monthly_estimated_czk=float(
            os.environ.get(
                "MAX_MONTHLY_ESTIMATED_CZK", str(DEFAULT_MAX_MONTHLY_ESTIMATED_CZK)
            )
        ),
        max_pages_per_run=int(
            os.environ.get("MAX_PAGES_PER_RUN", str(DEFAULT_MAX_PAGES_PER_RUN))
        ),
        max_referee_items_per_run=int(
            os.environ.get(
                "MAX_REFEREE_ITEMS_PER_RUN", str(DEFAULT_MAX_REFEREE_ITEMS_PER_RUN)
            )
        ),
        newsletter_imap_host=os.environ.get("NEWSLETTER_IMAP_HOST", "").strip(),
        newsletter_imap_port=int(os.environ.get("NEWSLETTER_IMAP_PORT", "993")),
        newsletter_imap_user=os.environ.get("NEWSLETTER_IMAP_USER", "").strip(),
        newsletter_imap_pass=os.environ.get("NEWSLETTER_IMAP_PASS", "").strip(),
        alert_webhook_url=os.environ.get("ALERT_WEBHOOK_URL", "").strip(),
        http_user_agent=os.environ.get("HTTP_USER_AGENT", DEFAULT_USER_AGENT).strip(),
    )
