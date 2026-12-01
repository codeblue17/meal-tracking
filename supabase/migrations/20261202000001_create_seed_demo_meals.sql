-- ゲスト（匿名ログイン）用のデモデータを入れる RPC 関数
--
-- ログイン画面の「ゲストとして試す」で匿名ユーザーを作った直後に、画面から 1 回呼ぶ。
-- 今日から 2 週間ぶんの食事（カテゴリー付き）を入れ、ダッシュボードや一覧が実際の使い方らしく見えるようにする。
--   - 主食・主菜・副菜がそろった食事、そろっていない食事、間食・飲み会などを混ぜる
--   - 9 日前だけ記録が無く、連続記録は 9 日になる
--   - 写真は入れない（ゲストは写真をアップロードできないため。20261202000002 参照）
--
-- 匿名ユーザー以外が呼ぶとエラー。すでに食事があれば何もしない（二重に入れない）。
-- SECURITY INVOKER なので、meals / meal_category_links の RLS（本人の行だけ）がそのまま効く。
-- 日付は日本時間の今日を基準にする（meals.eaten_at は画面のローカル日付で保存しているため）。

create or replace function public.seed_demo_meals()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  if v_user_id is null
    or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false then
    raise exception 'seed_demo_meals is only for guest users' using errcode = '42501';
  end if;

  if exists (select 1 from public.meals where user_id = v_user_id) then
    return;
  end if;

  -- 1 日・1 時間帯に 1 件だけなので、(日付, 時間帯) で食事とカテゴリーを対応づけられる
  with demo (day_offset, meal_time, name, memo, categories) as (
    values
      (0, 'breakfast', '納豆ごはんと味噌汁', null, array['staple', 'main_dish', 'side_dish']),
      (0, 'lunch', '鶏むね肉のサラダボウル', '野菜多めにした', array['staple', 'main_dish', 'side_dish']),
      (1, 'breakfast', 'トーストとヨーグルト', null, array['staple', 'dairy']),
      (1, 'lunch', '醤油ラーメン', '外食', array['staple']),
      (1, 'dinner', '鮭の塩焼き定食', null, array['staple', 'main_dish', 'side_dish']),
      (1, 'snack', 'チョコレート', null, array['treat']),
      (2, 'breakfast', 'おにぎり', null, array['staple']),
      (2, 'lunch', '親子丼', null, array['staple', 'main_dish']),
      (2, 'dinner', '豚の生姜焼きとキャベツ', null, array['staple', 'main_dish', 'side_dish']),
      (3, 'breakfast', 'バナナとヨーグルト', null, array['dairy', 'fruit']),
      (3, 'lunch', 'ミートソースパスタ', null, array['staple', 'main_dish']),
      (3, 'dinner', '麻婆豆腐とわかめスープ', null, array['staple', 'main_dish', 'side_dish']),
      (3, 'snack', 'カフェラテ', null, array['dairy']),
      (4, 'breakfast', '納豆ごはんと味噌汁', null, array['staple', 'main_dish', 'side_dish']),
      (4, 'lunch', 'コンビニのサンドイッチ', '急いでいた', array['staple', 'main_dish']),
      (4, 'dinner', '鶏の唐揚げとポテトサラダ', null, array['staple', 'main_dish', 'side_dish']),
      (5, 'breakfast', 'トーストと目玉焼き', null, array['staple', 'main_dish']),
      (5, 'lunch', '牛丼', '外食', array['staple', 'main_dish']),
      (5, 'dinner', 'ビールと枝豆', '飲み会', array['side_dish', 'treat']),
      (6, 'lunch', 'ざるそば', '朝は食べなかった', array['staple']),
      (6, 'dinner', 'さばの味噌煮定食', null, array['staple', 'main_dish', 'side_dish']),
      (6, 'snack', 'りんご', null, array['fruit']),
      (7, 'breakfast', 'グラノーラと牛乳', null, array['staple', 'dairy']),
      (7, 'lunch', '野菜たっぷりカレー', null, array['staple', 'main_dish', 'side_dish']),
      (7, 'dinner', '鍋（豚肉・白菜・きのこ）', null, array['main_dish', 'side_dish']),
      (8, 'breakfast', 'おにぎりとゆで卵', null, array['staple', 'main_dish']),
      (8, 'lunch', 'オムライス', null, array['staple', 'main_dish']),
      (8, 'dinner', '焼き魚とほうれん草のおひたし', null, array['staple', 'main_dish', 'side_dish']),
      (8, 'snack', 'ポテトチップス', null, array['treat']),
      (10, 'lunch', 'ハンバーグ定食', null, array['staple', 'main_dish', 'side_dish']),
      (10, 'dinner', '冷やし中華', null, array['staple', 'main_dish', 'side_dish']),
      (11, 'breakfast', 'トーストとヨーグルト', null, array['staple', 'dairy']),
      (11, 'dinner', '肉じゃが', null, array['staple', 'main_dish', 'side_dish']),
      (12, 'lunch', 'うどん', null, array['staple']),
      (13, 'breakfast', '納豆ごはんと味噌汁', null, array['staple', 'main_dish', 'side_dish']),
      (13, 'dinner', '餃子とチャーハン', null, array['staple', 'main_dish'])
  ),
  inserted as (
    insert into public.meals (user_id, name, meal_time, eaten_at, memo)
    select v_user_id, d.name, d.meal_time, v_today - d.day_offset, d.memo
    from demo d
    returning id, meal_time, eaten_at
  )
  insert into public.meal_category_links (meal_id, category_code)
  select i.id, c.code
  from inserted i
  join demo d
    on v_today - d.day_offset = i.eaten_at and d.meal_time = i.meal_time
  cross join lateral unnest(d.categories) as c (code);
end;
$$;

revoke execute on function public.seed_demo_meals() from public, anon;
grant execute on function public.seed_demo_meals() to authenticated;
