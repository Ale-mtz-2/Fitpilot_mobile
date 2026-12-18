import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';
import { describeAiAssistantWeek } from '../../../utils/aiAssistantParts';
import type { MuscleVolumePropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: MuscleVolumePropsV1; summary: string };

const sets = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

/** muscle_volume@1: the week's planned effective sets per muscle, as bars. */
export const MuscleVolumeCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const top = Math.max(...props.muscles.map((row) => row.effective_sets), 1);

  return (
    <AiAssistantCardShell
      title="Volumen por músculo"
      dateLabel={props.microcycle ?? describeAiAssistantWeek(props.week_start, props.week_end)}
      accessibilityLabel={summary}
      accessibilityHint="Abre tu entrenamiento"
      onPress={() => router.push('/(tabs)/workouts')}
    >
      <Text style={[auroraType.headline, { color: aurora.text }]}>
        {sets(props.total_effective_sets)} series efectivas
      </Text>
      <View style={styles.rows}>
        {props.muscles.map((row) => (
          <View key={row.name} style={styles.row}>
            <Text style={[styles.name, { color: aurora.text }]} numberOfLines={1}>
              {row.name}
            </Text>
            <View style={[styles.track, { backgroundColor: aurora.tones.violet.soft }]}>
              <View
                style={[
                  styles.bar,
                  {
                    backgroundColor: aurora.tones.violet.tone,
                    width: `${Math.max(4, (row.effective_sets / top) * 100)}%`,
                  },
                ]}
              />
            </View>
            <Text style={[styles.value, { color: aurora.text }]}>{sets(row.effective_sets)}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.meta, { color: aurora.muted }]}>
        Lo que planea tu programa del {describeAiAssistantWeek(props.week_start, props.week_end)}, en{' '}
        {props.sessions} {props.sessions === 1 ? 'sesión' : 'sesiones'}. Los músculos que ayudan cuentan media
        serie.
      </Text>
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  rows: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { ...auroraFont('semibold'), fontSize: 13.5, width: 104 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  value: { ...auroraFont('bold'), fontSize: 13.5, minWidth: 30, textAlign: 'right' },
  meta: { ...auroraFont('medium'), fontSize: 12.5 },
});
