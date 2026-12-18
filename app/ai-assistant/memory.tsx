import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  deleteAiAssistantMemory,
  deleteAllAiAssistantMemories,
  listAiAssistantMemories,
} from '../../src/services/aiAssistantConversations';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens } from '../../src/theme/aurora';
import { describeAiAssistantError } from '../../src/utils/aiAssistant';
import type { ApiError } from '../../src/types';
import type { AiAssistantMemory, AiAssistantMemoryCategory } from '../../src/types/aiAssistant';

const CATEGORY_LABELS: Record<AiAssistantMemoryCategory, string> = {
  preference: 'Gusto',
  routine: 'Rutina',
  goal: 'Objetivo',
  other: 'Otro',
};

/** «Lo que el asistente recuerda»: see it, delete one or delete all. */
export default function AiAssistantMemoryRoute() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const [memories, setMemories] = useState<AiAssistantMemory[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMemories(await listAiAssistantMemories());
      setError(null);
    } catch (reason) {
      setError(describeAiAssistantError(reason as ApiError));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = useCallback(async (memory: AiAssistantMemory) => {
    setMemories((current) => current?.filter((entry) => entry.id !== memory.id) ?? null);
    try {
      await deleteAiAssistantMemory(memory.id);
    } catch (reason) {
      setError(describeAiAssistantError(reason as ApiError));
      void load();
    }
  }, [load]);

  const removeAll = useCallback(() => {
    Alert.alert(
      'Borrar todo lo que recuerda',
      'El asistente olvidará todos estos datos en tus conversaciones, y tu profesional dejará de verlos si se los compartiste.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar todo',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAllAiAssistantMemories();
              setMemories([]);
            } catch (reason) {
              setError(describeAiAssistantError(reason as ApiError));
            }
          },
        },
      ],
    );
  }, []);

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
        <Text style={styles.headerTitle}>Lo que el asistente recuerda</Text>
      </View>
      <FlatList
        data={memories ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.intro}>
            <Text style={styles.note}>
              Son datos que le pediste recordar en tus conversaciones. Tu perfil, tus alergias y
              tus lesiones los lleva tu profesional, no esta lista.
            </Text>
            {memories?.length ? (
              <View style={styles.actions}>
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/ai-assistant/shares', params: { kind: 'memories' } })
                  }
                  accessibilityRole="button"
                  hitSlop={6}
                >
                  <Text style={styles.link}>Compartir con mi profesional</Text>
                </Pressable>
                <Pressable onPress={removeAll} accessibilityRole="button" hitSlop={6}>
                  <Text style={styles.danger}>Borrar todo</Text>
                </Pressable>
              </View>
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          memories === null && !error ? (
            <ActivityIndicator style={styles.loader} color={aurora.muted} />
          ) : memories ? (
            <Text style={styles.empty}>
              Todavía no recuerda nada. Dile, por ejemplo, «recuerda que entreno a las 6 am».
            </Text>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.category}>{CATEGORY_LABELS[item.category]}</Text>
              <Text style={styles.content}>{item.content}</Text>
            </View>
            <Pressable
              onPress={() => void remove(item)}
              accessibilityRole="button"
              accessibilityLabel={`Olvidar: ${item.content}`}
              hitSlop={8}
            >
              <Ionicons name="trash-outline" size={18} color={aurora.muted} />
            </Pressable>
          </View>
        )}
      />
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
    listContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
    intro: { gap: 10, marginBottom: 4 },
    note: { ...auroraFont('medium'), fontSize: 13, lineHeight: 18, color: aurora.muted },
    actions: { flexDirection: 'row', justifyContent: 'space-between' },
    link: { ...auroraFont('semibold'), fontSize: 13, color: aurora.tones.blue.ink },
    danger: { ...auroraFont('semibold'), fontSize: 13, color: aurora.tones.rose.ink },
    error: { ...auroraFont('medium'), fontSize: 13, color: aurora.tones.rose.ink },
    loader: { marginTop: 24 },
    empty: {
      ...auroraFont('medium'),
      fontSize: 14,
      lineHeight: 20,
      color: aurora.muted,
      textAlign: 'center',
      marginTop: 24,
    },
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
    category: { ...auroraFont('semibold'), fontSize: 11.5, color: aurora.faint },
    content: { ...auroraFont('medium'), fontSize: 14.5, color: aurora.text },
  });
};
