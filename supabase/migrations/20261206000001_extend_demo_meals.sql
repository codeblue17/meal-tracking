-- デモデータ（seed_demo_meals）を 6 週間分に増やす
--
-- 分析ページ（直近 7 / 30 / 90 日と、その前の同じ長さの期間との比較）で、前半や比べる期間が空にならないよう、
-- 14〜41 日前の 4 週間ぶん（約 80 食）を足す。古い週ほど主食・主菜・副菜がそろう食事を少なくし、
-- 「最近そろうようになってきた」変化が見えるようにする（目安：古い週は 15〜25%、直近 2 週は 40% 台）。
-- 直近 2 週間（0〜13 日前）の 36 食は 20261205000002 と同じなので、ダッシュボードの数字は変わらない。
-- 足す分は、小さな献立から日付で決まった規則で選ぶ（ランダムではないので毎回同じ内容になる）。
-- すでに作られたゲストの記録は変わらない（新しくゲストログインしたときに反映される）。

create or replace function public.seed_demo_meals()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
  v_demo record;
  v_meal_id uuid;
begin
  if v_user_id is null
    or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false then
    raise exception 'seed_demo_meals is only for guest users' using errcode = '42501';
  end if;

  if exists (select 1 from public.meals where user_id = v_user_id) then
    return;
  end if;

  for v_demo in
    select *
    from (
      values
      (0, 'breakfast', '納豆ごはんと味噌汁', null, array['staple', 'main_dish', 'side_dish', 'fermented']),
      (0, 'lunch', '鶏むね肉のサラダボウル', '野菜多めにした', array['staple', 'main_dish', 'side_dish']),
      (1, 'breakfast', 'トーストとヨーグルト', null, array['staple', 'dairy', 'fermented']),
      (1, 'lunch', '醤油ラーメン', '外食', array['staple']),
      (1, 'dinner', '鮭の塩焼き定食', null, array['staple', 'main_dish', 'side_dish']),
      (1, 'snack', 'チョコレート', null, array['treat']),
      (2, 'breakfast', 'おにぎり', null, array['staple']),
      (2, 'lunch', '親子丼', null, array['staple', 'main_dish']),
      (2, 'dinner', '豚の生姜焼きとキャベツ', null, array['staple', 'main_dish', 'side_dish']),
      (3, 'breakfast', 'バナナとヨーグルト', null, array['dairy', 'fruit', 'fermented']),
      (3, 'lunch', 'ミートソースパスタ', null, array['staple', 'main_dish']),
      (3, 'dinner', '麻婆豆腐とわかめスープ', null, array['staple', 'main_dish', 'side_dish', 'fermented']),
      (3, 'snack', 'カフェラテ', null, array['dairy']),
      (4, 'breakfast', '納豆ごはんと味噌汁', null, array['staple', 'main_dish', 'side_dish', 'fermented']),
      (4, 'lunch', 'コンビニのサンドイッチ', '急いでいた', array['staple', 'main_dish']),
      (4, 'dinner', '鶏の唐揚げとポテトサラダ', null, array['staple', 'main_dish', 'side_dish']),
      (5, 'breakfast', 'トーストと目玉焼き', null, array['staple', 'main_dish']),
      (5, 'lunch', '牛丼', '外食', array['staple', 'main_dish']),
      (5, 'dinner', 'ビールと枝豆', '飲み会', array['side_dish', 'treat']),
      (6, 'lunch', 'ざるそば', '朝は食べなかった', array['staple']),
      (6, 'dinner', 'さばの味噌煮定食', null, array['staple', 'main_dish', 'side_dish', 'fermented']),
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
      (11, 'breakfast', 'トーストとヨーグルト', null, array['staple', 'dairy', 'fermented']),
      (11, 'dinner', '肉じゃが', null, array['staple', 'main_dish', 'side_dish']),
      (12, 'lunch', 'うどん', null, array['staple']),
      (13, 'breakfast', '納豆ごはんと味噌汁', null, array['staple', 'main_dish', 'side_dish', 'fermented']),
      (13, 'dinner', '餃子とチャーハン', null, array['staple', 'main_dish'])
    ) as demo (day_offset, meal_time, name, memo, categories)
    union all
    -- 14〜41 日前：小さな献立から日ごとに選んで作る（主食・主菜・副菜がそろう食事は少なめ）。
    -- 9 で割り切れる日は記録なし、5 で割り切れる日は朝食なし、間食は偶数の日だけ
    select d.day_offset, m.meal_time, m.name, null::text, m.categories
    from generate_series(14, 41) as d (day_offset)
    join (
      values
        ('breakfast', 0, '納豆ごはん', array['staple', 'main_dish', 'fermented']),
        ('breakfast', 1, '菓子パンとコーヒー', array['staple', 'treat']),
        ('breakfast', 2, 'トースト', array['staple']),
        ('breakfast', 3, 'ヨーグルトとバナナ', array['dairy', 'fruit', 'fermented']),
        ('lunch', 0, '焼き魚定食', array['staple', 'main_dish', 'side_dish']),
        ('lunch', 1, 'カップラーメン', array['staple']),
        ('lunch', 2, 'パスタ', array['staple', 'main_dish']),
        ('lunch', 3, 'コンビニおにぎり', array['staple']),
        ('dinner', 0, 'カレーライス', array['staple', 'main_dish']),
        ('dinner', 1, '寄せ鍋', array['main_dish', 'side_dish']),
        ('dinner', 2, '焼きそば', array['staple', 'main_dish']),
        ('dinner', 3, '豚汁定食', array['staple', 'main_dish', 'side_dish', 'fermented']),
        ('snack', 0, 'ポテトチップス', array['treat']),
        ('snack', 1, 'アイスクリーム', array['treat']),
        ('snack', 2, 'みかん', array['fruit'])
    ) as m (meal_time, slot, name, categories)
      on m.slot = case m.meal_time
        when 'breakfast' then d.day_offset % 4
        when 'lunch' then (d.day_offset + 1) % 4
        when 'dinner' then (d.day_offset + 2) % 4
        else d.day_offset % 3
      end
    where d.day_offset % 9 <> 0
      and (m.meal_time <> 'breakfast' or d.day_offset % 5 <> 0)
      and (m.meal_time <> 'snack' or d.day_offset % 2 = 0)
  loop
    insert into public.meals (user_id, name, meal_time, eaten_at, memo)
    values (v_user_id, v_demo.name, v_demo.meal_time, v_today - v_demo.day_offset, v_demo.memo)
    returning id into v_meal_id;

    insert into public.meal_category_links (meal_id, category_code)
    select v_meal_id, c.code
    from unnest(v_demo.categories) as c (code);
  end loop;
end;
$$;

revoke execute on function public.seed_demo_meals() from public, anon;
grant execute on function public.seed_demo_meals() to authenticated;
