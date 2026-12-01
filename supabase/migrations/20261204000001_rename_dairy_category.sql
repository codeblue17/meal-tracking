-- カテゴリー dairy の表示名を「牛乳・乳製品」から「乳製品」に短くする
--
-- 画面のカードやタグで長く、折り返しやすかったため。牛乳も含むことは説明（例）の
-- 「牛乳・ヨーグルト・チーズ」で伝える。code（dairy）は変えないので、記録済みのデータには影響しない。
-- 画面側の定数 src/constants/mealCategory.ts も同じ名前にそろえる。

update public.meal_categories
set name = '乳製品'
where code = 'dairy';
