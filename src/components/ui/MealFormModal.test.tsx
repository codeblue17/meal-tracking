import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { MealFormModal } from "@/components/ui/MealFormModal";
import { AuthContext } from "@/hooks/useAuth";
import type { AuthContextType } from "@/hooks/useAuth";
import type { User } from "@supabase/supabase-js";

// 保存は supabase.rpc("save_meal", ...) で行う
const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: rpcMock },
}));

const { toasterCreateMock } = vi.hoisted(() => ({
  toasterCreateMock: vi.fn(),
}));

vi.mock("@/components/ui/toaster-instance", () => ({
  toaster: { create: toasterCreateMock },
}));

const renderModal = (
  onClose = vi.fn(),
  user: Partial<User> = { id: "user-1" },
) => {
  const authValue: AuthContextType = {
    user: user as User,
    session: null,
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  };

  return render(
    <ChakraProvider value={defaultSystem}>
      <AuthContext.Provider value={authValue}>
        <MealFormModal open onClose={onClose} />
      </AuthContext.Provider>
    </ChakraProvider>,
  );
};

beforeEach(() => {
  rpcMock.mockReset();
  rpcMock.mockResolvedValue({ data: "meal-1", error: null });
  toasterCreateMock.mockReset();
});

const submitForm = async () => {
  const submitButton = screen.getByRole("button", { name: "記録する" });
  await userEvent.click(submitButton);
};

describe("MealFormModal - 食事名バリデーション", () => {
  it("スペースのみの入力（required属性を回避）はエラーになり保存されない", async () => {
    renderModal();
    const input = screen.getByPlaceholderText("例: 鶏むね肉の定食");
    fireEvent.change(input, { target: { value: "   " } });
    await submitForm();

    await waitFor(() => {
      expect(toasterCreateMock).toHaveBeenCalledWith({
        title: "食事名を入力してください",
        type: "error",
      });
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("100文字以内なら保存できる", async () => {
    renderModal();
    const input = screen.getByPlaceholderText("例: 鶏むね肉の定食");
    fireEvent.change(input, { target: { value: "a".repeat(100) } });
    await submitForm();

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        "save_meal",
        expect.objectContaining({ p_name: "a".repeat(100) }),
      );
    });
  });

  it("101文字以上（maxLength回避時）はエラーになり保存されない", async () => {
    renderModal();
    const input = screen.getByPlaceholderText("例: 鶏むね肉の定食");
    fireEvent.change(input, { target: { value: "a".repeat(101) } });
    await submitForm();

    await waitFor(() => {
      expect(toasterCreateMock).toHaveBeenCalledWith({
        title: "食事名は100文字以内で入力してください",
        type: "error",
      });
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("Input要素にmaxLength=100が設定されている", () => {
    renderModal();
    const input = screen.getByPlaceholderText("例: 鶏むね肉の定食");
    expect(input).toHaveAttribute("maxLength", "100");
  });
});

describe("MealFormModal - メモバリデーション", () => {
  const fillRequiredName = () => {
    const input = screen.getByPlaceholderText("例: 鶏むね肉の定食");
    fireEvent.change(input, { target: { value: "鶏むね肉の定食" } });
  };

  it("500文字以内なら保存できる", async () => {
    renderModal();
    fillRequiredName();
    const textarea = screen.getByPlaceholderText("食材・気づきなど（任意）");
    fireEvent.change(textarea, { target: { value: "a".repeat(500) } });
    await submitForm();

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        "save_meal",
        expect.objectContaining({ p_memo: "a".repeat(500) }),
      );
    });
  });

  it("501文字以上（maxLength回避時）はエラーになり保存されない", async () => {
    renderModal();
    fillRequiredName();
    const textarea = screen.getByPlaceholderText("食材・気づきなど（任意）");
    fireEvent.change(textarea, { target: { value: "a".repeat(501) } });
    await submitForm();

    await waitFor(() => {
      expect(toasterCreateMock).toHaveBeenCalledWith({
        title: "メモは500文字以内で入力してください",
        type: "error",
      });
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("Textarea要素にmaxLength=500が設定されている", () => {
    renderModal();
    const textarea = screen.getByPlaceholderText("食材・気づきなど（任意）");
    expect(textarea).toHaveAttribute("maxLength", "500");
  });
});

describe("MealFormModal - カテゴリー", () => {
  it("6つのカテゴリーをチェックボックスとして表示し、最初は何も選ばない", () => {
    renderModal();
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(6);
    checkboxes.forEach((checkbox) => expect(checkbox).not.toBeChecked());
  });

  it("選んだカテゴリーを表示順に並べて保存する", async () => {
    renderModal();
    fireEvent.change(screen.getByPlaceholderText("例: 鶏むね肉の定食"), {
      target: { value: "鮭定食" },
    });
    // 選んだ順ではなく表示順（主食→主菜→副菜…）で保存する
    await userEvent.click(screen.getByRole("checkbox", { name: /副菜/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /主食/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /主菜/ }));
    expect(screen.getByRole("checkbox", { name: /主食/ })).toBeChecked();

    await submitForm();

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        "save_meal",
        expect.objectContaining({
          p_category_codes: ["staple", "main_dish", "side_dish"],
        }),
      );
    });
  });

  it("もう一度押すと選択を外せる。何も選ばなければ空配列で保存する", async () => {
    renderModal();
    fireEvent.change(screen.getByPlaceholderText("例: 鶏むね肉の定食"), {
      target: { value: "おやつ" },
    });
    const treat = screen.getByRole("checkbox", { name: /菓子・嗜好飲料/ });
    await userEvent.click(treat);
    await userEvent.click(treat);
    expect(treat).not.toBeChecked();

    await submitForm();

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        "save_meal",
        expect.objectContaining({ p_category_codes: [] }),
      );
    });
  });
});

