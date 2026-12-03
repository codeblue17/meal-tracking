import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { MemoryRouter } from "react-router-dom";
import { MealBalanceSection } from "@/components/dashboard/MealBalanceSection";
import { computeMealBalance } from "@/utils/mealBalance";
import type { MealCategory, MealTime } from "@/types/meal";

const meal = (
  eatenAt: string,
  mealTime: MealTime,
  categories: MealCategory[],
) => ({ eaten_at: eatenAt, meal_time: mealTime, categories });

const FULL: MealCategory[] = ["staple", "main_dish", "side_dish"];

const renderSection = (meals: ReturnType<typeof meal>[]) =>
  render(
    <ChakraProvider value={defaultSystem}>
      <MealBalanceSection
        balance={computeMealBalance(meals)}
        periodLabel="直近7日間"
      />
    </ChakraProvider>,
  );

describe("MealBalanceSection", () => {
  it("そろった食事の割合と内訳を表示する", () => {
    renderSection([
      meal("2026-06-10", "breakfast", ["staple"]),
      meal("2026-06-10", "lunch", FULL),
      meal("2026-06-10", "dinner", FULL),
      meal("2026-06-11", "dinner", ["staple", "main_dish"]),
    ]);

    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("朝・昼・夕 4食のうち 2食")).toBeInTheDocument();
    expect(screen.getByText("0/1食")).toBeInTheDocument();
    expect(screen.getByText("1/2食")).toBeInTheDocument();
    expect(
      screen.getByText("カテゴリーがあった日（2日のうち）"),
    ).toBeInTheDocument();
  });

  it("菓子・嗜好飲料は、そろい具合に含めないことを添えて別に表示する", () => {
    renderSection([meal("2026-06-10", "snack", ["treat"])]);
    expect(
      screen.getByText("菓子・嗜好飲料があった日：1日（そろい具合には含めない）"),
    ).toBeInTheDocument();
    // 朝・昼・夕の記録が無ければ割合は出さない
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("カテゴリー未入力の食事は除いたことを伝える", () => {
    renderSection([
      meal("2026-06-10", "lunch", FULL),
      meal("2026-06-10", "dinner", []),
    ]);
    expect(
      screen.getByText("直近7日間・カテゴリーを付けた食事（カテゴリー未入力の1件は除く）"),
    ).toBeInTheDocument();
  });

  it("カテゴリーを付けた食事が無ければ、付けると表示されることを案内する", () => {
    renderSection([meal("2026-06-10", "lunch", [])]);
    expect(
      screen.getByText(/食事にカテゴリーを付けて記録すると/),
    ).toBeInTheDocument();
    expect(screen.queryByText("時間帯ごと")).not.toBeInTheDocument();
  });
});

describe("MealBalanceSection - 詳しく見る", () => {
  it("detailHref を渡すと、分析ページへのリンクを出す", () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <MemoryRouter>
          <MealBalanceSection
            balance={computeMealBalance([])}
            periodLabel="直近7日間"
            detailHref="/analysis"
          />
        </MemoryRouter>
      </ChakraProvider>,
    );
    expect(screen.getByRole("link", { name: "詳しく見る" })).toHaveAttribute(
      "href",
      "/analysis",
    );
  });

  it("detailHref が無ければリンクを出さない（共有ページ・分析ページ）", () => {
    renderSection([]);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
