"""Datové modely Pydantic v2 pro čtení letáků, databázi, shrinkflaci a rating.

PROČ POUŽÍVÁME PYDANTIC MODELY MÍSTO OBYČEJNÝCH SLOVNÍKŮ (`dict`):
1. Vision AI dostane vygenerované JSON schéma přímo z `FlyerPageExtraction`, takže
   nemůže vrátit vymyšlené názvy polí.
2. Jakmile dorazí neplatný datový typ (např. text místo čísla ceny nebo záporný počet
   kusů), Pydantic ho okamžitě zastaví dřív, než by mohl poškodit SQLite databázi.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

CategorySlug = Literal[
    "dairy",
    "bakery",
    "beverages",
    "meat",
    "produce",
    "pantry",
    "drugstore",
    "frozen",
    "other",
]
PackageUnit = Literal["g", "ml", "ks"]
BaseUnit = Literal["kg", "l", "ks"]
PriceType = Literal["flyer_promo", "receipt_regular", "community_verified"]
SourceChannel = Literal[
    "web_discovery",
    "newsletter_bridge",
    "local_inbox",
    "synthetic",
]
MatchMethod = Literal["ean", "exact", "fuzzy", "manual"]
RatingGrade = Literal["A", "B", "C", "D", "INSUFFICIENT_DATA"]
HistoryMode = Literal["flyer_only", "combined"]
RefereeVerdictType = Literal["APPROVE", "QUARANTINE", "FIX_PARSE"]


class RawFlyerItem(BaseModel):
    """Jedna surová položka vytažená z obrázku stránky letáku pomocí Vision AI.

    Přeškrtnuté „původní ceny“ a procenta z letáků se zde záměrně vůbec neukládají.
    """

    model_config = ConfigDict(extra="ignore")

    raw_name: str = Field(min_length=1, description="Název produktu bez reklamních sloganů")
    brand: str | None = Field(default=None, description="Značka výrobce, pokud je uvedena")
    category_slug: CategorySlug = Field(default="other")
    package_text: str = Field(
        default="1 ks",
        description="Textový údaj o velikosti balení z letáku (např. '250 g', '6 x 1,5 l')",
    )
    regular_promo_price_czk: float | None = Field(
        default=None,
        description="Cena na pokladně bez nutnosti věrnostní aplikace/karty",
    )
    loyalty_price_czk: float | None = Field(
        default=None,
        description="Nižší cena s věrnostní aplikací/kartou (Lidl Plus, Můj Albert...)",
    )
    is_per_100g: bool = Field(
        default=False,
        description="True u pultového prodeje uzenin/sýrů/masa s cenou za 100 g",
    )
    min_quantity: int = Field(
        default=1,
        ge=1,
        description="Minimální počet kusů pro dosažení ceny (např. 2 u 'při koupi 2 ks')",
    )
    price_is_per_single_piece: bool = Field(
        default=False,
        description="True pokud je u multipacku uvedena cena za 1 kus, nikoliv celý balík",
    )
    deposit_excluded_note: bool = Field(
        default=False,
        description="True pokud je u nápoje poznámka o vratné záloze za lahev",
    )
    confidence: float = Field(
        default=1.0,
        ge=0.0,
        le=1.0,
        description="Jistota čtení Vision AI v rozsahu 0.0 až 1.0",
    )
    ean: str | None = Field(default=None, description="Volitelný čárový kód EAN-8 / EAN-13")


class FlyerPageExtraction(BaseModel):
    """Strukturovaný výstup Vision AI pro jednu stránku (nebo malou dávku stránek) letáku."""

    model_config = ConfigDict(extra="ignore")

    page_validity_from: str | None = Field(default=None, description="ISO datum YYYY-MM-DD")
    page_validity_to: str | None = Field(default=None, description="ISO datum YYYY-MM-DD")
    items: list[RawFlyerItem] = Field(default_factory=list)


class NormalizedPackage(BaseModel):
    """Výsledek parsování české gramáže a přepočtu na základní jednotku."""

    package_size: float = Field(gt=0, description="Celková velikost balení v g, ml nebo ks")
    package_unit: PackageUnit
    base_unit: BaseUnit
    base_quantity: float = Field(gt=0, description="Množství v základních jednotkách (kg, l, ks)")
    multipack_count: int = Field(default=1, ge=1)
    single_piece_size: float = Field(gt=0)
    is_per_100g: bool = False


class NormalizedOffer(BaseModel):
    """Znormalizovaná cenová nabídka připravená pro Quality Gate a zápis do SQLite."""

    product_id: str | None = None
    raw_name: str
    raw_name_normalized: str
    canonical_name: str
    brand: str | None = None
    category_slug: CategorySlug = "other"
    ean_primary: str | None = None
    price_czk: float = Field(gt=0)
    loyalty_price_czk: float | None = Field(default=None, gt=0)
    loyalty_only: bool = False
    unit_price_czk: float = Field(gt=0)
    loyalty_unit_price_czk: float | None = Field(default=None, gt=0)
    package_size: float = Field(gt=0)
    package_unit: PackageUnit
    base_unit: BaseUnit
    is_per_100g: bool = False
    min_quantity: int = Field(default=1, ge=1)
    price_type: PriceType = "flyer_promo"
    valid_from: str
    valid_to: str | None = None
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class ProductRecord(BaseModel):
    """Kanonický záznam produktu v tabulce `products`."""

    id: str
    canonical_name: str
    brand: str | None = None
    category_slug: CategorySlug
    ean_primary: str | None = None
    current_package_size: float
    current_package_unit: PackageUnit
    base_unit: BaseUnit
    created_at: str
    updated_at: str


class PriceEvent(BaseModel):
    """Jeden časový interval ceny v tabulce `price_events` (Delta ukládání)."""

    id: int | None = None
    product_id: str
    price_zone_id: str
    flyer_id: int | None = None
    price_czk: float = Field(gt=0)
    loyalty_price_czk: float | None = Field(default=None, gt=0)
    unit_price_czk: float = Field(gt=0)
    loyalty_unit_price_czk: float | None = Field(default=None, gt=0)
    package_size: float = Field(gt=0)
    package_unit: PackageUnit
    is_per_100g: bool = False
    min_quantity: int = Field(default=1, ge=1)
    loyalty_only: bool = False
    price_type: PriceType = "flyer_promo"
    valid_from: str
    valid_to: str | None = None
    last_verified_at: str


class ShrinkflationEvent(BaseModel):
    """Fakticky zaznamenaná změna velikosti balení při zachování či růstu jednotkové ceny."""

    product_id: str
    price_zone_id: str
    old_valid_from: str
    new_valid_from: str
    old_package_size: float
    new_package_size: float
    package_unit: PackageUnit
    base_unit: BaseUnit
    size_drop_pct: float
    old_unit_price_czk: float
    new_unit_price_czk: float
    unit_price_change_pct: float
    factual_summary_cz: str


class RatingComponents(BaseModel):
    """Rozpad 4 složek matematického hodnocení (0 až 100 bodů)."""

    median_score: float = Field(ge=0.0, le=100.0)
    rarity_score: float = Field(ge=0.0, le=100.0)
    percentile_score: float = Field(ge=0.0, le=100.0)
    market_score: float | None = Field(default=None, ge=0.0, le=100.0)
    median_180d_unit_price_czk: float = Field(gt=0)
    min_180d_unit_price_czk: float | None = Field(default=None, gt=0)
    max_180d_unit_price_czk: float | None = Field(default=None, gt=0)
    regular_receipt_median_unit_price_czk: float | None = Field(default=None, gt=0)
    promo_weeks_ratio_26w: float = Field(ge=0.0, le=1.0)
    min_365d_unit_price_czk: float = Field(gt=0)
    other_chains_median_unit_price_czk: float | None = Field(default=None, gt=0)
    sanity_cap_applied: bool = False


class RatingResult(BaseModel):
    """Výsledné objektivní hodnocení nabídky (ve standardním nebo věrnostním režimu)."""

    grade: RatingGrade
    score: float | None = Field(default=None, ge=0.0, le=100.0)
    label_cz: str
    is_yearly_low: bool = False
    history_mode: HistoryMode = "flyer_only"
    components: RatingComponents | None = None
    explanations: list[str] = Field(default_factory=list)
