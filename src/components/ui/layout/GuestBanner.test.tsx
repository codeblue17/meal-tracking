import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import type { User } from "@supabase/supabase-js";
import { GuestBanner } from "@/components/ui/layout/GuestBanner";
import { AuthContext } from "@/hooks/useAuth";

const renderBanner = (user: Partial<User> | null) =>
  render(
    <ChakraProvider value={defaultSystem}>
      <AuthContext.Provider
        value={{
          user: user as User | null,
          session: null,
          loading: false,
          signIn: vi.fn(),
          signUp: vi.fn(),
          signOut: vi.fn(),
        }}
      >
        <GuestBanner />
      </AuthContext.Provider>
    </ChakraProvider>,
  );

describe("GuestBanner", () => {
  it("ゲストのときだけお知らせを表示する", () => {
    renderBanner({ id: "guest-1", is_anonymous: true });
    expect(screen.getByRole("status")).toHaveTextContent(
      "ゲストとしてお試し中です",
    );
  });

  it("登録済みのユーザーには表示しない", () => {
    renderBanner({ id: "user-1", is_anonymous: false });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
