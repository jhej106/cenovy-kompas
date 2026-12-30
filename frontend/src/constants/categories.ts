import type { CategorySlug, SortMode } from '../types';

export const STORAGE_KEYS = {
  SELECTED_BRANCHES: 'kompas_selected_branches_v1',
  LOYALTY_MODE: 'kompas_loyalty_mode_v1',
  GROUPING_MODE: 'kompas_grouping_mode_v1',
  WATCHLIST: 'kompas_watchlist_v1',
  DARK_MODE: 'kompas_dark_mode_v1',
  AMOLED_MODE: 'kompas_amoled_mode_v1',
  OPEN_FOOD_FACTS: 'kompas_openfoodfacts_optin_v1',
  LANGUAGE: 'kompas_language_v1',
  WATCHLIST_NOTIFICATIONS: 'kompas_watchlist_notifications_v1',
  VIEW_MODE: 'kompas_view_mode_v1',
  HIDDEN_CATEGORIES: 'kompas_hidden_categories_v1',
} as const;

export const CATEGORY_LABELS_CZ: Record<CategorySlug, string> = {
  dairy: 'Mléčné a sýry',
  bakery: 'Pečivo',
  beverages: 'Nápoje',
  meat: 'Maso a uzeniny',
  produce: 'Ovoce a zelenina',
  pantry: 'Trvanlivé a káva',
  drugstore: 'Drogerie',
  frozen: 'Mražené',
  other: 'Ostatní',
};

export const CATEGORY_LABELS_EN: Record<CategorySlug, string> = {
  dairy: 'Dairy & Cheese',
  bakery: 'Bakery',
  beverages: 'Beverages',
  meat: 'Meat & Deli',
  produce: 'Fruit & Veg',
  pantry: 'Pantry & Coffee',
  drugstore: 'Household & Care',
  frozen: 'Frozen',
  other: 'Other',
};

export function getCategoryLabel(category: CategorySlug, lang: 'cs' | 'en' = 'cs'): string {
  return lang === 'en' ? CATEGORY_LABELS_EN[category] : CATEGORY_LABELS_CZ[category];
}

export const ALL_CATEGORIES: CategorySlug[] = [
  'dairy',
  'meat',
  'beverages',
  'pantry',
  'bakery',
  'produce',
  'frozen',
  'drugstore',
  'other',
];

export interface SortOptionItem {
  value: SortMode;
  label: string;
  shortLabel: string;
}

export const SORT_OPTIONS: SortOptionItem[] = [
  {
    value: 'rating_desc',
    label: 'Nejvyšší skóre opravdovosti slevy',
    shortLabel: 'Nejvyšší skóre',
  },
  {
    value: 'median_drop_desc',
    label: 'Největší pokles pod půlroční medián (%)',
    shortLabel: 'Pokles pod medián',
  },
  {
    value: 'unit_price_asc',
    label: 'Nejnižší jednotková cena (Kč/kg, l, ks)',
    shortLabel: 'Cena za kg / l / ks',
  },
  {
    value: 'package_price_asc',
    label: 'Nejnižší cena za balení (Kč)',
    shortLabel: 'Cena za balení',
  },
  {
    value: 'newest_desc',
    label: 'Nově spuštěné akce (od nejnovějšího letáku)',
    shortLabel: 'Nejnovější akce',
  },
];

export const SORT_OPTIONS_EN: SortOptionItem[] = [
  {
    value: 'rating_desc',
    label: 'Highest price value score',
    shortLabel: 'Highest score',
  },
  {
    value: 'median_drop_desc',
    label: 'Biggest drop below 6M median (%)',
    shortLabel: 'Drop vs median',
  },
  {
    value: 'unit_price_asc',
    label: 'Lowest unit price (CZK/kg, l, pcs)',
    shortLabel: 'Unit price',
  },
  {
    value: 'package_price_asc',
    label: 'Lowest package price (CZK)',
    shortLabel: 'Package price',
  },
  {
    value: 'newest_desc',
    label: 'Newest promotions (latest flyer first)',
    shortLabel: 'Newest flyers',
  },
];

export function getSortOptions(lang: 'cs' | 'en' = 'cs'): SortOptionItem[] {
  return lang === 'en' ? SORT_OPTIONS_EN : SORT_OPTIONS;
}
