import type { MealCategory, MealSummary, MealTime } from "@/types/meal";
import { MEAL_TIME_META, MEAL_TIME_ORDER } from "@/constants/mealTime";
import {
  BALANCED_MEAL_CATEGORIES,
  MEAL_CATEGORY_META,
  MEAL_CATEGORY_ORDER,
} from "@/constants/mealCategory";
import { computeMealBalance } from "@/utils/mealBalance";
import type { MealBalance } from "@/utils/mealBalance";
import { fromDateStr, toDateStr } from "@/utils/dateUtils";

// 分析に使う項目（食事名・メモ・写真は使わない）
export type AnalysisMeal = Pick<
  MealSummary,
  "eaten_at" | "meal_time" | "categories"
>;

// 分析できる期間（今日を含む直近 n 日）
export const ANALYSIS_PERIODS = [7, 30, 90] as const;
export type AnalysisPeriod = (typeof ANALYSIS_PERIODS)[number];

// YYYY-MM-DD の両端を含む範囲
export type DateRange = { start: string; end: string };

const addDays = (dateStr: string, days: number): string => {
  const d = fromDateStr(dateStr);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
};

// 今日を含む直近 days 日（current）と、その直前の同じ長さの期間（previous）
export const getAnalysisRanges = (
  days: number,
  today: Date = new Date(),
): { current: DateRange; previous: DateRange } => {
  const end = toDateStr(today);
  const start = addDays(end, -(days - 1));
  return {
    current: { start, end },
    previous: { start: addDays(start, -days), end: addDays(start, -1) },
  };
};

export const inRange = (meal: AnalysisMeal, { start, end }: DateRange) =>
  meal.eaten_at >= start && meal.eaten_at <= end;

const isBalanced = (categories: MealCategory[]) =>
  BALANCED_MEAL_CATEGORIES.every((c) => categories.includes(c));

