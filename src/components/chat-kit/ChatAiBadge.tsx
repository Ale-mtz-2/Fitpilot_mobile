import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { auroraFont, useAurora } from '../../theme/aurora';

/** The small violet "IA" tag that marks the copilot in the list and in its header. */
export const ChatAiBadge: React.FC = () => {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  return (
    <Text
      accessibilityLabel="Inteligencia artificial"
      style={[styles.badge, { backgroundColor: violet.soft, borderColor: violet.line, color: violet.ink }]}
    >
      IA
    </Text>
  );
};

const styles = StyleSheet.create({
  badge: {
    ...auroraFont('extrabold'),
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
