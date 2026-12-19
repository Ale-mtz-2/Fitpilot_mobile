import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemedStyles } from '../../theme';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { AiAssistantFeedbackRating, AiAssistantMessage } from '../../types/aiAssistant';
import type { AiAssistantSourceV1 } from '../../types/aiAssistantUi';
import {
  getAiAssistantCards,
  getAiAssistantSources,
  stripAiAssistantCardLines,
} from '../../utils/aiAssistantParts';
import {
  aiAssistantSourceLabel,
  splitAiAssistantCitations,
  splitAiAssistantReferences,
} from '../../utils/aiAssistantReferences';
import { formatChatTime } from '../../utils/chatKit';
import {
  ChatAvatar,
  ChatFailedRetry,
  ChatMessageMeta,
  ChatReceivedRow,
  ChatTypingDots,
  createChatBubbleStyles,
} from '../chat-kit';
import { AiAssistantRatingButtons } from './AiAssistantAnswerActions';
import { AiAssistantMessageParts } from './AiAssistantMessageParts';
import { AiAssistantReferences } from './AiAssistantReferences';
import { AiAssistantSourceSheet } from './AiAssistantSourceSheet';
import { AiAssistantSources } from './AiAssistantSources';
import { useTypewriter } from './useTypewriter';

type Props = {
  message: AiAssistantMessage;
  /** Type the text out instead of showing it whole (the newest answer). */
  animate?: boolean;
  /** More text is still arriving for this message. */
  streaming?: boolean;
  /** The typed-out text is fully shown and no more is coming. */
  onAnimationEnd?: (messageId: string) => void;
  /** The copilot's avatar goes next to the last answer of each group. */
  showAvatar?: boolean;
  /** Under a failed question that can be sent again. */
  onRetry?: () => void;
  retryDisabled?: boolean;
  /** Thumbs up or down, in the answer's footer. */
  onRate?: (messageId: string, rating: AiAssistantFeedbackRating) => void;
};

export const AiAssistantBubble: React.FC<Props> = React.memo(
  ({
    message,
    animate = false,
    streaming = false,
    onAnimationEnd,
    showAvatar = true,
    onRetry,
    retryDisabled,
    onRate,
  }) => {
    const bubbleStyles = useThemedStyles(createChatBubbleStyles);
    const aurora = useAurora();
    const isUser = message.role === 'user';
    const failed = message.status === 'failed';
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
    // Checked sources arrive with the end of the answer; until the text is
    // typed out the references stay a footnote and [1] a plain number.
    const sources = useMemo(
      () => (isUser ? [] : getAiAssistantSources(message.parts)),
      [isUser, message.parts],
    );
    const showSources = sources.length > 0 && !typing;
    const [openSource, setOpenSource] = useState<AiAssistantSourceV1 | null>(null);
    const textPieces = useMemo(() => splitAiAssistantCitations(shownText), [shownText]);
    // An answer that is only its references has no text to show above them.
    const hasText = shownText.trim().length > 0 || (typing && !references);
    const time = formatChatTime(message.createdAt);

    useEffect(() => {
      if (animate && caughtUp && !streaming) {
        onAnimationEnd?.(message.id);
      }
    }, [animate, caughtUp, streaming, message.id, onAnimationEnd]);

    if (isUser) {
      return (
        <View style={styles.sentBlock}>
          <View
            style={[bubbleStyles.bubble, bubbleStyles.sent, failed ? bubbleStyles.failed : null]}
          >
            <Text
              selectable
              style={[bubbleStyles.text, failed ? bubbleStyles.textFailed : bubbleStyles.textSent]}
              accessibilityLabel={`Tú: ${content}`}
            >
              {content}
            </Text>
            <ChatMessageMeta side="sent" failed={failed} text={time} />
          </View>
          {failed && onRetry ? (
            <ChatFailedRetry onPress={onRetry} disabled={retryDisabled} />
          ) : null}
        </View>
      );
    }

    const hasBubble = Boolean(content) || typing;
    const avatar = showAvatar ? <ChatAvatar identity="copilot" size={26} /> : null;

    const bubble = (
      <ChatReceivedRow avatar={avatar}>
        <View style={[bubbleStyles.bubble, bubbleStyles.received]}>
          {typing && !visibleText ? (
            // The answer has started but no words have arrived yet.
            <ChatTypingDots identity="copilot" label="El asistente está escribiendo" />
          ) : (
            <>
              {hasText ? (
                <Text
                  selectable
                  onPress={typing ? skip : undefined}
                  style={[bubbleStyles.text, bubbleStyles.textReceived]}
                  accessibilityLabel={`Asistente: ${content}`}
                  accessibilityHint={typing ? 'Toca para ver la respuesta completa' : undefined}
                >
                  {textPieces.map((piece, index) => {
                    if (piece.kind === 'text') return piece.text;
                    const source = showSources
                      ? sources.find((entry) => entry.n === piece.n && entry.verified)
                      : undefined;
                    if (!source) {
                      return (
                        <Text key={index} style={[styles.cite, { color: aurora.muted }]}>
                          {` [${piece.n}]`}
                        </Text>
                      );
                    }
                    return (
                      <React.Fragment key={index}>
                        {' '}
                        <Text
                          onPress={() => setOpenSource(source)}
                          style={[
                            styles.cite,
                            {
                              color: aurora.tones.blue.ink,
                              backgroundColor: aurora.tones.blue.soft,
                            },
                          ]}
                          accessibilityRole="link"
                          accessibilityLabel={`Fuente ${source.n}: ${source.title ?? ''}`}
                        >
                          {`\u2009${aiAssistantSourceLabel(source)}\u2009`}
                        </Text>
                      </React.Fragment>
                    );
                  })}
                  {typing && !references ? <Text style={{ color: aurora.muted }}> ▍</Text> : null}
                </Text>
              ) : null}
              {showSources ? (
                <AiAssistantSources
                  sources={sources}
                  note={references?.note ?? null}
                  flush={!hasText}
                />
              ) : references ? (
                <AiAssistantReferences references={references} typing={typing} flush={!hasText} />
              ) : null}
              <AiAssistantSourceSheet source={openSource} onClose={() => setOpenSource(null)} />
              {typing ? null : (
                <ChatMessageMeta
                  side="received"
                  text={time ? `IA · ${time}` : 'IA'}
                  trailing={
                    message.generationId && onRate ? (
                      <AiAssistantRatingButtons message={message} onRate={onRate} />
                    ) : undefined
                  }
                />
              )}
            </>
          )}
        </View>
      </ChatReceivedRow>
    );

    if (!cards.length) return <View style={styles.receivedBlock}>{bubble}</View>;
    return (
      <View style={styles.receivedBlock}>
        <ChatReceivedRow fill avatar={hasBubble ? null : avatar}>
          <AiAssistantMessageParts
            cards={cards}
            // While it streams the answer has no final id; cards cannot act yet.
            messageId={streaming ? undefined : message.id}
            actions={message.actions}
          />
        </ChatReceivedRow>
        {hasBubble ? bubble : null}
      </View>
    );
  },
);
AiAssistantBubble.displayName = 'AiAssistantBubble';

const styles = StyleSheet.create({
  sentBlock: { alignItems: 'flex-end', marginBottom: 8 },
  receivedBlock: { marginBottom: 8 },
  cite: { ...auroraFont('semibold'), fontSize: 12 },
});
