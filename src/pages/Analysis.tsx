import { memo, useCallback, useMemo, useState } from "react";
import type { FC } from "react";
import { Box, Flex, Grid, Heading, Spinner, Stack, Text } from "@chakra-ui/react";
import { useAnalysisMeals } from "@/hooks/useAnalysisMeals";
import { ChoiceButtonGroup } from "@/components/ui/ChoiceButtonGroup";
import { AnalysisSummarySection } from "@/components/analysis/AnalysisSummarySection";
import { InsightsSection } from "@/components/analysis/InsightsSection";
import { BalanceTrendSection } from "@/components/analysis/BalanceTrendSection";
import { CategoryByMealTimeSection } from "@/components/analysis/CategoryByMealTimeSection";
import { MealBalanceSection } from "@/components/dashboard/MealBalanceSection";
import { ANALYSIS_PERIODS, analyzeMeals } from "@/utils/mealAnalysis";
import type { AnalysisPeriod } from "@/utils/mealAnalysis";

// ChoiceButtonGroup は文字列の値を扱うので、日数を文字列にして渡す
const PERIOD_OPTIONS = ANALYSIS_PERIODS.map((days) => ({
  value: String(days),
  label: `${days}日間`,
}));

const DEFAULT_PERIOD: AnalysisPeriod = 30;

// 食事の分析：期間を選んで、主食・主菜・副菜のそろい具合の推移・時間帯ごとの傾向・気づきを見る
export const Analysis: FC = memo(() => {
  const [days, setDays] = useState<AnalysisPeriod>(DEFAULT_PERIOD);
  const { meals, loading, loaded } = useAnalysisMeals(days);
  const analysis = useMemo(() => analyzeMeals(meals, days), [meals, days]);

  const handlePeriodChange = useCallback(
    (value: string) => setDays(Number(value) as AnalysisPeriod),
    [],
  );

  return (
    <Box bg="gray.50" minH="100svh" px={{ base: 4, md: 8 }} py={{ base: 6, md: 10 }}>
      <Box maxW="1120px" mx="auto">
        <Flex
          justify="space-between"
          align={{ base: "stretch", md: "flex-end" }}
          direction={{ base: "column", md: "row" }}
          gap={4}
          mb={{ base: 5, md: 7 }}
        >
          <Box>
            <Heading as="h2" fontSize={{ base: "xl", md: "2xl" }} color="gray.900">
              食事の分析
            </Heading>
            <Text fontSize="sm" color="gray.500" mt={1}>
              カテゴリーを付けた記録から、主食・主菜・副菜のそろい具合と傾向を振り返ります
            </Text>
          </Box>
          <Box w={{ base: "full", md: "320px" }} role="group" aria-label="分析する期間">
            <ChoiceButtonGroup
              options={PERIOD_OPTIONS}
              value={String(days)}
              onChange={handlePeriodChange}
            />
          </Box>
        </Flex>

        {!loaded ? (
          <Flex justify="center" py={20}>
            <Spinner size="lg" color="teal.500" borderWidth="3px" />
          </Flex>
        ) : (
          <Stack
            gap={{ base: 5, md: 6 }}
            opacity={loading ? 0.6 : 1}
            transition="opacity 0.2s ease"
            aria-busy={loading}
          >
            <AnalysisSummarySection
              days={days}
              ratioDiffPoints={analysis.ratioDiffPoints}
              previousRatio={analysis.previousRatio}
              recordedDays={analysis.recordedDays}
              mealCount={analysis.mealCount}
              categorizedRatio={analysis.categorizedRatio}
            />

            <InsightsSection insights={analysis.insights} />

            <Grid
              templateColumns={{ base: "1fr", lg: "1.4fr 1fr" }}
              gap={{ base: 5, md: 6 }}
              alignItems="start"
            >
              <Stack gap={{ base: 5, md: 6 }} minW={0}>
                <BalanceTrendSection trend={analysis.trend} />
                <CategoryByMealTimeSection rows={analysis.byMealTime} />
              </Stack>
              <MealBalanceSection
                balance={analysis.balance}
                periodLabel={`直近${days}日間`}
              />
            </Grid>
          </Stack>
        )}
      </Box>
    </Box>
  );
});
