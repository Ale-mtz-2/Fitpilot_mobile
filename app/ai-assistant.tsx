import React, { useCallback, useEffect, useRef } from 'react';
import {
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
import { AuroraBackdrop } from '../src/components/aurora';
import {
  AiAssistantBubble,
  AiAssistantTypingBubble,
} from '../src/components/ai-assistant/AiAssistantBubble';
import { AiAssistantAnswerActions } from '../src/components/ai-assistant/AiAssistantAnswerActions';
import { AiAssistantComposer } from '../src/components/ai-assistant/AiAssistantComposer';
import { ProtectedRoute } from '../src/components/common';
import { useAuthStore } from '../src/store/authStore';
import { useAiAssistantStore } from '../src/store/aiAssistantStore';
import { useAppTheme, useThemedStyles } from '../src/theme';
import { auroraFont, getAuroraTokens } from '../src/theme/aurora';
import { AI_ASSISTANT_SUGGESTIONS, describeUnavailableContext } from '../src/utils/aiAssistant';
import type { AiAssistantMessage } from '../src/types/aiAssistant';

function AiAssistantScreen() {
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

  const listRef = useRef<FlatList<AiAssistantMessage>>(null);

  useEffect(() => {
    if (userId) {
      void hydrate(userId);
    }
  }, [hydrate, userId]);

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

  const missingContext = describeUnavailableContext(lastContext);

  const isEmpty = isHydrated && messages.length === 0;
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
          <Text style={styles.headerTitle}>Asistente FitPilot</Text>
          <Text style={styles.headerSubtitle}>Conoce tu dieta y tu entrenamiento</Text>
        </View>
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
      </View>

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
          ListHeaderComponent={
            <Text style={styles.disclaimer}>
              Información orientativa, no sustituye a tu profesional de salud. Por ahora el
              asistente responde dudas; no modifica tu plan.
            </Text>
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

export default function AiAssistantRoute() {
  return (
    <ProtectedRoute>
      <AiAssistantScreen />
    </ProtectedRoute>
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
    contextNote: {
      ...auroraFont('medium'),
      fontSize: 11.5,
      color: aurora.faint,
      textAlign: 'center',
      marginTop: 6,
    },
  });
};
