import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import type { AiAssistantMessage } from '../../types/aiAssistant';
import {
  getAiAssistantCards,
  stripAiAssistantCardLines,
} from '../../utils/aiAssistantParts';
import { splitAiAssistantReferences } from '../../utils/aiAssistantReferences';
import { AiAssistantMessageParts } from './AiAssistantMessageParts';
import { AiAssistantReferences } from './AiAssistantReferences';
import { AiAssistantTypingDots } from './AiAssistantTypingDots';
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
    // The answer's cards go above its text, and the "[Tarjeta: …]" lines the
    // backend keeps for the model's memory never reach the client's eyes.
    const cards = useMemo(
      () => (isUser ? [] : getAiAssistantCards(message.parts)),
      [isUser, message.parts],
    );
    const content = useMemo(
      () => (isUser ? message.content : stripAiAssistantCardLines(message.content)),
      [isUser, message.content],
    );
    const { visibleText, caughtUp, skip } = useTypewriter(content, animate);
    const typing = animate && (!caughtUp || streaming);
    // General answers end with sources; they go under the text as a footnote.
    const references = useMemo(
      () => (isUser ? null : splitAiAssistantReferences(visibleText)),
      [isUser, visibleText],
    );
    const shownText = references ? references.body : visibleText;

    useEffect(() => {
      if (animate && caughtUp && !streaming) {
        onAnimationEnd?.(message.id);
      }
    }, [animate, caughtUp, streaming, message.id, onAnimationEnd]);

    const bubble = (
      <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
        <View
          style={[
            styles.bubble,
            isUser ? styles.bubbleUser : styles.bubbleAssistant,
            message.status === 'failed' ? styles.bubbleFailed : null,
          ]}
        >
          {typing && !visibleText ? (
            // The answer has started but no words have arrived yet.
            <AiAssistantTypingDots />
          ) : (
            <>
              <Text
                selectable
                onPress={typing ? skip : undefined}
                style={[styles.text, isUser ? styles.textUser : styles.textAssistant]}
                accessibilityLabel={`${isUser ? 'Tú' : 'Asistente'}: ${content}`}
                accessibilityHint={typing ? 'Toca para ver la respuesta completa' : undefined}
              >
                {shownText}
                {typing && !references ? <Text style={styles.cursor}> ▍</Text> : null}
              </Text>
              {references ? <AiAssistantReferences references={references} typing={typing} /> : null}
            </>
          )}
        </View>
      </View>
    );

    if (!cards.length) return bubble;
    return (
      <View>
        <AiAssistantMessageParts
          cards={cards}
          // While it streams the answer has no final id; cards cannot act yet.
          messageId={streaming ? undefined : message.id}
          actions={message.actions}
        />
        {content || typing ? bubble : null}
      </View>
    );
  },
);
AiAssistantBubble.displayName = 'AiAssistantBubble';

export const AiAssistantTypingBubble: React.FC = () => {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.row, styles.rowAssistant]} accessibilityLiveRegion="polite">
      <View style={[styles.bubble, styles.bubbleAssistant]}>
        <AiAssistantTypingDots />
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
    cursor: { color: aurora.muted },
  });
};
