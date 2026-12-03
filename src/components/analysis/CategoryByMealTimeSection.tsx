import { memo } from "react";
import type { FC } from "react";
import { Box, Table, Text } from "@chakra-ui/react";
import { FaTable } from "react-icons/fa";
import { SectionTitle } from "@/components/dashboard/parts/SectionTitle";
import { cardStyle } from "@/styles/dashboardCardStyle";
import { MEAL_TIME_META } from "@/constants/mealTime";
import { MEAL_CATEGORY_META, MEAL_CATEGORY_ORDER } from "@/constants/mealCategory";
import { toPercent } from "@/utils/mealAnalysis";
import type { CategoryByMealTimeRow } from "@/utils/mealAnalysis";

type CategoryByMealTimeSectionProps = {
  rows: CategoryByMealTimeRow[];
};

// 割合が高いほど濃い色にする
const cellBg = (ratio: number) =>
  ratio === 0
    ? "gray.50"
    : ratio < 0.25
      ? "teal.50"
      : ratio < 0.5
        ? "teal.100"
        : ratio < 0.75
          ? "teal.200"
          : "teal.300";

// 時間帯 × カテゴリー：その時間帯の食事のうち、各カテゴリーが付いていた割合を色の濃さで表す
export const CategoryByMealTimeSection: FC<CategoryByMealTimeSectionProps> = memo(
  ({ rows }) => (
    <Box {...cardStyle} p={{ base: 5, md: 6 }}>
      <SectionTitle icon={FaTable}>時間帯ごとのカテゴリー</SectionTitle>
      <Text fontSize="xs" color="gray.500" mt={-3} mb={4}>
        その時間帯の食事のうち、カテゴリーが付いていた割合（色が濃いほど多い）
      </Text>
      <Table.ScrollArea>
        <Table.Root size="sm" variant="line" css={{ tableLayout: "fixed" }} minW="560px">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader w="4.5em" color="gray.500" fontSize="xs">
                時間帯
              </Table.ColumnHeader>
              {MEAL_CATEGORY_ORDER.map((category) => (
                <Table.ColumnHeader
                  key={category}
                  textAlign="center"
                  color="gray.600"
                  fontSize="xs"
                  wordBreak="keep-all"
                >
                  {MEAL_CATEGORY_META[category].label}
                </Table.ColumnHeader>
              ))}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {rows.map((row) => (
              <Table.Row key={row.mealTime}>
                <Table.Cell fontSize="sm" color="gray.700">
                  {MEAL_TIME_META[row.mealTime].label}
                  <Text as="span" display="block" fontSize="2xs" color="gray.400">
                    {row.total}食
                  </Text>
                </Table.Cell>
                {row.cells.map(({ category, count }) => {
                  const ratio = row.total > 0 ? count / row.total : null;
                  return (
                    <Table.Cell key={category} p={1}>
                      <Box
                        bg={ratio === null ? "transparent" : cellBg(ratio)}
                        borderRadius="md"
                        py={2}
                        textAlign="center"
                        fontSize="xs"
                        fontWeight="semibold"
                        color={ratio === null ? "gray.300" : "gray.800"}
                        title={ratio === null ? undefined : `${count}/${row.total}食`}
                      >
                        {ratio === null ? "—" : `${toPercent(ratio)}%`}
                      </Box>
                    </Table.Cell>
                  );
                })}
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Table.ScrollArea>
    </Box>
  ),
);
