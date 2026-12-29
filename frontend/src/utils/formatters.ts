import type {
  ChainId,
  GroupedProductOffer,
  OfferItem,
  PackageUnit,
  RatingResult,
  SortMode,
} from '../types';

/**
 * Barvy kruhových štítků s iniciálami 6 řetězců (bez cizích log):
 * Albert (svěží modrá), Lidl (tmavě modrá + žlutá), Kaufland (karmínově červená + bílá),
 * Penny (jasná teplejší červená + žlutá), Billa (žlutá + ostrý černý text),
 * Globus (sytá oranžová + bílá).
 */
const CHAIN_BADGE_PALETTE: Record<
  ChainId,
  { backgroundColor: string; color: string }
> = {
  albert: { backgroundColor: '#0284c7', color: '#ffffff' },
  lidl: { backgroundColor: '#1e3a8a', color: '#fde047' },
  kaufland: { backgroundColor: '#b91c1c', color: '#ffffff' },
  penny: { backgroundColor: '#e03e2d', color: '#fef08a' },
  billa: { backgroundColor: '#facc15', color: '#111111' },
  globus: { backgroundColor: '#ea580c', color: '#ffffff' },
};

export function getChainBadgeStyle(
  chainId: ChainId | string | undefined,
  fallbackBg = '#525252'
): { backgroundColor: string; color: string } {
  if (chainId && chainId in CHAIN_BADGE_PALETTE) {
    return CHAIN_BADGE_PALETTE[chainId as ChainId];
  }
  return { backgroundColor: fallbackBg, color: '#ffffff' };
}

const CZECH_WEEKDAYS_SHORT = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export type FormatLang = 'cs' | 'en';

/**
 * Načte statický JSON soubor z `public/api/v1/` se zohledněním Vite `BASE_URL`
 * (funguje stejně na localhostu i na GitHub Pages v podadresáři `/cenovy-kompas/`).
 */
export async function fetchApiJson<T>(relativeApiPath: string): Promise<T> {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relativeApiPath.replace(/^\/+/, '');
  const response = await fetch(`${normalizedBase}api/v1/${cleanRel}`);
  if (!response.ok) {
    throw new Error(`Nepodařilo se načíst ${cleanRel} (HTTP ${response.status}).`);
  }
  return (await response.json()) as T;
}

export function formatBaseUnit(baseUnit: string, lang: FormatLang = 'cs'): string {
  if (lang === 'en' && baseUnit === 'ks') return 'pcs';
  return baseUnit;
}

export function formatCzk(value: number, lang: FormatLang = 'cs'): string {
  if (lang === 'en') {
    return `${value.toFixed(2)} CZK`;
  }
  return `${value.toFixed(2).replace('.', ',')} Kč`;
}

export function formatUnitCzk(
  value: number,
  baseUnit: string,
  lang: FormatLang = 'cs'
): string {
  const unit = formatBaseUnit(baseUnit, lang);
  if (lang === 'en') {
    return `${value.toFixed(2)} CZK/${unit}`;
  }
  return `${value.toFixed(2).replace('.', ',')} Kč/${unit}`;
}

export function formatPackageSize(
  size: number,
  unit: PackageUnit,
  isPer100g = false,
  lang: FormatLang = 'cs'
): string {
  if (isPer100g) {
    return lang === 'en' ? '100 g (deli)' : '100 g (pult)';
  }
  const sep = lang === 'en' ? '.' : ',';
  const displayUnit = lang === 'en' && unit === 'ks' ? 'pcs' : unit;
  if (unit === 'g' && size >= 1000 && size % 250 === 0) {
    const kg = size / 1000;
    return `${String(kg).replace('.', sep)} kg`;
  }
  if (unit === 'ml' && size >= 1000) {
    const liters = size / 1000;
    const formatted = Number.isInteger(liters)
      ? String(liters)
      : liters.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', sep);
    return `${formatted} l`;
  }
  const rounded = Number.isInteger(size) ? String(size) : size.toFixed(1).replace('.', sep);
  return `${rounded} ${displayUnit}`;
}

export function formatValidityUntil(
  validTo: string | null,
  lang: FormatLang = 'cs'
): string {
  if (!validTo) {
    return lang === 'en' ? 'Currently active' : 'Platí aktuálně';
  }
  const parts = validTo.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return lang === 'en' ? `Until ${validTo}` : `Do ${validTo}`;
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  if (lang === 'en') {
    const wd = EN_WEEKDAYS_SHORT[dt.getDay()];
    const mon = EN_MONTHS_SHORT[parts[1] - 1] ?? String(parts[1]);
    return `Until ${wd}, ${mon} ${parts[2]}`;
  }
  const wd = CZECH_WEEKDAYS_SHORT[dt.getDay()];
  return `Do ${wd} ${parts[2]}. ${parts[1]}.`;
}

