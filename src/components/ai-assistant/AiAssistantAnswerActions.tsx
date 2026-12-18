import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAurora } from '../../theme/aurora';
import type { AiAssistantFeedbackRating, AiAssistantMessage } from '../../types/aiAssistant';
import { CHAT_AVATAR_GAP, CHAT_AVATAR_SLOT, ChatSuggestionChip } from '../chat-kit';

const RATINGS: {
  rating: AiAssistantFeedbackRating;
  icon: 'thumbs-up' | 'thumbs-down';
  label: string;
}[] = [
  { rating: 'positive', icon: 'thumbs-up', label: 'Me sirvió esta respuesta' },
  { rating: 'negative', icon: 'thumbs-down', label: 'No me sirvió esta respuesta' },
];

/** Thumbs up or down, at the right of an answer's "IA · hora" line. */
export const AiAssistantRatingButtons: React.FC<{
  message: AiAssistantMessage;
  onRate: (messageId: string, rating: AiAssistantFeedbackRating) => void;
}> = React.memo(({ message, onRate }) => {
  const aurora = useAurora();
  return (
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
            hitSlop={8}
            style={({ pressed }) => [styles.rating, pressed ? styles.pressed : null]}
          >
            <Ionicons
              name={selected ? icon : `${icon}-outline`}
              size={15}
              color={selected ? aurora.tones.violet.tone : aurora.faint}
            />
          </Pressable>
        );
      })}
    </View>
  );
});
AiAssistantRatingButtons.displayName = 'AiAssistantRatingButtons';

type Props = {
  message: AiAssistantMessage;
  /** No new question while an answer is on its way. */
  disabled: boolean;
  onQuickReply: (text: string) => void;
};

/** Under the newest answer: its follow-up questions, as violet suggestions. */
export const AiAssistantAnswerActions: React.FC<Props> = React.memo(
  ({ message, disabled, onQuickReply }) => {
    const quickReplies = message.quickReplies ?? [];
    if (!quickReplies.length) return null;

    return (
      <View style={styles.quickReplies}>
        {quickReplies.map((reply) => (
          <ChatSuggestionChip
            key={reply}
            identity="copilot"
            label={reply}
            onPress={() => onQuickReply(reply)}
            disabled={disabled}
            accessibilityLabel={`Preguntar: ${reply}`}
          />
        ))}
      </View>
    );
  },
);
AiAssistantAnswerActions.displayName = 'AiAssistantAnswerActions';

const styles = StyleSheet.create({
  ratings: { flexDirection: 'row', gap: 2, marginVertical: -6, marginRight: -6 },
  rating: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  quickReplies: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingLeft: CHAT_AVATAR_SLOT + CHAT_AVATAR_GAP,
    marginTop: -2,
    marginBottom: 10,
  },
  pressed: { opacity: 0.7 },
});
