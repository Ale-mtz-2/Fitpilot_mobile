import React, { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { IconBadge } from '../aurora';
import { borderRadius, fontSize } from '../../constants/colors';
import { useAiAssistantStore } from '../../store/aiAssistantStore';
import { useAuthStore } from '../../store/authStore';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { AI_ASSISTANT_EMPTY_PREVIEW, describeAiAssistantPreview } from '../../utils/aiAssistant';

/** Same name as the header of the assistant's screen. */
const ASSISTANT_NAME = 'Asistente FitPilot';

type Props = {
  /** Called just before the assistant opens. */
  onOpen?: () => void;
};

/**
 * The assistant's entry in the Chat tab. It looks like a conversation row but has
 * no unread count: the assistant only answers, it never writes first.
 */
export const AiAssistantChatRow = ({ onOpen }: Props) => {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const userId = useAuthStore((state) => state.user?.id);
  const hydrate = useAiAssistantStore((state) => state.hydrate);
  // Only this account's history once it is loaded, never what the previous account left.
  const ready = useAiAssistantStore((state) => state.isHydrated && state.userId === userId);
  const mode = useAiAssistantStore((state) => state.mode);
  const messages = useAiAssistantStore((state) => (ready ? state.messages : null));
  // Server conversations: the row stands for the most recent one.
  const latest = useAiAssistantStore((state) =>
    ready && state.mode === 'server' ? (state.conversations[0] ?? null) : null,
  );

  useEffect(() => {
    if (userId) {
      void hydrate(userId);
    }
  }, [hydrate, userId]);

  const handlePress = useCallback(() => {
    onOpen?.();
    router.push(mode === 'server' ? `/ai-assistant/${latest?.id ?? 'new'}` : '/ai-assistant');
  }, [latest?.id, mode, onOpen]);

  // A long press goes to the list of conversations.
  const handleLongPress = useCallback(() => {
    onOpen?.();
    router.push('/ai-assistant');
  }, [onOpen]);

  const preview =
    mode === 'server'
      ? (latest?.preview ?? AI_ASSISTANT_EMPTY_PREVIEW)
      : describeAiAssistantPreview(messages);

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={mode === 'server' ? handleLongPress : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${ASSISTANT_NAME}. ${preview}`}
      accessibilityHint={
        mode === 'server'
          ? 'Abre tu conversación más reciente. Mantén presionado para ver todas.'
          : 'Abre el chat con el asistente de IA'
      }
      style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
    >
      <IconBadge icon="sparkles-outline" tone="violet" variant="solid" size={46} />
      <View style={styles.content}>
        <Text style={styles.name} numberOfLines={1}>
          {ASSISTANT_NAME}
        </Text>
        <Text style={styles.preview} numberOfLines={1}>
          {preview}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={aurora.faint} />
    </Pressable>
  );
};

// Matches the conversation rows of the Chat tab.
const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    row: {
      boxShadow: aurora.shadow,
      minHeight: 74,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderWidth: 1,
      borderColor: aurora.border,
      borderRadius: borderRadius.lg,
      backgroundColor: aurora.surface,
      padding: 14,
    },
    rowPressed: { opacity: 0.76 },
    content: { flex: 1, minWidth: 0 },
    name: {
      color: aurora.text,
      fontSize: fontSize.base,
      ...auroraFont('extrabold'),
    },
    preview: {
      ...auroraFont('medium'),
      marginTop: 4,
      color: aurora.faint,
      fontSize: fontSize.sm,
      lineHeight: 18,
    },
  });
};
