-- 食事のカテゴリー（食事バランスガイドの区分）
--
-- meal_categories       : カテゴリーのマスタ。アプリからは読むだけで、追加・変更はマイグレーションで行う。
-- meal_category_links   : 食事とカテゴリーの多対多の中間テーブル（1回の食事に複数のカテゴリーを付けられる）。
--
-- 表示名・例・並び順は画面側の定数 src/constants/mealCategory.ts にも同じものを持つので、
-- マスタを変えるときは両方をそろえる。
-- is_balance_target = false のカテゴリー（菓子・嗜好飲料）は記録には付けられるが、
-- 「主食・主菜・副菜がそろった食事」などのバランスの集計には含めない。

create table public.meal_categories (
  code text not null,
  name text not null,
  description text not null,
  sort_order smallint not null,
  is_balance_target boolean not null,
  constraint meal_categories_pkey primary key (code),
  constraint meal_categories_sort_order_key unique (sort_order)
) tablespace pg_default;

insert into public.meal_categories (code, name, description, sort_order, is_balance_target)
values
  ('staple', '主食', 'ごはん・パン・麺', 1, true),
  ('main_dish', '主菜', '肉・魚・卵・大豆料理', 2, true),
  ('side_dish', '副菜', '野菜・きのこ・いも・海藻の料理', 3, true),
  ('dairy', '牛乳・乳製品', '牛乳・ヨーグルト・チーズ', 4, true),
  ('fruit', '果物', '果物', 5, true),
  ('treat', '菓子・嗜好飲料', 'お菓子・ジュース・お酒', 6, false);

-- マスタはログインユーザーが読むだけ。書き込みはマイグレーション（service role）に限る
alter table public.meal_categories enable row level security;

create policy "authenticated users can read meal categories"
on public.meal_categories for select
to authenticated
using (true);

revoke all on public.meal_categories from anon, authenticated;
grant select on public.meal_categories to authenticated;

-- 食事とカテゴリーの組。食事を消したら組も消え、使われているカテゴリーはマスタから消せない
create table public.meal_category_links (
  meal_id uuid not null,
  category_code text not null,
  constraint meal_category_links_pkey primary key (meal_id, category_code),
  constraint meal_category_links_meal_id_fkey foreign key (meal_id)
    references public.meals (id) on delete cascade,
  constraint meal_category_links_category_code_fkey foreign key (category_code)
    references public.meal_categories (code) on update cascade on delete restrict
) tablespace pg_default;

-- カテゴリー別の集計と、マスタ削除時の外部キー確認に使う
create index meal_category_links_category_code_idx
  on public.meal_category_links (category_code);

-- 行レベルセキュリティ：本人の食事に付いた組だけを参照・追加・削除できる。
-- 付け替えは「消して入れ直す」ので update は許可しない
alter table public.meal_category_links enable row level security;

create policy "users can view own meal category links"
on public.meal_category_links for select
to authenticated
using (
  exists (
    select 1 from public.meals m
    where m.id = meal_id and m.user_id = (select auth.uid())
  )
);

create policy "users can add own meal category links"
on public.meal_category_links for insert
to authenticated
with check (
  exists (
    select 1 from public.meals m
    where m.id = meal_id and m.user_id = (select auth.uid())
  )
);

create policy "users can remove own meal category links"
on public.meal_category_links for delete
to authenticated
using (
  exists (
    select 1 from public.meals m
    where m.id = meal_id and m.user_id = (select auth.uid())
  )
);

revoke all on public.meal_category_links from anon, authenticated;
grant select, insert, delete on public.meal_category_links to authenticated;
