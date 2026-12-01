-- get_shared_meals が食事ごとのカテゴリーも返すようにする
--
-- 20261029074730_create_get_shared_meals.sql の関数に、meals の各要素の
-- categories（カテゴリーの code の配列。マスタの sort_order 順。無ければ []）を足したもの。
-- カテゴリーは食事の内容そのもので栄養士に見せる意味が大きいため、メモ・写真のような
-- 共有設定での出し分けはせず、常に返す。それ以外の戻り値は変えない。

create or replace function public.get_shared_meals(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_share public.meal_shares%rowtype;
  v_meta jsonb;
  v_meals jsonb;
begin
  select * into v_share
  from public.meal_shares
  where token = p_token;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_share.revoked_at is not null or v_share.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;

  select u.raw_user_meta_data into v_meta
  from auth.users u
  where u.id = v_share.user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'name', m.name,
        'meal_time', m.meal_time,
        'eaten_at', m.eaten_at,
        'memo', case when v_share.include_memo then m.memo end,
        'image_path', case when v_share.include_images then m.image_path end,
        'categories', coalesce(
          (
            select jsonb_agg(l.category_code order by c.sort_order)
            from public.meal_category_links l
            join public.meal_categories c on c.code = l.category_code
            where l.meal_id = m.id
          ),
          '[]'::jsonb
        )
      )
      order by m.eaten_at desc, m.created_at desc
    ),
    '[]'::jsonb
  ) into v_meals
  from public.meals m
  where m.user_id = v_share.user_id
    and m.eaten_at >= v_share.start_date
    and (v_share.end_date is null or m.eaten_at <= v_share.end_date);

  return jsonb_build_object(
    'status', 'ok',
    'owner_name', v_meta ->> 'full_name',
    'goal_type', v_meta ->> 'goal_type',
    'goal_detail', v_meta ->> 'goal_detail',
    'label', v_share.label,
    'start_date', v_share.start_date,
    'end_date', v_share.end_date,
    'expires_at', v_share.expires_at,
    'include_memo', v_share.include_memo,
    'include_images', v_share.include_images,
    'meals', v_meals
  );
end;
$$;

-- ログインしていない閲覧者（anon）からも呼べるようにする
revoke execute on function public.get_shared_meals(text) from public;
grant execute on function public.get_shared_meals(text) to anon, authenticated;
