import type { Meal, MealCategory } from "@/types/meal";
import { sortMealCategories } from "@/constants/mealCategory";

// meals を取得するときの列。カテゴリーは meal_category_links を埋め込んで一緒に取る。
// meals には並び替え用の生成列 meal_time_order もあるが、画面では使わないので取らない（"*" にしない）
export const MEAL_SELECT =
  "id, user_id, name, meal_time, eaten_at, memo, image_path, created_at, meal_category_links(category_code)";

// MEAL_SELECT で取得した行
export type MealRow = Omit<Meal, "categories"> & {
  meal_category_links: { category_code: MealCategory }[] | null;
};

// 埋め込んだカテゴリーの組を、表示順に並べた code の配列にする
export const toMeal = ({ meal_category_links, ...meal }: MealRow): Meal => ({
  ...meal,
  categories: sortMealCategories(
    (meal_category_links ?? []).map((link) => link.category_code),
  ),
});
