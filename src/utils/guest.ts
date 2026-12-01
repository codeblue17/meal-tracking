import type { User } from "@supabase/supabase-js";

// 「ゲストとして試す」で作られた匿名ユーザーか
export const isGuestUser = (user: User | null | undefined): boolean =>
  user?.is_anonymous === true;
