import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Sparkline } from '../../aurora';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import {
  describeAiAssistantCardDate,
  describeAiAssistantTrendChange,
  describeAiAssistantTrendRange,
  formatAiAssistantMeasure,
} from '../../../utils/aiAssistantParts';
import type { TrendChartPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: TrendChartPropsV1; summary: string };

/** trend_chart@1: one body measurement over a period, as a line. */
export const TrendChartCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const [width, setWidth] = useState(0);
  const today = getTodayDateKey();
  const firstPoint = props.points[0];
  const lastPoint = props.points[props.points.length - 1];

  return (
    <AiAssistantCardShell
      title={props.label}
      dateLabel={describeAiAssistantTrendRange(props.range)}
      accessibilityLabel={summary}
      accessibilityHint="Abre tus medidas"
      onPress={() => router.push('/(tabs)/measurements')}
    >
      <View style={styles.numbers}>
        <Text style={[auroraType.headline, { color: aurora.text }]}>
          {formatAiAssistantMeasure(props.last, props.unit)}
        </Text>
        <Text style={[styles.change, { color: aurora.tones.blue.ink }]}>
          {describeAiAssistantTrendChange(props.change, props.unit)}
        </Text>
      </View>
      <View onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}>
        <Sparkline
          values={props.points.map((point) => point.value)}
          color={aurora.tones.blue.tone}
          width={width}
          height={56}
          showFlat
        />
      </View>
      <View style={styles.axis}>
        <Text style={[styles.meta, { color: aurora.muted }]}>
          {describeAiAssistantCardDate(firstPoint.date, today)} ·{' '}
          {formatAiAssistantMeasure(props.first, props.unit)}
        </Text>
        <Text style={[styles.meta, { color: aurora.muted }]}>
          {describeAiAssistantCardDate(lastPoint.date, today)}
        </Text>
      </View>
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  numbers: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  change: { ...auroraFont('bold'), fontSize: 14 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { ...auroraFont('medium'), fontSize: 12.5 },
});
