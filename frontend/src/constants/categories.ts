import type { CategorySlug, SortMode } from '../types';

export const STORAGE_KEYS = {
  SELECTED_BRANCHES: 'kompas_selected_branches_v1',
  LOYALTY_MODE: 'kompas_loyalty_mode_v1',
  GROUPING_MODE: 'kompas_grouping_mode_v1',
  WATCHLIST: 'kompas_watchlist_v1',
  DARK_MODE: 'kompas_dark_mode_v1',
  OPEN_FOOD_FACTS: 'kompas_openfoodfacts_optin_v1',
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

export const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: 'rating_desc', label: 'Nejvyšší skóre opravdovosti slevy' },
  { value: 'median_drop_desc', label: 'Největší pokles pod půlroční medián (%)' },
  { value: 'unit_price_asc', label: 'Nejnižší jednotková cena (Kč/kg, l, ks)' },
  { value: 'package_price_asc', label: 'Nejnižší cena za balení (Kč)' },
  { value: 'newest_desc', label: 'Nově spuštěné akce (od nejnovějšího letáku)' },
];
