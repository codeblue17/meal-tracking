import { Fragment, memo } from "react";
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

// 「ごはん・パン・麺」を語の途中（「麺」だけ次の行など）で改行させない。
// 親に wordBreak="keep-all" を指定して文字の間では折り返さず、「・」の後に <wbr> を入れてそこでだけ改行させる。
// 要素で区切らないので、スクリーンリーダーが読む名前は元の文字列のまま
const PhraseText: FC<{ text: string }> = ({ text }) =>
  text.split("・").map((phrase, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          ・<wbr />
        </>
      )}
      {phrase}
    </Fragment>
  ));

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
                  <CheckboxCard.Content gap={0.5} wordBreak="keep-all">
                    <CheckboxCard.Label fontSize="sm" fontWeight="semibold">
                      <PhraseText text={meta.label} />
                    </CheckboxCard.Label>
                    <CheckboxCard.Description
                      fontSize="xs"
                      color="gray.500"
                      lineHeight="short"
                    >
                      <PhraseText text={meta.example} />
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
