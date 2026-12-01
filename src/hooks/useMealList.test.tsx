import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { useMealList } from "@/hooks/useMealList";
import type { MealListQuery } from "@/hooks/useMealList";
import { AuthContext } from "@/hooks/useAuth";
import { notifyMealsChanged } from "@/lib/mealEvents";
import { MEAL_SELECT } from "@/lib/mealQuery";

type Call = { method: string; args: unknown[] };

// supabase.from("meals") のクエリを再現する。呼ばれたメソッドを記録し、
// select(..., { head: true }) の件数だけのクエリと、一覧のクエリで別の結果を返す
const { fromMock, queries, listResultMock, totalResultMock } = vi.hoisted(() => {
  const queries: Call[][] = [];
  const listResultMock = vi.fn();
  const totalResultMock = vi.fn();
  const fromMock = vi.fn(() => {
    const calls: Call[] = [];
    queries.push(calls);
    let headOnly = false;
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "gte", "lt", "order", "range"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ method, args });
        if (method === "select") {
          headOnly = Boolean((args[1] as { head?: boolean } | undefined)?.head);
        }
        return builder;
      };
    }
    builder.then = (
      resolve: (v: unknown) => unknown,
      reject: (e: unknown) => unknown,
    ) =>
      Promise.resolve(headOnly ? totalResultMock() : listResultMock()).then(
        resolve,
        reject,
      );
    return builder;
  });
  return { fromMock, queries, listResultMock, totalResultMock };
});

vi.mock("@/lib/supabase", () => ({ supabase: { from: fromMock } }));

const { toasterCreateMock } = vi.hoisted(() => ({
  toasterCreateMock: vi.fn(),
}));

vi.mock("@/components/ui/toaster-instance", () => ({
  toaster: { create: toasterCreateMock },
}));

const row = (id: string, categories: string[] = []) => ({
  id,
  user_id: "user-1",
  name: `食事${id}`,
  meal_time: "lunch",
  eaten_at: "2026-12-01",
  memo: null,
  image_path: null,
  created_at: "2026-12-01T12:00:00Z",
  meal_category_links: categories.map((category_code) => ({ category_code })),
});

const BASE_QUERY: MealListQuery = {
  mealTime: "all",
  month: "",
  sortOrder: "desc",
  page: 1,
  pageSize: 10,
};

const renderUseMealList = (query: MealListQuery = BASE_QUERY) => {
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
  return renderHook((q: MealListQuery) => useMealList(q), {
    wrapper,
    initialProps: query,
  });
};

// 一覧のクエリ（件数だけのクエリではない方）で呼ばれたメソッド
const listCalls = () =>
  queries.filter(
    (calls) =>
      !(calls[0]?.args[1] as { head?: boolean } | undefined)?.head,
  );
const lastListCalls = () => listCalls().at(-1) ?? [];
const callsOf = (calls: Call[], method: string) =>
  calls.filter((c) => c.method === method).map((c) => c.args);

beforeEach(() => {
  vi.clearAllMocks();
  queries.length = 0;
  listResultMock.mockReturnValue({ data: [], count: 0, error: null });
  totalResultMock.mockReturnValue({ count: 0, error: null });
});

