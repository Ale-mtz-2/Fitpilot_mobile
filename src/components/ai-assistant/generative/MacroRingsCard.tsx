import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AuroraRing } from '../../aurora';
import { auroraFont, useAurora, type AuroraTone } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import {
  aiAssistantTargetProgress,
  describeAiAssistantCardDate,
} from '../../../utils/aiAssistantParts';
import type { MacroRingsPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: MacroRingsPropsV1; summary: string };

type Macro = {
  key: keyof MacroRingsPropsV1['plan'];
  label: string;
  unit: string;
  tone: AuroraTone;
};

const MACROS: Macro[] = [
  { key: 'calories_kcal', label: 'Calorías', unit: 'kcal', tone: 'amber' },
  { key: 'protein_g', label: 'Proteína', unit: 'g', tone: 'blue' },
  { key: 'carbs_g', label: 'Carbs', unit: 'g', tone: 'emerald' },
  { key: 'fat_g', label: 'Grasa', unit: 'g', tone: 'violet' },
];

const RING_SIZE = 54;

/** macro_rings@1: the day's plan against the professional's targets. */
export const MacroRingsCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const hasTargets = MACROS.some(({ key }) => props.target[key] !== null);

  return (
    <AiAssistantCardShell
      title={props.menu_title ? `Macros · ${props.menu_title}` : 'Macros del plan'}
      dateLabel={describeAiAssistantCardDate(props.date, getTodayDateKey())}
      accessibilityLabel={summary}
      accessibilityHint="Abre tu dieta"
      onPress={() => router.push('/(tabs)/diet')}
    >
      <View style={styles.row}>
        {MACROS.map((macro) => {
          const value = props.plan[macro.key];
          const target = props.target[macro.key];
          const tone = aurora.tones[macro.tone];
          return (
            <View key={macro.key} style={styles.macro}>
              <AuroraRing
                progress={aiAssistantTargetProgress(value, target)}
                size={RING_SIZE}
                stroke={6}
                colors={tone.gradient}
                trackColor={aurora.surface3}
                fillOnAppear
              >
                <Text style={[styles.value, { color: aurora.text }]} numberOfLines={1}>
                  {value === null ? '–' : Math.round(value)}
                </Text>
              </AuroraRing>
              <Text style={[styles.label, { color: aurora.text }]} numberOfLines={1}>
                {macro.label}
              </Text>
              <Text style={[styles.target, { color: aurora.muted }]} numberOfLines={1}>
                {target === null ? macro.unit : `de ${Math.round(target)} ${macro.unit}`}
              </Text>
            </View>
          );
        })}
      </View>
      {hasTargets ? null : (
        <Text style={[styles.note, { color: aurora.muted }]}>
          Tu profesional aún no fija metas; ves el total de tu plan.
        </Text>
      )}
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  macro: { alignItems: 'center', flex: 1, gap: 4 },
  value: { ...auroraFont('extrabold'), fontSize: 13, fontVariant: ['tabular-nums'] },
  label: { ...auroraFont('semibold'), fontSize: 12 },
  target: { ...auroraFont('medium'), fontSize: 11 },
  note: { ...auroraFont('medium'), fontSize: 12, lineHeight: 16 },
});
