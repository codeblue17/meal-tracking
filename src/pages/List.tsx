import { memo, useCallback, useMemo, useState } from "react";
import type { FC } from "react";
import { Box, Flex, Spinner } from "@chakra-ui/react";
import { useMealList } from "@/hooks/useMealList";
import { notifyMealsChanged } from "@/lib/mealEvents";
import { supabase } from "@/lib/supabase";
import { toaster } from "@/components/ui/toaster-instance";
import { MealFormModal } from "@/components/ui/MealFormModal";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { Pagination } from "@/components/ui/Pagination";
import { ListHeader } from "@/components/list/ListHeader";
import { MealTimeFilter } from "@/components/list/MealTimeFilter";
import type { MealTimeFilterValue } from "@/components/list/MealTimeFilter";
// 日付範囲フィルタは表示月フィルタに置き換えた。再採用に備えてコメントアウトで残す
// import { DateRangeFilter } from "@/components/list/DateRangeFilter";
// import type { DateRange } from "@/components/list/DateRangeFilter";
import { MonthFilter } from "@/components/list/MonthFilter";
import { SortOrderFilter } from "@/components/list/SortOrderFilter";
import { EmptyMealList } from "@/components/list/EmptyMealList";
import { MealGroupList } from "@/components/list/MealGroupList";
import type { Meal } from "@/types/meal";
import { deleteMealImage } from "@/utils/imageUpload";
import { groupByDate } from "@/utils/mealList";
import type { SortOrder } from "@/utils/mealList";

const PAGE_SIZE = 10;

export const List: FC = memo(() => {
  const [mealTimeFilter, setMealTimeFilter] =
    useState<MealTimeFilterValue>("all");
  // 表示する月（YYYY-MM）。空文字は絞り込みなし（初期表示はすべて）
  const [month, setMonth] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  // 日付範囲フィルタ（コメントアウト中）
  // const [dateFrom, setDateFrom] = useState("");
  // const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isMealModalOpen, setIsMealModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // 絞り込み・並び替え・ページ分けは DB 側で行い、表示する 1 ページ分だけを取得する。
  // 日付範囲フィルタを戻すときは、dateFrom / dateTo を useMealList に渡し、
  // そこで .gte("eaten_at", dateFrom) / .lte("eaten_at", dateTo) を足す
  const { meals, count, totalCount, loading, loaded } = useMealList({
    mealTime: mealTimeFilter,
    month,
    sortOrder,
    page,
    pageSize: PAGE_SIZE,
  });

  // 絞り込み条件が変わったら1ページ目に戻す
  const handleMealTimeFilterChange = useCallback(
    (value: MealTimeFilterValue) => {
      setMealTimeFilter(value);
      setPage(1);
    },
    [],
  );

  const handleMonthChange = useCallback((value: string) => {
    setMonth(value);
    setPage(1);
  }, []);

  const handleSortOrderChange = useCallback((value: SortOrder) => {
    setSortOrder(value);
    setPage(1);
  }, []);

  // 日付範囲フィルタ（コメントアウト中）
  // const handleDateRangeChange = useCallback(({ from, to }: DateRange) => {
  //   setDateFrom(from);
  //   setDateTo(to);
  //   setPage(1);
  // }, []);

  const openEditModal = useCallback(
    (mealId: string) => {
      const meal = meals.find((m) => m.id === mealId);
      if (!meal) return;
      setEditingMeal(meal);
      setIsMealModalOpen(true);
    },
    [meals],
  );

  const handleDelete = useCallback(
    async (mealId: string) => {
      const meal = meals.find((m) => m.id === mealId);
      if (!supabase || !meal) return;
      setDeletingId(meal.id);
      try {
        const { error } = await supabase
          .from("meals")
          .delete()
          .eq("id", meal.id);
        if (error) throw error;
        if (meal.image_path) await deleteMealImage(meal.image_path);
        // ページの最後の 1 件を消したら、空のページを出さないよう前のページへ戻る
        if (meals.length === 1 && page > 1) setPage(page - 1);
        // 表示中のページ（と他の画面の集計）を取り直す
        notifyMealsChanged();
        toaster.create({ title: "削除しました", type: "success" });
      } catch {
        toaster.create({ title: "削除に失敗しました", type: "error" });
      } finally {
        setDeletingId(null);
      }
    },
    [meals, page],
  );

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  // 別の画面での削除などで件数が減った場合もページャーの表示は範囲内に収める
  const currentPage = Math.min(page, totalPages);

  // 取得した 1 ページ分（DB 側で並べ済み）を日付ごとにまとめる
  const pagedGroups = useMemo(
    () => groupByDate(meals, sortOrder),
    [meals, sortOrder],
  );

  return (
    <Box
      bg="gray.50"
      minH="100svh"
      px={{ base: 4, md: 8 }}
      py={{ base: 8, md: 12 }}
    >
      <Box maxW="720px" mx="auto">
        {/* ヘッダー */}
        <ListHeader totalCount={totalCount} />

        {/* 時間帯フィルタ */}
        <MealTimeFilter
          value={mealTimeFilter}
          onChange={handleMealTimeFilterChange}
        />

        {/* 表示月フィルタ・並び順 */}
        <Flex align="center" justify="space-between" gap={3} mb={6} wrap="wrap">
          <MonthFilter value={month} onChange={handleMonthChange} />
          <SortOrderFilter value={sortOrder} onChange={handleSortOrderChange} />
        </Flex>

        {/* 日付フィルタ（表示月フィルタに置き換え。再採用に備えて残す） */}
        {/* <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onChange={handleDateRangeChange}
        /> */}

        {/* 食事記録リスト */}
        {/* 初回（と、表示中の結果が空のとき）はスピナー。
            条件を変えたときは前の結果を薄く表示したまま取り直す */}
        {!loaded || (loading && meals.length === 0) ? (
          <Flex justify="center" py={20}>
            <Spinner size="lg" color="teal.500" borderWidth="3px" />
          </Flex>
        ) : meals.length === 0 ? (
          // 日付範囲フィルタ使用時: mealTimeFilter !== "all" || !!dateFrom || !!dateTo
          <EmptyMealList isFiltered={mealTimeFilter !== "all" || !!month} />
        ) : (
          <Box
            opacity={loading ? 0.6 : 1}
            transition="opacity 0.2s ease"
            aria-busy={loading}
          >
            <MealGroupList
              groups={pagedGroups}
              deletingId={deletingId}
              onPreviewImage={setPreviewImageUrl}
              onEdit={openEditModal}
              onDelete={handleDelete}
            />

            {/* ページャー */}
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          </Box>
        )}
      </Box>

      <MealFormModal
        open={isMealModalOpen}
        initialMeal={editingMeal ?? undefined}
        onClose={() => {
          setIsMealModalOpen(false);
          setEditingMeal(null);
        }}
      />

      <ImageLightbox
        imageUrl={previewImageUrl}
        onClose={() => setPreviewImageUrl(null)}
      />
    </Box>
  );
});
