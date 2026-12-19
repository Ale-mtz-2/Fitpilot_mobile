import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import {
  splitAiAssistantDois,
  type AiAssistantReferences as References,
} from '../../utils/aiAssistantReferences';

type Props = {
  references: References;
  /** Text is still arriving: show the cursor at the end. */
  typing?: boolean;
  /** True when nothing sits above the footnote, so it needs no divider. */
  flush?: boolean;
};

/** The references of a general answer, as a footnote with tappable DOIs. */
export const AiAssistantReferences: React.FC<Props> = ({ references, typing = false, flush = false }) => {
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const lastLine = references.note ? 'note' : 'items';

  const renderLine = (line: string, key: string, showCursor: boolean) => (
    <Text key={key} selectable style={[styles.item, { color: aurora.muted }]}>
      {splitAiAssistantDois(line).map((piece, index) =>
        piece.kind === 'doi' ? (
          <Text
            key={index}
            style={[styles.doi, { color: aurora.tones.blue.ink }]}
            onPress={() => void Linking.openURL(piece.url)}
            accessibilityRole="link"
            accessibilityHint="Abre el artículo en el navegador"
          >
            {piece.text}
          </Text>
        ) : (
          piece.text
        ),
      )}
      {showCursor ? ' ▍' : null}
    </Text>
  );

  return (
    <View
      style={[styles.wrap, { borderTopColor: aurora.border }, flush && styles.flush]}
      accessibilityLabel="Referencias"
    >
      <Text style={[styles.label, { color: aurora.muted }]}>
        Referencias{references.heading ? `: ${references.heading}` : ''}
        {typing && !references.items.length && !references.note ? ' ▍' : null}
      </Text>
      {references.items.map((item, index) =>
        renderLine(
          `• ${item}`,
          `item-${index}`,
          typing && lastLine === 'items' && index === references.items.length - 1,
        ),
      )}
      {references.note ? renderLine(references.note, 'note', typing) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, gap: 3 },
  flush: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
  label: { ...auroraFont('bold'), fontSize: 12, letterSpacing: 0.2 },
  item: { ...auroraFont('medium'), fontSize: 12.5, lineHeight: 17 },
  doi: { ...auroraFont('semibold'), textDecorationLine: 'underline' },
});
