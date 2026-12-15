import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ProfileDetailScreen } from '../../src/components/profile/ProfileDetailScreen';
import { AuroraButton, AuroraGlass, IconBadge } from '../../src/components/aurora';
import { supportFaqItems } from '../../src/constants/support';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens, useAurora } from '../../src/theme/aurora';

export default function HelpScreen() {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const aurora = useAurora();
  const styles = useThemedStyles(createStyles);

  return (
    <ProfileDetailScreen
      backdrop="profile"
      title="Ayuda"
      subtitle="Resuelve dudas frecuentes y encuentra el canal correcto para contactar al equipo."
    >
      <AuroraGlass elevated radius={24} padding={16} style={styles.introGlass}>
        <View style={styles.introRow}>
          <IconBadge icon="help-buoy-outline" tone="blue" variant="solid" size={48} />
          <View style={styles.introContent}>
            <Text style={styles.introTitle}>Centro de ayuda</Text>
            <Text style={styles.introDescription}>
              Respuestas rápidas a los problemas más comunes dentro de FitPilot.
            </Text>
          </View>
        </View>
      </AuroraGlass>

      <View style={styles.faqCard}>
        {supportFaqItems.map((item, index) => {
          const isExpanded = expandedIndex === index;

          return (
            <View
              key={item.question}
              style={[styles.faqItem, index > 0 ? styles.faqDivider : null]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.question}
                accessibilityState={{ expanded: isExpanded }}
                style={({ pressed }) => [
                  styles.faqHeader,
                  pressed ? styles.faqHeaderPressed : null,
                ]}
                onPress={() => setExpandedIndex((current) => (current === index ? null : index))}
              >
                <Text style={styles.faqQuestion}>{item.question}</Text>
                <View
                  style={[
                    styles.faqChevron,
                    isExpanded ? styles.faqChevronOpen : styles.faqChevronClosed,
                  ]}
                >
                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={isExpanded ? aurora.tones.blue.ink : aurora.faint}
                    style={isExpanded ? styles.faqChevronIconOpen : undefined}
                  />
                </View>
              </Pressable>

              {isExpanded ? <Text style={styles.faqAnswer}>{item.answer}</Text> : null}
            </View>
          );
        })}
      </View>

      <View style={styles.contactCard}>
        <Text style={styles.contactTitle}>¿Necesitas ayuda adicional?</Text>
        <Text style={styles.contactDescription}>
          Si tu caso no aparece aquí, escríbenos por el canal que prefieras.
        </Text>
        <AuroraButton
          label="Contactar soporte"
          icon="chatbubble-outline"
          height={52}
          onPress={() => router.push('/profile/contact-support')}
          style={styles.contactButton}
        />
      </View>
    </ProfileDetailScreen>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    introGlass: {
      marginBottom: 16,
    },
    introRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    introContent: {
      flex: 1,
      minWidth: 0,
    },
    introTitle: {
      ...auroraFont('extrabold'),
      fontSize: 16,
      lineHeight: 21,
      color: aurora.text,
    },
    introDescription: {
      ...auroraFont('medium'),
      marginTop: 3,
      fontSize: 13,
      lineHeight: 19,
      color: aurora.muted,
    },
    faqCard: {
      paddingVertical: 4,
      borderRadius: 24,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      boxShadow: aurora.shadow,
      overflow: 'hidden',
    },
    faqItem: {},
    faqDivider: {
      borderTopWidth: 1,
      borderTopColor: aurora.border,
    },
    faqHeader: {
      minHeight: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    faqHeaderPressed: {
      opacity: 0.75,
    },
    faqQuestion: {
      flex: 1,
      ...auroraFont('bold'),
      fontSize: 14.5,
      lineHeight: 20,
      color: aurora.text,
    },
    faqChevron: {
      width: 30,
      height: 30,
      flexShrink: 0,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    faqChevronOpen: {
      backgroundColor: aurora.tones.blue.soft,
    },
    faqChevronClosed: {
      backgroundColor: aurora.surface2,
    },
    faqChevronIconOpen: {
      transform: [{ rotate: '180deg' }],
    },
    faqAnswer: {
      ...auroraFont('medium'),
      paddingHorizontal: 16,
      paddingBottom: 16,
      fontSize: 13.5,
      lineHeight: 21,
      color: aurora.muted,
    },
    contactCard: {
      marginTop: 16,
      padding: 18,
      borderRadius: 24,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      boxShadow: aurora.shadow,
    },
    contactTitle: {
      ...auroraFont('extrabold'),
      fontSize: 16,
      lineHeight: 21,
      color: aurora.text,
    },
    contactDescription: {
      ...auroraFont('medium'),
      marginTop: 6,
      fontSize: 13.5,
      lineHeight: 20,
      color: aurora.muted,
    },
    contactButton: {
      marginTop: 14,
    },
  });
};