export function formatDateShort(isoDate: string, lang: FormatLang = 'cs'): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  if (lang === 'en') {
    const mon = EN_MONTHS_SHORT[parts[1] - 1] ?? String(parts[1]);
    return `${mon} ${parts[2]}, ${parts[0]}`;
  }
  return `${parts[2]}. ${parts[1]}. ${parts[0]}`;
}

export function formatDateShortCz(isoDate: string): string {
  return formatDateShort(isoDate, 'cs');
}

/**
 * Spočítá vzdušnou vzdálenost dvou GPS bodů v kilometrech (Haversine vzorec).
 * Výpočet probíhá 100% lokálně v prohlížeči – poloha uživatele nikdy neopouští zařízení.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceKm(km: number, lang: FormatLang = 'cs'): string {
  if (km < 1) {
    const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
    return `${meters} m`;
  }
  const rounded = km < 10 ? km.toFixed(1) : String(Math.round(km));
  return `${lang === 'en' ? rounded : rounded.replace('.', ',')} km`;
}

export function normalizeCzechSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getEffectivePrice(offer: OfferItem, loyaltyMode: boolean): number {
  if (loyaltyMode && offer.loyalty_price_czk !== null) {
    return offer.loyalty_price_czk;
  }
  return offer.price_czk;
}

export function getEffectiveUnitPrice(offer: OfferItem, loyaltyMode: boolean): number {
  if (loyaltyMode && offer.loyalty_unit_price_czk !== null) {
    return offer.loyalty_unit_price_czk;
  }
  return offer.unit_price_czk;
}

export function getEffectiveRating(offer: OfferItem, loyaltyMode: boolean): RatingResult {
  return loyaltyMode ? offer.loyalty_rating : offer.standard_rating;
}

export function getMedianDropRatio(offer: OfferItem, loyaltyMode: boolean): number {
  const rating = getEffectiveRating(offer, loyaltyMode);
  const med = rating.components?.median_180d_unit_price_czk;
  if (!med || med <= 0) {
    return -999;
  }
  const unit = getEffectiveUnitPrice(offer, loyaltyMode);
  return (med - unit) / med;
}

export function compareOffers(
  a: OfferItem,
  b: OfferItem,
  sortMode: SortMode,
  loyaltyMode: boolean
): number {
  if (sortMode === 'rating_desc') {
    const scoreA = getEffectiveRating(a, loyaltyMode).score ?? -1;
    const scoreB = getEffectiveRating(b, loyaltyMode).score ?? -1;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode);
  }
  if (sortMode === 'median_drop_desc') {
    const dropA = getMedianDropRatio(a, loyaltyMode);
    const dropB = getMedianDropRatio(b, loyaltyMode);
    if (dropB !== dropA) return dropB - dropA;
    return getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode);
  }
  if (sortMode === 'unit_price_asc') {
    return getEffectiveUnitPrice(a, loyaltyMode) - getEffectiveUnitPrice(b, loyaltyMode);
  }
  if (sortMode === 'package_price_asc') {
    return getEffectivePrice(a, loyaltyMode) - getEffectivePrice(b, loyaltyMode);
  }
  // newest_desc
  if (b.valid_from !== a.valid_from) {
    return b.valid_from.localeCompare(a.valid_from);
  }
  const scoreA = getEffectiveRating(a, loyaltyMode).score ?? -1;
  const scoreB = getEffectiveRating(b, loyaltyMode).score ?? -1;
  return scoreB - scoreA;
}

export function groupOffersByProduct(
  offers: OfferItem[],
  loyaltyMode: boolean,
  sortMode: SortMode
): GroupedProductOffer[] {
  const map = new Map<string, OfferItem[]>();
  for (const offer of offers) {
    const existing = map.get(offer.product_id);
    if (existing) {
      existing.push(offer);
    } else {
      map.set(offer.product_id, [offer]);
    }
  }

  const groups: GroupedProductOffer[] = [];
  for (const [productId, prodOffers] of map.entries()) {
    // V rámci jednoho produktu seřadíme nabídky od nejnižší jednotkové ceny
    const sortedInner = [...prodOffers].sort(
      (x, y) =>
        getEffectiveUnitPrice(x, loyaltyMode) - getEffectiveUnitPrice(y, loyaltyMode)
    );
    const best = sortedInner[0];
    groups.push({
      product_id: productId,
      canonical_name: best.canonical_name,
      brand: best.brand,
      category_slug: best.category_slug,
      ean_primary: best.ean_primary,
      base_unit: best.base_unit,
      best_offer: best,
      offers: sortedInner,
      has_shrinkflation: sortedInner.some((o) => o.shrinkflation !== null),
    });
  }

  groups.sort((ga, gb) =>
    compareOffers(ga.best_offer, gb.best_offer, sortMode, loyaltyMode)
  );
  return groups;
}
