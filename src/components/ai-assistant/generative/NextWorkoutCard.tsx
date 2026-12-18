import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AuroraPill } from '../../aurora';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import { describeAiAssistantCardDate } from '../../../utils/aiAssistantParts';
import type { NextWorkoutPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: NextWorkoutPropsV1; summary: string };

/** next_workout@1: the next session in program order and whether it is late. */
export const NextWorkoutCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const volume = [
    props.exercise_count === null ? null : `${props.exercise_count} ejercicios`,
    props.total_sets === null ? null : `${props.total_sets} series`,
  ]
    .filter(Boolean)
    .join(' · ');
  const late =
    props.days_late > 0
      ? `${props.days_late} ${props.days_late === 1 ? 'día' : 'días'} de atraso`
      : null;
  const status =
    props.status === 'in_progress'
      ? 'En curso'
      : props.status === 'abandoned'
        ? 'A medias'
        : null;

  return (
    <AiAssistantCardShell
      title="Siguiente sesión"
      dateLabel={
        props.scheduled_date
          ? describeAiAssistantCardDate(props.scheduled_date, getTodayDateKey())
          : null
      }
      accessibilityLabel={summary}
      accessibilityHint="Abre tus entrenamientos"
      onPress={() => router.push('/(tabs)/workouts')}
    >
      <View style={styles.titleBlock}>
        <Text style={[auroraType.headline, { color: aurora.text }]} numberOfLines={2}>
          {props.name}
        </Text>
        {props.focus ? (
          <Text style={[styles.meta, { color: aurora.muted }]} numberOfLines={1}>
            {props.focus}
          </Text>
        ) : null}
      </View>
      {late || status ? (
        <View style={styles.pills}>
          {late ? <AuroraPill label={late} tone="amber" size="sm" /> : null}
          {status ? <AuroraPill label={status} tone="blue" size="sm" /> : null}
        </View>
      ) : null}
      <Text style={[styles.meta, { color: aurora.muted }]}>
        {[
          volume || null,
          props.total_sessions
            ? `${props.completed_sessions} de ${props.total_sessions} sesiones`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  titleBlock: { gap: 2 },
  meta: { ...auroraFont('medium'), fontSize: 13 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
