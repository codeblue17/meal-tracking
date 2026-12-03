import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { useAnalysisMeals } from "@/hooks/useAnalysisMeals";
import { AuthContext } from "@/hooks/useAuth";
import { notifyMealsChanged } from "@/lib/mealEvents";

type Call = { method: string; args: unknown[] };

// supabase.from("meals") のクエリを再現する。range の開始位置ごとに結果を返す
const { fromMock, queries, resultForRangeMock } = vi.hoisted(() => {
  const queries: Call[][] = [];
  const resultForRangeMock = vi.fn();
  const fromMock = vi.fn(() => {
    const calls: Call[] = [];
    queries.push(calls);
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "gte", "lte", "order", "range"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ method, args });
        return builder;
      };
    }
    builder.then = (
      resolve: (v: unknown) => unknown,
      reject: (e: unknown) => unknown,
    ) => {
      const range = calls.find((c) => c.method === "range")?.args[0] as number;
      return Promise.resolve(resultForRangeMock(range)).then(resolve, reject);
    };
    return builder;
  });
  return { fromMock, queries, resultForRangeMock };
});

vi.mock("@/lib/supabase", () => ({ supabase: { from: fromMock } }));

const { toasterCreateMock } = vi.hoisted(() => ({
  toasterCreateMock: vi.fn(),
}));

vi.mock("@/components/ui/toaster-instance", () => ({
  toaster: { create: toasterCreateMock },
}));

const row = (eatenAt: string, codes: string[] = []) => ({
  eaten_at: eatenAt,
  meal_time: "lunch",
  meal_category_links: codes.map((category_code) => ({ category_code })),
});

const renderUseAnalysisMeals = (days = 30) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider
      value={{
        user: { id: "user-1" } as User,
        session: null,
        loading: false,
        signIn: vi.fn(),
        signUp: vi.fn(),
        signOut: vi.fn(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
  return renderHook((d: number) => useAnalysisMeals(d), {
    wrapper,
    initialProps: days,
  });
};

const argsOf = (calls: Call[], method: string) =>
  calls.filter((c) => c.method === method).map((c) => c.args);

beforeEach(() => {
  vi.clearAllMocks();
  queries.length = 0;
  // 2026-06-11（木）に固定
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 11, 12, 0, 0));
  resultForRangeMock.mockReturnValue({ data: [], error: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useAnalysisMeals", () => {
  it("前の期間の初日から今日までの、日付・時間帯・カテゴリーだけを取る", async () => {
    resultForRangeMock.mockReturnValue({
      data: [row("2026-06-10", ["side_dish", "staple"])],
      error: null,
    });
    const { result } = renderUseAnalysisMeals(30);
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    const calls = queries[0];
    expect(argsOf(calls, "select")).toEqual([
      ["eaten_at, meal_time, meal_category_links(category_code)"],
    ]);
    expect(argsOf(calls, "eq")).toEqual([["user_id", "user-1"]]);
    // 前の 30 日（4/13〜5/12）の初日から、今の 30 日（5/13〜6/11）の最終日まで
    expect(argsOf(calls, "gte")).toEqual([["eaten_at", "2026-04-13"]]);
    expect(argsOf(calls, "lte")).toEqual([["eaten_at", "2026-06-11"]]);
    expect(result.current.meals).toEqual([
      {
        eaten_at: "2026-06-10",
        meal_time: "lunch",
        categories: ["staple", "side_dish"],
      },
    ]);
  });

  it("1000 行ちょうど届いたら、続きを取る", async () => {
    resultForRangeMock.mockImplementation((from: number) => ({
      data:
        from === 0
          ? Array.from({ length: 1000 }, () => row("2026-06-01"))
          : [row("2026-06-11")],
      error: null,
    }));
    const { result } = renderUseAnalysisMeals(90);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(queries.map((calls) => argsOf(calls, "range")[0])).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(result.current.meals).toHaveLength(1001);
  });

  it("期間を変えると取り直し、届くまでは前の結果を残して loading にする", async () => {
    resultForRangeMock.mockReturnValue({ data: [row("2026-06-11")], error: null });
    const { result, rerender } = renderUseAnalysisMeals(30);
    await waitFor(() => expect(result.current.loading).toBe(false));

    let resolveNext: (v: unknown) => void = () => {};
    resultForRangeMock.mockReturnValue(
      new Promise((resolve) => {
        resolveNext = resolve;
      }),
    );
    rerender(7);
    expect(result.current.loading).toBe(true);
    expect(result.current.meals).toHaveLength(1);

    await act(async () => {
      resolveNext({ data: [], error: null });
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.meals).toEqual([]);
    expect(argsOf(queries.at(-1) ?? [], "gte")).toEqual([
      ["eaten_at", "2026-05-29"],
    ]);
  });

  it("取得に失敗したらエラーを通知し、読み込み中を終える", async () => {
    resultForRangeMock.mockReturnValue({ data: null, error: new Error("boom") });
    const { result } = renderUseAnalysisMeals();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "食事の取得に失敗しました",
      type: "error",
    });
  });

  it("食事が保存されたお知らせを受けると取り直す", async () => {
    const { result } = renderUseAnalysisMeals();
    await waitFor(() => expect(result.current.loading).toBe(false));

    resultForRangeMock.mockReturnValue({ data: [row("2026-06-11")], error: null });
    act(() => notifyMealsChanged());
    await waitFor(() => expect(result.current.meals).toHaveLength(1));
  });
});
