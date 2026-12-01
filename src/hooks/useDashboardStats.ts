import { useMemo } from "react";
import type { Meal, MealSummary, MealTime } from "@/types/meal";
import { MEAL_TIME_ORDER } from "@/constants/mealTime";
import { toDateStr } from "@/utils/dateUtils";
import { WEEKDAY_LABELS } from "@/constants/date";
import { computeMealBalance } from "@/utils/mealBalance";

/* -------------------------------------------------------------------------- */
/*  集計ヘルパー（純粋関数）                                                    */
/* -------------------------------------------------------------------------- */

const startOfToday = (): Date => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// 今日から過去 n 日ぶんの Date を、古い順に返す
export const lastNDays = (n: number): Date[] => {
  const base = startOfToday();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() - (n - 1 - i));
    return d;
  });
};

// 連続記録集計
// 今日（記録が無ければ昨日）から遡って連続で記録のある日数と、連続が途切れた日（記録が無い最初の日）を返す。
// gapDate は、日付を少しずつ取得して数えるとき（useDashboardData）に取得を止める目印に使う
export const findStreak = (
  recordedDates: Set<string>,
): { streak: number; gapDate: string } => {
  const cursor = startOfToday();
  if (!recordedDates.has(toDateStr(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (recordedDates.has(toDateStr(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { streak, gapDate: toDateStr(cursor) };
};

export const computeStreak = (recordedDates: Set<string>): number =>
  findStreak(recordedDates).streak;

// 時間帯の割合（MEAL_TIME_ORDER 順の件数）。共有ページでも使う
export const countByMealTime = (
  meals: Pick<MealSummary, "meal_time">[],
): { mealTime: MealTime; count: number }[] =>
  MEAL_TIME_ORDER.map((mt) => ({
    mealTime: mt,
    count: meals.filter((m) => m.meal_time === mt).length,
  }));

/* -------------------------------------------------------------------------- */
/*  ダッシュボード集計フック                                                    */
/* -------------------------------------------------------------------------- */

// 直近 7 日間の食事（useDashboardData の weekMeals）から、今日・今週の数字を出す。
// 全期間の数字（累計・時間帯の割合・連続記録）と最近の記録は useDashboardData が DB から取る
export const useDashboardStats = (meals: Meal[]) =>
  useMemo(() => {
    const today = toDateStr(new Date());
    const weekDays = lastNDays(7);
    const weekKeys = new Set(weekDays.map(toDateStr));

    const todayMeals = meals.filter((m) => m.eaten_at === today);
    const weekMeals = meals.filter((m) => weekKeys.has(m.eaten_at));
    const weekTotal = weekMeals.length;

    // 週間アクティビティ（過去7日・古い順）
    const weekly = weekDays.map((d) => {
      const key = toDateStr(d);
      return {
        key,
        weekday: WEEKDAY_LABELS[d.getDay()],
        count: meals.filter((m) => m.eaten_at === key).length,
        isToday: key === today,
      };
    });
    const weeklyMax = Math.max(1, ...weekly.map((w) => w.count));

    // 今日の4スロット
    const todaySlots = MEAL_TIME_ORDER.map((mt) => ({
      mealTime: mt,
      meals: todayMeals
        .filter((m) => m.meal_time === mt)
        .sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
    }));

    return {
      todayCount: todayMeals.length,
      weekTotal,
      weekly,
      weeklyMax,
      // 直近7日間の食事バランス
      balance: computeMealBalance(weekMeals),
      todaySlots,
    };
  }, [meals]);
