import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Sparkline } from '../../aurora';
import { auroraFont, useAurora } from '../../../theme/aurora';
import {
  describeAiAssistantLiftChange,
  describeAiAssistantLiftRange,
  formatAiAssistantLift,
} from '../../../utils/aiAssistantParts';
import type { LiftProgressItemV1, LiftProgressPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: LiftProgressPropsV1; summary: string };

const METRIC_LABELS: Record<LiftProgressItemV1['metric'], string> = {
  best_weight: 'Mejor peso',
  e1rm: '1RM estimado',
  top_set_weight: 'Serie principal',
  best_reps: 'Mejor serie',
  best_hold: 'Mejor tiempo',
};

const SPARK_WIDTH = 72;

/** lift_progress@1: what the client lifted per exercise and how it changed. */
export const LiftProgressCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();

  const toneOf = (item: LiftProgressItemV1) =>
    item.change === null || item.change === 0
      ? aurora.muted
      : item.change > 0
        ? aurora.tones.emerald.ink
        : aurora.tones.amber.ink;

  return (
    <AiAssistantCardShell
      title="Tus cargas"
      dateLabel={describeAiAssistantLiftRange(props.range)}
      accessibilityLabel={summary}
    >
      <View style={styles.rows}>
        {props.exercises.map((item) => {
          const latest =
            item.latest === null
              ? 'Sin dato'
              : `${formatAiAssistantLift(item.latest, item.unit)}${item.latest_reps ? ` × ${item.latest_reps}` : ''}`;
          return (
            <Pressable
              key={item.exercise_id}
              onPress={() =>
                router.push({
                  pathname: '/workouts/exercises/[exerciseId]',
                  params: { exerciseId: item.exercise_id, range: props.range, scopeKind: 'range' },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={`${item.name}: ${METRIC_LABELS[item.metric].toLowerCase()} ${latest}`}
              accessibilityHint="Abre el detalle del ejercicio"
              style={({ pressed }) => [styles.row, { borderColor: aurora.border }, pressed ? styles.pressed : null]}
            >
              <View style={styles.text}>
                <Text style={[styles.name, { color: aurora.text }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={[styles.meta, { color: aurora.muted }]} numberOfLines={1}>
                  {METRIC_LABELS[item.metric]} {latest} · {item.sessions}{' '}
                  {item.sessions === 1 ? 'sesión' : 'sesiones'}
                </Text>
              </View>
              <View style={styles.end}>
                {item.points.length > 1 ? (
                  <Sparkline
                    values={item.points}
                    color={aurora.tones.emerald.tone}
                    width={SPARK_WIDTH}
                    height={24}
                    showFlat
                  />
                ) : null}
                {item.change !== null ? (
                  <Text style={[styles.change, { color: toneOf(item) }]}>
                    {describeAiAssistantLiftChange(item.change, item.unit)}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  rows: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  text: { flex: 1, gap: 2 },
  name: { ...auroraFont('semibold'), fontSize: 14.5 },
  meta: { ...auroraFont('medium'), fontSize: 12.5 },
  end: { alignItems: 'flex-end', gap: 2 },
  change: { ...auroraFont('bold'), fontSize: 12.5 },
  pressed: { opacity: 0.7 },
});
