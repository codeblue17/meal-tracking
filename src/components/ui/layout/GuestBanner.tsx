import { memo } from "react";
import type { FC } from "react";
import { Flex, Text } from "@chakra-ui/react";
import { FaUserClock } from "react-icons/fa";
import { useAuth } from "@/hooks/useAuth";
import { isGuestUser } from "@/utils/guest";

// ゲスト（匿名ユーザー）でログインしている間だけ、ヘッダーの下に出すお知らせ
export const GuestBanner: FC = memo(() => {
  const { user } = useAuth();
  if (!isGuestUser(user)) return null;

  return (
    <Flex
      role="status"
      align="center"
      justify="center"
      gap={2}
      px={4}
      py={2}
      bg="teal.50"
      color="teal.800"
      fontSize="sm"
      textAlign="center"
    >
      <FaUserClock aria-hidden />
      <Text>
        ゲストとしてお試し中です。サインアウトすると、この記録には戻れません
      </Text>
    </Flex>
  );
});
