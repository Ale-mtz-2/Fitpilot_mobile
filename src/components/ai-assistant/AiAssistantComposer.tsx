import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { AI_ASSISTANT_MAX_MESSAGE_LENGTH } from '../../utils/aiAssistant';

type Props = {
  disabled: boolean;
  onSend: (text: string) => void;
};

export const AiAssistantComposer: React.FC<Props> = ({ disabled, onSend }) => {
  const [text, setText] = useState('');
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const canSend = !disabled && text.trim().length > 0;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText('');
  };

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="Pregúntame sobre tu dieta o entrenamiento"
        placeholderTextColor={aurora.faint}
        multiline
        maxLength={AI_ASSISTANT_MAX_MESSAGE_LENGTH}
        accessibilityLabel="Mensaje para el asistente"
        returnKeyType="default"
      />
      <Pressable
        onPress={submit}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Enviar mensaje"
        accessibilityState={{ disabled: !canSend }}
        style={({ pressed }) => [
          styles.sendButton,
          !canSend ? styles.sendButtonDisabled : null,
          pressed ? styles.sendButtonPressed : null,
        ]}
      >
        <Ionicons name="arrow-up" size={20} color={aurora.onTone} />
      </Pressable>
    </View>
  );
};

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 10,
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 10,
    },
    input: {
      ...auroraFont('medium'),
      flex: 1,
      minHeight: 44,
      maxHeight: 130,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: aurora.borderStrong,
      backgroundColor: aurora.surface,
      color: aurora.text,
      fontSize: 15,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 12,
    },
    sendButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: aurora.tones.blue.tone,
    },
    sendButtonDisabled: { opacity: 0.4 },
    sendButtonPressed: { opacity: 0.85 },
  });
};
