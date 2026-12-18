import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { deleteAiAssistantMemory } from '../../../services/aiAssistantConversations';
import { auroraFont, useAurora } from '../../../theme/aurora';
import type { MemorySavedPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: MemorySavedPropsV1; summary: string };

type State = 'saved' | 'undoing' | 'undone' | 'failed';

/** memory_saved@1: «Lo recordaré», with Deshacer right there. */
export const MemorySavedCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const [state, setState] = useState<State>('saved');

  const undo = async () => {
    setState('undoing');
    try {
      await deleteAiAssistantMemory(props.memory_id);
      setState('undone');
    } catch (error) {
      // Already gone (deleted from the memory screen) counts as undone.
      setState((error as { status?: number })?.status === 404 ? 'undone' : 'failed');
    }
  };

  return (
    <AiAssistantCardShell
      title={state === 'undone' ? 'Ya no lo recordaré' : 'Lo recordaré'}
      accessibilityLabel={summary}
    >
      <View style={styles.row}>
        <Ionicons
          name={state === 'undone' ? 'close-circle-outline' : 'bookmark'}
          size={18}
          color={state === 'undone' ? aurora.muted : aurora.tones.violet.tone}
        />
        <Text
          style={[
            styles.content,
            { color: state === 'undone' ? aurora.muted : aurora.text },
            state === 'undone' ? styles.struck : null,
          ]}
        >
          {props.content}
        </Text>
      </View>
      {state === 'saved' || state === 'failed' ? (
        <View style={styles.footer}>
          {state === 'failed' ? (
            <Text style={[styles.meta, { color: aurora.tones.rose.ink }]}>No se pudo deshacer.</Text>
          ) : (
            <Text style={[styles.meta, { color: aurora.muted }]}>
              Lo verás en «Lo que el asistente recuerda».
            </Text>
          )}
          <Pressable
            onPress={() => void undo()}
            accessibilityRole="button"
            accessibilityLabel={`Deshacer: ${props.content}`}
            hitSlop={8}
          >
            <Text style={[styles.action, { color: aurora.tones.blue.ink }]}>Deshacer</Text>
          </Pressable>
        </View>
      ) : null}
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  content: { ...auroraFont('semibold'), flex: 1, fontSize: 15, lineHeight: 21 },
  struck: { textDecorationLine: 'line-through' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  meta: { ...auroraFont('medium'), flex: 1, fontSize: 12.5 },
  action: { ...auroraFont('bold'), fontSize: 14 },
});
