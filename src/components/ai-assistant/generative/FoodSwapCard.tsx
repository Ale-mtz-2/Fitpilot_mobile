import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  resetDietStandaloneFoodSwap,
  swapDietStandaloneFood,
} from '../../../services/diet';
import { useDietMenuUpdatesStore } from '../../../store/dietMenuUpdatesStore';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import { describeAiAssistantCardDate } from '../../../utils/aiAssistantParts';
import type { FoodSwapOptionV1, FoodSwapPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';
import type { AiAssistantCardContext } from './registry';
import { useAiAssistantCardAction } from './useAiAssistantCardAction';

type Props = { props: FoodSwapPropsV1; summary: string; context: AiAssistantCardContext };

const describeOption = (option: FoodSwapOptionV1) =>
  [option.portion, option.calories_kcal !== null ? `${Math.round(option.calories_kcal)} kcal` : null]
    .filter(Boolean)
    .join(' · ');

/** food_swap@1: pick an equivalent and confirm; Deshacer puts it back. */
export const FoodSwapCard: React.FC<Props> = ({ props, summary, context }) => {
  const aurora = useAurora();
  const publishUpdatedMenu = useDietMenuUpdatesStore((state) => state.publishUpdatedMenu);
  const { applied, busy, error, ready, confirmAndApply, undo } = useAiAssistantCardAction(
    context,
    'food_swap',
  );
  const where = props.recipe_title
    ? `${props.meal_name} · ${props.recipe_title}`
    : props.meal_name;

  const choose = (option: FoodSwapOptionV1) =>
    confirmAndApply({
      title: 'Cambiar alimento',
      message: `¿Cambiar ${props.current.name} por ${option.name}${
        option.portion ? ` (${option.portion})` : ''
      } en ${props.meal_name}? Mantiene los mismos equivalentes y puedes deshacerlo.`,
      confirm: 'Cambiar',
      work: async () => {
        const menu = await swapDietStandaloneFood(
          props.menu_id,
          props.menu_item_id,
          option.food_id,
          props.date,
        );
        publishUpdatedMenu(menu);
      },
      detail: { from: props.current.name, to: option.name },
    });

  const putBack = () =>
    undo(
      async () => {
        // Already swapped before the card: go back to that food, not the plan's.
        const menu = props.original_name
          ? await swapDietStandaloneFood(
              props.menu_id,
              props.menu_item_id,
              props.current.food_id,
              props.date,
            )
          : await resetDietStandaloneFoodSwap(props.menu_id, props.menu_item_id, props.date);
        publishUpdatedMenu(menu);
      },
      { from: applied?.detail.to, to: props.current.name },
    );

  return (
    <AiAssistantCardShell
      title="Cambiar alimento"
      dateLabel={describeAiAssistantCardDate(props.date, getTodayDateKey())}
      accessibilityLabel={summary}
    >
      <View style={styles.titleBlock}>
        <Text style={[auroraType.headline, { color: aurora.text }]} numberOfLines={2}>
          {props.current.name}
          {props.current.portion ? (
            <Text style={[styles.meta, { color: aurora.muted }]}> · {props.current.portion}</Text>
          ) : null}
        </Text>
        <Text style={[styles.meta, { color: aurora.muted }]} numberOfLines={1}>
          {where}
        </Text>
      </View>

      {applied ? (
        <View style={styles.applied}>
          <Text style={[styles.appliedText, { color: aurora.text }]}>
            Lo cambiaste por {applied.detail.to ?? 'otro alimento'}.
          </Text>
          <Pressable
            onPress={putBack}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel={`Deshacer: volver a ${props.current.name}`}
            hitSlop={8}
          >
            <Text style={[styles.action, { color: aurora.tones.blue.ink }]}>Deshacer</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.options}>
          {props.options.map((option) => (
            <Pressable
              key={option.food_id}
              onPress={() => choose(option)}
              disabled={!ready}
              accessibilityRole="button"
              accessibilityLabel={`Cambiar por ${option.name}`}
              accessibilityHint="Te pide confirmar antes de cambiarlo"
              style={({ pressed }) => [
                styles.option,
                { borderColor: aurora.border },
                pressed ? styles.pressed : null,
                !ready ? styles.disabled : null,
              ]}
            >
              <Text style={[styles.optionName, { color: aurora.text }]} numberOfLines={1}>
                {option.name}
              </Text>
              {describeOption(option) ? (
                <Text style={[styles.meta, { color: aurora.muted }]} numberOfLines={1}>
                  {describeOption(option)}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      )}
      {busy ? <ActivityIndicator color={aurora.muted} /> : null}
      {error ? (
        <Text style={[styles.meta, { color: aurora.tones.rose.ink }]}>{error}</Text>
      ) : null}
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  titleBlock: { gap: 2 },
  meta: { ...auroraFont('medium'), fontSize: 12.5 },
  options: { gap: 8 },
  option: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  optionName: { ...auroraFont('semibold'), fontSize: 14.5 },
  applied: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  appliedText: { ...auroraFont('semibold'), flex: 1, fontSize: 14 },
  action: { ...auroraFont('bold'), fontSize: 14 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
});
