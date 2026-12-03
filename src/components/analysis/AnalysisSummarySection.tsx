import { memo } from "react";
import type { FC, ReactNode } from "react";
import { Box, SimpleGrid, Text } from "@chakra-ui/react";
import { cardStyle } from "@/styles/dashboardCardStyle";
import { toPercent } from "@/utils/mealAnalysis";

type AnalysisSummarySectionProps = {
  days: number;
  // 前の期間と比べた、そろった食事の割合の差（% ポイント）。比べられなければ null
  ratioDiffPoints: number | null;
  previousRatio: number | null;
  recordedDays: number;
  mealCount: number;
  categorizedRatio: number | null;
};

// カテゴリーの入力率がこれを下回ったら、付けると分析が正確になることを伝える
const LOW_CATEGORIZED_RATIO = 0.7;

const SummaryTile: FC<{
  label: string;
  value: ReactNode;
  valueColor?: string;
  note: string;
}> = ({ label, value, valueColor = "gray.900", note }) => (
  <Box {...cardStyle} px={{ base: 4, md: 5 }} py={{ base: 4, md: 5 }}>
    <Text fontSize="xs" color="gray.500" fontWeight="medium" mb={1.5}>
      {label}
    </Text>
    <Text
      fontSize={{ base: "2xl", md: "3xl" }}
      fontWeight="bold"
      color={valueColor}
      lineHeight="1"
    >
      {value}
    </Text>
    <Text fontSize="xs" color="gray.500" mt={2}>
      {note}
    </Text>
  </Box>
);

const diffLabel = (diff: number) => (diff > 0 ? `+${diff}pt` : `${diff}pt`);
const diffColor = (diff: number) =>
  diff > 0 ? "teal.600" : diff < 0 ? "orange.600" : "gray.700";

// 分析ページ上部の数字：前の期間との比較・記録した日数・カテゴリーの入力率
export const AnalysisSummarySection: FC<AnalysisSummarySectionProps> = memo(
  ({
    days,
    ratioDiffPoints,
    previousRatio,
    recordedDays,
    mealCount,
    categorizedRatio,
  }) => (
    <Box>
      <SimpleGrid columns={{ base: 1, sm: 3 }} gap={{ base: 3, md: 5 }}>
        <SummaryTile
          label={`前の${days}日間と比べて`}
          value={ratioDiffPoints === null ? "—" : diffLabel(ratioDiffPoints)}
          valueColor={
            ratioDiffPoints === null ? "gray.400" : diffColor(ratioDiffPoints)
          }
          note={
            previousRatio === null
              ? "前の期間の朝・昼・夕の記録がありません"
              : `そろった食事の割合（前の期間は ${toPercent(previousRatio)}%）`
          }
        />
        <SummaryTile
          label="記録した日"
          value={`${recordedDays}/${days}日`}
          note={`${mealCount}食を記録`}
        />
        <SummaryTile
          label="カテゴリーの入力率"
          value={
            categorizedRatio === null ? "—" : `${toPercent(categorizedRatio)}%`
          }
          note="記録した食事のうち、カテゴリーを付けた割合"
        />
      </SimpleGrid>
      {categorizedRatio !== null && categorizedRatio < LOW_CATEGORIZED_RATIO && (
        <Text fontSize="sm" color="orange.700" bg="orange.50" borderRadius="lg" px={4} py={2.5} mt={3}>
          カテゴリーを付けていない食事は分析に入りません。記録にカテゴリーを付けると、分析が正確になります。
        </Text>
      )}
    </Box>
  ),
);
