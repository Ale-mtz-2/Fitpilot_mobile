import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuroraCard } from '../aurora';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';

type Props = {
  /** Short label in capitals, e.g. "Nuevo horario propuesto" or "Proteína de hoy". */
  title: string;
  /** "Hoy", "Ayer", "Jue 19 dic": when the data is from or for. */
  dateLabel?: string | null;
  /** The whole card in one line, for screen readers. */
  accessibilityLabel: string;
  /** Where tapping the card goes; leave it out when the card has its own buttons. */
  onPress?: () => void;
  accessibilityHint?: string;
  /**
   * Read as one element (the default). A card with its own buttons sets
   * false so each button stays reachable.
   */
  groupForAccessibility?: boolean;
  children: React.ReactNode;
};

/**
 * The frame every card in a chat shares, the copilot's cards and the care
 * team's schedule proposal alike: Aurora card of radius 22, label in capitals
 * and the date on the right. What is inside keeps the colour of its module.
 */
export const ChatCardFrame: React.FC<Props> = ({
  title,
  dateLabel,
  accessibilityLabel,
  onPress,
  accessibilityHint,
  groupForAccessibility = true,
  children,
}) => {
  const aurora = useAurora();

  const content = (
    <AuroraCard padding={14} style={styles.card}>
      <View style={styles.header}>
        <Text style={[auroraType.label, styles.title, { color: aurora.muted }]} numberOfLines={1}>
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
      <View
        accessible={groupForAccessibility}
        accessibilityLabel={groupForAccessibility ? accessibilityLabel : undefined}
        style={styles.wrap}
      >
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
  title: { flexShrink: 1 },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  date: { ...auroraFont('semibold'), fontSize: 12 },
});
