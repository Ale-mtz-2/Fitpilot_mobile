import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, useAurora } from '../../theme/aurora';
import { AuroraSheet, AuroraSheetHeader } from '../aurora';

export type AiAssistantMenuOption = {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  destructive?: boolean;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  /** The conversation's title. */
  title: string;
  options: readonly AiAssistantMenuOption[];
  onClose: () => void;
};

/**
 * The "···" menu of a conversation with the copilot. A sheet rather than an
 * alert, because an Android alert shows three buttons at most.
 */
export const AiAssistantConversationMenu: React.FC<Props> = ({
  visible,
  title,
  options,
  onClose,
}) => {
  const aurora = useAurora();
  return (
    <AuroraSheet visible={visible} onClose={onClose} accessibilityLabel="Opciones de la conversación">
      <AuroraSheetHeader title={title} onClose={onClose} />
      <View style={styles.list}>
        {options.map((option) => {
          const color = option.destructive ? aurora.tones.rose.ink : aurora.text;
          return (
            <Pressable
              key={option.key}
              onPress={option.onPress}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? aurora.surface2 : 'transparent' },
              ]}
            >
              <Ionicons
                name={option.icon}
                size={20}
                color={option.destructive ? aurora.tones.rose.ink : aurora.muted}
              />
              <Text style={[styles.label, { color }]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </AuroraSheet>
  );
};

const styles = StyleSheet.create({
  list: { paddingHorizontal: 8, paddingBottom: 16 },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  label: { ...auroraFont('semibold'), fontSize: 15, flexShrink: 1 },
});
