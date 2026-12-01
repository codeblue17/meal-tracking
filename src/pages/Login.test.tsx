import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { Login } from "@/pages/Login";
import { AuthContext } from "@/hooks/useAuth";

const { signInAsGuestMock } = vi.hoisted(() => ({
  signInAsGuestMock: vi.fn(),
}));

vi.mock("@/hooks/useGuestSignIn", () => ({
  useGuestSignIn: () => ({ signInAsGuest: signInAsGuestMock, loading: false }),
}));

vi.mock("@/components/ui/toaster-instance", () => ({
  toaster: { create: vi.fn() },
}));

const renderLogin = () =>
  render(
    <ChakraProvider value={defaultSystem}>
      <AuthContext.Provider
        value={{
          user: null,
          session: null,
          loading: false,
          signIn: vi.fn(),
          signUp: vi.fn(),
          signOut: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={<Login />} />
            <Route path="/dashboard" element={<p>ダッシュボード画面</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </ChakraProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Login - ゲストとして試す", () => {
  it("ゲストとしてログインできたらダッシュボードへ移る", async () => {
    signInAsGuestMock.mockResolvedValue(true);
    renderLogin();

    await userEvent.click(
      screen.getByRole("button", { name: "ゲストとして試す" }),
    );

    expect(signInAsGuestMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("ダッシュボード画面")).toBeInTheDocument();
  });

  it("ログインできなければログイン画面に残る", async () => {
    signInAsGuestMock.mockResolvedValue(false);
    renderLogin();

    await userEvent.click(
      screen.getByRole("button", { name: "ゲストとして試す" }),
    );

    expect(screen.queryByText("ダッシュボード画面")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "ゲストとして試す" }),
    ).toBeInTheDocument();
  });
});