describe("MealFormModal - ゲスト", () => {
  it("ゲストには写真の欄を出さず、登録すると使えることを伝える", () => {
    renderModal(vi.fn(), { id: "guest-1", is_anonymous: true });
    expect(
      screen.getByText(
        "ゲストでは写真を追加できません。アカウントを登録すると使えます",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("タップして写真を追加")).not.toBeInTheDocument();
  });

  it("登録済みのユーザーには写真の欄を出す", () => {
    renderModal();
    expect(screen.getByText("タップして写真を追加")).toBeInTheDocument();
  });
});

describe("MealFormModal - 写真プレビューの blob URL", () => {
  let urlCount = 0;
  const createObjectURLMock = vi.fn(() => `blob:mock-${++urlCount}`);
  const revokeObjectURLMock = vi.fn();

  // jsdom には URL.createObjectURL / revokeObjectURL が無いため、テスト中だけ差し込む
  beforeEach(() => {
    urlCount = 0;
    createObjectURLMock.mockClear();
    revokeObjectURLMock.mockClear();
    URL.createObjectURL = createObjectURLMock;
    URL.revokeObjectURL = revokeObjectURLMock;
  });

  afterEach(() => {
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(URL, "revokeObjectURL");
  });

  const selectImage = (name: string) =>
    userEvent.upload(
      screen.getByLabelText("写真"),
      new File(["x"], name, { type: "image/png" }),
    );

  it("写真を差し替えると、前の blob URL を解放する", async () => {
    renderModal();
    await selectImage("a.png");
    await selectImage("b.png");

    expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:mock-1");
    expect(revokeObjectURLMock).not.toHaveBeenCalledWith("blob:mock-2");
  });

  it("写真を削除すると、その blob URL を解放する", async () => {
    renderModal();
    await selectImage("a.png");
    await userEvent.click(screen.getByRole("button", { name: "写真を削除" }));

    expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:mock-1");
  });

  it("フォームを閉じると、表示中の blob URL を解放する", async () => {
    const { unmount } = renderModal();
    await selectImage("a.png");
    expect(revokeObjectURLMock).not.toHaveBeenCalled();

    unmount();
    expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:mock-1");
  });
});
