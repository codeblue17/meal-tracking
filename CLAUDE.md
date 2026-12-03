# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev         # Start dev server at localhost:3000 (opens browser automatically)
npm run build       # Type-check then build for production
npm run lint        # Run ESLint
npm run preview     # Preview production build
npm test            # Run all tests once (Vitest)
npm run test:watch  # Run tests in watch mode
npx vitest run src/hooks/useMealList.test.tsx  # Run a single test file
```

Before finishing a change, run `npm test`, `npm run lint`, and `npx tsc -b`.

CI (`.github/workflows/ci.yml`) runs `npm ci` → `npm run lint` → `npm test` → `npm run build` on pushes to `main` and on PRs, with the Node version from `.nvmrc`, no secrets, and in UTC — so date logic in tests must not depend on the machine's time zone (fix the clock with `vi.setSystemTime`).

## Architecture

**Stack:** React 19 + TypeScript + Vite + Chakra UI v3 + React Router v7, with Supabase (Auth / Postgres / Storage) as the backend.

**Entry point:** `src/main.tsx` wraps the app in `BrowserRouter` → `Provider` (Chakra UI + color mode) → `AuthProvider` → `App` + `Toaster`.

**Routing — two-level structure:**
- `src/router/Router.tsx`: top-level. `/` → Login, `/signup` → Signup, `/share/:token` → `SharedMeals` (the public read-only share page; outside `PrivateRoute`, no login, no `Header`). `/*` → `HomeRouter` wrapped in `PrivateRoute`. Catches 404.
- `src/router/PrivateRoute.tsx`: shows a spinner while auth is loading, redirects to `/` when there is no user.
- `vercel.json` rewrites every path to `index.html` so React Router handles deep links. Without it, opening `/dashboard` or a share link directly returns Vercel's 404.
- `src/router/HomeRouter.tsx`: authenticated area. Renders `<Header>` persistently, then nested routes (`/dashboard`, `/list`, `/analysis`, `/profile`). The Header's nav items are ダッシュボード / 食事履歴一覧 / 分析.

**Path alias:** `@/` maps to `src/` (configured via `tsconfigPaths` in Vite and `tsconfig.app.json`). Use `@/` for every import — including same-folder files, tests importing the file under test, and CSS — never relative `./` or `../` paths.

### Supabase

- Client is created in `src/lib/supabase.ts` from `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (`.env`). When they are not set, `supabase` is `null`, so data-access code starts with `if (!supabase) return`.
- `meals` has DB check constraints matching `validateMealInput` (`meal_time` is one of the 4 values, `name` trimmed 1–100 chars, `memo` null or ≤500 chars; keep them in sync with `src/constants/meal.ts`), a generated column `meal_time_order` (0–3, for ordering), `created_at not null`, and an index on `(user_id, eaten_at, meal_time_order, created_at)` (`20261203000001_harden_meals.sql`).
- Schema lives in `supabase/migrations/` (`meals` table, `meal-images` storage bucket, `delete_user()` RPC used for account deletion, `meal_shares` table and `get_shared_meals()` RPC for share links, `meal_categories` / `meal_category_links` and the `save_meal()` RPC for meal categories). See `docs/development.md` for setup, DB reset, migrations and deploy (`docs/share-links.md`, `docs/meal-categories.md` describe those features). `README.md` is the portfolio-facing overview (features, architecture, design decisions, known issues); keep its feature list and "今後の課題" in sync when you add a feature or fix a listed issue.
- Meal categories (食事バランスガイドの区分, several per meal):
  - `meal_categories` is a read-only master (`code` PK, `name`, `description`, `sort_order`, `is_balance_target`; 7 rows seeded by migrations: `staple` 主食, `main_dish` 主菜, `side_dish` 副菜, `dairy` 乳製品, `fruit` 果物, `fermented` 発酵食品, `treat` 菓子・嗜好飲料. `fermented` is not a 食事バランスガイド category and is meant to be added on top of another one (納豆 = 主菜 + 発酵食品). `treat` has `is_balance_target = false`, so the meal-balance card lists it separately instead of in the per-category days grid; the 主食・主菜・副菜 check uses only `BALANCED_MEAL_CATEGORIES`). `src/constants/mealCategory.ts` holds the same labels/examples/order for the UI; change both together.
  - `meal_category_links (meal_id, category_code)` is the many-to-many join table. RLS allows select/insert/delete only on links of the user's own meals; there is no update (links are replaced).
  - Meals are saved only through `save_meal(p_meal_id, …, p_category_codes)` (`security invoker`, so `meals` RLS applies): `p_meal_id` null inserts, otherwise updates and replaces the links, all in one transaction. Do not write to `meals` / `meal_category_links` directly from the client.
  - Meals are read with `MEAL_SELECT` (`src/lib/mealQuery.ts`, which embeds `meal_category_links(category_code)`) and `toMeal` turns the links into `Meal.categories` (sorted by display order). `get_shared_meals` returns `categories` for each meal too; categories are always shared (no per-link setting).
- Share links (sharing meals read-only with e.g. a dietitian):
  - `meal_shares` holds one row per link: `token` (64-char hex, generated by the DB), `label` (who it is for), `start_date` / `end_date` (range of `meals.eaten_at` to show; `end_date` null = keep sharing new meals), `expires_at` (when the link stops opening), `revoked_at`, `include_memo` / `include_images`. RLS lets only the owner read/insert/update, and column grants restrict the client: insert only `label, start_date, end_date, expires_at, include_memo, include_images` (never send `user_id` or `token` — it fails with a permission error), update only `revoked_at`. Links are revoked, never deleted.
  - The share page reads data only through `get_shared_meals(p_token)` (`security definer`, executable by `anon`); `meals` RLS is unchanged. It returns `{ status: "not_found" }`, `{ status: "expired" }` (expired or revoked), or `status: "ok"` with the owner's name/goal, the share settings and `meals` (`MealSummary` shape; `memo` / `image_path` are null when not shared; no `user_id` or email).
  - Images stay in the public `meal-images` bucket, so a shared photo URL works for anyone who has it (moving to a private bucket is tracked separately).
- Guest login: Login's 「ゲストとして試す」 uses `useGuestSignIn` (`supabase.auth.signInAnonymously()` then `rpc("seed_demo_meals")`, which inserts ~6 weeks of sample meals with categories for an anonymous user with no meals yet: the last 2 weeks are a fixed list of 36 meals (the dashboard numbers depend on it), and 14–41 days ago are generated by fixed rules from a small menu with fewer balanced meals, so the analysis page shows an improving trend; see `20261206000001_extend_demo_meals.sql`). It is a separate hook, not part of `AuthContextType`. Check guests with `isGuestUser(user)` (`src/utils/guest.ts`, `user.is_anonymous`). Guests cannot upload images (Storage insert/update policies reject `is_anonymous`), so `MealFormModal` hides the photo field; Profile's account tab shows `GuestAccountSection` instead of account info / password; `GuestBanner` under the Header says they are a guest. Anonymous sign-ins must be enabled in the Supabase dashboard; old guests are removed with `delete_stale_guest_users()` (admin-only; see `docs/development.md`).
- Auth state: `AuthProvider` (`src/contexts/AuthContext.tsx`) subscribes to `onAuthStateChange`; read it with `useAuth()` (`src/hooks/useAuth.ts`) → `{ user, session, loading, signIn, signUp, signOut }`. Profile data (display name, goals) is stored in `user.user_metadata` (`full_name`, `goal_type`, `goal_detail`).
- Meal data is held per page (`useDashboardData` on Dashboard, `useMealList` on List), so a save made elsewhere (e.g. the Header's add-meal modal) must announce itself: `src/lib/mealEvents.ts` provides `notifyMealsChanged()` / `subscribeMealsChanged()`. `useSaveMeal` notifies on success (List also notifies after a delete) and every mounted data hook refetches. Pages do not need to call `refresh()` after closing `MealFormModal`.
- Meal images: helpers in `src/utils/imageUpload.ts` (`uploadMealImage`, `deleteMealImage`, `getMealImageUrl`).

### Directory layout

- `src/pages/` — one file per route. Pages compose section components and own only page-level state (modals, filters, pagination). Each page is a named export wrapped in `memo`.
- `src/pages/Profile.tsx` — `ProfileHeader` above Chakra `Tabs` (`lazyMount`): プロフィール (name, goal) / 共有リンク (`ShareSection`) / アカウント (info, password, sign-out/delete). The open tab is kept in `?tab=` (`share` / `account`; none = プロフィール), so link to e.g. `/profile?tab=share`. Because of `lazyMount`, share links are fetched only once that tab is opened.
- `src/pages/SharedMeals.tsx` — the public share page (`/share/:token`). Fetches with `useSharedMeals`, shows a notice for `not_found` / `expired` / fetch errors, has the same month / sort-order filters as List (the summary counts stay for the whole shared range, not the filtered month), and sets `<meta name="robots" content="noindex, nofollow">` (React 19 hoists it into `<head>`).
- `src/components/<page>/` — components used by a single page (`dashboard/`, `list/`, `profile/`, `share/`). The one exception is the share page, which reuses `list/MealGroupList` read-only (omit `onEdit` / `onDelete` to hide the buttons), `list/MonthFilter`, `list/SortOrderFilter`, `dashboard/MealTimeDistributionSection` and `dashboard/MealBalanceSection`; keep those usable without the owner's data. The analysis page also reuses `dashboard/MealBalanceSection` and `dashboard/parts/SectionTitle`. `MealBalanceSection` shows a 「詳しく見る」 link only when `detailHref` is passed (Dashboard only).
  - `profile/ShareSection.tsx` — issue/list/revoke share links (owns its form state, uses `useMealShares`). Parts: `ShareLinkItem.tsx` (copy link, Web Share API "送る" when available, revoke), `RevokeShareDialog.tsx`.
  - `share/` — `SharedMealsHeader` (whose records, goal, range, expiry), `SharedMealsSummary` (counts + meal-time distribution), `SharedMealsNotice` (messages when nothing can be shown).
  - In the share UI, "見せる記録" (`start_date` / `end_date`, the range of meal dates) and "リンクを開ける期間" (`expires_at`) are separate settings; keep the wording "いつの食事から / いつの食事まで" vs "リンクを開ける" so the two are not read as the same deadline. Shared wording lives in `src/utils/shareFormat.ts`.
- `src/pages/Analysis.tsx` — 食事の分析 (`/analysis`). Period is 7 / 30 / 90 days (`ANALYSIS_PERIODS`, default 30, picked with `ChoiceButtonGroup`). `useAnalysisMeals(days)` fetches only `eaten_at, meal_time, categories` from the first day of the previous period to today (in chunks of 1000), and `analyzeMeals(meals, days)` (`src/utils/mealAnalysis.ts`) computes everything on the client: the current balance (`computeMealBalance`), the previous period's ratio and the difference in % points, recorded days, categorization rate, the trend (daily for 7 days, otherwise 7-day buckets from the first day; the last bucket may be shorter), meal time × category counts, and up to 3 rule-based insights (`buildInsights`; no AI). Sections live in `src/components/analysis/`; it also reuses `dashboard/MealBalanceSection` and `dashboard/parts/SectionTitle`. The dashboard's meal-balance card links here (`detailHref="/analysis"`).
- `src/pages/List.tsx` — filters by meal time and by month (`list/MonthFilter`; state is a `YYYY-MM` string, `""` = all months, which is the default. 「月で絞り込む」 starts at this month, then `‹ 2026年11月 ›` / 「今月」 / 「クリア」; sent to the DB as `eaten_at >= YYYY-MM-01 and < next month's 01`). Sort order: `list/SortOrderFilter` (新しい順 `desc` default / 古い順 `asc`); it flips only the date order, meals within a day stay in meal-time order. List does not load all meals: `useMealList` filters, sorts and pages on the DB and returns one page (10 rows) plus `count` (rows matching the filters, for `Pagination`) and `totalCount` (all of the user's meals, for `ListHeader`). Deleting calls `notifyMealsChanged()` to refetch, and steps back a page when the last row of a page is deleted. The old date-range filter (`list/DateRangeFilter.tsx`) is kept on purpose, commented out in `List.tsx`, in case it is brought back (pass the dates to `useMealList` and add `.gte` / `.lte` there); don't delete it as dead code.
- `src/components/ui/` — shared components:
  - `FormField.tsx` — label + input pair built on Chakra `Field`; the label is linked to the `Input` / `Textarea` inside it. Use it for every labeled form control, except groups of checkboxes: wrap those in Chakra `Fieldset` (`Fieldset.Root` / `Fieldset.Legend` / `Fieldset.HelperText`) instead. Inside a `Field`, every checkbox gets the same id, which breaks their labels (see "見せる内容" in `ShareSection.tsx`).
  - `MealFormModal.tsx` — add/edit meal dialog (used by Dashboard and List). Its parts live in `mealForm/` (`MealCategoryPicker` — the category input: Chakra `CheckboxGroup` + `CheckboxCard` in a 2/3-column grid inside a `Fieldset`, so each card is a real checkbox; optional, several allowed).
  - `CalendarPicker.tsx` — month calendar for picking a date (`value` / `onChange`).
  - `ChoiceButtonGroup.tsx` — row of buttons for picking one option (`options` / `value` / `onChange`, generic over the value type; `""` = nothing selected). Used for meal time and goal type.
  - `DateField.tsx` — date input: a button showing the date that opens `CalendarPicker` in a Popover (owns its open state).
  - `Pagination.tsx`, `PrimaryButton.tsx`, `MealThumbnail.tsx`, `ImageLightbox.tsx`.
  - `LogoIcon.tsx` — the app mark (a bowl with a sprouting leaf, inline SVG in `currentColor`; size with `boxSize`, color with `color`/`bg`). `public/favicon.svg` draws the same mark, so change both together.
  - `layout/Header.tsx` (sticky nav + mobile Drawer), `layout/AuthLayout.tsx` (Login/Signup frame).
  - `toaster-instance.ts` — import `toaster` from here (not from `toaster.tsx`) to show toasts.
  - Generated Chakra snippets: `provider.tsx`, `color-mode.tsx`, `toaster.tsx`, `tooltip.tsx`.
- `src/hooks/` — `useAuth`, `useDashboardData()` (Dashboard; never loads all meals: `total` and `distribution` are head-only counts, `weekMeals` are the last 7 days (today included), `recent` is the newest 5, and `streak` comes from `eaten_at` values fetched newest first in chunks of 1000 until `findStreak`'s `gapDate` falls inside the fetched range; returns `{ data, loading, refresh }`; refetches on `notifyMealsChanged()`), `useMealList(query)` (List: one page from the DB, ordered `eaten_at` → `meal_time_order` → `created_at` → `id` so pages never overlap; `loading` is true while the current query's result has not arrived, keeping the previous page on screen; `loaded` turns true after the first result; ignores responses for outdated queries; refetches on `notifyMealsChanged()`). Both select `MEAL_SELECT` and map rows with `toMeal` from `src/lib/mealQuery.ts` — never `select("*")`, which would also return the generated `meal_time_order` column. `useAnalysisMeals(days)` (Analysis; rows for the current and previous period, same `key` / `loading` / `loaded` pattern as `useMealList`; refetches on `notifyMealsChanged()`), `useDashboardStats(weekMeals)` (pure aggregation of the last 7 days for the dashboard, relative to today: today's slots, today/week counts, weekly activity, meal balance; also exports `findStreak` / `computeStreak`, `lastNDays`, and `countByMealTime(meals)`, the meal-time count used by the share page), `useMealShares` (the user's active share links — not revoked, not expired — with `createShare(values)` resolving to the new `MealShare` or `null`, and `revokeShare(id)` resolving to a boolean; validates and shows toasts), `useSharedMeals(token)` (calls `get_shared_meals`, returns `{ result, loading, error }`; no toasts, since the viewer is not an app user), `useSaveMeal` (validates, uploads the image, inserts/updates a meal, deletes a replaced image, shows toasts; `saveMeal` resolves to `true` on success). If the DB write fails it deletes the image it just uploaded; deleting the old image after a successful update is best-effort and never turns the save into a failure.
- `src/constants/` — `mealTime.ts` (`MEAL_TIME_META` labels/colors/order and `MEAL_TIME_ORDER`; derive meal-time lists from these instead of hard-coding; `order` must match the generated column `meals.meal_time_order`), `mealCategory.ts` (`MEAL_CATEGORY_META` label/example/order/`isBalanceTarget`, `MEAL_CATEGORY_ORDER`, `sortMealCategories`, `BALANCED_MEAL_CATEGORIES` = 主食・主菜・副菜), `MEAL_TIME_META[*].isMainMeal` / `MAIN_MEAL_TIMES` in `mealTime.ts` (meals counted for balance; 間食 is not), `auth.ts` (`PASSWORD_MIN_LENGTH`, shared by signup and password change), `date.ts` (`WEEKDAY_LABELS`, indexed by `Date#getDay()`), `meal.ts` (`MEAL_NAME_MAX_LENGTH`, `MEAL_MEMO_MAX_LENGTH`), `goal.ts` (`GOAL_TYPES` / `GoalType`, used by the profile goal form and the share page), `share.ts` (`SHARE_LABEL_MAX_LENGTH`, matching the DB check; `SHARE_EXPIRY_OPTIONS` with string `value`s for `ChoiceButtonGroup` and the number of `days`).
- `src/types/` — `meal.ts` (`Meal` with `categories: MealCategory[]`, `MealCategory`, and `MealSummary`, the fields a list row needs (including `categories`, shown as tags by `list/MealListItem`); list components take `MealSummary` so shared meals without `user_id` / `created_at` fit), `mealShare.ts` (`MealShare`, `SharedMeals`, `SharedMealsResult`).
- `src/styles/` — shared style objects (`inputStyle` for form inputs, `cardStyle` for dashboard cards).
- `src/utils/mealBalance.ts` — `computeMealBalance(meals)`: pure aggregation of categories (share of breakfast/lunch/dinner with 主食・主菜・副菜 all present, the same per meal time, and per category the number of days it appears). Meals with no categories are left out of every number (counted only in `uncategorizedCount`). The caller picks the period: the dashboard passes the last 7 days (`useDashboardStats().balance`), the share page the whole shared range. Shown by `dashboard/MealBalanceSection` (`periodLabel` names the period).
- `src/utils/mealAnalysis.ts` — analysis-page aggregation (`getAnalysisRanges`, `computeBalanceTrend`, `computeCategoryByMealTime`, `buildInsights`, `analyzeMeals`, `toPercent`). Pure; pass `today` in tests or fix the clock.
- `src/utils/mealValidation.ts` — `validateMealInput(name, memo)`: trims and checks meal input, returns the cleaned values or an error message.
- `src/utils/dateUtils.ts` — `toDateStr` (local `YYYY-MM-DD`; `meals.eaten_at` uses this format and is compared as a string), `fromDateStr` (the reverse, local midnight), `toMonthStr` / `shiftMonth` / `formatMonthLabel` (`YYYY-MM` months), display formatters.
- `src/utils/mealList.ts` — `sortMealsForList` (date order by `SortOrder`, default newest first, then meal-time order) and `groupByDate` (→ `DateGroup[]`, same optional `order`), shared by List and the share page.
- `src/utils/shareValidation.ts` (`validateShareInput`), `shareUrl.ts` (`buildShareUrl(token)` → `${origin}/share/${token}`), `shareFormat.ts` (share range / contents / expiry wording).

### Component conventions

- Props are plain values (`fullName`, `email`, `createdAt`), not the Supabase `User` object; the page extracts them from `user`.
- A section that edits data owns its own form state and save handler (e.g. `ProfileEditSection`, `GoalSection`, `PasswordSection`); the page passes only initial values.
- Callbacks passed to `memo` components are wrapped in `useCallback` in the parent.
- Non-component exports from a component file are limited to types (e.g. `GoalType`, `DateGroup`).

### Chakra UI v3 notes

- Uses `defaultSystem` (not a custom theme). Color mode is managed via `next-themes` through the generated `color-mode.tsx` wrapper.
- `variant="filled"` on `Input` does not exist in v3; use `"outline"`, `"subtle"`, or `"flushed"`.
- Use `colorPalette` prop (not `colorScheme`) on buttons and interactive elements.

## Testing

Vitest + Testing Library on jsdom (`src/test/setup.ts` loads `jest-dom`). Tests sit next to the file they cover (`*.test.ts(x)`).

- Saving a meal goes through `supabase.rpc("save_meal", …)`, so tests of `useSaveMeal` / `MealFormModal` mock `rpc` and assert on its `p_*` arguments.
- Mock Supabase and the toaster with `vi.hoisted` + `vi.mock("@/lib/supabase", ...)` / `vi.mock("@/components/ui/toaster-instance", ...)` (see `src/pages/Profile.test.tsx`, `src/hooks/useMealList.test.tsx`, `src/hooks/useDashboardData.test.tsx`). Profile renders `ShareSection`, so a Profile test's Supabase mock must also provide `from(...)` returning an empty list; otherwise fetching share links fails and shows an error toast.
- Components that sit on top of a data hook (`ShareSection`, `SharedMeals`) are tested by mocking the hook module (`vi.mock("@/hooks/useMealShares", ...)`); the hooks themselves are tested against a mocked Supabase query chain (see `src/hooks/useMealShares.test.tsx`).
- Wrap rendered components in `<ChakraProvider value={defaultSystem}>`; provide auth with `<AuthContext.Provider value={...}>`.
- For date-dependent logic, fix the clock with `vi.useFakeTimers({ toFake: ["Date"] })` + `vi.setSystemTime(...)` (see `src/hooks/useDashboardStats.test.ts`).
- jsdom has no `ResizeObserver`; tests that open a Chakra Popover must stub it (see `src/components/ui/DateField.test.tsx`).
- Prefer querying form controls by label (`getByLabelText`) now that labels are linked via `FormField`.

## Known limitations

- No screen loads all of a user's meals any more, so Supabase's 1000-row cap per select does not skew numbers: List pages on the DB (`useMealList`), Dashboard counts on the DB and fetches only recent rows (`useDashboardData`), and the share page reads one jsonb value from `get_shared_meals`. The share page does return every meal in the shared range in one response, so a very long range makes that response large.
- Dashboard makes about 8 requests per load (counts per meal time, last 7 days, recent 5, streak dates). A single RPC that aggregates on the DB would cut that to one if it becomes a problem.
