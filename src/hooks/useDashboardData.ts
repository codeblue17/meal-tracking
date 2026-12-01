import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { toaster } from "@/components/ui/toaster-instance";
import { subscribeMealsChanged } from "@/lib/mealEvents";
import { MEAL_SELECT, toMeal } from "@/lib/mealQuery";
import type { MealRow } from "@/lib/mealQuery";
import { MEAL_TIME_ORDER } from "@/constants/mealTime";
import { findStreak, lastNDays } from "@/hooks/useDashboardStats";
import { toDateStr } from "@/utils/dateUtils";
import type { Meal, MealTime } from "@/types/meal";

export type DashboardData = {
  // 直近 7 日間（今日を含む）の食事。今日の食事・週間の集計・食事バランスに使う
  weekMeals: Meal[];
  // 新しい順に最大 5 件（7 日より前の記録のこともある）
  recent: Meal[];
  // 全期間の記録数と、時間帯ごとの件数（MEAL_TIME_ORDER 順）。行は取らず DB が数える
  total: number;
  distribution: { mealTime: MealTime; count: number }[];
  // 今日（記録が無ければ昨日）から連続して記録のある日数
  streak: number;
};

const EMPTY: DashboardData = {
  weekMeals: [],
  recent: [],
  total: 0,
  distribution: MEAL_TIME_ORDER.map((mealTime) => ({ mealTime, count: 0 })),
  streak: 0,
};

const RECENT_LIMIT = 5;
// 連続記録を数えるために、記録した日付を一度に取る行数（Supabase の 1 回の上限に合わせる）
const STREAK_CHUNK = 1000;
// 連続記録のための取得を続ける上限の回数（想定外に長く続く場合の安全弁）
const STREAK_MAX_CHUNKS = 20;

type Client = NonNullable<typeof supabase>;

// 記録した日付を新しい順に少しずつ取り、連続が途切れた日が取得済みの範囲に入ったら止める。
// 1 日に何件あっても 1 日なので、たいていは 1 回の取得で終わる
const fetchStreak = async (client: Client, userId: string): Promise<number> => {
  const dates = new Set<string>();
  for (let i = 0; i < STREAK_MAX_CHUNKS; i++) {
    const from = i * STREAK_CHUNK;
    const { data, error } = await client
      .from("meals")
      .select("eaten_at")
      .eq("user_id", userId)
      .order("eaten_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + STREAK_CHUNK - 1);
    if (error) throw error;
    const rows = (data ?? []) as { eaten_at: string }[];
    rows.forEach((row) => dates.add(row.eaten_at));

    const { streak, gapDate } = findStreak(dates);
    const oldest = rows.at(-1)?.eaten_at;
    // 取り切った、または途切れた日（gapDate）が取得済みの最も古い日より新しい＝途切れが確定
    if (rows.length < STREAK_CHUNK || (oldest && gapDate > oldest)) {
      return streak;
    }
  }
  return findStreak(dates).streak;
};

const fetchDashboardData = async (userId: string): Promise<DashboardData> => {
  if (!supabase) return EMPTY;
  const client = supabase;
  const weekStart = toDateStr(lastNDays(7)[0]);

  const countMeals = (mealTime?: MealTime) => {
    let query = client
      .from("meals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if (mealTime) query = query.eq("meal_time", mealTime);
    return query;
  };

  const [week, recent, total, distribution, streak] = await Promise.all([
    client
      .from("meals")
      .select(MEAL_SELECT)
      .eq("user_id", userId)
      .gte("eaten_at", weekStart)
      .order("eaten_at", { ascending: false })
      .order("created_at", { ascending: true }),
    client
      .from("meals")
      .select(MEAL_SELECT)
      .eq("user_id", userId)
      .order("eaten_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(RECENT_LIMIT),
    countMeals(),
    Promise.all(MEAL_TIME_ORDER.map((mealTime) => countMeals(mealTime))),
    fetchStreak(client, userId),
  ]);

  for (const result of [week, recent, total, ...distribution]) {
    if (result.error) throw result.error;
  }

  return {
    weekMeals: ((week.data ?? []) as unknown as MealRow[]).map(toMeal),
    recent: ((recent.data ?? []) as unknown as MealRow[]).map(toMeal),
    total: total.count ?? 0,
    distribution: MEAL_TIME_ORDER.map((mealTime, i) => ({
      mealTime,
      count: distribution[i].count ?? 0,
    })),
    streak,
  };
};

// ダッシュボード用のデータを取る。全件は取らず、全期間の数字は DB に数えさせ、
// 直近の数字は直近 7 日間の記録だけから出すので、記録が 1000 件を超えてもずれない。
// 食事が保存されたら（notifyMealsChanged）取り直す
export const useDashboardData = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<DashboardData>(EMPTY);
  const [loading, setLoading] = useState(Boolean(supabase && userId));
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    fetchDashboardData(userId)
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) {
          toaster.create({ title: "食事の取得に失敗しました", type: "error" });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  // 別の画面・コンポーネントで食事が保存されたら取り直す
  useEffect(() => subscribeMealsChanged(refresh), [refresh]);

  return { data, loading, refresh };
};