const formatMonthDay = (dateStr: string) => {
  const d = fromDateStr(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

export type TrendBucket = {
  key: string;
  // 棒の下に出すラベル（日ごとなら「12/3」、週ごとなら「11/27〜」）
  label: string;
  range: DateRange;
  // カテゴリーを付けた朝食・昼食・夕食の数と、そのうちそろった数
  mainMealCount: number;
  balancedCount: number;
  // 朝・昼・夕の記録が無い区間は null
  ratio: number | null;
};

// そろい具合の推移。7 日以下なら日ごと、それより長ければ期間の初日から 7 日ずつ区切る
// （最後の区間は 7 日に満たないことがある）
export const computeBalanceTrend = (
  meals: AnalysisMeal[],
  range: DateRange,
): TrendBucket[] => {
  const totalDays =
    Math.round(
      (fromDateStr(range.end).getTime() - fromDateStr(range.start).getTime()) /
        86_400_000,
    ) + 1;
  const size = totalDays <= 7 ? 1 : 7;

  const buckets: TrendBucket[] = [];
  for (let offset = 0; offset < totalDays; offset += size) {
    const start = addDays(range.start, offset);
    const end = addDays(range.start, Math.min(offset + size, totalDays) - 1);
    const mains = meals.filter(
      (m) =>
        inRange(m, { start, end }) &&
        m.categories.length > 0 &&
        MEAL_TIME_META[m.meal_time].isMainMeal,
    );
    const balancedCount = mains.filter((m) => isBalanced(m.categories)).length;
    buckets.push({
      key: start,
      label: size === 1 ? formatMonthDay(start) : `${formatMonthDay(start)}〜`,
      range: { start, end },
      mainMealCount: mains.length,
      balancedCount,
      ratio: mains.length > 0 ? balancedCount / mains.length : null,
    });
  }
  return buckets;
};

export type CategoryByMealTimeRow = {
  mealTime: MealTime;
  // カテゴリーを付けたその時間帯の食事の数
  total: number;
  // カテゴリーごとに、それが付いた食事の数（MEAL_CATEGORY_ORDER 順）
  cells: { category: MealCategory; count: number }[];
};

// 時間帯 × カテゴリー：どの時間帯にどのカテゴリーがどれだけ入っているか
export const computeCategoryByMealTime = (
  meals: AnalysisMeal[],
): CategoryByMealTimeRow[] =>
  MEAL_TIME_ORDER.map((mealTime) => {
    const ofTime = meals.filter(
      (m) => m.meal_time === mealTime && m.categories.length > 0,
    );
    return {
      mealTime,
      total: ofTime.length,
      cells: MEAL_CATEGORY_ORDER.map((category) => ({
        category,
        count: ofTime.filter((m) => m.categories.includes(category)).length,
      })),
    };
  });

const balancedRatio = (balance: MealBalance) =>
  balance.mainMealCount > 0
    ? balance.balancedCount / balance.mainMealCount
    : null;

// 割合（0〜1）を四捨五入した % の整数にする
export const toPercent = (ratio: number) => Math.round(ratio * 100);

export type MealAnalysis = {
  days: number;
  ranges: { current: DateRange; previous: DateRange };
  balance: MealBalance;
  // 前の期間と比べた、そろった食事の割合の差（% ポイント）。どちらかに朝・昼・夕が無ければ null
  previousRatio: number | null;
  ratioDiffPoints: number | null;
  // 期間内に記録がある日数と、記録した食事のうちカテゴリーを付けた割合（記録が無ければ null）
  recordedDays: number;
  mealCount: number;
  categorizedRatio: number | null;
  trend: TrendBucket[];
  byMealTime: CategoryByMealTimeRow[];
  insights: string[];
};

// 「気づき」が出る最低限の件数（少なすぎる記録から決めつけない）
const MIN_MEALS_FOR_TIME_INSIGHT = 3;
// 前の期間との差を「変化」として伝える幅（% ポイント）
const NOTABLE_DIFF_POINTS = 5;

// 集計結果から、決まったルールで最大 3 つの「気づき」を作る（AI は使わない）
export const buildInsights = ({
  days,
  balance,
  ratioDiffPoints,
  byMealTime,
}: Pick<
  MealAnalysis,
  "days" | "balance" | "ratioDiffPoints" | "byMealTime"
>): string[] => {
  const insights: string[] = [];
  const ratio = balancedRatio(balance);
  if (ratio === null) return insights;

  // 1. 前の期間からの変化
  if (ratioDiffPoints !== null && ratioDiffPoints >= NOTABLE_DIFF_POINTS) {
    insights.push(
      `前の${days}日間より、主食・主菜・副菜がそろった食事が${ratioDiffPoints}ポイント増えました。`,
    );
  } else if (
    ratioDiffPoints !== null &&
    ratioDiffPoints <= -NOTABLE_DIFF_POINTS
  ) {
    insights.push(
      `前の${days}日間より、主食・主菜・副菜がそろった食事が${-ratioDiffPoints}ポイント減りました。`,
    );
  }

  // 2. いちばんそろいにくい時間帯と、そこで足りないもの
  const weakest = balance.byMealTime
    .filter((t) => t.total >= MIN_MEALS_FOR_TIME_INSIGHT)
    .map((t) => ({ ...t, ratio: t.balanced / t.total }))
    .sort((a, b) => a.ratio - b.ratio)[0];
  if (weakest && weakest.ratio < 0.5) {
    const row = byMealTime.find((r) => r.mealTime === weakest.mealTime);
    const missing = BALANCED_MEAL_CATEGORIES.map((category) => ({
      category,
      count: row?.cells.find((c) => c.category === category)?.count ?? 0,
    })).sort((a, b) => a.count - b.count)[0];
    const timeLabel = MEAL_TIME_META[weakest.mealTime].label;
    const meta = MEAL_CATEGORY_META[missing.category];
    insights.push(
      `${timeLabel}に${meta.label}があったのは ${missing.count}/${weakest.total} 食でした。${meta.example}を一品足すと、${timeLabel}もそろいやすくなります。`,
    );
  }

  // 3. 菓子・嗜好飲料が多い、または主食・主菜・副菜以外で少ないカテゴリー
  const categorizedDays = balance.categorizedDays;
  const treat = balance.categoryDays.find((c) => c.category === "treat");
  if (treat && categorizedDays > 0 && treat.days / categorizedDays >= 0.5) {
    insights.push(
      `菓子・嗜好飲料があった日が ${treat.days}/${categorizedDays} 日ありました。`,
    );
  } else {
    const scarce = balance.categoryDays
      .filter(
        (c) =>
          MEAL_CATEGORY_META[c.category].isBalanceTarget &&
          !BALANCED_MEAL_CATEGORIES.includes(c.category),
      )
      .sort((a, b) => a.days - b.days)[0];
    if (scarce && categorizedDays > 0 && scarce.days / categorizedDays < 0.3) {
      insights.push(
        `${MEAL_CATEGORY_META[scarce.category].label}があった日は ${scarce.days}/${categorizedDays} 日でした。`,
      );
    }
  }

  // どれにも当てはまらず、よくそろっているとき
  if (insights.length === 0 && ratio >= 0.7) {
    insights.push(
      "主食・主菜・副菜がよくそろっています。この調子で続けましょう。",
    );
  }
  return insights.slice(0, 3);
};

// 分析ページの集計。meals は前の期間と今の期間の両方を含めて渡す（範囲外は無視する）
export const analyzeMeals = (
  meals: AnalysisMeal[],
  days: number,
  today: Date = new Date(),
): MealAnalysis => {
  const ranges = getAnalysisRanges(days, today);
  const current = meals.filter((m) => inRange(m, ranges.current));
  const previous = meals.filter((m) => inRange(m, ranges.previous));

  const balance = computeMealBalance(current);
  const currentRatio = balancedRatio(balance);
  const previousRatio = balancedRatio(computeMealBalance(previous));
  const ratioDiffPoints =
    currentRatio !== null && previousRatio !== null
      ? toPercent(currentRatio) - toPercent(previousRatio)
      : null;
  const byMealTime = computeCategoryByMealTime(current);
  const categorized = current.filter((m) => m.categories.length > 0).length;

  return {
    days,
    ranges,
    balance,
    previousRatio,
    ratioDiffPoints,
    recordedDays: new Set(current.map((m) => m.eaten_at)).size,
    mealCount: current.length,
    categorizedRatio: current.length > 0 ? categorized / current.length : null,
    trend: computeBalanceTrend(current, ranges.current),
    byMealTime,
    insights: buildInsights({ days, balance, ratioDiffPoints, byMealTime }),
  };
};
