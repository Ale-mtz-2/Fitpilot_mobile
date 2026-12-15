import React from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ProfileDetailScreen } from '../../src/components/profile/ProfileDetailScreen';
import { AuroraButton, IconBadge } from '../../src/components/aurora';
import {
  buildSupportMailtoUrl,
  buildSupportWhatsAppUrl,
  supportEmail,
  supportWhatsApp,
} from '../../src/constants/support';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, auroraHeroGradient, getAuroraTokens } from '../../src/theme/aurora';

const openExternalUrl = async (url: string, fallbackTitle: string, fallbackMessage: string) => {
  try {
    const supported = await Linking.canOpenURL(url);

    if (!supported) {
      Alert.alert(fallbackTitle, fallbackMessage);
      return;
    }

    await Linking.openURL(url);
  } catch {
    Alert.alert(fallbackTitle, fallbackMessage);
  }
};

export default function ContactSupportScreen() {
  const styles = useThemedStyles(createStyles);

  const handleEmailPress = async () => {
    await openExternalUrl(
      buildSupportMailtoUrl(),
      'Correo no disponible',
      'No pudimos abrir la aplicación de correo en este dispositivo.',
    );
  };

  const handleWhatsAppPress = async () => {
    await openExternalUrl(
      buildSupportWhatsAppUrl(),
      'WhatsApp no disponible',
      'No pudimos abrir WhatsApp o el navegador para este canal.',
    );
  };

  return (
    <ProfileDetailScreen
      backdrop="profile"
      title="Contactar soporte"
      subtitle="Elige el canal que prefieras para hablar con el equipo de FitPilot."
    >
      <LinearGradient
        colors={auroraHeroGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <Text style={styles.heroTitle}>Estamos listos para ayudarte</Text>
        <Text style={styles.heroDescription}>
          Cuéntanos qué pasó, en qué pantalla y desde qué teléfono. Con eso resolvemos más rápido.
        </Text>
      </LinearGradient>

      <View style={styles.channelCard}>
        <View style={styles.channelHeader}>
          <IconBadge icon="mail-outline" tone="blue" variant="solid" size={44} />
          <View style={styles.channelContent}>
            <Text style={styles.channelTitle}>Correo</Text>
            <Text style={styles.channelCopy}>Para casos con capturas o detalles largos.</Text>
            <Text style={styles.channelValue}>{supportEmail}</Text>
          </View>
        </View>
        <AuroraButton
          label="Enviar correo"
          icon="mail-outline"
          height={50}
          onPress={handleEmailPress}
          style={styles.channelButton}
        />
      </View>

      <View style={styles.channelCard}>
        <View style={styles.channelHeader}>
          <IconBadge icon="logo-whatsapp" tone="emerald" variant="solid" size={44} />
          <View style={styles.channelContent}>
            <Text style={styles.channelTitle}>WhatsApp</Text>
            <Text style={styles.channelCopy}>Para dudas rápidas desde el teléfono.</Text>
            <Text style={styles.channelValue}>{supportWhatsApp}</Text>
          </View>
        </View>
        <AuroraButton
          label="Abrir WhatsApp"
          variant="soft"
          tone="emerald"
          icon="logo-whatsapp"
          height={50}
          onPress={handleWhatsAppPress}
          style={styles.channelButton}
        />
      </View>
    </ProfileDetailScreen>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    heroCard: {
      padding: 18,
      borderRadius: 26,
      boxShadow: aurora.heroShadow,
      overflow: 'hidden',
    },
    heroTitle: {
      ...auroraFont('extrabold'),
      fontSize: 17,
      lineHeight: 22,
      color: '#eef3fb',
    },
    heroDescription: {
      ...auroraFont('medium'),
      marginTop: 6,
      fontSize: 13.5,
      lineHeight: 20,
      color: '#a9bbd6',
    },
    channelCard: {
      marginTop: 14,
      padding: 16,
      borderRadius: 24,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      boxShadow: aurora.shadow,
    },
    channelHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    channelContent: {
      flex: 1,
      minWidth: 0,
    },
    channelTitle: {
      ...auroraFont('extrabold'),
      fontSize: 16,
      lineHeight: 21,
      color: aurora.text,
    },
    channelCopy: {
      ...auroraFont('medium'),
      marginTop: 2,
      fontSize: 12.5,
      lineHeight: 17,
      color: aurora.faint,
    },
    channelValue: {
      ...auroraFont('semibold'),
      marginTop: 3,
      fontSize: 12.5,
      lineHeight: 17,
      color: aurora.muted,
    },
    channelButton: {
      marginTop: 14,
    },
  });
};
