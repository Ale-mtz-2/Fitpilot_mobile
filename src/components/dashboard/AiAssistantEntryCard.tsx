import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { IconBadge } from '../aurora';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';

type Props = {
  onPress: () => void;
  horizontalPadding: number;
  contentWidth?: number;
};

export const AiAssistantEntryCard: React.FC<Props> = ({ onPress, horizontalPadding }) => {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);

  return (
    <View style={{ paddingHorizontal: horizontalPadding }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Abrir el asistente de FitPilot"
        accessibilityHint="Pregunta sobre tu dieta, tu entrenamiento o nutrición en general"
        style={({ pressed }) => [styles.card, pressed ? styles.cardPressed : null]}
      >
        <IconBadge icon="sparkles-outline" tone="violet" variant="solid" size={44} />
        <View style={styles.content}>
          <Text style={styles.title}>Pregunta al asistente</Text>
          <Text style={styles.subtitle}>
            Dudas de nutrición y entrenamiento, con tu plan en cuenta.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={aurora.faint} />
      </Pressable>
    </View>
  );
};

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: aurora.border,
      backgroundColor: aurora.surface,
      padding: 14,
      marginTop: 16,
      boxShadow: aurora.shadow,
    },
    cardPressed: { opacity: 0.85 },
    content: { flex: 1, gap: 2 },
    title: { ...auroraFont('extrabold'), fontSize: 15, color: aurora.text },
    subtitle: { ...auroraFont('medium'), fontSize: 12.5, lineHeight: 17, color: aurora.muted },
  });
};
