import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { LoadingSpinner } from '../../../src/components/common';
import { ProfileDetailScreen } from '../../../src/components/profile/ProfileDetailScreen';
import { AuroraIconButton, IconBadge } from '../../../src/components/aurora';
import {
  isSupportLegalDocumentKey,
  supportLegalDocuments,
} from '../../../src/constants/support';
import { useAppTheme, useThemedStyles } from '../../../src/theme';
import { auroraFont, getAuroraTokens, useAurora } from '../../../src/theme/aurora';

const resolveDocumentKey = (value: string | string[] | undefined) => {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
};

const toHostLabel = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

export default function LegalDocumentScreen() {
  const { document } = useLocalSearchParams<{ document?: string | string[] }>();
  const aurora = useAurora();
  const styles = useThemedStyles(createStyles);
  const documentKey = resolveDocumentKey(document);

  if (!documentKey || !isSupportLegalDocumentKey(documentKey)) {
    return (
      <ProfileDetailScreen
        backdrop="profile"
        title="Documento legal"
        subtitle="No encontramos el documento que intentas abrir."
      >
        <View style={styles.emptyCard}>
          <IconBadge icon="alert-circle-outline" tone="amber" variant="soft" size={52} />
          <Text style={styles.emptyTitle}>Documento no disponible</Text>
          <Text style={styles.emptyDescription}>
            Revisa el enlace desde Perfil o vuelve a intentarlo más tarde.
          </Text>
        </View>
      </ProfileDetailScreen>
    );
  }

  const documentConfig = supportLegalDocuments[documentKey];

  if (!documentConfig.url) {
    return (
      <ProfileDetailScreen
        backdrop="profile"
        title={documentConfig.title}
        subtitle={documentConfig.subtitle}
      >
        <View style={styles.emptyCard}>
          <IconBadge icon="document-text-outline" tone="blue" variant="soft" size={52} />
          <Text style={styles.emptyTitle}>{documentConfig.emptyStateTitle}</Text>
          <Text style={styles.emptyDescription}>
            {documentConfig.emptyStateDescription}
          </Text>
        </View>
      </ProfileDetailScreen>
    );
  }

  const documentUrl = documentConfig.url;

  return (
    <ProfileDetailScreen
      backdrop="profile"
      title={documentConfig.title}
      subtitle={documentConfig.subtitle}
      scrollEnabled={false}
      contentStyle={styles.screenContent}
    >
      <View style={styles.webViewCard}>
        <View style={styles.webViewBar}>
          <Ionicons name="lock-closed-outline" size={15} color={aurora.tones.emerald.ink} />
          <Text numberOfLines={1} style={styles.webViewHost}>
            {toHostLabel(documentUrl)}
          </Text>
          <AuroraIconButton
            icon="open-outline"
            accessibilityLabel="Abrir en el navegador"
            size={36}
            iconSize={15}
            variant="tone"
            tone="blue"
            onPress={() => {
              void Linking.openURL(documentUrl);
            }}
          />
        </View>
        <WebView
          source={{ uri: documentUrl }}
          style={styles.webView}
          startInLoadingState
          renderLoading={() => (
            <LoadingSpinner text="Cargando documento..." color={aurora.tones.blue.ink} />
          )}
        />
      </View>
      <View style={styles.loadingNote}>
        <Ionicons name="information-circle-outline" size={15} color={aurora.faint} style={styles.loadingNoteIcon} />
        <Text style={styles.loadingNoteText}>
          El documento se carga desde la web de FitPilot, siempre en su versión vigente.
        </Text>
      </View>
    </ProfileDetailScreen>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    screenContent: {
      flex: 1,
      paddingBottom: 16,
    },
    webViewCard: {
      flex: 1,
      overflow: 'hidden',
      borderRadius: 26,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      boxShadow: aurora.shadowLg,
    },
    webViewBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: aurora.surface2,
      borderBottomWidth: 1,
      borderBottomColor: aurora.border,
    },
    webViewHost: {
      flex: 1,
      minWidth: 0,
      ...auroraFont('bold'),
      fontSize: 12.5,
      lineHeight: 17,
      color: aurora.muted,
    },
    webView: {
      flex: 1,
      backgroundColor: aurora.surface,
    },
    loadingNote: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 14,
      marginHorizontal: 4,
    },
    loadingNoteIcon: {
      marginTop: 2,
      flexShrink: 0,
    },
    loadingNoteText: {
      flex: 1,
      ...auroraFont('medium'),
      fontSize: 12.5,
      lineHeight: 19,
      color: aurora.faint,
    },
    emptyCard: {
      alignItems: 'center',
      padding: 24,
      borderRadius: 26,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      boxShadow: aurora.shadowLg,
    },
    emptyTitle: {
      ...auroraFont('extrabold'),
      marginTop: 14,
      fontSize: 16,
      lineHeight: 21,
      color: aurora.text,
      textAlign: 'center',
    },
    emptyDescription: {
      ...auroraFont('medium'),
      marginTop: 6,
      fontSize: 13.5,
      lineHeight: 20,
      color: aurora.muted,
      textAlign: 'center',
    },
  });
};
