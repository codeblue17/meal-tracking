-- meals テーブルの入力値を DB でも確かめ、一覧のページ分け取得に向けて並び順の列と索引を足す
--
-- 1. 制約：画面側の validateMealInput（src/utils/mealValidation.ts）と同じ条件を DB でも強制する。
--    画面を経由しない書き込み（API の直接呼び出しなど）でも不正な値が入らないようにするため。
--    上限は src/constants/meal.ts（MEAL_NAME_MAX_LENGTH / MEAL_MEMO_MAX_LENGTH）とそろえる。
--      - meal_time は 4 種類のどれか
--      - name は前後の空白を除いて 1〜100 文字
--      - memo は null か 500 文字以内（空文字は画面側で null にしている）
--    既存の行が条件を満たさないと、このマイグレーションは失敗する（その場合は該当行を直してから適用し直す）。
--
-- 2. meal_time_order：時間帯の並び順（朝食 0 → 昼食 1 → 夕食 2 → 間食 3）を持つ生成列。
--    meal_time の文字列順（breakfast, dinner, lunch, snack）では一覧の並びにならないため、
--    「日付 → 時間帯 → 登録順」で DB 側で並べてページ分けできるようにする。
--    src/constants/mealTime.ts の MEAL_TIME_META[*].order とそろえる。生成列なので書き込みはできない。
--
-- 3. created_at を not null にする（既定値は now() のまま。並び順の最後のキーに使うため）。
--
-- 4. 索引：一覧・ダッシュボードの取得（user_id で絞り、日付順に並べる）に使う。

alter table public.meals
  add constraint meals_meal_time_check
    check (meal_time in ('breakfast', 'lunch', 'dinner', 'snack')),
  add constraint meals_name_check
    check (char_length(btrim(name)) between 1 and 100),
  add constraint meals_memo_check
    check (memo is null or char_length(memo) <= 500);

alter table public.meals
  add column meal_time_order smallint generated always as (
    case meal_time
      when 'breakfast' then 0
      when 'lunch' then 1
      when 'dinner' then 2
      when 'snack' then 3
    end
  ) stored;

update public.meals set created_at = now() where created_at is null;
alter table public.meals alter column created_at set not null;

create index meals_user_id_eaten_at_idx
  on public.meals (user_id, eaten_at, meal_time_order, created_at);
