import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuroraPill } from '../../aurora';
import { updateClientDailyPrimarySelection } from '../../../services/diet';
import { useDietMenuUpdatesStore } from '../../../store/dietMenuUpdatesStore';
import { auroraFont, useAurora } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import { describeAiAssistantCardDate } from '../../../utils/aiAssistantParts';
import type { DailyMenuChoicePropsV1, DailyMenuOptionV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';
import type { AiAssistantCardContext } from './registry';
import { useAiAssistantCardAction } from './useAiAssistantCardAction';

type Props = { props: DailyMenuChoicePropsV1; summary: string; context: AiAssistantCardContext };

const describeOption = (option: DailyMenuOptionV1) =>
  [
    option.calories_kcal !== null ? `${Math.round(option.calories_kcal)} kcal` : null,
    option.meal_count !== null ? `${option.meal_count} comidas` : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** daily_menu_choice@1: pick another of the day's menus and confirm. */
export const DailyMenuChoiceCard: React.FC<Props> = ({ props, summary, context }) => {
  const aurora = useAurora();
  const requestRefresh = useDietMenuUpdatesStore((state) => state.requestRefresh);
  const { applied, busy, error, ready, confirmAndApply, undo } = useAiAssistantCardAction(
    context,
    'daily_menu_choice',
  );
  const dayLabel = describeAiAssistantCardDate(props.date, getTodayDateKey());
  const day = dayLabel === 'Hoy' || dayLabel === 'Mañana' || dayLabel === 'Ayer'
    ? dayLabel.toLowerCase()
    : `el ${dayLabel}`;

  const choose = (option: DailyMenuOptionV1) =>
    confirmAndApply({
      title: 'Cambiar menú',
      message: `¿Usar «${option.title}» como tu menú de ${day}? Tu profesional te dejó este menú como opción y puedes volver al anterior.`,
      confirm: 'Usar este menú',
      work: async () => {
        await updateClientDailyPrimarySelection(props.date, option.menu_id);
        requestRefresh();
      },
      detail: { ...(props.current_title ? { from: props.current_title } : {}), to: option.title },
    });

  const putBack = () => {
    if (props.current_menu_id === null) return;
    const previous = props.current_menu_id;
    undo(
      async () => {
        await updateClientDailyPrimarySelection(props.date, previous);
        requestRefresh();
      },
      { from: applied?.detail.to, ...(props.current_title ? { to: props.current_title } : {}) },
    );
  };

  return (
    <AiAssistantCardShell title="Menú del día" dateLabel={dayLabel} accessibilityLabel={summary}>
      {applied ? (
        <View style={styles.applied}>
          <Text style={[styles.appliedText, { color: aurora.text }]}>
            Usas «{applied.detail.to ?? 'otro menú'}».
          </Text>
          {props.current_menu_id !== null ? (
            <Pressable
              onPress={putBack}
              disabled={!ready}
              accessibilityRole="button"
              accessibilityLabel={`Deshacer: volver a ${props.current_title ?? 'tu menú anterior'}`}
              hitSlop={8}
            >
              <Text style={[styles.action, { color: aurora.tones.blue.ink }]}>Deshacer</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.options}>
          {props.options.map((option) => {
            const current = option.menu_id === props.current_menu_id;
            return (
              <Pressable
                key={option.menu_id}
                onPress={() => choose(option)}
                disabled={current || !ready}
                accessibilityRole="button"
                accessibilityLabel={current ? `${option.title}, tu menú actual` : `Usar ${option.title}`}
                accessibilityHint={current ? undefined : 'Te pide confirmar antes de cambiarlo'}
                style={({ pressed }) => [
                  styles.option,
                  { borderColor: current ? aurora.tones.blue.line : aurora.border },
                  pressed ? styles.pressed : null,
                  !ready && !current ? styles.disabled : null,
                ]}
              >
                <View style={styles.optionTop}>
                  <Text style={[styles.optionName, { color: aurora.text }]} numberOfLines={1}>
                    {option.title}
                  </Text>
                  {current ? <AuroraPill label="Actual" tone="blue" size="sm" /> : null}
                </View>
                {describeOption(option) ? (
                  <Text style={[styles.meta, { color: aurora.muted }]}>{describeOption(option)}</Text>
                ) : null}
              </Pressable>
            );
          })}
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
  meta: { ...auroraFont('medium'), fontSize: 12.5 },
  options: { gap: 8 },
  option: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  optionTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  optionName: { ...auroraFont('semibold'), flex: 1, fontSize: 14.5 },
  applied: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  appliedText: { ...auroraFont('semibold'), flex: 1, fontSize: 14 },
  action: { ...auroraFont('bold'), fontSize: 14 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
});
