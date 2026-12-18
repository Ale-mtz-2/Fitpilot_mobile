import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  createAiAssistantShare,
  listAiAssistantShares,
  revokeAiAssistantShare,
} from '../../src/services/aiAssistantConversations';
import { useAiAssistantStore } from '../../src/store/aiAssistantStore';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens } from '../../src/theme/aurora';
import { describeAiAssistantError } from '../../src/utils/aiAssistant';
import { AI_ASSISTANT_UNTITLED } from '../../src/utils/aiAssistantConversations';
import type { ApiError } from '../../src/types';
import type { AiAssistantProfessional, AiAssistantShare } from '../../src/types/aiAssistant';

/**
 * Sharing with a professional. With kind (and conversationId) it offers to
 * share that one thing; without, it lists what is shared. Nothing is shared
 * until the client taps a professional here.
 */
export default function AiAssistantSharesRoute() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const params = useLocalSearchParams<{ kind?: string; conversationId?: string }>();
  const kind =
    params.kind === 'conversation' || params.kind === 'memories' ? params.kind : null;
  const conversationId =
    kind === 'conversation' && typeof params.conversationId === 'string'
      ? params.conversationId
      : null;
  const conversationTitle = useAiAssistantStore(
    (state) => state.conversations.find((entry) => entry.id === conversationId)?.title ?? null,
  );
  const patchConversation = useAiAssistantStore((state) => state.patchConversation);

  const [shares, setShares] = useState<AiAssistantShare[] | null>(null);
  const [professionals, setProfessionals] = useState<AiAssistantProfessional[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await listAiAssistantShares();
      setShares(result.shares);
      setProfessionals(result.professionals);
      setError(null);
    } catch (reason) {
      setError(describeAiAssistantError(reason as ApiError));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isShared = (professionalId: number) =>
    (shares ?? []).some(
      (share) =>
        share.professional.id === professionalId &&
        share.kind === kind &&
        (kind !== 'conversation' || share.conversation?.id === conversationId),
    );

  const share = useCallback(
    async (professional: AiAssistantProfessional) => {
      if (!kind || busy) return;
      setBusy(true);
      try {
        await createAiAssistantShare({
          professionalId: professional.id,
          kind,
          ...(conversationId ? { conversationId } : {}),
        });
        if (conversationId) patchConversation(conversationId, { shared: true });
        await load();
      } catch (reason) {
        setError(describeAiAssistantError(reason as ApiError));
      } finally {
        setBusy(false);
      }
    },
    [busy, conversationId, kind, load, patchConversation],
  );

  const revoke = useCallback(
    async (entry: AiAssistantShare) => {
      setBusy(true);
      try {
        await revokeAiAssistantShare(entry.id);
        const rest = (shares ?? []).filter((item) => item.id !== entry.id);
        setShares(rest);
        if (
          entry.conversation &&
          !rest.some((item) => item.conversation?.id === entry.conversation?.id)
        ) {
          patchConversation(entry.conversation.id, { shared: false });
        }
      } catch (reason) {
        setError(describeAiAssistantError(reason as ApiError));
      } finally {
        setBusy(false);
      }
    },
    [patchConversation, shares],
  );

  const what =
    kind === 'conversation'
      ? `los mensajes y tarjetas de «${conversationTitle ?? AI_ASSISTANT_UNTITLED}», también los que escribas después`
      : 'la lista de lo que el asistente recuerda de ti';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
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
        <Text style={styles.headerTitle}>
          {kind ? 'Compartir con mi profesional' : 'Lo que compartes'}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {shares === null && !error ? <ActivityIndicator color={aurora.muted} /> : null}

        {kind && shares !== null ? (
          <View style={styles.section}>
            <Text style={styles.body}>
              Tu profesional podrá leer {what}. Solo puede leer: no escribe ni cambia nada. Puedes
              dejar de compartir cuando quieras y deja de verlo al momento.
            </Text>
            {professionals.length === 0 ? (
              <Text style={styles.muted}>
                No tienes un profesional activo en FitPilot con quien compartir.
              </Text>
            ) : (
              professionals.map((professional) => {
                const done = isShared(professional.id);
                return (
                  <Pressable
                    key={professional.id}
                    onPress={() => void share(professional)}
                    disabled={done || busy}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: done || busy }}
                    style={({ pressed }) => [
                      styles.choice,
                      done ? styles.choiceDone : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <Text style={styles.choiceText}>
                      {done ? `Compartido con ${professional.name}` : `Compartir con ${professional.name}`}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>
        ) : null}

        {shares !== null ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Compartido ahora</Text>
            {shares.length === 0 ? (
              <Text style={styles.muted}>No compartes nada con tus profesionales.</Text>
            ) : (
              shares.map((entry) => (
                <View key={entry.id} style={styles.row}>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {entry.kind === 'memories'
                        ? 'Lo que el asistente recuerda'
                        : (entry.conversation?.title ?? AI_ASSISTANT_UNTITLED)}
                    </Text>
                    <Text style={styles.muted}>Con {entry.professional.name ?? 'tu profesional'}</Text>
                  </View>
                  <Pressable
                    onPress={() => void revoke(entry)}
                    disabled={busy}
                    accessibilityRole="button"
                    hitSlop={6}
                  >
                    <Text style={styles.danger}>Dejar de compartir</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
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
    headerTitle: { ...auroraFont('extrabold'), flex: 1, fontSize: 18, color: aurora.text },
    content: { paddingHorizontal: 16, paddingBottom: 32, gap: 20 },
    section: { gap: 10 },
    sectionTitle: { ...auroraFont('bold'), fontSize: 15, color: aurora.text },
    body: { ...auroraFont('medium'), fontSize: 14, lineHeight: 20, color: aurora.text },
    muted: { ...auroraFont('medium'), fontSize: 13, color: aurora.muted },
    error: { ...auroraFont('medium'), fontSize: 13, color: aurora.tones.rose.ink },
    danger: { ...auroraFont('semibold'), fontSize: 13, color: aurora.tones.rose.ink },
    choice: {
      borderRadius: 14,
      paddingVertical: 12,
      paddingHorizontal: 14,
      backgroundColor: aurora.tones.blue.tone,
    },
    choiceDone: { backgroundColor: aurora.tones.emerald.tone },
    choiceText: { ...auroraFont('bold'), fontSize: 14.5, color: aurora.onTone, textAlign: 'center' },
    pressed: { opacity: 0.75 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: aurora.border,
      backgroundColor: aurora.surface,
      padding: 14,
    },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { ...auroraFont('semibold'), fontSize: 14.5, color: aurora.text },
  });
};
