import { describe, it, expect } from "vitest";
import { computeMealBalance } from "@/utils/mealBalance";
import type { MealCategory, MealTime } from "@/types/meal";

const meal = (
  eatenAt: string,
  mealTime: MealTime,
  categories: MealCategory[],
) => ({ eaten_at: eatenAt, meal_time: mealTime, categories });

const FULL: MealCategory[] = ["staple", "main_dish", "side_dish"];

describe("computeMealBalance", () => {
  it("主食・主菜・副菜がすべて付いた朝食・昼食・夕食を「そろった食事」と数える", () => {
    const balance = computeMealBalance([
      meal("2026-06-10", "breakfast", ["staple", "dairy"]),
      meal("2026-06-10", "lunch", [...FULL, "fruit"]),
      meal("2026-06-10", "dinner", FULL),
      meal("2026-06-11", "dinner", ["staple", "main_dish"]),
    ]);

    expect(balance.mainMealCount).toBe(4);
    expect(balance.balancedCount).toBe(2);
    expect(balance.byMealTime).toEqual([
      { mealTime: "breakfast", total: 1, balanced: 0 },
      { mealTime: "lunch", total: 1, balanced: 1 },
      { mealTime: "dinner", total: 2, balanced: 1 },
    ]);
  });

  it("間食はそろい具合に数えないが、カテゴリーが付いた日数には数える", () => {
    const balance = computeMealBalance([
      meal("2026-06-10", "snack", FULL),
      meal("2026-06-11", "snack", ["fruit"]),
    ]);

    expect(balance.mainMealCount).toBe(0);
    expect(balance.balancedCount).toBe(0);
    expect(balance.categorizedDays).toBe(2);
    expect(
      balance.categoryDays.find((c) => c.category === "fruit")?.days,
    ).toBe(1);
  });

  it("カテゴリーごとに、それが付いた日数を表示順で数える（同じ日に何回あっても 1 日）", () => {
    const balance = computeMealBalance([
      meal("2026-06-10", "breakfast", ["staple"]),
      meal("2026-06-10", "lunch", ["staple", "side_dish"]),
      meal("2026-06-11", "dinner", ["staple", "treat"]),
    ]);

    expect(balance.categorizedDays).toBe(2);
    expect(balance.categoryDays).toEqual([
      { category: "staple", days: 2 },
      { category: "main_dish", days: 0 },
      { category: "side_dish", days: 1 },
      { category: "dairy", days: 0 },
      { category: "fruit", days: 0 },
      { category: "fermented", days: 0 },
      { category: "treat", days: 1 },
    ]);
  });

  it("カテゴリーを付けていない食事はどの数にも含めず、件数だけ返す", () => {
    const balance = computeMealBalance([
      meal("2026-06-10", "lunch", []),
      meal("2026-06-11", "dinner", []),
      meal("2026-06-11", "breakfast", FULL),
    ]);

    expect(balance.uncategorizedCount).toBe(2);
    expect(balance.mainMealCount).toBe(1);
    expect(balance.balancedCount).toBe(1);
    expect(balance.categorizedDays).toBe(1);
  });

  it("食事が無ければすべて 0", () => {
    const balance = computeMealBalance([]);
    expect(balance.mainMealCount).toBe(0);
    expect(balance.categorizedDays).toBe(0);
    expect(balance.uncategorizedCount).toBe(0);
    expect(balance.categoryDays.every((c) => c.days === 0)).toBe(true);
  });
});
