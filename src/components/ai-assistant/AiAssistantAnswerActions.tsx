import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import type { AiAssistantFeedbackRating, AiAssistantMessage } from '../../types/aiAssistant';

type Props = {
  message: AiAssistantMessage;
  /** Only the newest answer offers its follow-up questions. */
  showQuickReplies: boolean;
  /** No new question while an answer is on its way. */
  disabled: boolean;
  onQuickReply: (text: string) => void;
  onRate: (messageId: string, rating: AiAssistantFeedbackRating) => void;
};

const RATINGS: {
  rating: AiAssistantFeedbackRating;
  icon: 'thumbs-up' | 'thumbs-down';
  label: string;
}[] = [
  { rating: 'positive', icon: 'thumbs-up', label: 'Me sirvió esta respuesta' },
  { rating: 'negative', icon: 'thumbs-down', label: 'No me sirvió esta respuesta' },
];

/** Under an answer: thumbs up or down, and the follow-up questions to tap. */
export const AiAssistantAnswerActions: React.FC<Props> = React.memo(
  ({ message, showQuickReplies, disabled, onQuickReply, onRate }) => {
    const styles = useThemedStyles(createStyles);
    const { theme } = useAppTheme();
    const aurora = getAuroraTokens(theme.isDark);
    const quickReplies = showQuickReplies ? (message.quickReplies ?? []) : [];
    if (!message.generationId && !quickReplies.length) return null;

    return (
      <View style={styles.wrap}>
        {message.generationId ? (
          <View style={styles.ratings}>
            {RATINGS.map(({ rating, icon, label }) => {
              const selected = message.feedback === rating;
              return (
                <Pressable
                  key={rating}
                  onPress={() => onRate(message.id, rating)}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  hitSlop={6}
                  style={({ pressed }) => [styles.rating, pressed ? styles.pressed : null]}
                >
                  <Ionicons
                    name={selected ? icon : `${icon}-outline`}
                    size={15}
                    color={selected ? aurora.tones.blue.tone : aurora.faint}
                  />
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {quickReplies.length ? (
          <View style={styles.quickReplies}>
            {quickReplies.map((reply) => (
              <Pressable
                key={reply}
                onPress={() => onQuickReply(reply)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`Preguntar: ${reply}`}
                accessibilityState={{ disabled }}
                style={({ pressed }) => [
                  styles.quickReply,
                  disabled ? styles.disabled : null,
                  pressed ? styles.pressed : null,
                ]}
              >
                <Text style={styles.quickReplyText}>{reply}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  },
);
AiAssistantAnswerActions.displayName = 'AiAssistantAnswerActions';

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    wrap: { marginTop: -4, marginBottom: 12, gap: 8 },
    ratings: { flexDirection: 'row', gap: 4, paddingLeft: 4 },
    rating: { padding: 6, borderRadius: 14 },
    quickReplies: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    quickReply: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: aurora.tones.blue.line,
      backgroundColor: aurora.tones.blue.soft,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    quickReplyText: { ...auroraFont('semibold'), fontSize: 13, color: aurora.tones.blue.ink },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.7 },
  });
};
