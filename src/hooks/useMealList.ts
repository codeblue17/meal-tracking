import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { toaster } from "@/components/ui/toaster-instance";
import { subscribeMealsChanged } from "@/lib/mealEvents";
import { MEAL_SELECT, toMeal } from "@/lib/mealQuery";
import type { MealRow } from "@/lib/mealQuery";
import type { MealTimeFilterValue } from "@/components/list/MealTimeFilter";
import type { SortOrder } from "@/utils/mealList";
import type { Meal } from "@/types/meal";
import { shiftMonth } from "@/utils/dateUtils";

export type MealListQuery = {
  mealTime: MealTimeFilterValue;
  // 表示する月（YYYY-MM）。空文字は絞り込みなし
  month: string;
  sortOrder: SortOrder;
  // 1 始まり
  page: number;
  pageSize: number;
};

type MealListPage = {
  meals: Meal[];
  // 絞り込み条件に合う件数（ページ数の計算に使う）
  count: number;
  // 絞り込みに関係ない、ユーザーの記録の総数
  totalCount: number;
};

// どの条件で取得した結果か（key）と一緒に持ち、条件が変わった直後は「読み込み中」と判断する
type MealListState = MealListPage & { key: string };

const fetchMealPage = async (
  userId: string,
  { mealTime, month, sortOrder, page, pageSize }: MealListQuery,
): Promise<MealListPage> => {
  if (!supabase) return { meals: [], count: 0, totalCount: 0 };

  let query = supabase
    .from("meals")
    .select(MEAL_SELECT, { count: "exact" })
    .eq("user_id", userId);
  if (mealTime !== "all") query = query.eq("meal_time", mealTime);
  // eaten_at は date 型。月初〜翌月初の手前で絞り込む
  if (month) {
    query = query
      .gte("eaten_at", `${month}-01`)
      .lt("eaten_at", `${shiftMonth(month, 1)}-01`);
  }
  // 日付 → 時間帯（朝・昼・夕・間食。生成列 meal_time_order）→ 登録順。
  // 並びを一意にしてからページで切り出すので、ページをまたいで重複・欠落しない
  const from = (page - 1) * pageSize;
  const listRequest = query
    .order("eaten_at", { ascending: sortOrder === "asc" })
    .order("meal_time_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(from, from + pageSize - 1);

  // 見出しの「◯件の記録」用。行は取らずに件数だけを数える
  const totalRequest = supabase
    .from("meals")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  const [list, total] = await Promise.all([listRequest, totalRequest]);
  if (list.error) throw list.error;
  if (total.error) throw total.error;
  return {
    meals: ((list.data ?? []) as unknown as MealRow[]).map(toMeal),
    count: list.count ?? 0,
    totalCount: total.count ?? 0,
  };
};

// 一覧画面用：絞り込み・並び替え・ページ分けを DB 側で行い、表示する 1 ページ分だけを取得する。
// 全件を取らないので、記録が Supabase の 1 回の取得上限（1000 件）を超えても件数がずれない。
// 食事が保存されたら（notifyMealsChanged）、表示中のページを取り直す
export const useMealList = (query: MealListQuery) => {
  const { user } = useAuth();
  const userId = user?.id;
  const { mealTime, month, sortOrder, page, pageSize } = query;
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<MealListState | null>(null);

  const key = JSON.stringify([
    userId,
    mealTime,
    month,
    sortOrder,
    page,
    pageSize,
    version,
  ]);

  useEffect(() => {
    if (!supabase || !userId) return;
    // 条件を続けて変えたとき、古い条件の応答で上書きしない
    let active = true;
    fetchMealPage(userId, { mealTime, month, sortOrder, page, pageSize })
      .then((result) => {
        if (active) setState({ ...result, key });
      })
      .catch(() => {
        if (!active) return;
        toaster.create({ title: "食事の取得に失敗しました", type: "error" });
        // 前に表示していた内容は残し、読み込み中の表示だけ終える
        setState((prev) => ({
          ...(prev ?? { meals: [], count: 0, totalCount: 0 }),
          key,
        }));
      });
    return () => {
      active = false;
    };
  }, [userId, mealTime, month, sortOrder, page, pageSize, key]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  // 別の画面・コンポーネントで食事が保存されたら取り直す
  useEffect(() => subscribeMealsChanged(refresh), [refresh]);

  return {
    meals: state?.meals ?? [],
    count: state?.count ?? 0,
    totalCount: state?.totalCount ?? 0,
    // 今の条件の結果がまだ届いていない（前の条件の結果を表示中のこともある）
    loading: Boolean(supabase && userId) && state?.key !== key,
    // 一度でも結果が届いたか（初回だけスピナーを出すのに使う）
    loaded: state !== null,
    refresh,
  };
};
