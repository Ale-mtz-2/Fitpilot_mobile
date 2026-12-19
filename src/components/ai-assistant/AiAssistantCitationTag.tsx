import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { AiAssistantSourceV1 } from '../../types/aiAssistantUi';
import { aiAssistantSourceLabel } from '../../utils/aiAssistantReferences';
import { AiAssistantSourceIcon } from './AiAssistantSourceIcon';

type Props = {
  /** The verified sources cited together; the first one names the tag. */
  sources: AiAssistantSourceV1[];
  onPress: () => void;
};

/**
 * A citation in the answer's text, drawn inline like a browser tab: the
 * site's icon, "Kreider 2017" and "+1" for each other source cited with it.
 */
export const AiAssistantCitationTag: React.FC<Props> = ({ sources, onPress }) => {
  const aurora = useAurora();
  const [first, ...rest] = sources;
  const label = aiAssistantSourceLabel(first);

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.tag,
        {
          backgroundColor: pressed ? aurora.tones.slate.line : aurora.tones.slate.soft,
          borderColor: aurora.border,
        },
      ]}
      accessibilityRole="link"
      accessibilityLabel={
        rest.length
          ? `Fuentes ${sources.map((source) => source.n).join(', ')}: ${label} y ${rest.length} más`
          : `Fuente ${first.n}: ${first.title ?? label}`
      }
    >
      <AiAssistantSourceIcon source={first} size={14} />
      <Text numberOfLines={1} style={[styles.label, { color: aurora.text }]}>
        {label}
      </Text>
      {rest.length ? (
        <Text style={[styles.more, { color: aurora.muted }]}>{`+${rest.length}`}</Text>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 190,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 3,
    paddingRight: 7,
    paddingVertical: 2,
    // Sits on the line of text it is part of.
    marginBottom: -4,
  },
  label: { ...auroraFont('semibold'), fontSize: 11.5, lineHeight: 14, flexShrink: 1 },
  more: { ...auroraFont('semibold'), fontSize: 11, lineHeight: 14 },
});
