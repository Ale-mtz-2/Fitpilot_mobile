import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { AI_ASSISTANT_MAX_MESSAGE_LENGTH } from '../../utils/aiAssistant';
import { useChatComposerBarStyle } from '../chat-kit';

type Props = {
  disabled: boolean;
  onSend: (text: string) => void;
  /** Space under the bar: the home indicator while the keyboard is closed. */
  bottomPadding: number;
};

/** The same glass bar as the care team chat, with text and send only. */
export const AiAssistantComposer: React.FC<Props> = ({ disabled, onSend, bottomPadding }) => {
  const [text, setText] = useState('');
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const barStyle = useChatComposerBarStyle();
  const canSend = !disabled && text.trim().length > 0;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText('');
  };

  return (
    <View style={[barStyle, { paddingBottom: bottomPadding }]}>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="Pregunta sobre tu dieta o entreno"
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
