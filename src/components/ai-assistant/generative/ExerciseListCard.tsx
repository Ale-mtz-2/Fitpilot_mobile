import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AuroraPill } from '../../aurora';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import {
  describeAiAssistantCardDate,
  describeAiAssistantExercise,
  describeAiAssistantExercisePhase,
} from '../../../utils/aiAssistantParts';
import type { ExerciseListItemV1, ExerciseListPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: ExerciseListPropsV1; summary: string };

const STATUS_LABELS: Partial<Record<ExerciseListPropsV1['status'], string>> = {
  in_progress: 'En curso',
  abandoned: 'A medias',
  completed: 'Hecha',
};

/** Groups the exercises by phase, keeping the program order inside each. */
const byPhase = (exercises: ExerciseListItemV1[]) => {
  const groups: { phase: ExerciseListItemV1['phase']; items: ExerciseListItemV1[] }[] = [];
  for (const exercise of exercises) {
    const last = groups[groups.length - 1];
    if (last?.phase === exercise.phase) last.items.push(exercise);
    else groups.push({ phase: exercise.phase, items: [exercise] });
  }
  return groups;
};

/** exercise_list@1: what a session asks for, exercise by exercise. */
export const ExerciseListCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const groups = byPhase(props.exercises);
  const showPhases = groups.length > 1 || groups[0]?.phase !== 'main';
  const hidden = props.exercise_count - props.exercises.length;
  const status = STATUS_LABELS[props.status];
  const volume = [
    `${props.exercise_count} ${props.exercise_count === 1 ? 'ejercicio' : 'ejercicios'}`,
    props.total_sets === null ? null : `${props.total_sets} series`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <AiAssistantCardShell
      title="Ejercicios de la sesión"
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
          {props.session_name}
        </Text>
        <Text style={[styles.meta, { color: aurora.muted }]} numberOfLines={1}>
          {[props.focus, volume].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {status ? (
        <View style={styles.pills}>
          <AuroraPill label={status} tone={props.status === 'completed' ? 'emerald' : 'blue'} size="sm" />
        </View>
      ) : null}
      <View style={styles.list}>
        {groups.map((group, groupIndex) => (
          <View key={`${group.phase}-${groupIndex}`} style={styles.group}>
            {showPhases ? (
              <Text style={[auroraType.label, { color: aurora.faint }]}>
                {describeAiAssistantExercisePhase(group.phase)}
              </Text>
            ) : null}
            {group.items.map((exercise, index) => {
              const detail = describeAiAssistantExercise(exercise);
              return (
                <View
                  key={`${exercise.name}-${index}`}
                  style={[styles.row, { borderTopColor: aurora.border }]}
                >
                  <Text style={[styles.name, { color: aurora.text }]} numberOfLines={2}>
                    {exercise.name}
                  </Text>
                  {detail ? (
                    <Text style={[styles.detail, { color: aurora.muted }]} numberOfLines={1}>
                      {detail}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {hidden > 0 ? (
        <Text style={[styles.meta, { color: aurora.muted }]}>
          {hidden === 1 ? '1 ejercicio más' : `${hidden} ejercicios más`} en tus entrenamientos
        </Text>
      ) : null}
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  titleBlock: { gap: 2 },
  meta: { ...auroraFont('medium'), fontSize: 13 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  list: { gap: 10 },
  group: { gap: 2 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingBottom: 2, gap: 2 },
  name: { ...auroraFont('semibold'), fontSize: 14 },
  detail: { ...auroraFont('medium'), fontSize: 12.5 },
});
