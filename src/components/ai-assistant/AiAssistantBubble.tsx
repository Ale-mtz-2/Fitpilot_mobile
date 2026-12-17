import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import type { AiAssistantMessage } from '../../types/aiAssistant';
import { useTypewriter } from './useTypewriter';

type Props = {
  message: AiAssistantMessage;
  /** Type the text out instead of showing it whole (the newest answer). */
  animate?: boolean;
  /** More text is still arriving for this message. */
  streaming?: boolean;
  /** The typed-out text is fully shown and no more is coming. */
  onAnimationEnd?: (messageId: string) => void;
};

export const AiAssistantBubble: React.FC<Props> = React.memo(
  ({ message, animate = false, streaming = false, onAnimationEnd }) => {
    const styles = useThemedStyles(createStyles);
    const isUser = message.role === 'user';
    const { visibleText, caughtUp, skip } = useTypewriter(message.content, animate);
    const typing = animate && (!caughtUp || streaming);

    useEffect(() => {
      if (animate && caughtUp && !streaming) {
        onAnimationEnd?.(message.id);
      }
    }, [animate, caughtUp, streaming, message.id, onAnimationEnd]);

    return (
      <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
        <View
          style={[
            styles.bubble,
            isUser ? styles.bubbleUser : styles.bubbleAssistant,
            message.status === 'failed' ? styles.bubbleFailed : null,
          ]}
        >
          <Text
            selectable
            onPress={typing ? skip : undefined}
            style={[styles.text, isUser ? styles.textUser : styles.textAssistant]}
            accessibilityLabel={`${isUser ? 'Tú' : 'Asistente'}: ${message.content}`}
            accessibilityHint={typing ? 'Toca para ver la respuesta completa' : undefined}
          >
            {visibleText}
            {typing ? <Text style={styles.cursor}> ▍</Text> : null}
          </Text>
        </View>
      </View>
    );
  },
);
AiAssistantBubble.displayName = 'AiAssistantBubble';

export const AiAssistantTypingBubble: React.FC = () => {
  const styles = useThemedStyles(createStyles);
  return (
    <View
      style={[styles.row, styles.rowAssistant]}
      accessibilityLiveRegion="polite"
      accessibilityLabel="El asistente está escribiendo"
    >
      <View style={[styles.bubble, styles.bubbleAssistant]}>
        <Text style={[styles.text, styles.textAssistant, styles.typing]}>Escribiendo…</Text>
      </View>
    </View>
  );
};

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    row: { flexDirection: 'row', marginBottom: 10 },
    rowUser: { justifyContent: 'flex-end' },
    rowAssistant: { justifyContent: 'flex-start' },
    bubble: {
      maxWidth: '86%',
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    bubbleUser: {
      backgroundColor: aurora.tones.blue.tone,
      borderBottomRightRadius: 6,
    },
    bubbleAssistant: {
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      borderBottomLeftRadius: 6,
    },
    bubbleFailed: { opacity: 0.6, borderWidth: 1, borderColor: aurora.tones.rose.tone },
    text: { ...auroraFont('medium'), fontSize: 15, lineHeight: 22 },
    textUser: { color: aurora.onTone },
    textAssistant: { color: aurora.text },
    typing: { color: aurora.muted },
    cursor: { color: aurora.muted },
  });
};
