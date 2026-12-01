-- ゲスト（匿名ログイン）には食事写真をアップロード・上書きさせない
--
-- 匿名ユーザーは誰でもいくらでも作れるため、public バケットの meal-images に
-- 自由にファイルを置ける状態は避ける。ゲストを削除したときに写真だけが残ることも防げる。
-- 20261017000002_storage_meal_images.sql の insert / update ポリシーに
-- 「匿名ユーザーではない」条件を足して作り直す（閲覧・削除のポリシーは変えない）。
-- 画面側も、ゲストのときは写真の欄を出さない（MealFormModal）。

drop policy if exists "Users can upload their own meal images" on storage.objects;
create policy "Users can upload their own meal images"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'meal-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
);

drop policy if exists "Users can update their own meal images" on storage.objects;
create policy "Users can update their own meal images"
on storage.objects for update
to authenticated
using (
  bucket_id = 'meal-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
);
