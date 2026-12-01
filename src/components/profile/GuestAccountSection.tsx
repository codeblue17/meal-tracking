import { memo } from "react";
import type { FC } from "react";
import { Stack, Text } from "@chakra-ui/react";
import { ProfileSection } from "@/components/profile/ProfileSection";

// ゲスト（匿名ユーザー）のアカウントタブに、アカウント情報・パスワード変更の代わりに出す説明
export const GuestAccountSection: FC = memo(() => (
  <ProfileSection title="ゲストで利用中">
    <Stack gap={2} fontSize="sm" color="gray.600" lineHeight="1.8">
      <Text>
        登録せずにお試しいただいています。メールアドレスとパスワードが無いため、サインアウトするとこの記録には戻れません。
      </Text>
      <Text>
        ゲストの記録は、一定期間が過ぎると削除されます。写真の追加はアカウントを登録するとご利用いただけます。
      </Text>
    </Stack>
  </ProfileSection>
));
