import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { toaster } from "@/components/ui/toaster-instance";
import { subscribeMealsChanged } from "@/lib/mealEvents";
import { sortMealCategories } from "@/constants/mealCategory";
import type { MealCategory, MealTime } from "@/types/meal";
import { getAnalysisRanges } from "@/utils/mealAnalysis";
import type { AnalysisMeal } from "@/utils/mealAnalysis";

// 分析に使う列だけを取る（食事名・メモ・写真は取らない）
const ANALYSIS_SELECT = "eaten_at, meal_time, meal_category_links(category_code)";
// Supabase の 1 回の取得上限に合わせて、1000 行ずつ続けて取る
const CHUNK = 1000;

type AnalysisRow = {
  eaten_at: string;
  meal_time: MealTime;
  meal_category_links: { category_code: MealCategory }[] | null;
};

const fetchAnalysisMeals = async (
  userId: string,
  days: number,
): Promise<AnalysisMeal[]> => {
  if (!supabase) return [];
  const { current, previous } = getAnalysisRanges(days);
  const meals: AnalysisMeal[] = [];
  for (let from = 0; ; from += CHUNK) {
    const { data, error } = await supabase
      .from("meals")
      .select(ANALYSIS_SELECT)
      .eq("user_id", userId)
      .gte("eaten_at", previous.start)
      .lte("eaten_at", current.end)
      .order("eaten_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + CHUNK - 1);
    if (error) throw error;
    const rows = (data ?? []) as unknown as AnalysisRow[];
    for (const row of rows) {
      meals.push({
        eaten_at: row.eaten_at,
        meal_time: row.meal_time,
        categories: sortMealCategories(
          (row.meal_category_links ?? []).map((l) => l.category_code),
        ),
      });
    }
    if (rows.length < CHUNK) return meals;
  }
};

type State = { key: string; meals: AnalysisMeal[] };

// 分析ページ用：直近 days 日と、比べるためのその前の days 日の食事を取る。
// 期間を切り替えた直後は前の期間の結果を表示したまま loading にし、古い応答では上書きしない。
// 食事が保存されたら（notifyMealsChanged）取り直す
export const useAnalysisMeals = (days: number) => {
  const { user } = useAuth();
  const userId = user?.id;
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<State | null>(null);
  const key = JSON.stringify([userId, days, version]);

  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    fetchAnalysisMeals(userId, days)
      .then((meals) => {
        if (active) setState({ key, meals });
      })
      .catch(() => {
        if (!active) return;
        toaster.create({ title: "食事の取得に失敗しました", type: "error" });
        setState((prev) => ({ meals: prev?.meals ?? [], key }));
      });
    return () => {
      active = false;
    };
  }, [userId, days, key]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => subscribeMealsChanged(refresh), [refresh]);

  return {
    meals: state?.meals ?? [],
    loading: Boolean(supabase && userId) && state?.key !== key,
    loaded: state !== null,
    refresh,
  };
};
