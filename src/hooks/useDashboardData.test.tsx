import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { useDashboardData } from "@/hooks/useDashboardData";
import { AuthContext } from "@/hooks/useAuth";
import { notifyMealsChanged } from "@/lib/mealEvents";
import { MEAL_SELECT } from "@/lib/mealQuery";
import { toDateStr } from "@/utils/dateUtils";

type Call = { method: string; args: unknown[] };

// supabase.from("meals") のクエリを再現する。呼ばれたメソッドを記録し、
// resolveQueryMock(calls) の戻り値をそのクエリの結果にする
const { fromMock, queries, resolveQueryMock } = vi.hoisted(() => {
  const queries: Call[][] = [];
  const resolveQueryMock = vi.fn();
  const fromMock = vi.fn(() => {
    const calls: Call[] = [];
    queries.push(calls);
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "gte", "order", "range", "limit"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ method, args });
        return builder;
      };
    }
    builder.then = (
      resolve: (v: unknown) => unknown,
      reject: (e: unknown) => unknown,
    ) => Promise.resolve(resolveQueryMock(calls)).then(resolve, reject);
    return builder;
  });
  return { fromMock, queries, resolveQueryMock };
});

vi.mock("@/lib/supabase", () => ({ supabase: { from: fromMock } }));

const { toasterCreateMock } = vi.hoisted(() => ({
  toasterCreateMock: vi.fn(),
}));

vi.mock("@/components/ui/toaster-instance", () => ({
  toaster: { create: toasterCreateMock },
}));

// 2026-06-11（木）12:00 に固定
const NOW = new Date(2026, 5, 11, 12, 0, 0);

const daysAgo = (n: number) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - n);
  return toDateStr(d);
};

const row = (id: string, eatenAt: string) => ({
  id,
  user_id: "user-1",
  name: `食事${id}`,
  meal_time: "lunch",
  eaten_at: eatenAt,
  memo: null,
  image_path: null,
  created_at: `${eatenAt}T12:00:00Z`,
  meal_category_links: [{ category_code: "staple" }],
});

const argsOf = (calls: Call[], method: string) =>
  calls.filter((c) => c.method === method).map((c) => c.args);
const selectOf = (calls: Call[]) => argsOf(calls, "select")[0] ?? [];
const isHeadCount = (calls: Call[]) =>
  Boolean((selectOf(calls)[1] as { head?: boolean } | undefined)?.head);
const mealTimeOf = (calls: Call[]) =>
  argsOf(calls, "eq").find(([column]) => column === "meal_time")?.[1];

type Results = {
  week?: unknown[];
  recent?: unknown[];
  total?: number;
  byMealTime?: Record<string, number>;
  // 連続記録用の日付の取得。range の開始位置ごとの行
  dateChunks?: Record<number, { eaten_at: string }[]>;
};

const setResults = ({
  week = [],
  recent = [],
  total = 0,
  byMealTime = {},
  dateChunks = {},
}: Results) =>
  resolveQueryMock.mockImplementation((calls: Call[]) => {
    if (isHeadCount(calls)) {
      const mealTime = mealTimeOf(calls) as string | undefined;
      return {
        count: mealTime ? (byMealTime[mealTime] ?? 0) : total,
        error: null,
      };
    }
    if (selectOf(calls)[0] === "eaten_at") {
      const [from] = argsOf(calls, "range")[0] as [number, number];
      return { data: dateChunks[from] ?? [], error: null };
    }
    if (argsOf(calls, "limit").length > 0) return { data: recent, error: null };
    return { data: week, error: null };
  });

const renderUseDashboardData = () => {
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
  return renderHook(() => useDashboardData(), { wrapper });
};

const dateQueries = () =>
  queries.filter((calls) => selectOf(calls)[0] === "eaten_at");

