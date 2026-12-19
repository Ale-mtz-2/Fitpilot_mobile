import React from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { AiAssistantSourceV1 } from '../../types/aiAssistantUi';
import { aiAssistantSourceHost } from '../../utils/aiAssistantReferences';

type Props = {
  /** The source whose citation was tapped; null keeps the sheet closed. */
  source: AiAssistantSourceV1 | null;
  onClose: () => void;
};

/** A tapped citation: what the source is, before leaving the app for it. */
export const AiAssistantSourceSheet: React.FC<Props> = ({ source, onClose }) => {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const blue = aurora.tones.blue;
  const host = aiAssistantSourceHost(source?.url ?? null);
  const details = source ? [source.journal, source.year].filter(Boolean).join(' · ') : '';

  const open = () => {
    if (source?.url) void Linking.openURL(source.url);
    onClose();
  };

  return (
    <Modal visible={source !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
      {source ? (
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: aurora.surface,
              borderColor: aurora.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
          accessibilityViewIsModal
        >
          <View style={styles.header}>
            <View style={[styles.verified, { backgroundColor: aurora.tones.emerald.soft }]}>
              <Ionicons name="checkmark-circle" size={13} color={aurora.tones.emerald.ink} />
              <Text style={[styles.verifiedText, { color: aurora.tones.emerald.ink }]}>
                Fuente {source.n} · verificada
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            >
              <Ionicons name="close" size={20} color={aurora.muted} />
            </Pressable>
          </View>
          <Text selectable style={[styles.title, { color: aurora.text }]}>
            {source.title}
          </Text>
          {source.authors ? (
            <Text selectable style={[styles.line, { color: aurora.muted }]}>
              {source.authors}
            </Text>
          ) : null}
          {details ? (
            <Text selectable style={[styles.line, { color: aurora.muted }]}>
              {details}
            </Text>
          ) : null}
          {source.doi ? (
            <Text selectable style={[styles.doi, { color: aurora.muted }]}>
              DOI {source.doi}
            </Text>
          ) : null}
          <Pressable
            onPress={open}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: pressed ? blue.ink : blue.tone },
            ]}
            accessibilityRole="link"
            accessibilityHint="Abre el artículo en el navegador"
          >
            <Ionicons name="open-outline" size={16} color="#ffffff" />
            <Text style={styles.buttonText}>Abrir en {host ?? 'el navegador'}</Text>
          </Pressable>
        </View>
      ) : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    paddingHorizontal: 18,
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  verified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  verifiedText: { ...auroraFont('semibold'), fontSize: 11.5 },
  title: { ...auroraFont('bold'), fontSize: 16, lineHeight: 21 },
  line: { ...auroraFont('medium'), fontSize: 13, lineHeight: 18 },
  doi: { ...auroraFont('medium'), fontSize: 12, lineHeight: 16 },
  button: {
    marginTop: 10,
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonText: { ...auroraFont('bold'), fontSize: 14, color: '#ffffff' },
});
