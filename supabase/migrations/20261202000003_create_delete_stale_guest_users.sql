-- 古いゲスト（匿名ユーザー）をまとめて削除する関数
--
-- ゲストはサインアウトすると同じユーザーに戻れないため、作られたまま残り続ける。
-- 作成から p_older_than（既定 7 日）を過ぎた匿名ユーザーを削除する。
-- meals / meal_category_links / meal_shares は外部キーの on delete cascade で一緒に消える。
-- ゲストは写真をアップロードできないので（20261202000002）、Storage に残るファイルは無い。
--
-- 管理用なので、アプリ（anon / authenticated）からは呼べない。
-- Supabase の SQL Editor で実行するか、pg_cron で定期実行する（docs/development.md 参照）。
-- 戻り値：削除したユーザー数

create or replace function public.delete_stale_guest_users(
  p_older_than interval default interval '7 days'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from auth.users
  where is_anonymous
    and created_at < now() - p_older_than;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.delete_stale_guest_users(interval)
  from public, anon, authenticated;
