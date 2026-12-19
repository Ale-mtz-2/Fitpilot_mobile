import React, { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ChatAiBadge, ChatAvatar } from '../chat-kit';
import { borderRadius, fontSize } from '../../constants/colors';
import { useAiAssistantStore } from '../../store/aiAssistantStore';
import { useAuthStore } from '../../store/authStore';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { AI_ASSISTANT_EMPTY_PREVIEW, describeAiAssistantPreview } from '../../utils/aiAssistant';
import { formatChatTime } from '../../utils/chatKit';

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
  // Same shape as a care team row: the time of the latest message on the right.
  const time = formatChatTime(
    mode === 'server' ? latest?.lastMessageAt : messages?.[messages.length - 1]?.createdAt,
  );

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={mode === 'server' ? handleLongPress : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${ASSISTANT_NAME}. ${preview}`}
      accessibilityHint={
        mode === 'server'
          ? 'Abre tu conversación más reciente'
          : 'Abre el chat con el asistente de IA'
      }
      style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
    >
      <ChatAvatar identity="copilot" size={46} />
      <View style={styles.content}>
        <View style={styles.top}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {ASSISTANT_NAME}
            </Text>
            <ChatAiBadge />
          </View>
          {time ? <Text style={styles.time}>{time}</Text> : null}
        </View>
        <Text style={styles.preview} numberOfLines={1}>
          {preview}
        </Text>
      </View>
    </Pressable>
  );
};

/**
 * "Ver todas" beside the Asistente heading of the Chat tab: the visible way
 * to the list of conversations. Only when the server keeps several.
 */
export const AiAssistantAllConversationsLink = ({ onOpen }: Props) => {
  const styles = useThemedStyles(createStyles);
  const userId = useAuthStore((state) => state.user?.id);
  const isServer = useAiAssistantStore(
    (state) => state.isHydrated && state.userId === userId && state.mode === 'server',
  );

  const handlePress = useCallback(() => {
    onOpen?.();
    router.push('/ai-assistant');
  }, [onOpen]);

  if (!isServer) return null;
  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Ver todas las conversaciones con el asistente"
      hitSlop={10}
      style={({ pressed }) => [styles.allLink, pressed ? styles.rowPressed : null]}
    >
      <Text style={styles.allLinkText}>Ver todas</Text>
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
    allLink: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 },
    allLinkText: { ...auroraFont('bold'), fontSize: 13, color: aurora.tones.violet.ink },
    content: { flex: 1, minWidth: 0 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
    time: { ...auroraFont('semibold'), fontSize: 12, color: aurora.faint },
    name: {
      flexShrink: 1,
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
