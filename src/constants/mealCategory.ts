import type { MealCategory } from "@/types/meal";

export type MealCategoryMeta = {
  label: string;
  // 入力画面で名前の下に出す例
  example: string;
  order: number;
  // 「主食・主菜・副菜がそろった食事」などバランスの集計に含めるか
  isBalanceTarget: boolean;
};

// カテゴリーごとの表示メタ。DB のマスタ（meal_categories、
// supabase/migrations/20261201000001_create_meal_categories.sql）と内容をそろえる
export const MEAL_CATEGORY_META: Record<MealCategory, MealCategoryMeta> = {
  staple: {
    label: "主食",
    example: "ごはん・パン・麺",
    order: 1,
    isBalanceTarget: true,
  },
  main_dish: {
    label: "主菜",
    example: "肉・魚・卵・大豆料理",
    order: 2,
    isBalanceTarget: true,
  },
  side_dish: {
    label: "副菜",
    example: "野菜・きのこ・いも・海藻の料理",
    order: 3,
    isBalanceTarget: true,
  },
  dairy: {
    label: "乳製品",
    example: "牛乳・ヨーグルト・チーズ",
    order: 4,
    isBalanceTarget: true,
  },
  fruit: { label: "果物", example: "果物", order: 5, isBalanceTarget: true },
  // 食事バランスガイドの区分ではなく、他のカテゴリーと重ねて付ける（納豆なら主菜＋発酵食品）。
  // 主食・主菜・副菜のそろい具合には関係しないが、日数は他のカテゴリーと同じ並びで出す
  fermented: {
    label: "発酵食品",
    example: "納豆・味噌・ヨーグルト・キムチ",
    order: 6,
    isBalanceTarget: true,
  },
  treat: {
    label: "菓子・嗜好飲料",
    example: "お菓子・ジュース・お酒",
    order: 7,
    isBalanceTarget: false,
  },
};

// order に従って並べたカテゴリーの配列
export const MEAL_CATEGORY_ORDER: MealCategory[] = (
  Object.keys(MEAL_CATEGORY_META) as MealCategory[]
).sort((a, b) => MEAL_CATEGORY_META[a].order - MEAL_CATEGORY_META[b].order);

// 重複を除き、表示順に並べる
export const sortMealCategories = (
  categories: readonly MealCategory[],
): MealCategory[] => {
  const selected = new Set(categories);
  return MEAL_CATEGORY_ORDER.filter((c) => selected.has(c));
};

// 食事バランスガイドの基本の組み合わせ。この 3 つがすべて付いた食事を「そろった食事」と数える
export const BALANCED_MEAL_CATEGORIES: MealCategory[] = [
  "staple",
  "main_dish",
  "side_dish",
];
