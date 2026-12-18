import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuroraCard } from '../../aurora';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';

type Props = {
  title: string;
  /** "Hoy", "Ayer" or "15 dic": when the data is from. */
  dateLabel?: string | null;
  /** The card in one line, the same text the model gets. */
  accessibilityLabel: string;
  /** Where tapping the card goes: the screen that already shows this data. */
  onPress?: () => void;
  accessibilityHint?: string;
  children: React.ReactNode;
};

/** Full bubble width, Aurora card, short title and the date of the data. */
export const AiAssistantCardShell: React.FC<Props> = ({
  title,
  dateLabel,
  accessibilityLabel,
  onPress,
  accessibilityHint,
  children,
}) => {
  const aurora = useAurora();

  const content = (
    <AuroraCard padding={14} style={styles.card}>
      <View style={styles.header}>
        <Text style={[auroraType.label, { color: aurora.muted }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.headerEnd}>
          {dateLabel ? (
            <Text style={[styles.date, { color: aurora.muted }]}>{dateLabel}</Text>
          ) : null}
          {onPress ? <Ionicons name="chevron-forward" size={14} color={aurora.muted} /> : null}
        </View>
      </View>
      {children}
    </AuroraCard>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={styles.wrap}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.wrap, pressed ? styles.pressed : null]}
    >
      {content}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  wrap: { marginBottom: 10, width: '100%' },
  pressed: { opacity: 0.85 },
  card: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  date: { ...auroraFont('semibold'), fontSize: 12 },
});
