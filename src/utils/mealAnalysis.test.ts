import { describe, it, expect } from "vitest";
import {
  analyzeMeals,
  buildInsights,
  computeBalanceTrend,
  computeCategoryByMealTime,
  getAnalysisRanges,
} from "@/utils/mealAnalysis";
import type { AnalysisMeal } from "@/utils/mealAnalysis";
import { computeMealBalance } from "@/utils/mealBalance";
import type { MealCategory, MealTime } from "@/types/meal";

// 2026-06-11（木）を「今日」とする
const TODAY = new Date(2026, 5, 11, 12, 0, 0);

const meal = (
  eatenAt: string,
  mealTime: MealTime,
  categories: MealCategory[],
): AnalysisMeal => ({ eaten_at: eatenAt, meal_time: mealTime, categories });

const FULL: MealCategory[] = ["staple", "main_dish", "side_dish"];

describe("getAnalysisRanges", () => {
  it("今日を含む直近 n 日と、その直前の同じ長さの期間を返す", () => {
    expect(getAnalysisRanges(7, TODAY)).toEqual({
      current: { start: "2026-06-05", end: "2026-06-11" },
      previous: { start: "2026-05-29", end: "2026-06-04" },
    });
  });

  it("月・年をまたいでも数える", () => {
    expect(getAnalysisRanges(30, new Date(2026, 0, 10))).toEqual({
      current: { start: "2025-12-12", end: "2026-01-10" },
      previous: { start: "2025-11-12", end: "2025-12-11" },
    });
  });
});

describe("computeBalanceTrend", () => {
  it("7 日以下は日ごとに、朝・昼・夕でそろった割合を出す（記録が無い日は null）", () => {
    const trend = computeBalanceTrend(
      [
        meal("2026-06-10", "lunch", FULL),
        meal("2026-06-10", "dinner", ["staple"]),
        meal("2026-06-10", "snack", FULL), // 間食は数えない
        meal("2026-06-11", "lunch", []), // カテゴリー未入力は数えない
      ],
      { start: "2026-06-09", end: "2026-06-11" },
    );
    expect(trend.map((b) => [b.label, b.balancedCount, b.mainMealCount, b.ratio])).toEqual([
      ["6/9", 0, 0, null],
      ["6/10", 1, 2, 0.5],
      ["6/11", 0, 0, null],
    ]);
  });

  it("8 日以上は初日から 7 日ずつ区切り、最後は端数の区間になる", () => {
    const trend = computeBalanceTrend(
      [meal("2026-05-13", "dinner", FULL), meal("2026-06-11", "dinner", ["staple"])],
      { start: "2026-05-13", end: "2026-06-11" }, // 30 日
    );
    expect(trend.map((b) => [b.label, b.range.end])).toEqual([
      ["5/13〜", "2026-05-19"],
      ["5/20〜", "2026-05-26"],
      ["5/27〜", "2026-06-02"],
      ["6/3〜", "2026-06-09"],
      ["6/10〜", "2026-06-11"],
    ]);
    expect(trend[0].ratio).toBe(1);
    expect(trend[4].ratio).toBe(0);
  });
});

describe("computeCategoryByMealTime", () => {
  it("時間帯ごとに、カテゴリーが付いた食事の数を数える", () => {
    const rows = computeCategoryByMealTime([
      meal("2026-06-10", "breakfast", ["staple", "fermented"]),
      meal("2026-06-11", "breakfast", ["staple", "dairy"]),
      meal("2026-06-11", "lunch", []), // 未入力は数えない
    ]);
    const breakfast = rows.find((r) => r.mealTime === "breakfast");
    expect(breakfast?.total).toBe(2);
    expect(breakfast?.cells.find((c) => c.category === "staple")?.count).toBe(2);
    expect(breakfast?.cells.find((c) => c.category === "fermented")?.count).toBe(1);
    expect(rows.find((r) => r.mealTime === "lunch")?.total).toBe(0);
    expect(rows.map((r) => r.mealTime)).toEqual([
      "breakfast",
      "lunch",
      "dinner",
      "snack",
    ]);
  });
});

