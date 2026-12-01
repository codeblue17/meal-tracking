import { memo } from "react";
import type { FC } from "react";
import { CheckboxCard, CheckboxGroup, Fieldset, Grid } from "@chakra-ui/react";
import type { MealCategory } from "@/types/meal";
import {
  MEAL_CATEGORY_META,
  MEAL_CATEGORY_ORDER,
  sortMealCategories,
} from "@/constants/mealCategory";

type MealCategoryPickerProps = {
  value: MealCategory[];
  onChange: (value: MealCategory[]) => void;
};

// 食事のカテゴリーを複数選ぶ。見た目は押して切り替えるカード、中身はチェックボックス
// （スクリーンリーダーには「チェックボックス」として伝わる）。
// チェックボックスの組は Field で囲むと id が重複するため Fieldset でまとめる
export const MealCategoryPicker: FC<MealCategoryPickerProps> = memo(
  ({ value, onChange }) => (
    <Fieldset.Root gap={2}>
      <Fieldset.Legend color="gray.700" fontSize="sm" fontWeight="medium">
        カテゴリー
      </Fieldset.Legend>
      <Fieldset.HelperText fontSize="xs" color="gray.500" mt={-1}>
        任意・複数選べます
      </Fieldset.HelperText>
      <CheckboxGroup
        value={value}
        onValueChange={(next) =>
          onChange(sortMealCategories(next as MealCategory[]))
        }
      >
        <Grid
          templateColumns={{ base: "repeat(2, 1fr)", sm: "repeat(3, 1fr)" }}
          gap={2}
        >
          {MEAL_CATEGORY_ORDER.map((category) => {
            const meta = MEAL_CATEGORY_META[category];
            return (
              <CheckboxCard.Root
                key={category}
                value={category}
                size="sm"
                variant="surface"
                colorPalette="teal"
                bg="white"
                borderRadius="xl"
                cursor="pointer"
              >
                <CheckboxCard.HiddenInput />
                <CheckboxCard.Control px={3} py={2.5} gap={2}>
                  <CheckboxCard.Content gap={0.5}>
                    <CheckboxCard.Label fontSize="sm" fontWeight="semibold">
                      {meta.label}
                    </CheckboxCard.Label>
                    <CheckboxCard.Description
                      fontSize="xs"
                      color="gray.500"
                      lineHeight="short"
                    >
                      {meta.example}
                    </CheckboxCard.Description>
                  </CheckboxCard.Content>
                  <CheckboxCard.Indicator />
                </CheckboxCard.Control>
              </CheckboxCard.Root>
            );
          })}
        </Grid>
      </CheckboxGroup>
    </Fieldset.Root>
  ),
);
