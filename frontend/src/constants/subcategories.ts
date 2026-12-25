import type { CategorySlug } from '../types';

export interface SubcategoryMeta {
  slug: string;
  label: string;
  parentCategory: CategorySlug;
}

export const SUBCATEGORIES_BY_CATEGORY: Record<CategorySlug, SubcategoryMeta[]> = {
  frozen: [
    { slug: 'ice_cream', label: 'Zmrzlina a nanuky', parentCategory: 'frozen' },
    { slug: 'ready_meals', label: 'Polotovary a pizza', parentCategory: 'frozen' },
    { slug: 'frozen_veg', label: 'Zelenina a ovoce', parentCategory: 'frozen' },
    { slug: 'frozen_meat_fish', label: 'Maso a ryby', parentCategory: 'frozen' },
    { slug: 'frozen_other', label: 'Ostatní mražené', parentCategory: 'frozen' },
  ],
  dairy: [
    { slug: 'cheese', label: 'Sýry', parentCategory: 'dairy' },
    { slug: 'butter_fats', label: 'Máslo a tuky', parentCategory: 'dairy' },
    { slug: 'yogurt_desserts', label: 'Jogurty a dezerty', parentCategory: 'dairy' },
    { slug: 'milk_cream', label: 'Mléko a smetana', parentCategory: 'dairy' },
    { slug: 'curd_spreads', label: 'Tvaroh a pomazánky', parentCategory: 'dairy' },
    { slug: 'eggs', label: 'Vejce', parentCategory: 'dairy' },
    { slug: 'dairy_other', label: 'Ostatní mléčné', parentCategory: 'dairy' },
  ],
  beverages: [
    { slug: 'beer', label: 'Pivo', parentCategory: 'beverages' },
    { slug: 'wine_sparkling', label: 'Víno a sekty', parentCategory: 'beverages' },
    { slug: 'spirits', label: 'Lihoviny', parentCategory: 'beverages' },
    { slug: 'soft_drinks', label: 'Nealko a džusy', parentCategory: 'beverages' },
    { slug: 'water', label: 'Voda a minerálky', parentCategory: 'beverages' },
    { slug: 'coffee_tea', label: 'Káva a čaj', parentCategory: 'beverages' },
    { slug: 'beverages_other', label: 'Ostatní nápoje', parentCategory: 'beverages' },
  ],
  meat: [
    { slug: 'sausages_ham', label: 'Šunky a uzeniny', parentCategory: 'meat' },
    { slug: 'poultry', label: 'Drůbež', parentCategory: 'meat' },
    { slug: 'pork_beef', label: 'Vepřové a hovězí', parentCategory: 'meat' },
    { slug: 'fish_seafood', label: 'Ryby', parentCategory: 'meat' },
    { slug: 'meat_other', label: 'Ostatní maso', parentCategory: 'meat' },
  ],
  bakery: [
    { slug: 'bread_rolls', label: 'Chléb a rohlíky', parentCategory: 'bakery' },
    { slug: 'sweet_pastry', label: 'Sladké pečivo', parentCategory: 'bakery' },
    { slug: 'packaged_bakery', label: 'Toustové a balené', parentCategory: 'bakery' },
    { slug: 'bakery_other', label: 'Ostatní pečivo', parentCategory: 'bakery' },
  ],
  produce: [
    { slug: 'fruit', label: 'Ovoce', parentCategory: 'produce' },
    { slug: 'vegetables', label: 'Zelenina', parentCategory: 'produce' },
    { slug: 'herbs_nuts', label: 'Bylinky a ořechy', parentCategory: 'produce' },
    { slug: 'produce_other', label: 'Ostatní čerstvé', parentCategory: 'produce' },
  ],
  pantry: [
    { slug: 'sweets_snacks', label: 'Sladkosti a snacky', parentCategory: 'pantry' },
    { slug: 'pasta_rice_flour', label: 'Těstoviny, rýže, mouka', parentCategory: 'pantry' },
    { slug: 'canned_sauces', label: 'Konzervy a omáčky', parentCategory: 'pantry' },
    { slug: 'oils_spices', label: 'Oleje a koření', parentCategory: 'pantry' },
    { slug: 'breakfast', label: 'Cereálie a snídaně', parentCategory: 'pantry' },
    { slug: 'pantry_other', label: 'Ostatní trvanlivé', parentCategory: 'pantry' },
  ],
  drugstore: [
    { slug: 'laundry_cleaning', label: 'Praní a úklid', parentCategory: 'drugstore' },
    { slug: 'hygiene_cosmetics', label: 'Hygiena a kosmetika', parentCategory: 'drugstore' },
    { slug: 'paper_goods', label: 'Papírové zboží', parentCategory: 'drugstore' },
    { slug: 'pets', label: 'Pro mazlíčky', parentCategory: 'drugstore' },
    { slug: 'drugstore_other', label: 'Ostatní drogerie', parentCategory: 'drugstore' },
  ],
  other: [{ slug: 'other_other', label: 'Ostatní', parentCategory: 'other' }],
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

export function getSubcategoryLabel(slug: string): string {
  return SUBCATEGORY_MAP[slug]?.label ?? slug;
}
