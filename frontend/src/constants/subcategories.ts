import type { CategorySlug } from '../types';

export interface SubcategoryMeta {
  slug: string;
  label: string;
  labelEn: string;
  parentCategory: CategorySlug;
}

export const SUBCATEGORIES_BY_CATEGORY: Record<CategorySlug, SubcategoryMeta[]> = {
  frozen: [
    { slug: 'ice_cream', label: 'Zmrzlina a nanuky', labelEn: 'Ice cream & popsicles', parentCategory: 'frozen' },
    { slug: 'ready_meals', label: 'Polotovary a pizza', labelEn: 'Ready meals & pizza', parentCategory: 'frozen' },
    { slug: 'frozen_veg', label: 'Zelenina a ovoce', labelEn: 'Frozen veg & fruit', parentCategory: 'frozen' },
    { slug: 'frozen_meat_fish', label: 'Maso a ryby', labelEn: 'Frozen meat & fish', parentCategory: 'frozen' },
    { slug: 'frozen_other', label: 'Ostatní mražené', labelEn: 'Other frozen', parentCategory: 'frozen' },
  ],
  dairy: [
    { slug: 'cheese', label: 'Sýry', labelEn: 'Cheese', parentCategory: 'dairy' },
    { slug: 'butter_fats', label: 'Máslo a tuky', labelEn: 'Butter & spreads', parentCategory: 'dairy' },
    { slug: 'yogurt_desserts', label: 'Jogurty a dezerty', labelEn: 'Yogurt & desserts', parentCategory: 'dairy' },
    { slug: 'milk_cream', label: 'Mléko a smetana', labelEn: 'Milk & cream', parentCategory: 'dairy' },
    { slug: 'curd_spreads', label: 'Tvaroh a pomazánky', labelEn: 'Quark & spreads', parentCategory: 'dairy' },
    { slug: 'eggs', label: 'Vejce', labelEn: 'Eggs', parentCategory: 'dairy' },
    { slug: 'dairy_other', label: 'Ostatní mléčné', labelEn: 'Other dairy', parentCategory: 'dairy' },
  ],
  beverages: [
    { slug: 'beer', label: 'Pivo', labelEn: 'Beer', parentCategory: 'beverages' },
    { slug: 'wine_sparkling', label: 'Víno a sekty', labelEn: 'Wine & sparkling', parentCategory: 'beverages' },
    { slug: 'spirits', label: 'Lihoviny', labelEn: 'Spirits', parentCategory: 'beverages' },
    { slug: 'soft_drinks', label: 'Nealko a džusy', labelEn: 'Soft drinks & juices', parentCategory: 'beverages' },
    { slug: 'water', label: 'Voda a minerálky', labelEn: 'Water & mineral water', parentCategory: 'beverages' },
    { slug: 'coffee_tea', label: 'Káva a čaj', labelEn: 'Coffee & tea', parentCategory: 'beverages' },
    { slug: 'beverages_other', label: 'Ostatní nápoje', labelEn: 'Other beverages', parentCategory: 'beverages' },
  ],
  meat: [
    { slug: 'sausages_ham', label: 'Šunky a uzeniny', labelEn: 'Ham & sausages', parentCategory: 'meat' },
    { slug: 'poultry', label: 'Drůbež', labelEn: 'Poultry', parentCategory: 'meat' },
    { slug: 'pork_beef', label: 'Vepřové a hovězí', labelEn: 'Pork & beef', parentCategory: 'meat' },
    { slug: 'fish_seafood', label: 'Ryby', labelEn: 'Fish & seafood', parentCategory: 'meat' },
    { slug: 'meat_other', label: 'Ostatní maso', labelEn: 'Other meat', parentCategory: 'meat' },
  ],
  bakery: [
    { slug: 'bread_rolls', label: 'Chléb a rohlíky', labelEn: 'Bread & rolls', parentCategory: 'bakery' },
    { slug: 'sweet_pastry', label: 'Sladké pečivo', labelEn: 'Sweet pastries', parentCategory: 'bakery' },
    { slug: 'packaged_bakery', label: 'Toustové a balené', labelEn: 'Toast & packaged', parentCategory: 'bakery' },
    { slug: 'bakery_other', label: 'Ostatní pečivo', labelEn: 'Other bakery', parentCategory: 'bakery' },
  ],
  produce: [
    { slug: 'fruit', label: 'Ovoce', labelEn: 'Fruit', parentCategory: 'produce' },
    { slug: 'vegetables', label: 'Zelenina', labelEn: 'Vegetables', parentCategory: 'produce' },
    { slug: 'herbs_nuts', label: 'Bylinky a ořechy', labelEn: 'Herbs & nuts', parentCategory: 'produce' },
    { slug: 'produce_other', label: 'Ostatní čerstvé', labelEn: 'Other fresh', parentCategory: 'produce' },
  ],
  pantry: [
    { slug: 'sweets_snacks', label: 'Sladkosti a snacky', labelEn: 'Sweets & snacks', parentCategory: 'pantry' },
    { slug: 'pasta_rice_flour', label: 'Těstoviny, rýže, mouka', labelEn: 'Pasta, rice & flour', parentCategory: 'pantry' },
    { slug: 'canned_sauces', label: 'Konzervy a omáčky', labelEn: 'Canned & sauces', parentCategory: 'pantry' },
    { slug: 'oils_spices', label: 'Oleje a koření', labelEn: 'Oils & spices', parentCategory: 'pantry' },
    { slug: 'breakfast', label: 'Cereálie a snídaně', labelEn: 'Cereals & breakfast', parentCategory: 'pantry' },
    { slug: 'pantry_other', label: 'Ostatní trvanlivé', labelEn: 'Other pantry', parentCategory: 'pantry' },
  ],
  drugstore: [
    { slug: 'laundry_cleaning', label: 'Praní a úklid', labelEn: 'Laundry & cleaning', parentCategory: 'drugstore' },
    { slug: 'hygiene_cosmetics', label: 'Hygiena a kosmetika', labelEn: 'Hygiene & cosmetics', parentCategory: 'drugstore' },
    { slug: 'paper_goods', label: 'Papírové zboží', labelEn: 'Paper goods', parentCategory: 'drugstore' },
    { slug: 'pets', label: 'Pro mazlíčky', labelEn: 'Pet supplies', parentCategory: 'drugstore' },
    { slug: 'drugstore_other', label: 'Ostatní drogerie', labelEn: 'Other household', parentCategory: 'drugstore' },
  ],
  other: [{ slug: 'other_other', label: 'Ostatní', labelEn: 'Other', parentCategory: 'other' }],
};

export const POPULAR_SUBCATEGORY_SLUGS: string[] = [
  'ice_cream',
  'ready_meals',
  'butter_fats',
  'cheese',
  'yogurt_desserts',
  'sausages_ham',
  'poultry',
  'beer',
  'coffee_tea',
  'sweets_snacks',
  'laundry_cleaning',
];

export const SUBCATEGORY_MAP: Record<string, SubcategoryMeta> = Object.values(
  SUBCATEGORIES_BY_CATEGORY
)
  .flat()
  .reduce<Record<string, SubcategoryMeta>>((acc, item) => {
    acc[item.slug] = item;
    return acc;
  }, {});

export function getSubcategoryLabel(slug: string, lang: 'cs' | 'en' = 'cs'): string {
  const item = SUBCATEGORY_MAP[slug];
  if (!item) return slug;
  return lang === 'en' ? item.labelEn : item.label;
}