describe("useMealList", () => {
  it("1 ページ分だけを、日付 → 時間帯 → 登録順で DB 側で並べて取得する", async () => {
    listResultMock.mockReturnValue({
      data: [row("1", ["side_dish", "staple"]), row("2")],
      count: 23,
      error: null,
    });
    totalResultMock.mockReturnValue({ count: 40, error: null });

    const { result } = renderUseMealList();
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    const calls = lastListCalls();
    expect(callsOf(calls, "select")).toEqual([
      [MEAL_SELECT, { count: "exact" }],
    ]);
    expect(callsOf(calls, "eq")).toEqual([["user_id", "user-1"]]);
    expect(callsOf(calls, "order")).toEqual([
      ["eaten_at", { ascending: false }],
      ["meal_time_order", { ascending: true }],
      ["created_at", { ascending: true }],
      ["id", { ascending: true }],
    ]);
    expect(callsOf(calls, "range")).toEqual([[0, 9]]);

    expect(result.current.meals.map((m) => m.id)).toEqual(["1", "2"]);
    expect(result.current.meals[0].categories).toEqual(["staple", "side_dish"]);
    expect(result.current.count).toBe(23);
    expect(result.current.totalCount).toBe(40);
    expect(result.current.loaded).toBe(true);
  });

  it("時間帯・表示月で絞り込み、古い順・2 ページ目を取得する", async () => {
    const { result } = renderUseMealList({
      mealTime: "lunch",
      month: "2026-12",
      sortOrder: "asc",
      page: 2,
      pageSize: 10,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    const calls = lastListCalls();
    expect(callsOf(calls, "eq")).toEqual([
      ["user_id", "user-1"],
      ["meal_time", "lunch"],
    ]);
    // 月初〜翌月初の手前（年をまたぐ）
    expect(callsOf(calls, "gte")).toEqual([["eaten_at", "2026-12-01"]]);
    expect(callsOf(calls, "lt")).toEqual([["eaten_at", "2027-01-01"]]);
    expect(callsOf(calls, "order")[0]).toEqual(["eaten_at", { ascending: true }]);
    expect(callsOf(calls, "range")).toEqual([[10, 19]]);
  });

  it("総件数は絞り込みに関係なく、件数だけを数える", async () => {
    const { result } = renderUseMealList({ ...BASE_QUERY, mealTime: "dinner" });
    await waitFor(() => expect(result.current.loading).toBe(false));

    const totalQuery = queries.find(
      (calls) => (calls[0]?.args[1] as { head?: boolean } | undefined)?.head,
    );
    expect(totalQuery).toEqual([
      { method: "select", args: ["id", { count: "exact", head: true }] },
      { method: "eq", args: ["user_id", "user-1"] },
    ]);
  });

  it("条件を変えると取り直し、届くまでは前の結果を残して loading にする", async () => {
    listResultMock.mockReturnValue({ data: [row("1")], count: 1, error: null });
    const { result, rerender } = renderUseMealList();
    await waitFor(() => expect(result.current.loading).toBe(false));

    let resolvePage2: (v: unknown) => void = () => {};
    listResultMock.mockReturnValue(
      new Promise((resolve) => {
        resolvePage2 = resolve;
      }),
    );
    rerender({ ...BASE_QUERY, page: 2 });

    expect(result.current.loading).toBe(true);
    expect(result.current.meals.map((m) => m.id)).toEqual(["1"]);

    await act(async () => {
      resolvePage2({ data: [row("11")], count: 11, error: null });
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.meals.map((m) => m.id)).toEqual(["11"]);
  });

  it("古い条件の応答が後から届いても、新しい条件の結果を上書きしない", async () => {
    let resolveOld: (v: unknown) => void = () => {};
    listResultMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    );
    const { result, rerender } = renderUseMealList();

    listResultMock.mockReturnValue({ data: [row("new")], count: 1, error: null });
    rerender({ ...BASE_QUERY, mealTime: "lunch" });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      resolveOld({ data: [row("old")], count: 1, error: null });
    });
    expect(result.current.meals.map((m) => m.id)).toEqual(["new"]);
  });

  it("取得に失敗したらエラーを通知し、読み込み中を終える", async () => {
    listResultMock.mockReturnValue({
      data: null,
      count: null,
      error: new Error("boom"),
    });
    const { result } = renderUseMealList();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.meals).toEqual([]);
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "食事の取得に失敗しました",
      type: "error",
    });
  });

  it("食事が保存されたお知らせを受けると、表示中のページを取り直す", async () => {
    const { result } = renderUseMealList();
    await waitFor(() => expect(result.current.loading).toBe(false));
    const before = listCalls().length;

    listResultMock.mockReturnValue({ data: [row("1")], count: 1, error: null });
    act(() => notifyMealsChanged());

    await waitFor(() =>
      expect(result.current.meals.map((m) => m.id)).toEqual(["1"]),
    );
    expect(listCalls().length).toBe(before + 1);
  });
});
