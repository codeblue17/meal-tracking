-- 食事とカテゴリーを1つのトランザクションで保存する RPC 関数
--
-- 食事（meals）と、その食事のカテゴリー（meal_category_links）を別々に書き込むと、
-- 片方だけ成功した中途半端な状態が残りうる。この関数にまとめ、どちらかが失敗したら全体を取り消す。
--
-- 引数
--   p_meal_id         null なら新規登録、指定があればその食事を更新する
--   p_category_codes  付けるカテゴリーの code の配列（空配列・null ならカテゴリーなし）。
--                     更新時は今のカテゴリーを外してから付け直す。重複は 1 つにまとめる
-- 戻り値：保存した食事の id
--
-- SECURITY INVOKER なので、meals / meal_category_links の RLS がそのまま効く
-- （他人の食事は更新できず、該当なしとしてエラーになる）。
-- 入力値のチェック（食事名の文字数など）は画面側の validateMealInput で行う。

create or replace function public.save_meal(
  p_meal_id uuid,
  p_name text,
  p_meal_time text,
  p_eaten_at date,
  p_memo text,
  p_image_path text,
  p_category_codes text[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_meal_id uuid;
begin
  if p_meal_id is null then
    insert into public.meals (user_id, name, meal_time, eaten_at, memo, image_path)
    values (auth.uid(), p_name, p_meal_time, p_eaten_at, p_memo, p_image_path)
    returning id into v_meal_id;
  else
    update public.meals
    set name = p_name,
        meal_time = p_meal_time,
        eaten_at = p_eaten_at,
        memo = p_memo,
        image_path = p_image_path
    where id = p_meal_id
    returning id into v_meal_id;

    if v_meal_id is null then
      raise exception 'meal % not found', p_meal_id using errcode = 'P0002';
    end if;

    delete from public.meal_category_links where meal_id = v_meal_id;
  end if;

  insert into public.meal_category_links (meal_id, category_code)
  select distinct v_meal_id, code
  from unnest(coalesce(p_category_codes, '{}'::text[])) as t (code);

  return v_meal_id;
end;
$$;

-- ログインユーザーだけが呼べる
revoke execute on function public.save_meal(uuid, text, text, date, text, text, text[])
  from public, anon;
grant execute on function public.save_meal(uuid, text, text, date, text, text, text[])
  to authenticated;
