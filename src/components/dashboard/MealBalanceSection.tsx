import { memo } from "react";
import type { FC } from "react";
import { Box, Flex, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { FaArrowRight, FaBalanceScale } from "react-icons/fa";
import { Link as RouterLink } from "react-router-dom";
import { SectionTitle } from "@/components/dashboard/parts/SectionTitle";
import { cardStyle } from "@/styles/dashboardCardStyle";
import { MEAL_TIME_META } from "@/constants/mealTime";
import { MEAL_CATEGORY_META } from "@/constants/mealCategory";
import type { MealBalance } from "@/utils/mealBalance";

type MealBalanceSectionProps = {
  balance: MealBalance;
  // 集計した期間（例：「直近7日間」「共有されている期間」）
  periodLabel: string;
  // 指定すると、見出しの右に「詳しく見る」のリンクを出す（ダッシュボードから分析ページへ）
  detailHref?: string;
};

const SubHeading: FC<{ children: string }> = ({ children }) => (
  <Text fontSize="xs" fontWeight="semibold" color="gray.500" mb={2.5}>
    {children}
  </Text>
);

// 横棒。数値は隣のテキストで伝えるので、読み上げからは外す
const Bar: FC<{ ratio: number; color: string }> = ({ ratio, color }) => (
  <Box
    aria-hidden
    flex="1"
    h="8px"
    borderRadius="full"
    bg="gray.100"
    overflow="hidden"
  >
    <Box
      h="full"
      w={`${Math.round(ratio * 100)}%`}
      minW={ratio > 0 ? "8px" : "0"}
      borderRadius="full"
      bg={color}
      transition="width 0.4s ease"
    />
  </Box>
);

// 食事のカテゴリーから、主食・主菜・副菜のそろい具合とカテゴリーごとの日数を出す。
// ダッシュボード（直近7日間）と共有ページ（共有範囲全体）で使う
export const MealBalanceSection: FC<MealBalanceSectionProps> = memo(
  ({ balance, periodLabel, detailHref }) => {
    const {
      mainMealCount,
      balancedCount,
      byMealTime,
      categorizedDays,
      categoryDays,
      uncategorizedCount,
    } = balance;
    const balancedPct =
      mainMealCount > 0 ? Math.round((balancedCount / mainMealCount) * 100) : null;
    const targetDays = categoryDays.filter(
      (c) => MEAL_CATEGORY_META[c.category].isBalanceTarget,
    );
    const otherDays = categoryDays.filter(
      (c) => !MEAL_CATEGORY_META[c.category].isBalanceTarget,
    );

    return (
      <Box {...cardStyle} p={{ base: 5, md: 6 }}>
        <Flex justify="space-between" align="flex-start" gap={3}>
          <SectionTitle icon={FaBalanceScale}>食事バランス</SectionTitle>
          {detailHref && (
            <RouterLink to={detailHref}>
              <Flex
                align="center"
                gap={1.5}
                fontSize="sm"
                fontWeight="semibold"
                color="teal.600"
                _hover={{ color: "teal.700" }}
                whiteSpace="nowrap"
              >
                詳しく見る
                <FaArrowRight size={11} aria-hidden />
              </Flex>
            </RouterLink>
          )}
        </Flex>
        <Text fontSize="xs" color="gray.500" mt={-3} mb={5}>
          {periodLabel}・カテゴリーを付けた食事
          {uncategorizedCount > 0 &&
            `（カテゴリー未入力の${uncategorizedCount}件は除く）`}
        </Text>

        {categorizedDays === 0 ? (
          <Text fontSize="sm" color="gray.500" py={4} textAlign="center">
            食事にカテゴリーを付けて記録すると、主食・主菜・副菜のそろい具合がここに表示されます
          </Text>
        ) : (
          <Stack gap={6}>
            {/* そろった食事の割合 */}
            <Flex align="center" gap={4}>
              <Text
                fontSize={{ base: "3xl", md: "4xl" }}
                fontWeight="bold"
                color="teal.600"
                lineHeight="1"
                flexShrink={0}
              >
                {balancedPct === null ? "—" : `${balancedPct}%`}
              </Text>
              <Box>
                <Text fontSize="sm" fontWeight="semibold" color="gray.800">
                  主食・主菜・副菜がそろった食事
                </Text>
                <Text fontSize="xs" color="gray.500" mt={0.5}>
                  {mainMealCount > 0
                    ? `朝・昼・夕 ${mainMealCount}食のうち ${balancedCount}食`
                    : "朝食・昼食・夕食の記録がありません"}
                </Text>
              </Box>
            </Flex>

            {/* 時間帯ごとのそろい具合 */}
            <Box>
              <SubHeading>時間帯ごと</SubHeading>
              <Stack gap={2.5}>
                {byMealTime.map(({ mealTime, total, balanced }) => {
                  const meta = MEAL_TIME_META[mealTime];
                  return (
                    <Flex key={mealTime} align="center" gap={3}>
                      <Text fontSize="sm" color="gray.700" w="3em" flexShrink={0}>
                        {meta.label}
                      </Text>
                      <Bar
                        ratio={total > 0 ? balanced / total : 0}
                        color={`${meta.colorPalette}.400`}
                      />
                      <Text
                        fontSize="xs"
                        color="gray.500"
                        w="4.5em"
                        textAlign="right"
                        flexShrink={0}
                      >
                        {total > 0 ? `${balanced}/${total}食` : "記録なし"}
                      </Text>
                    </Flex>
                  );
                })}
              </Stack>
            </Box>

            {/* カテゴリーごとの日数 */}
            <Box>
              <SubHeading>{`カテゴリーがあった日（${categorizedDays}日のうち）`}</SubHeading>
              <SimpleGrid columns={{ base: 2, sm: 3 }} gap={2}>
                {targetDays.map(({ category, days }) => (
                  <Flex
                    key={category}
                    justify="space-between"
                    align="baseline"
                    px={3}
                    py={2}
                    borderRadius="lg"
                    bg={days === 0 ? "orange.50" : "gray.50"}
                  >
                    <Text fontSize="sm" color="gray.700">
                      {MEAL_CATEGORY_META[category].label}
                    </Text>
                    <Text
                      fontSize="sm"
                      fontWeight="semibold"
                      color={days === 0 ? "orange.600" : "gray.900"}
                    >
                      {days}日
                    </Text>
                  </Flex>
                ))}
              </SimpleGrid>
              {otherDays.map(({ category, days }) => (
                <Text key={category} fontSize="xs" color="gray.500" mt={2.5}>
                  {MEAL_CATEGORY_META[category].label}があった日：{days}日（そろい具合には含めない）
                </Text>
              ))}
            </Box>
          </Stack>
        )}
      </Box>
    );
  },
);
