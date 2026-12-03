import { memo } from "react";
import type { FC } from "react";
import { Box, Flex, Text } from "@chakra-ui/react";
import { FaChartBar } from "react-icons/fa";
import { SectionTitle } from "@/components/dashboard/parts/SectionTitle";
import { cardStyle } from "@/styles/dashboardCardStyle";
import { toPercent } from "@/utils/mealAnalysis";
import type { TrendBucket } from "@/utils/mealAnalysis";

type BalanceTrendSectionProps = {
  trend: TrendBucket[];
};

// 主食・主菜・副菜がそろった食事の割合の推移（日ごと、または週ごと）。
// 週間アクティビティと同じく Box の棒で描く。数値は棒の上の文字で伝え、棒自体は読み上げない
export const BalanceTrendSection: FC<BalanceTrendSectionProps> = memo(
  ({ trend }) => {
    const isDaily = trend.length > 0 && trend[0].range.start === trend[0].range.end;
    return (
      <Box {...cardStyle} p={{ base: 5, md: 6 }}>
        <SectionTitle icon={FaChartBar}>そろった食事の推移</SectionTitle>
        <Text fontSize="xs" color="gray.500" mt={-3} mb={5}>
          {isDaily ? "日ごと" : "7日ごと"}・朝・昼・夕のうち主食・主菜・副菜がそろった割合
        </Text>
        <Box overflowX="auto">
          <Flex
            align="flex-end"
            gap={{ base: 1.5, md: 2.5 }}
            h="180px"
            minW={`${trend.length * 36}px`}
          >
            {trend.map((bucket) => (
              <Flex
                key={bucket.key}
                direction="column"
                align="center"
                justify="flex-end"
                flex={1}
                h="full"
                gap={2}
              >
                <Text
                  fontSize="xs"
                  fontWeight="bold"
                  color={bucket.ratio === null ? "gray.300" : "gray.700"}
                >
                  {bucket.ratio === null ? "—" : `${toPercent(bucket.ratio)}%`}
                </Text>
                <Box
                  aria-hidden
                  w="full"
                  maxW="34px"
                  h={
                    bucket.ratio === null
                      ? "4%"
                      : `${Math.max(bucket.ratio * 100, 4)}%`
                  }
                  minH="6px"
                  borderRadius="lg"
                  transition="height 0.3s ease"
                  style={{
                    background:
                      bucket.ratio === null
                        ? "#f1f5f9"
                        : "linear-gradient(180deg, #5eead4, #0d9488)",
                  }}
                />
                <Text fontSize="xs" color="gray.500" whiteSpace="nowrap">
                  {bucket.label}
                </Text>
              </Flex>
            ))}
          </Flex>
        </Box>
      </Box>
    );
  },
);
