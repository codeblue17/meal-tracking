import { memo, useState } from "react";
import React from "react";
import type { FC } from "react";
import { Button, Flex, Input, Separator, Stack, Text } from "@chakra-ui/react";
import { FaUserClock } from "react-icons/fa";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import { isAuthError } from "@supabase/supabase-js";
import { AuthLayout } from "@/components/ui/layout/AuthLayout";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useAuth } from "@/hooks/useAuth";
import { useGuestSignIn } from "@/hooks/useGuestSignIn";
import { toaster } from "@/components/ui/toaster-instance";
import { inputStyle } from "@/styles/formStyles";
import { FormField } from "@/components/ui/FormField";

export const Login: FC = memo(() => {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { signInAsGuest, loading: guestLoading } = useGuestSignIn();

  // 登録せずに試せるよう、匿名ユーザーでログインしてデモ用の記録を入れる
  const handleGuestSignIn = async () => {
    if (await signInAsGuest()) navigate("/dashboard");
  };

  const handleSubmit = async (e: React.BaseSyntheticEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await signIn(email, password);
      navigate("/dashboard");
    } catch (error) {
      // Confirm email が有効な場合、確認前のユーザーは email_not_confirmed で弾かれる
      const notConfirmed =
        isAuthError(error) && error.code === "email_not_confirmed";
      toaster.create({
        title: "ログインに失敗しました",
        description: notConfirmed
          ? "メールの確認が済んでいません。届いた確認メールのリンクを開いてください"
          : "メールアドレスまたはパスワードが正しくありません",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      leadHeading={
        <>
          毎日の食事を、
          <br />
          無理なく記録。
        </>
      }
      leadDescription="食事履歴、体調、習慣の変化をひとつの場所で確認できます。"
      title="ログイン"
      description="アカウント情報を入力してください。"
      onSubmit={handleSubmit}
    >
      <FormField label="メールアドレス">
        <Input
          type="email"
          placeholder="example@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          {...inputStyle}
        />
      </FormField>
      <FormField label="パスワード">
        <Input
          type="password"
          placeholder="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          {...inputStyle}
        />
      </FormField>
      {/* <Flex justify="flex-end">
        <Link color="teal.600" fontSize="sm" fontWeight="medium">
          パスワードを忘れた方
        </Link>
      </Flex> */}
      <PrimaryButton
        type="submit"
        mt={2}
        loading={loading}
        disabled={guestLoading}
      >
        ログイン
      </PrimaryButton>
      <Flex align="center" gap={3}>
        <Separator flex="1" />
        <Text color="gray.400" fontSize="xs" flexShrink={0}>
          または
        </Text>
        <Separator flex="1" />
      </Flex>
      <Stack gap={2}>
        <Button
          type="button"
          size="lg"
          borderRadius="xl"
          variant="outline"
          colorPalette="teal"
          loading={guestLoading}
          disabled={loading}
          onClick={handleGuestSignIn}
        >
          <FaUserClock />
          ゲストとして試す
        </Button>
        <Text color="gray.500" fontSize="xs" textAlign="center">
          登録不要。2週間分のサンプルの記録が入った状態で始まります
        </Text>
      </Stack>
      <Flex justify="center" gap={1}>
        <Text color="gray.500" fontSize="sm">
          アカウントをお持ちでない方は
        </Text>
        <RouterLink to="/signup">
          <Text color="teal.600" fontSize="sm" fontWeight="medium">
            新規登録
          </Text>
        </RouterLink>
      </Flex>
    </AuthLayout>
  );
});