beforeEach(() => {
  vi.clearAllMocks();
  queries.length = 0;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  setResults({});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useDashboardData", () => {
  it("全期間の数字は件数だけを数え、直近 7 日間の記録と最近の 5 件を取る", async () => {
    setResults({
      week: [row("w1", "2026-06-11")],
      recent: [row("r1", "2026-06-11"), row("r2", "2026-05-01")],
      total: 1500,
      byMealTime: { breakfast: 400, lunch: 500, dinner: 450, snack: 150 },
      dateChunks: { 0: [{ eaten_at: "2026-06-11" }, { eaten_at: "2026-06-10" }] },
    });

    const { result } = renderUseDashboardData();
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    const { data } = result.current;
    // 1000 件を超える件数も DB が数えた値をそのまま使う
    expect(data.total).toBe(1500);
    expect(data.distribution).toEqual([
      { mealTime: "breakfast", count: 400 },
      { mealTime: "lunch", count: 500 },
      { mealTime: "dinner", count: 450 },
      { mealTime: "snack", count: 150 },
    ]);
    expect(data.weekMeals.map((m) => m.id)).toEqual(["w1"]);
    expect(data.weekMeals[0].categories).toEqual(["staple"]);
    expect(data.recent.map((m) => m.id)).toEqual(["r1", "r2"]);
    expect(data.streak).toBe(2);

    const weekQuery = queries.find(
      (calls) => argsOf(calls, "gte").length > 0,
    );
    expect(selectOf(weekQuery ?? [])).toEqual([MEAL_SELECT]);
    // 今日を含む 7 日間（6/5〜6/11）
    expect(argsOf(weekQuery ?? [], "gte")).toEqual([["eaten_at", "2026-06-05"]]);

    const recentQuery = queries.find(
      (calls) => argsOf(calls, "limit").length > 0,
    );
    expect(argsOf(recentQuery ?? [], "limit")).toEqual([[5]]);
  });

  it("連続記録は、途切れた日が取得済みの範囲に入れば 1 回で止める", async () => {
    // 1000 行あっても、今日と 5 日前の間に途切れ（昨日）があるので続きは要らない
    const rows = [
      ...Array.from({ length: 500 }, () => ({ eaten_at: daysAgo(0) })),
      ...Array.from({ length: 500 }, () => ({ eaten_at: daysAgo(5) })),
    ];
    setResults({ dateChunks: { 0: rows } });

    const { result } = renderUseDashboardData();
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data.streak).toBe(1);
    expect(dateQueries()).toHaveLength(1);
  });

  it("連続記録が 1 回で取れる範囲を超えて続くときは、途切れが見つかるまで続きを取る", async () => {
    // 今日から 200 日間、毎日 5 件ずつ（ちょうど 1000 行）→ まだ途切れていない
    const firstChunk = Array.from({ length: 200 }, (_, day) =>
      Array.from({ length: 5 }, () => ({ eaten_at: daysAgo(day) })),
    ).flat();
    // 続きは 200〜204 日前の 5 日間で、205 日前で途切れる
    const secondChunk = Array.from({ length: 5 }, (_, i) => ({
      eaten_at: daysAgo(200 + i),
    }));
    setResults({ dateChunks: { 0: firstChunk, 1000: secondChunk } });

    const { result } = renderUseDashboardData();
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data.streak).toBe(205);
    expect(dateQueries().map((calls) => argsOf(calls, "range")[0])).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it("取得に失敗したらエラーを通知し、読み込み中を終える", async () => {
    resolveQueryMock.mockImplementation(() => ({
      data: null,
      count: null,
      error: new Error("boom"),
    }));
    const { result } = renderUseDashboardData();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.total).toBe(0);
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "食事の取得に失敗しました",
      type: "error",
    });
  });

  it("食事が保存されたお知らせを受けると取り直す", async () => {
    const { result } = renderUseDashboardData();
    await waitFor(() => expect(result.current.loading).toBe(false));

    setResults({ total: 3 });
    act(() => notifyMealsChanged());

    await waitFor(() => expect(result.current.data.total).toBe(3));
  });
});
