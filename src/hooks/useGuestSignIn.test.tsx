import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useGuestSignIn } from "@/hooks/useGuestSignIn";

const { signInAnonymouslyMock, rpcMock } = vi.hoisted(() => ({
  signInAnonymouslyMock: vi.fn(),
  rpcMock: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { signInAnonymously: signInAnonymouslyMock },
    rpc: rpcMock,
  },
}));

const { toasterCreateMock } = vi.hoisted(() => ({
  toasterCreateMock: vi.fn(),
}));

vi.mock("@/components/ui/toaster-instance", () => ({
  toaster: { create: toasterCreateMock },
}));

const signIn = async () => {
  const { result } = renderHook(() => useGuestSignIn());
  let ok = false;
  await act(async () => {
    ok = await result.current.signInAsGuest();
  });
  return { ok, result };
};

beforeEach(() => {
  vi.clearAllMocks();
  signInAnonymouslyMock.mockResolvedValue({ data: {}, error: null });
  rpcMock.mockResolvedValue({ data: null, error: null });
});

describe("useGuestSignIn", () => {
  it("匿名ユーザーでログインし、デモ用の記録を入れて true を返す", async () => {
    const { ok, result } = await signIn();

    expect(ok).toBe(true);
    expect(signInAnonymouslyMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith("seed_demo_meals");
    // ログインより後にデモデータを入れる（匿名ユーザーの権限で呼ぶため）
    expect(signInAnonymouslyMock.mock.invocationCallOrder[0]).toBeLessThan(
      rpcMock.mock.invocationCallOrder[0],
    );
    expect(toasterCreateMock).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });

  it("ログインに失敗したらエラーを通知し、デモデータは入れずに false を返す", async () => {
    signInAnonymouslyMock.mockResolvedValue({
      data: {},
      error: new Error("anonymous sign-ins are disabled"),
    });
    const { ok, result } = await signIn();

    expect(ok).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(toasterCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "ゲストとしてログインできませんでした",
        type: "error",
      }),
    );
    expect(result.current.loading).toBe(false);
  });

  it("デモデータの準備に失敗しても、空の状態で使えるので true を返し注意を通知する", async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error("boom") });
    const { ok } = await signIn();

    expect(ok).toBe(true);
    expect(toasterCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "デモ用の記録を用意できませんでした",
        type: "warning",
      }),
    );
  });
});