describe("analyzeMeals", () => {
  it("今の期間と前の期間を分けて集計し、そろった割合の差をポイントで出す", () => {
    const analysis = analyzeMeals(
      [
        // 今の 7 日間（6/5〜6/11）：2 食中 2 食そろった
        meal("2026-06-10", "lunch", FULL),
        meal("2026-06-11", "dinner", FULL),
        meal("2026-06-11", "snack", ["treat"]),
        // 前の 7 日間（5/29〜6/4）：2 食中 1 食
        meal("2026-06-01", "lunch", FULL),
        meal("2026-06-02", "dinner", ["staple"]),
        // どちらの期間でもない
        meal("2026-05-01", "dinner", FULL),
      ],
      7,
      TODAY,
    );

    expect(analysis.balance.mainMealCount).toBe(2);
    expect(analysis.balance.balancedCount).toBe(2);
    expect(analysis.previousRatio).toBe(0.5);
    expect(analysis.ratioDiffPoints).toBe(50);
    expect(analysis.recordedDays).toBe(2);
    expect(analysis.mealCount).toBe(3);
    expect(analysis.categorizedRatio).toBe(1);
    expect(analysis.trend).toHaveLength(7);
  });

  it("前の期間に朝・昼・夕が無ければ差は出さない", () => {
    const analysis = analyzeMeals([meal("2026-06-11", "lunch", FULL)], 30, TODAY);
    expect(analysis.previousRatio).toBeNull();
    expect(analysis.ratioDiffPoints).toBeNull();
  });

  it("記録が無ければ件数は 0、カテゴリーの入力率は null", () => {
    const analysis = analyzeMeals([], 30, TODAY);
    expect(analysis.mealCount).toBe(0);
    expect(analysis.categorizedRatio).toBeNull();
    expect(analysis.insights).toEqual([]);
  });

  it("カテゴリーを付けた食事の割合を出す", () => {
    const analysis = analyzeMeals(
      [meal("2026-06-11", "lunch", FULL), meal("2026-06-11", "dinner", [])],
      7,
      TODAY,
    );
    expect(analysis.categorizedRatio).toBe(0.5);
  });
});

describe("buildInsights", () => {
  const insightsFor = (meals: AnalysisMeal[], ratioDiffPoints: number | null = null) =>
    buildInsights({
      days: 30,
      balance: computeMealBalance(meals),
      ratioDiffPoints,
      byMealTime: computeCategoryByMealTime(meals),
    });

  it("前の期間より 5 ポイント以上増えた・減ったら伝える", () => {
    const meals = [meal("2026-06-11", "dinner", FULL)];
    expect(insightsFor(meals, 8)[0]).toBe(
      "前の30日間より、主食・主菜・副菜がそろった食事が8ポイント増えました。",
    );
    expect(insightsFor(meals, -6)[0]).toBe(
      "前の30日間より、主食・主菜・副菜がそろった食事が6ポイント減りました。",
    );
    expect(insightsFor(meals, 4)).not.toContainEqual(
      expect.stringContaining("ポイント"),
    );
  });

  it("いちばんそろいにくい時間帯と、そこで最も少ないものを例と一緒に伝える", () => {
    const meals = [
      meal("2026-06-09", "lunch", ["staple", "main_dish"]),
      meal("2026-06-10", "lunch", ["staple"]),
      meal("2026-06-11", "lunch", FULL),
      meal("2026-06-11", "dinner", FULL),
    ];
    expect(insightsFor(meals)).toContain(
      "昼食に副菜があったのは 1/3 食でした。野菜・きのこ・いも・海藻の料理を一品足すと、昼食もそろいやすくなります。",
    );
  });

  it("記録が 3 食未満の時間帯からは決めつけない", () => {
    const meals = [
      meal("2026-06-10", "lunch", ["staple"]),
      meal("2026-06-11", "lunch", ["staple"]),
    ];
    expect(insightsFor(meals).join()).not.toContain("昼食に");
  });

  it("菓子・嗜好飲料が半分以上の日にあれば伝える", () => {
    const meals = [
      meal("2026-06-10", "snack", ["treat"]),
      meal("2026-06-10", "dinner", FULL),
      meal("2026-06-11", "dinner", FULL),
    ];
    expect(insightsFor(meals)).toContain(
      "菓子・嗜好飲料があった日が 1/2 日ありました。",
    );
  });

  it("主食・主菜・副菜以外で少ないカテゴリーを伝える", () => {
    const meals = [
      meal("2026-06-10", "dinner", [...FULL, "dairy", "fermented"]),
      meal("2026-06-11", "dinner", [...FULL, "dairy", "fermented"]),
    ];
    expect(insightsFor(meals)).toContain("果物があった日は 0/2 日でした。");
  });

  it("よくそろっていて他に伝えることが無ければ、ほめる", () => {
    const meals = [
      meal("2026-06-10", "dinner", [...FULL, "dairy", "fruit", "fermented"]),
      meal("2026-06-11", "dinner", [...FULL, "dairy", "fruit", "fermented"]),
    ];
    expect(insightsFor(meals)).toEqual([
      "主食・主菜・副菜がよくそろっています。この調子で続けましょう。",
    ]);
  });

  it("朝・昼・夕の記録が無ければ何も出さない", () => {
    expect(insightsFor([meal("2026-06-11", "snack", ["treat"])])).toEqual([]);
  });
});
