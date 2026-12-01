import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { useSaveMeal } from "@/hooks/useSaveMeal";
import type { MealFormValues } from "@/hooks/useSaveMeal";
import { AuthContext } from "@/hooks/useAuth";
import type { AuthContextType } from "@/hooks/useAuth";
import type { Meal } from "@/types/meal";
import { subscribeMealsChanged } from "@/lib/mealEvents";

// supabase.rpc("save_meal", ...) を再現する
const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: rpcMock },
}));

// save_meal に渡した引数（2番目の引数）
const lastRpcArgs = () => rpcMock.mock.lastCall?.[1];

const { uploadMealImageMock, deleteMealImageMock } = vi.hoisted(() => ({
  uploadMealImageMock: vi.fn(),
  deleteMealImageMock: vi.fn(),
}));

vi.mock("@/utils/imageUpload", () => ({
  uploadMealImage: uploadMealImageMock,
  deleteMealImage: deleteMealImageMock,
}));

const { toasterCreateMock } = vi.hoisted(() => ({
  toasterCreateMock: vi.fn(),
}));

vi.mock("@/components/ui/toaster-instance", () => ({
  toaster: { create: toasterCreateMock },
}));

const renderUseSaveMeal = (initialMeal?: Meal) => {
  const authValue: AuthContextType = {
    user: { id: "user-1" } as User,
    session: null,
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
  );
  return renderHook(() => useSaveMeal(initialMeal), { wrapper });
};

const values = (overrides: Partial<MealFormValues> = {}): MealFormValues => ({
  name: "  鶏むね肉の定食  ",
  mealTime: "lunch",
  eatenDate: new Date(2026, 5, 11),
  memo: "",
  categories: [],
  imageFile: null,
  removeExistingImage: false,
  ...overrides,
});

const existingMeal: Meal = {
  id: "meal-1",
  user_id: "user-1",
  name: "朝ごはん",
  meal_time: "breakfast",
  eaten_at: "2026-06-10",
  memo: "メモ",
  image_path: "user-1/old.jpg",
  created_at: "2026-06-10T08:00:00Z",
  categories: ["staple"],
};

const save = async (
  result: { current: ReturnType<typeof useSaveMeal> },
  v: MealFormValues,
) => {
  let saved = false;
  await act(async () => {
    saved = await result.current.saveMeal(v);
  });
  return saved;
};

beforeEach(() => {
  vi.clearAllMocks();
  rpcMock.mockResolvedValue({ data: "meal-1", error: null });
  uploadMealImageMock.mockResolvedValue("user-1/new.jpg");
  deleteMealImageMock.mockResolvedValue(undefined);
});

describe("useSaveMeal - 新規登録", () => {
  it("入力値を整えて登録し、true を返す", async () => {
    const { result } = renderUseSaveMeal();
    const saved = await save(result, values());

    expect(saved).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("save_meal", {
      p_meal_id: null,
      p_name: "鶏むね肉の定食",
      p_meal_time: "lunch",
      p_eaten_at: "2026-06-11",
      p_memo: null,
      p_image_path: null,
      p_category_codes: [],
    });
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "食事を記録しました",
      type: "success",
    });
    expect(result.current.saving).toBe(false);
  });

  it("画像を選んでいればアップロードしたパスで登録する", async () => {
    const { result } = renderUseSaveMeal();
    const file = new File(["x"], "meal.png", { type: "image/png" });
    await save(result, values({ imageFile: file }));

    expect(uploadMealImageMock).toHaveBeenCalledWith("user-1", file);
    expect(lastRpcArgs()).toMatchObject({ p_image_path: "user-1/new.jpg" });
  });

  it("選んだカテゴリーを一緒に保存する", async () => {
    const { result } = renderUseSaveMeal();
    await save(result, values({ categories: ["staple", "main_dish"] }));

    expect(lastRpcArgs()).toMatchObject({
      p_category_codes: ["staple", "main_dish"],
    });
  });

  it("入力チェックに失敗したら保存せず false を返す", async () => {
    const { result } = renderUseSaveMeal();
    const saved = await save(result, values({ name: "   " }));

    expect(saved).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "食事名を入力してください",
      type: "error",
    });
  });

  it("登録に失敗したらエラーを通知して false を返す", async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error("boom") });
    const { result } = renderUseSaveMeal();
    const saved = await save(result, values());

    expect(saved).toBe(false);
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "記録に失敗しました",
      type: "error",
    });
    expect(result.current.saving).toBe(false);
  });
});

