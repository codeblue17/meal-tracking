import type { MealCategory, MealSummary, MealTime } from "@/types/meal";
import { MAIN_MEAL_TIMES, MEAL_TIME_META } from "@/constants/mealTime";
import {
  BALANCED_MEAL_CATEGORIES,
  MEAL_CATEGORY_ORDER,
} from "@/constants/mealCategory";

type BalanceInput = Pick<MealSummary, "eaten_at" | "meal_time" | "categories">;

export type MealBalance = {
  // カテゴリーを付けた朝食・昼食・夕食の数と、そのうち主食・主菜・副菜がそろった数
  mainMealCount: number;
  balancedCount: number;
  // 朝食・昼食・夕食それぞれの内訳（MAIN_MEAL_TIMES 順）
  byMealTime: { mealTime: MealTime; total: number; balanced: number }[];
  // カテゴリーを付けた食事（間食を含む）がある日数と、カテゴリーごとにそれが付いた日数（表示順）
  categorizedDays: number;
  categoryDays: { category: MealCategory; days: number }[];
  // カテゴリーを付けていないため数えなかった食事の数
  uncategorizedCount: number;
};

const isBalanced = (categories: MealCategory[]): boolean =>
  BALANCED_MEAL_CATEGORIES.every((c) => categories.includes(c));

// 食事のカテゴリーからバランスの傾向を集計する（期間の絞り込みは呼び出し側で行う）。
// カテゴリーを付けていない食事は「付け忘れ」と区別できないので、どの数にも含めない
export const computeMealBalance = (meals: BalanceInput[]): MealBalance => {
  const categorized = meals.filter((m) => m.categories.length > 0);
  const mainMeals = categorized.filter(
    (m) => MEAL_TIME_META[m.meal_time].isMainMeal,
  );

  const byMealTime = MAIN_MEAL_TIMES.map((mealTime) => {
    const ofTime = mainMeals.filter((m) => m.meal_time === mealTime);
    return {
      mealTime,
      total: ofTime.length,
      balanced: ofTime.filter((m) => isBalanced(m.categories)).length,
    };
  });

  // 日付ごとに、その日に付いたカテゴリーをまとめる
  const categoriesByDay = new Map<string, Set<MealCategory>>();
  for (const meal of categorized) {
    const day = categoriesByDay.get(meal.eaten_at) ?? new Set<MealCategory>();
    meal.categories.forEach((c) => day.add(c));
    categoriesByDay.set(meal.eaten_at, day);
  }
  const days = [...categoriesByDay.values()];

  return {
    mainMealCount: mainMeals.length,
    balancedCount: byMealTime.reduce((sum, t) => sum + t.balanced, 0),
    byMealTime,
    categorizedDays: days.length,
    categoryDays: MEAL_CATEGORY_ORDER.map((category) => ({
      category,
      days: days.filter((day) => day.has(category)).length,
    })),
    uncategorizedCount: meals.length - categorized.length,
  };
};
