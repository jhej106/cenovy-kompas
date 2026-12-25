import type {
  GroupedProductOffer,
  OfferItem,
  PackageUnit,
  RatingResult,
  SortMode,
} from '../types';

const CZECH_WEEKDAYS_SHORT = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];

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

export function formatCzk(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} Kč`;
}

export function formatUnitCzk(value: number, baseUnit: string): string {
  return `${value.toFixed(2).replace('.', ',')} Kč/${baseUnit}`;
}

export function formatPackageSize(
  size: number,
  unit: PackageUnit,
  isPer100g = false
): string {
  if (isPer100g) {
    return '100 g (pult)';
  }
  if (unit === 'g' && size >= 1000 && size % 250 === 0) {
    const kg = size / 1000;
    return `${String(kg).replace('.', ',')} kg`;
  }
  if (unit === 'ml' && size >= 1000) {
    const liters = size / 1000;
    const formatted = Number.isInteger(liters)
      ? String(liters)
      : liters.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
    return `${formatted} l`;
  }
  const rounded = Number.isInteger(size) ? String(size) : size.toFixed(1).replace('.', ',');
  return `${rounded} ${unit}`;
}

export function formatValidityUntil(validTo: string | null): string {
  if (!validTo) {
    return 'Platí aktuálně';
  }
  const parts = validTo.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return `Do ${validTo}`;
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const wd = CZECH_WEEKDAYS_SHORT[dt.getDay()];
  return `Do ${wd} ${parts[2]}. ${parts[1]}.`;
}

export function formatDateShortCz(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  return `${parts[2]}. ${parts[1]}. ${parts[0]}`;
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