describe("useSaveMeal - 更新", () => {
  it("対象の食事を更新し、画像を変えていなければ削除しない", async () => {
    const { result } = renderUseSaveMeal(existingMeal);
    const saved = await save(result, values({ memo: " 追記 " }));

    expect(saved).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("save_meal", {
      p_meal_id: "meal-1",
      p_name: "鶏むね肉の定食",
      p_meal_time: "lunch",
      p_eaten_at: "2026-06-11",
      p_memo: "追記",
      p_image_path: "user-1/old.jpg",
      p_category_codes: [],
    });
    expect(deleteMealImageMock).not.toHaveBeenCalled();
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "食事を更新しました",
      type: "success",
    });
  });

  it("画像を差し替えたら新しいパスで更新し、古い画像を削除する", async () => {
    const { result } = renderUseSaveMeal(existingMeal);
    const file = new File(["x"], "new.png", { type: "image/png" });
    await save(result, values({ imageFile: file }));

    expect(lastRpcArgs()).toMatchObject({ p_image_path: "user-1/new.jpg" });
    expect(deleteMealImageMock).toHaveBeenCalledWith("user-1/old.jpg");
  });

  it("画像を削除したら image_path を null にし、古い画像を削除する", async () => {
    const { result } = renderUseSaveMeal(existingMeal);
    await save(result, values({ removeExistingImage: true }));

    expect(lastRpcArgs()).toMatchObject({ p_image_path: null });
    expect(deleteMealImageMock).toHaveBeenCalledWith("user-1/old.jpg");
  });

  it("更新に失敗したら古い画像は消さず、エラーを通知する", async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error("boom") });
    const { result } = renderUseSaveMeal(existingMeal);
    const saved = await save(result, values({ removeExistingImage: true }));

    expect(saved).toBe(false);
    expect(deleteMealImageMock).not.toHaveBeenCalled();
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "更新に失敗しました",
      type: "error",
    });
  });
});

describe("useSaveMeal - 失敗時の画像の後片付け", () => {
  const file = new File(["x"], "new.png", { type: "image/png" });

  it("登録に失敗したら、アップロードした画像を削除する", async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error("boom") });
    const { result } = renderUseSaveMeal();
    const saved = await save(result, values({ imageFile: file }));

    expect(saved).toBe(false);
    expect(deleteMealImageMock).toHaveBeenCalledWith("user-1/new.jpg");
  });

  it("更新に失敗したら、アップロードした画像だけを削除し古い画像は残す", async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error("boom") });
    const { result } = renderUseSaveMeal(existingMeal);
    const saved = await save(result, values({ imageFile: file }));

    expect(saved).toBe(false);
    expect(deleteMealImageMock).toHaveBeenCalledTimes(1);
    expect(deleteMealImageMock).toHaveBeenCalledWith("user-1/new.jpg");
  });

  it("アップロード自体に失敗したら、削除は呼ばずにエラーを通知する", async () => {
    uploadMealImageMock.mockRejectedValue(new Error("upload failed"));
    const { result } = renderUseSaveMeal();
    const saved = await save(result, values({ imageFile: file }));

    expect(saved).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(deleteMealImageMock).not.toHaveBeenCalled();
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "記録に失敗しました",
      type: "error",
    });
  });

  it("後片付けの削除が失敗しても、元のエラーを通知する", async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error("boom") });
    deleteMealImageMock.mockRejectedValue(new Error("delete failed"));
    const { result } = renderUseSaveMeal();
    const saved = await save(result, values({ imageFile: file }));

    expect(saved).toBe(false);
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "記録に失敗しました",
      type: "error",
    });
    expect(result.current.saving).toBe(false);
  });

  it("更新後に古い画像を消せなくても、保存は成功として扱い新しい画像は残す", async () => {
    deleteMealImageMock.mockRejectedValue(new Error("delete failed"));
    const { result } = renderUseSaveMeal(existingMeal);
    const saved = await save(result, values({ imageFile: file }));

    expect(saved).toBe(true);
    expect(deleteMealImageMock).toHaveBeenCalledTimes(1);
    expect(deleteMealImageMock).toHaveBeenCalledWith("user-1/old.jpg");
    expect(toasterCreateMock).toHaveBeenCalledWith({
      title: "食事を更新しました",
      type: "success",
    });
  });
});

describe("useSaveMeal - 保存の通知", () => {
  it("保存に成功したら、食事が変わったことを通知する", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeMealsChanged(listener);
    const { result } = renderUseSaveMeal();
    await save(result, values());
    unsubscribe();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("入力チェックや保存に失敗したら通知しない", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeMealsChanged(listener);
    const { result } = renderUseSaveMeal();
    await save(result, values({ name: "   " }));
    rpcMock.mockResolvedValue({ data: null, error: new Error("boom") });
    await save(result, values());
    unsubscribe();

    expect(listener).not.toHaveBeenCalled();
  });
});
