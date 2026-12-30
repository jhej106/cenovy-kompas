export type ChainId = 'albert' | 'lidl' | 'kaufland' | 'penny' | 'billa' | 'globus';

export type CategorySlug =
  | 'dairy'
  | 'bakery'
  | 'beverages'
  | 'meat'
  | 'produce'
  | 'pantry'
  | 'drugstore'
  | 'frozen'
  | 'other';

export type RatingGrade = 'A' | 'B' | 'C' | 'D' | 'INSUFFICIENT_DATA';
export type PackageUnit = 'g' | 'ml' | 'ks';
export type BaseUnit = 'kg' | 'l' | 'ks';
export type HistoryMode = 'flyer_only' | 'combined';

export type SortMode =
  | 'rating_desc'
  | 'median_drop_desc'
  | 'unit_price_asc'
  | 'package_price_asc'
  | 'newest_desc';

export interface MonthlyBudgetEntry {
  month_key: string;
  spent_czk: number;
  input_tokens: number;
  output_tokens: number;
  api_calls: number;
}

export interface ChainFreshnessEntry {
  chain_id: ChainId;
  name: string;
  short_code: string;
  accent_color: string;
  flyers_count: number;
  active_offers_count: number;
  last_flyer_valid_from: string | null;
  last_flyer_valid_to: string | null;
  last_processed_at: string | null;
}

export interface ApiMeta {
  api_version: string;
  generated_at: string;
  as_of_date: string;
  data_mode: 'demo' | 'live';
  chains_count: number;
  zones_count: number;
  branches_count: number;
  products_count: number;
  active_offers_count: number;
  budget_month_key: string;
  budget_spent_czk: number;
  budget_limit_czk: number;
  flyers_processed_count?: number;
  quarantine_caught_count?: number;
  receipt_prices_count?: number;
  monthly_budget_history?: MonthlyBudgetEntry[];
  chain_freshness?: ChainFreshnessEntry[];
}

export interface ChainInfo {
  id: ChainId;
  name: string;
  short_code: string;
  accent_color: string;
  loyalty_program_name: string;
}

export interface PriceZoneInfo {
  id: string;
  chain_id: ChainId;
  zone_name: string;
  format_type: 'hypermarket' | 'supermarket' | 'discount' | 'express';
}

export interface BranchInfo {
  id: string;
  chain_id: ChainId;
  price_zone_id: string;
  name: string;
  street: string;
  city: string;
  postal_code: string;
  lat: number | null;
  lon: number | null;
}

export interface StoresPayload {
  chains: ChainInfo[];
  price_zones: PriceZoneInfo[];
  branches: BranchInfo[];
}

export interface RatingComponents {
  median_score: number;
  rarity_score: number;
  percentile_score: number;
  market_score: number | null;
  median_180d_unit_price_czk: number;
  min_180d_unit_price_czk?: number | null;
  max_180d_unit_price_czk?: number | null;
  regular_receipt_median_unit_price_czk: number | null;
  promo_weeks_ratio_26w: number;
  min_365d_unit_price_czk: number;
  other_chains_median_unit_price_czk: number | null;
  sanity_cap_applied: boolean;
}

export interface RatingResult {
  grade: RatingGrade;
  score: number | null;
  label_cz: string;
  is_yearly_low: boolean;
  history_mode: HistoryMode;
  components: RatingComponents | null;
  explanations: string[];
}

export interface ShrinkflationEvent {
  product_id: string;
  price_zone_id: string;
  old_valid_from: string;
  new_valid_from: string;
  old_package_size: number;
  new_package_size: number;
  package_unit: PackageUnit;
  base_unit: BaseUnit;
  size_drop_pct: number;
  old_unit_price_czk: number;
  new_unit_price_czk: number;
  unit_price_change_pct: number;
  factual_summary_cz: string;
}

export interface OfferItem {
  offer_id: string;
  product_id: string;
  canonical_name: string;
  brand: string | null;
  category_slug: CategorySlug;
  subcategory_slug?: string;
  ean_primary: string | null;
  chain_id: ChainId;
  price_zone_id: string;
  price_czk: number;
  loyalty_price_czk: number | null;
  loyalty_only: boolean;
  unit_price_czk: number;
  loyalty_unit_price_czk: number | null;
  package_size: number;
  package_unit: PackageUnit;
  base_unit: BaseUnit;
  is_per_100g: boolean;
  min_quantity: number;
  valid_from: string;
  valid_to: string | null;
  last_verified_at: string;
  standard_rating: RatingResult;
  loyalty_rating: RatingResult;
  shrinkflation: ShrinkflationEvent | null;
}

export interface ZoneOffersPayload {
  price_zone_id: string;
  chain_id: ChainId;
  zone_name: string;
  format_type: string;
  as_of_date: string;
  offers_count: number;
  offers: OfferItem[];
}

export interface GroupedProductOffer {
  product_id: string;
  canonical_name: string;
  brand: string | null;
  category_slug: CategorySlug;
  ean_primary: string | null;
  base_unit: BaseUnit;
  best_offer: OfferItem;
  offers: OfferItem[];
  has_shrinkflation: boolean;
}

export interface PriceHistoryEvent {
  id: number | null;
  product_id: string;
  price_zone_id: string;
  flyer_id: number | null;
  price_czk: number;
  loyalty_price_czk: number | null;
  unit_price_czk: number;
  loyalty_unit_price_czk: number | null;
  package_size: number;
  package_unit: PackageUnit;
  is_per_100g: boolean;
  min_quantity: number;
  loyalty_only: boolean;
  price_type: 'flyer_promo' | 'receipt_regular' | 'community_verified';
  valid_from: string;
  valid_to: string | null;
  last_verified_at: string;
}

export interface CatalogProduct {
  id: string;
  canonical_name: string;
  brand: string | null;
  category_slug: CategorySlug;
  ean_primary: string | null;
  current_package_size: number;
  current_package_unit: PackageUnit;
  base_unit: BaseUnit;
}

export interface ProductDetailPayload {
  product: CatalogProduct;
  history_by_zone: Record<string, PriceHistoryEvent[]>;
  active_offers: OfferItem[];
  shrinkflation_events: ShrinkflationEvent[];
}

export interface WatchlistEntry {
  product_id: string;
  target_price_czk: number | null;
  added_at: string;
}
