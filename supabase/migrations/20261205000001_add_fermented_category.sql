-- カテゴリー「発酵食品」（fermented）を追加する
--
-- 食事バランスガイドの区分ではなく、他のカテゴリーと重ねて付ける想定（納豆なら主菜＋発酵食品、
-- ヨーグルトなら乳製品＋発酵食品）。主食・主菜・副菜のそろい具合の判定には関係しない。
-- 食事バランスのカードでは、他のカテゴリーと同じ並びで「あった日数」を出すので is_balance_target = true。
-- 並び順は果物の後ろ（6）に入れ、菓子・嗜好飲料を最後（7）にずらす。
-- sort_order には unique 制約があるので、先に菓子・嗜好飲料をずらしてから追加する。
-- 画面側の定数 src/constants/mealCategory.ts も同じ内容にそろえる。

update public.meal_categories
set sort_order = 7
where code = 'treat';

insert into public.meal_categories (code, name, description, sort_order, is_balance_target)
values ('fermented', '発酵食品', '納豆・味噌・ヨーグルト・キムチ', 6, true);
