# Meal Tracking

[![CI](https://github.com/codeblue17/meal-tracking/actions/workflows/ci.yml/badge.svg)](https://github.com/codeblue17/meal-tracking/actions/workflows/ci.yml)

食事を写真とカテゴリーで手軽に記録し、管理栄養士などにログイン不要のリンクで共有できる Web アプリ。

> https://meal-tracking-khaki.vercel.app/
>
> ログイン画面の「ゲストとして試す」から、登録なしで 2 週間分のサンプルの記録が入った状態で操作できます。

| ダッシュボード                               | 記録フォーム                               | 共有ページ                            |
| -------------------------------------------- | ------------------------------------------ | ------------------------------------- |
| ![ダッシュボード](docs/images/dashboard.png) | ![記録フォーム](docs/images/meal-form.png) | ![共有ページ](docs/images/shared.png) |

## 主な機能

| 機能           | 内容                                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 食事の記録     | 食事名・時間帯・日付・メモ・写真に加え、食事バランスガイドの区分（主食・主菜・副菜など）を複数選んで付けられる                   |
| ダッシュボード | 今日の食事、今日／今週／累計の記録数、連続記録日数、週間アクティビティ、時間帯の割合、食事バランス（直近7日間の主食・主菜・副菜がそろった食事の割合、時間帯ごとのそろい具合、カテゴリーごとの日数） |
| 食事履歴一覧   | 日付ごとの表示、時間帯・表示月での絞り込み、新しい順／古い順、ページ分け、編集・削除                                             |
| 共有リンク     | 見せる期間・メモや写真を含めるか・リンクの有効期限を決めて発行。相手はログインせずに読み取り専用で閲覧でき、いつでも無効化できる。共有ページにも食事バランスの集計を出す |
| プロフィール   | 表示名・目標（減量など）の設定、パスワード変更、退会                                                                             |
| ゲストログイン | 登録せずに試せる。訪問者ごとに使い捨てのユーザーを作り、サンプルの記録を入れる                                                   |

## 技術スタック

| 領域           | 使用技術                                                      |
| -------------- | ------------------------------------------------------------- |
| フロントエンド | React 19 / TypeScript / Vite / Chakra UI v3 / React Router v7 |
| バックエンド   | Supabase（Auth / Postgres / Storage / RPC）                   |
| テスト         | Vitest / Testing Library（33 ファイル・211 件）               |
| ホスティング   | Vercel（フロントエンド）、Supabase（DB・認証・画像）          |

## 構成

```mermaid
flowchart LR
  user["利用者<br/>（ログイン）"] --> spa["React SPA<br/>（Vercel）"]
  viewer["共有相手<br/>（ログインなし）"] --> spa
  spa -- "認証" --> auth["Supabase Auth"]
  spa -- "食事・共有リンクの CRUD<br/>（RLS で本人のデータのみ）" --> db[("Postgres")]
  spa -- "save_meal()<br/>食事＋カテゴリーを1トランザクションで保存" --> db
  spa -- "get_shared_meals(token)<br/>共有範囲だけを返す" --> db
  spa -- "写真のアップロード・表示" --> storage["Storage<br/>meal-images"]
```

### テーブル

```mermaid
erDiagram
  users ||--o{ meals : "記録する"
  users ||--o{ meal_shares : "発行する"
  meals ||--o{ meal_category_links : ""
  meal_categories ||--o{ meal_category_links : ""

  meals {
    uuid id PK
    uuid user_id FK
    text name
    text meal_time
    date eaten_at
    text memo
    text image_path
  }
  meal_categories {
    text code PK
    text name
    smallint sort_order
    boolean is_balance_target
  }
  meal_category_links {
    uuid meal_id PK, FK
    text category_code PK, FK
  }
  meal_shares {
    uuid id PK
    uuid user_id FK
    text token "推測できない64桁のランダム値"
    date start_date
    date end_date
    timestamptz expires_at
    timestamptz revoked_at
  }
```

## 設計で工夫した点

### ログイン不要の共有リンクを、データを広げずに実現する

- 閲覧者は `meals` テーブルを直接読まず、`security definer` の関数 `get_shared_meals(token)` だけを呼ぶ。関数は期限切れ・無効化済みのリンクを弾き、共有範囲の食事だけを返す。`meals` の RLS（本人のみ）は一切緩めていない
- 返すデータからは `user_id` やメールアドレスを除き、メモ・写真は共有設定で許可したときだけ含める
- トークンは DB が生成する 64 桁のランダム値。クライアントは `token` や `user_id` を書き込めないよう列単位の権限で制限し、更新できるのは無効化（`revoked_at`）だけにしている。リンクは削除せず無効化するので、いつ誰に共有したかが残る
- 共有ページは `noindex` を指定し、検索エンジンに載らないようにしている

### 食事とカテゴリーを中途半端な状態で保存しない

- 1 回の食事に複数のカテゴリーを付けるため、マスタ `meal_categories` と中間テーブル `meal_category_links` の多対多で設計。外部キーで不正な値を DB が拒否する
- 食事とカテゴリーの保存は関数 `save_meal()` にまとめ、1 つのトランザクションで書き込む。`security invoker` にして、呼び出したユーザーの RLS がそのまま効くようにしている
- 写真は先にアップロードし、DB への保存に失敗したらアップロードした写真を消す。更新で差し替えた古い写真の削除は後片付けとして扱い、失敗しても保存自体は成功にする

### 登録なしで試せるゲストログイン

- Supabase の匿名ログインで訪問者ごとに使い捨てのユーザーを作るので、誰かがデータを消しても他の訪問者のデモには影響しない
- サンプルの記録は関数 `seed_demo_meals()` が日本時間の今日を基準に入れる。匿名ユーザー以外からは呼べず、二重には入らない
- 匿名ユーザーは誰でも作れるため、Storage のポリシーでゲストの写真アップロードを禁止している（公開バケットに自由にファイルを置かせない）。古いゲストは管理用の関数 `delete_stale_guest_users()` で、記録ごとまとめて削除できる

### データが増えても一覧の件数がずれない

- 一覧画面は、時間帯・表示月での絞り込み、並び替え、ページ分けを DB 側で行い、表示する 1 ページ分（10 件）だけを取得する。全件を取ってから画面で絞る作りだと、Supabase の 1 回の取得上限（1000 件）を超えたところで件数がずれるため
- 時間帯の文字列（breakfast, dinner, …）のままではアルファベット順になってしまうので、並び順の生成列 `meal_time_order` を持たせ、「日付 → 時間帯 → 登録順 → id」で一意に並べてからページで切り出す（ページをまたいで重複・欠落しない）
- 条件を続けて切り替えたときは、古い条件の応答が後から届いても画面を上書きしない
- `meals` には、画面側の入力チェックと同じ条件（時間帯の値、食事名 1〜100 文字、メモ 500 文字以内）を DB の制約でも持たせ、`(user_id, eaten_at, …)` に索引を張っている

### 画面をまたいだデータの同期

- 食事データは画面ごとのフック `useMeals` が持つ。ヘッダーの「食事を記録」のように別の場所で保存したときは、保存処理がイベントで知らせ、表示中の画面がすべて取り直す

### テスト

- フック（保存・取得・共有リンク）は Supabase のクエリを模したモックで、画面はフックをモックして、入力チェック・失敗時の後片付け・表示の出し分けまで確認している
- 日付に依存する集計（連続記録・週間アクティビティ）は時計を固定してテストしている

## ドキュメント

- [開発・運用ガイド](docs/development.md)：ローカルでの動かし方、DB の作り直し、マイグレーション、デプロイ
- [食事記録の共有リンク](docs/share-links.md)：発行時の設定と仕組み
- [食事のカテゴリー](docs/meal-categories.md)：カテゴリーの一覧とテーブル
