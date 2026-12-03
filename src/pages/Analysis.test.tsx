import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { Analysis } from "@/pages/Analysis";
import type { AnalysisMeal } from "@/utils/mealAnalysis";
import type { MealCategory, MealTime } from "@/types/meal";

const { useAnalysisMealsMock } = vi.hoisted(() => ({
  useAnalysisMealsMock: vi.fn(),
}));

vi.mock("@/hooks/useAnalysisMeals", () => ({
  useAnalysisMeals: useAnalysisMealsMock,
}));

const meal = (
  eatenAt: string,
  mealTime: MealTime,
  categories: MealCategory[],
): AnalysisMeal => ({ eaten_at: eatenAt, meal_time: mealTime, categories });

const FULL: MealCategory[] = ["staple", "main_dish", "side_dish"];

const renderPage = () =>
  render(
    <ChakraProvider value={defaultSystem}>
      <Analysis />
    </ChakraProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  // 2026-06-11（木）に固定
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 11, 12, 0, 0));
  useAnalysisMealsMock.mockReturnValue({
    meals: [
      // 今の 30 日：昼食 3 食中 1 食、夕食 2 食中 2 食そろった
      meal("2026-06-09", "lunch", ["staple"]),
      meal("2026-06-10", "lunch", ["staple", "main_dish"]),
      meal("2026-06-11", "lunch", FULL),
      meal("2026-06-10", "dinner", FULL),
      meal("2026-06-11", "dinner", FULL),
      // 前の 30 日：2 食中 0 食
      meal("2026-05-01", "dinner", ["staple"]),
      meal("2026-05-02", "dinner", ["staple"]),
    ],
    loading: false,
    loaded: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Analysis", () => {
  it("初期表示は 30 日間で、前の期間との比較・記録した日・入力率を出す", () => {
    renderPage();
    expect(useAnalysisMealsMock).toHaveBeenLastCalledWith(30);
    expect(screen.getByRole("button", { name: "30日間" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // 今 60%（5 食中 3 食）、前 0% → +60pt
    expect(screen.getByText("+60pt")).toBeInTheDocument();
    expect(screen.getByText("3/30日")).toBeInTheDocument();
    // カテゴリーの入力率（7 食中ではなく、今の期間の 5 食すべてに付いている）
    const rateTile = screen.getByText("カテゴリーの入力率").parentElement;
    expect(within(rateTile as HTMLElement).getByText("100%")).toBeInTheDocument();
  });

  it("気づき・推移・時間帯ごとのカテゴリー・食事バランスを表示する", () => {
    renderPage();
    expect(screen.getByText(/前の30日間より、主食・主菜・副菜がそろった食事が60ポイント増えました/)).toBeInTheDocument();
    expect(screen.getByText(/昼食に副菜があったのは 1\/3 食でした/)).toBeInTheDocument();
    expect(screen.getByText("そろった食事の推移")).toBeInTheDocument();
    expect(screen.getByText("直近30日間・カテゴリーを付けた食事")).toBeInTheDocument();

    const table = screen.getByRole("table");
    const lunchRow = within(table).getByText("昼食").closest("tr");
    // 昼食 3 食中、主食は 3 食 → 100%
    expect(within(lunchRow as HTMLElement).getAllByText("100%")).not.toHaveLength(0);
  });

  it("期間を切り替えると、その日数で取り直す", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "7日間" }));
    expect(useAnalysisMealsMock).toHaveBeenLastCalledWith(7);
    expect(screen.getByText("前の7日間と比べて")).toBeInTheDocument();
  });

  it("カテゴリーの入力率が低いときは、付けると正確になることを伝える", () => {
    useAnalysisMealsMock.mockReturnValue({
      meals: [meal("2026-06-11", "lunch", FULL), meal("2026-06-11", "dinner", [])],
      loading: false,
      loaded: true,
    });
    renderPage();
    expect(screen.getByText(/カテゴリーを付けていない食事は分析に入りません/)).toBeInTheDocument();
  });

  it("最初の読み込み中はスピナーだけを出す", () => {
    useAnalysisMealsMock.mockReturnValue({ meals: [], loading: true, loaded: false });
    renderPage();
    expect(screen.queryByText("気づき")).not.toBeInTheDocument();
  });
});
