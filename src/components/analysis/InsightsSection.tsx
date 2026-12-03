import { memo } from "react";
import type { FC } from "react";
import { Box, Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { FaLightbulb } from "react-icons/fa";
import { SectionTitle } from "@/components/dashboard/parts/SectionTitle";
import { cardStyle } from "@/styles/dashboardCardStyle";

type InsightsSectionProps = {
  insights: string[];
};

// 集計結果から決まったルールで作った「気づき」（buildInsights）を並べる
export const InsightsSection: FC<InsightsSectionProps> = memo(({ insights }) => (
  <Box {...cardStyle} p={{ base: 5, md: 6 }}>
    <SectionTitle icon={FaLightbulb}>気づき</SectionTitle>
    {insights.length === 0 ? (
      <Text fontSize="sm" color="gray.500">
        記録が増えると、食事の傾向からのひとことがここに表示されます
      </Text>
    ) : (
      <Stack as="ul" gap={3} listStyleType="none">
        {insights.map((insight) => (
          <Flex as="li" key={insight} gap={3} align="flex-start">
            <Icon as={FaLightbulb} color="yellow.500" boxSize={3.5} mt={1} flexShrink={0} aria-hidden />
            <Text fontSize="sm" color="gray.800" lineHeight="1.8">
              {insight}
            </Text>
          </Flex>
        ))}
      </Stack>
    )}
  </Box>
));
