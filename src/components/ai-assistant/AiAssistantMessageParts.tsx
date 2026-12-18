import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auroraFont, useAurora } from '../../theme/aurora';
import {
  aiAssistantUiKey,
  latestAiAssistantCardAction,
} from '../../utils/aiAssistantParts';
import type { AiAssistantCardAction } from '../../types/aiAssistant';
import type { AiAssistantUiPart } from '../../types/aiAssistantUi';
import { AI_ASSISTANT_CARD_REGISTRY } from './generative/registry';

type Props = {
  cards: readonly AiAssistantUiPart[];
  /** The answer the cards belong to; action cards record what was done on it. */
  messageId?: string;
  actions?: readonly AiAssistantCardAction[];
};

const CardFallback: React.FC = () => {
  const aurora = useAurora();
  return (
    <Text style={[styles.fallback, { color: aurora.muted }]}>
      No pude mostrar esta tarjeta.
    </Text>
  );
};

/** One broken card shows a quiet line; the chat and the other cards stay. */
class CardBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (__DEV__) {
      console.warn('[ai-assistant] card failed to render', error);
    }
  }

  render() {
    return this.state.failed ? <CardFallback /> : this.props.children;
  }
}

/**
 * The cards of an answer, in order, above its text. Props were checked when
 * the message arrived or was loaded, so a card here always has its fields.
 */
export const AiAssistantMessageParts: React.FC<Props> = React.memo(({ cards, messageId, actions }) => {
  if (!cards.length) return null;
  return (
    <View style={styles.cards}>
      {cards.map((card) => {
        const key = aiAssistantUiKey(card);
        const entry = Object.prototype.hasOwnProperty.call(AI_ASSISTANT_CARD_REGISTRY, key)
          ? AI_ASSISTANT_CARD_REGISTRY[key as keyof typeof AI_ASSISTANT_CARD_REGISTRY]
          : null;
        const props = entry?.validate(card.props);
        if (!entry || !props) return null;
        const { Component } = entry;
        return (
          <CardBoundary key={card.id}>
            <Component
              props={props as never}
              summary={card.summary}
              context={{
                cardId: card.id,
                messageId: messageId ?? null,
                lastAction: latestAiAssistantCardAction(
                  actions as AiAssistantCardAction[] | undefined,
                  card.id,
                ),
              }}
            />
          </CardBoundary>
        );
      })}
    </View>
  );
});
AiAssistantMessageParts.displayName = 'AiAssistantMessageParts';

const styles = StyleSheet.create({
  cards: { width: '100%' },
  fallback: { ...auroraFont('medium'), fontSize: 12, marginBottom: 10 },
});
