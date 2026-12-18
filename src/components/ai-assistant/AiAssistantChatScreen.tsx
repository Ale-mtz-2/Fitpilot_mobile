import React, { useCallback, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuroraBackdrop } from '../aurora';
import { AiAssistantBubble, AiAssistantTypingBubble } from './AiAssistantBubble';
import { AiAssistantAnswerActions } from './AiAssistantAnswerActions';
import { AiAssistantComposer } from './AiAssistantComposer';
import { useAuthStore } from '../../store/authStore';
import { useAiAssistantStore } from '../../store/aiAssistantStore';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { AI_ASSISTANT_SUGGESTIONS, describeUnavailableContext } from '../../utils/aiAssistant';
import { AI_ASSISTANT_UNTITLED } from '../../utils/aiAssistantConversations';
import type { AiAssistantMessage } from '../../types/aiAssistant';

type Props = {
  /**
   * Server mode: the conversation to open, or null for a new one. Leave it
   * out for the local chat of a backend without server conversations.
   */
  conversationId?: string | null;
};

/** The chat with the assistant: a server conversation or the local one. */
export function AiAssistantChatScreen({ conversationId }: Props) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const userId = useAuthStore((state) => state.user?.id);

  const messages = useAiAssistantStore((state) => state.messages);
  const isSending = useAiAssistantStore((state) => state.isSending);
  const isHydrated = useAiAssistantStore((state) => state.isHydrated);
  const errorMessage = useAiAssistantStore((state) => state.errorMessage);
  const lastContext = useAiAssistantStore((state) => state.lastContext);
  const streamingMessageId = useAiAssistantStore((state) => state.streamingMessageId);
  const animatedMessageId = useAiAssistantStore((state) => state.animatedMessageId);
  const finishAnimation = useAiAssistantStore((state) => state.finishAnimation);
  const hydrate = useAiAssistantStore((state) => state.hydrate);
  const send = useAiAssistantStore((state) => state.send);
  const retry = useAiAssistantStore((state) => state.retry);
  const clear = useAiAssistantStore((state) => state.clear);
  const rate = useAiAssistantStore((state) => state.rate);
  const mode = useAiAssistantStore((state) => state.mode);
  const openConversation = useAiAssistantStore((state) => state.openConversation);
  const activeConversationId = useAiAssistantStore((state) => state.activeConversationId);
  const olderMessagesBefore = useAiAssistantStore((state) => state.olderMessagesBefore);
  const isLoadingMessages = useAiAssistantStore((state) => state.isLoadingMessages);
  const loadOlderMessages = useAiAssistantStore((state) => state.loadOlderMessages);
  const scheduleDelete = useAiAssistantStore((state) => state.scheduleDelete);
  const conversation = useAiAssistantStore((state) =>
    state.activeConversationId
      ? (state.conversations.find((entry) => entry.id === state.activeConversationId) ?? null)
      : null,
  );
  const isServer = conversationId !== undefined;

  const listRef = useRef<FlatList<AiAssistantMessage>>(null);

  useEffect(() => {
    if (userId) {
      void hydrate(userId);
    }
  }, [hydrate, userId]);

  // Opens the conversation once the store knows the server keeps them. A new
  // one (null) is created on the first question.
  useEffect(() => {
    if (isServer && mode === 'server' && isHydrated) {
      void openConversation(conversationId ?? null);
    }
  }, [conversationId, isHydrated, isServer, mode, openConversation]);

  const scrollToEnd = useCallback(() => {
    listRef.current?.scrollToEnd({ animated: true });
  }, []);

  const handleClear = useCallback(() => {
    Alert.alert(
      'Borrar conversación',
      'Se eliminará el historial de este chat en tu dispositivo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: () => void clear() },
      ],
    );
  }, [clear]);

  const deleteConversation = useCallback(
    (memories: 'keep' | 'delete') => {
      if (!activeConversationId) return;
      scheduleDelete(activeConversationId, memories);
      // The list shows Deshacer for a few seconds.
      router.replace('/ai-assistant');
    },
    [activeConversationId, scheduleDelete],
  );

  const handleDelete = useCallback(() => {
    Alert.alert(
      'Borrar conversación',
      'Se borra para siempre, también de lo que compartiste con tu profesional. Lo que el asistente recordó de aquí se queda, salvo que elijas borrarlo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar también lo que recordó de aquí',
          style: 'destructive',
          onPress: () => deleteConversation('delete'),
        },
        { text: 'Borrar', style: 'destructive', onPress: () => deleteConversation('keep') },
      ],
    );
  }, [deleteConversation]);

  const handleMenu = useCallback(() => {
    const options: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (activeConversationId) {
      options.push({
        text: 'Compartir con mi profesional',
        onPress: () =>
          router.push({
            pathname: '/ai-assistant/shares',
            params: { kind: 'conversation', conversationId: activeConversationId },
          }),
      });
    }
    options.push({
      text: 'Lo que el asistente recuerda',
      onPress: () => router.push('/ai-assistant/memory'),
    });
    if (activeConversationId) {
      options.push({ text: 'Borrar conversación', style: 'destructive', onPress: handleDelete });
    }
    options.push({ text: 'Cancelar', style: 'cancel' });
    Alert.alert(conversation?.title ?? AI_ASSISTANT_UNTITLED, undefined, options);
  }, [activeConversationId, conversation?.title, handleDelete]);

  const missingContext = describeUnavailableContext(lastContext);

  const isEmpty = isHydrated && !isLoadingMessages && messages.length === 0;
  const lastMessageId = messages[messages.length - 1]?.id;

  const handleQuickReply = useCallback((text: string) => void send(text), [send]);
  const handleRate = useCallback(
    (messageId: string, rating: 'positive' | 'negative') => void rate(messageId, rating),
    [rate],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <AuroraBackdrop width={400} height={360} palette="profile" />
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={8}
          style={styles.headerButton}
        >
          <Ionicons name="chevron-back" size={22} color={aurora.text} />
        </Pressable>
        <View style={styles.headerTitleBlock}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {isServer ? (conversation?.title ?? AI_ASSISTANT_UNTITLED) : 'Asistente FitPilot'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isServer ? 'Asistente FitPilot' : 'Conoce tu dieta y tu entrenamiento'}
          </Text>
        </View>
        {isServer ? (
          <Pressable
            onPress={handleMenu}
            accessibilityRole="button"
            accessibilityLabel="Opciones de la conversación"
            hitSlop={8}
            style={styles.headerButton}
          >
            <Ionicons name="ellipsis-horizontal" size={20} color={aurora.text} />
          </Pressable>
        ) : (
          <Pressable
            onPress={handleClear}
            disabled={messages.length === 0}
            accessibilityRole="button"
            accessibilityLabel="Borrar conversación"
            hitSlop={8}
            style={[styles.headerButton, messages.length === 0 ? styles.headerButtonDisabled : null]}
          >
            <Ionicons name="trash-outline" size={20} color={aurora.text} />
          </Pressable>
        )}
      </View>
      {isServer && conversation?.shared ? (
        <Pressable
          onPress={() => router.push('/ai-assistant/shares')}
          accessibilityRole="button"
          style={styles.sharedBanner}
        >
          <Ionicons name="people-outline" size={15} color={aurora.tones.violet.ink} />
          <Text style={styles.sharedText}>
            Compartida con tu profesional: puede leer los mensajes nuevos.
          </Text>
        </Pressable>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          extraData={`${animatedMessageId}|${streamingMessageId}|${isSending}|${lastMessageId}`}
          renderItem={({ item }) => (
            <View>
              <AiAssistantBubble
                message={item}
                animate={item.id === animatedMessageId}
                streaming={item.id === streamingMessageId}
                onAnimationEnd={finishAnimation}
              />
              {item.role === 'assistant' &&
              item.id !== streamingMessageId &&
              item.id !== animatedMessageId ? (
                <AiAssistantAnswerActions
                  message={item}
                  showQuickReplies={item.id === lastMessageId}
                  disabled={isSending || !isHydrated}
                  onQuickReply={handleQuickReply}
                  onRate={handleRate}
                />
              ) : null}
            </View>
          )}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={scrollToEnd}
          onScroll={({ nativeEvent }) => {
            // Older messages load when the top comes into view.
            if (nativeEvent.contentOffset.y < 80 && olderMessagesBefore) {
              void loadOlderMessages();
            }
          }}
          scrollEventThrottle={200}
          ListHeaderComponent={
            <View>
              {isLoadingMessages ? (
                <ActivityIndicator style={styles.loader} color={aurora.muted} />
              ) : null}
              {!olderMessagesBefore ? (
                <Text style={styles.disclaimer}>
                  Información orientativa, no sustituye a tu profesional de salud. El asistente
                  solo propone cambios; nada cambia en tu plan hasta que tú lo confirmas.
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            isEmpty ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>¿En qué te ayudo hoy?</Text>
                <View style={styles.suggestions}>
                  {AI_ASSISTANT_SUGGESTIONS.map((suggestion) => (
                    <Pressable
                      key={suggestion}
                      onPress={() => void send(suggestion)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.suggestion,
                        pressed ? styles.suggestionPressed : null,
                      ]}
                    >
                      <Text style={styles.suggestionText}>{suggestion}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null
          }
          ListFooterComponent={
            <View>
              {isSending && !streamingMessageId ? <AiAssistantTypingBubble /> : null}
              {errorMessage ? (
                <View style={styles.errorBox} accessibilityLiveRegion="polite">
                  <Text style={styles.errorText}>{errorMessage}</Text>
                  <Pressable
                    onPress={() => void retry()}
                    accessibilityRole="button"
                    accessibilityLabel="Reintentar"
                    style={styles.retryButton}
                  >
                    <Text style={styles.retryText}>Reintentar</Text>
                  </Pressable>
                </View>
              ) : null}
              {missingContext && !isSending && !errorMessage ? (
                <Text style={styles.contextNote}>
                  No pude consultar {missingContext}; la respuesta puede ser más general.
                </Text>
              ) : null}
            </View>
          }
        />
        <AiAssistantComposer disabled={isSending || !isHydrated} onSend={(text) => void send(text)} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    flex: { flex: 1 },
    safeArea: { flex: 1, backgroundColor: aurora.ground },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    headerButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
    },
    headerButtonDisabled: { opacity: 0.35 },
    headerTitleBlock: { flex: 1 },
    headerTitle: { ...auroraFont('extrabold'), fontSize: 18, color: aurora.text },
    headerSubtitle: { ...auroraFont('medium'), fontSize: 12, color: aurora.muted },
    listContent: { paddingHorizontal: 16, paddingBottom: 12, flexGrow: 1 },
    disclaimer: {
      ...auroraFont('medium'),
      fontSize: 12,
      lineHeight: 17,
      color: aurora.faint,
      textAlign: 'center',
      marginBottom: 16,
    },
    emptyState: { paddingTop: 12, gap: 14 },
    emptyTitle: { ...auroraFont('extrabold'), fontSize: 22, color: aurora.text },
    suggestions: { gap: 10 },
    suggestion: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: aurora.tones.blue.line,
      backgroundColor: aurora.tones.blue.soft,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    suggestionPressed: { opacity: 0.8 },
    suggestionText: { ...auroraFont('semibold'), fontSize: 14, color: aurora.tones.blue.ink },
    errorBox: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: aurora.tones.rose.line,
      backgroundColor: aurora.tones.rose.soft,
      padding: 12,
      gap: 8,
      marginTop: 4,
    },
    errorText: { ...auroraFont('medium'), fontSize: 13, lineHeight: 18, color: aurora.tones.rose.ink },
    retryButton: { alignSelf: 'flex-start', paddingVertical: 4 },
    retryText: { ...auroraFont('bold'), fontSize: 13, color: aurora.tones.rose.ink },
    loader: { marginVertical: 8 },
    sharedBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 16,
      marginBottom: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: aurora.tones.violet.soft,
      borderWidth: 1,
      borderColor: aurora.tones.violet.line,
    },
    sharedText: {
      ...auroraFont('semibold'),
      flex: 1,
      fontSize: 12.5,
      color: aurora.tones.violet.ink,
    },
    contextNote: {
      ...auroraFont('medium'),
      fontSize: 11.5,
      color: aurora.faint,
      textAlign: 'center',
      marginTop: 6,
    },
  });
};
