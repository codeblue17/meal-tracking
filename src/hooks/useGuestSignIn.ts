import { useCallback, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toaster } from "@/components/ui/toaster-instance";

// 「ゲストとして試す」：匿名ユーザーでログインし、デモ用の食事データを入れる。
// ログイン状態は AuthProvider が onAuthStateChange で受け取るので、ここでは扱わない。
// signInAsGuest はログインできたら true を返す（デモデータの準備に失敗しても、空の状態で使えるので true）
export const useGuestSignIn = () => {
  const [loading, setLoading] = useState(false);

  const signInAsGuest = useCallback(async (): Promise<boolean> => {
    if (!supabase) return false;
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
    } catch {
      toaster.create({
        title: "ゲストとしてログインできませんでした",
        description: "時間をおいてもう一度お試しください",
        type: "error",
      });
      setLoading(false);
      return false;
    }

    // supabase/migrations/20261202000001_create_seed_demo_meals.sql
    const { error: seedError } = await supabase.rpc("seed_demo_meals");
    if (seedError) {
      toaster.create({
        title: "デモ用の記録を用意できませんでした",
        description: "記録が空の状態で始まります",
        type: "warning",
      });
    }
    setLoading(false);
    return true;
  }, []);

  return { signInAsGuest, loading };
};
