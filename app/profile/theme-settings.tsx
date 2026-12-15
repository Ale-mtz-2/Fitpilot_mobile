import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuroraBackdrop, AuroraButton, AuroraDetailHeader } from '../../src/components/aurora';
import { useAppTheme, useThemedStyles, type AppTheme } from '../../src/theme';
import { auroraFont, getAuroraTokens, useAurora } from '../../src/theme/aurora';
import { getPrimaryScreenHorizontalPadding } from '../../src/utils/layout';
import type { ThemePreference } from '../../src/store/themeStore';

const THEME_OPTIONS: {
  value: ThemePreference;
  title: string;
  description: string;
}[] = [
  {
    value: 'system',
    title: 'Sistema',
    description: 'Usa automáticamente el tema del dispositivo.',
  },
  {
    value: 'light',
    title: 'Claro',
    description: 'Mantiene una interfaz luminosa y limpia.',
  },
  {
    value: 'dark',
    title: 'Oscuro',
    description: 'Reduce el brillo con superficies oscuras.',
  },
];

/** The board's little app mock inside each option: split for Sistema, plain ground otherwise. */
const ThemePreview = ({ value }: { value: ThemePreference }) => {
  const aurora = useAurora();

  if (value === 'system') {
    return (
      <LinearGradient
        colors={['#f2f5fa', '#f2f5fa', '#060c18', '#060c18']}
        locations={[0, 0.5, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.preview}
      >
        <LinearGradient
          colors={['#0b1220', '#0b1220', '#e7edf6', '#e7edf6']}
          locations={[0, 0.5, 0.5, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.previewBarTitleSplit}
        />
        <LinearGradient
          colors={['#ffffff', '#ffffff', '#0f1a2b', '#0f1a2b']}
          locations={[0, 0.5, 0.5, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.previewBarCardSplit}
        />
        <LinearGradient
          colors={aurora.tones.blue.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.previewBarAccent}
        />
      </LinearGradient>
    );
  }

  const isDark = value === 'dark';

  return (
    <LinearGradient
      colors={isDark ? ['#12233d', '#060c18'] : ['#dbe7fb', '#f2f5fa']}
      start={{ x: 1, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.preview}
    >
      <View
        style={[
          styles.previewBarTitle,
          { backgroundColor: isDark ? '#e7edf6' : '#0b1220' },
        ]}
      />
      <View
        style={[
          styles.previewBarCard,
          {
            backgroundColor: isDark ? '#0f1a2b' : '#ffffff',
          },
        ]}
      />
      <LinearGradient
        colors={aurora.tones.blue.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.previewBarAccent}
      />
    </LinearGradient>
  );
};

export default function ThemeSettingsScreen() {
  const { preference, setPreference } = useAppTheme();
  const aurora = useAurora();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const horizontalPadding = getPrimaryScreenHorizontalPadding(width, height);
  const blue = aurora.tones.blue;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <View style={styles.container}>
      <AuroraBackdrop width={width} height={460} palette="profile" />
      <View style={{ paddingHorizontal: horizontalPadding, paddingTop: insets.top }}>
        <AuroraDetailHeader
          eyebrow="Perfil · preferencias"
          title="Tema"
          subtitle="El cambio se aplica al instante en toda la app."
          titleSize={26}
          onBack={handleBack}
          backLabel="Volver a Perfil"
        />
      </View>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Tema de la app"
          style={styles.stack}
        >
          {THEME_OPTIONS.map((option) => {
            const isSelected = option.value === preference;

            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={`${option.title}. ${option.description}`}
                accessibilityState={{ checked: isSelected }}
                onPress={() => {
                  void setPreference(option.value);
                }}
                style={({ pressed }) => [
                  styles.optionCard,
                  {
                    borderWidth: isSelected ? 1.5 : 1,
                    borderColor: isSelected ? blue.tone : aurora.border,
                    boxShadow: isSelected
                      ? `0px 0px 0px 4px ${blue.soft}, ${aurora.shadow}`
                      : aurora.shadow,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  },
                ]}
              >
                <ThemePreview value={option.value} />
                <View style={styles.optionCopy}>
                  <Text style={styles.optionTitle}>{option.title}</Text>
                  <Text style={styles.optionDescription}>{option.description}</Text>
                </View>
                <View
                  style={[
                    styles.radio,
                    {
                      boxShadow: `inset 0px 0px 0px 2px ${isSelected ? blue.tone : aurora.borderStrong}`,
                    },
                  ]}
                >
                  {isSelected ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })}

          <Text style={styles.footnote}>
            Toca una opción y el tema cambiará al instante en toda la app.
          </Text>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingHorizontal: horizontalPadding, paddingBottom: insets.bottom + 12 },
        ]}
      >
        <AuroraButton
          label="Listo"
          variant="outline"
          tone="neutral"
          height={54}
          onPress={handleBack}
        />
      </View>
    </View>
  );
}

const createStyles = (theme: AppTheme) => {
  const aurora = getAuroraTokens(theme.isDark);

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: aurora.ground,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 28,
    },
    stack: {
      gap: 12,
      marginTop: 18,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      padding: 14,
      borderRadius: 24,
      backgroundColor: aurora.surface,
    },
    optionCopy: {
      flex: 1,
      minWidth: 0,
    },
    optionTitle: {
      ...auroraFont('extrabold'),
      fontSize: 16,
      lineHeight: 21,
      color: aurora.text,
    },
    optionDescription: {
      ...auroraFont('medium'),
      marginTop: 3,
      fontSize: 13,
      lineHeight: 19,
      color: aurora.muted,
    },
    radio: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: aurora.surface,
    },
    radioDot: {
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: aurora.tones.blue.tone,
    },
    footnote: {
      ...auroraFont('medium'),
      marginTop: 6,
      marginHorizontal: 4,
      fontSize: 12.5,
      lineHeight: 19,
      color: aurora.faint,
    },
    footer: {
      paddingTop: 12,
      backgroundColor: aurora.glass,
      borderTopWidth: 1,
      borderTopColor: aurora.border,
    },
  });
};

const styles = StyleSheet.create({
  preview: {
    width: 62,
    height: 84,
    borderRadius: 16,
    overflow: 'hidden',
    flexDirection: 'column',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 8,
    boxShadow: 'inset 0px 0px 0px 1px rgba(15, 23, 42, 0.12)',
  },
  previewBarTitle: {
    width: '70%',
    height: 8,
    borderRadius: 4,
  },
  previewBarTitleSplit: {
    width: '70%',
    height: 8,
    borderRadius: 4,
  },
  previewBarCard: {
    height: 22,
    borderRadius: 7,
    boxShadow: '0px 4px 8px -4px rgba(15, 23, 42, 0.4)',
  },
  previewBarCardSplit: {
    height: 22,
    borderRadius: 7,
    boxShadow: '0px 4px 8px -4px rgba(15, 23, 42, 0.4)',
  },
  previewBarAccent: {
    width: '60%',
    height: 12,
    borderRadius: 6,
  },
});

