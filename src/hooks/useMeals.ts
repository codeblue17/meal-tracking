import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { toaster } from "@/components/ui/toaster-instance";
import type { Meal, MealCategory } from "@/types/meal";
import { sortMealCategories } from "@/constants/mealCategory";
import { subscribeMealsChanged } from "@/lib/mealEvents";

// meals に meal_category_links を埋め込んで取得した行
type MealRow = Omit<Meal, "categories"> & {
  meal_category_links: { category_code: MealCategory }[] | null;
};

// 埋め込んだカテゴリーの組を、表示順に並べた code の配列にする
const toMeal = ({ meal_category_links, ...meal }: MealRow): Meal => ({
  ...meal,
  categories: sortMealCategories(
    (meal_category_links ?? []).map((link) => link.category_code),
  ),
});

const notifyFetchError = () => {
  toaster.create({ title: "食事の取得に失敗しました", type: "error" });
};

// ログインユーザーの食事を新しい順に取得し、再取得用の refresh を提供する
export const useMeals = () => {
  const { user } = useAuth();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase && user));

  // データ取得のみを担い、状態更新は呼び出し側（effect / refresh）で行う
  const fetchMeals = useCallback(async (): Promise<Meal[]> => {
    if (!supabase || !user) return [];
    const { data, error } = await supabase
      .from("meals")
      .select("*, meal_category_links(category_code)")
      .eq("user_id", user.id)
      .order("eaten_at", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return ((data as MealRow[] | null) ?? []).map(toMeal);
  }, [user]);

  useEffect(() => {
    let active = true;
    fetchMeals()
      .then((data) => {
        if (active) setMeals(data);
      })
      .catch(notifyFetchError)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchMeals]);

  const refresh = useCallback(() => {
    fetchMeals().then(setMeals).catch(notifyFetchError);
  }, [fetchMeals]);

  // 別の画面・コンポーネントで食事が保存されたら取り直す
  useEffect(() => subscribeMealsChanged(refresh), [refresh]);

  return { meals, setMeals, loading, refresh };
};
