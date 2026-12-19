import React from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { AiAssistantSourceV1 } from '../../types/aiAssistantUi';
import { aiAssistantSourceSiteName } from '../../utils/aiAssistantReferences';
import { AiAssistantSourceIcon } from './AiAssistantSourceIcon';

type Props = {
  /** The sources of the tapped citation; empty keeps the sheet closed. */
  sources: AiAssistantSourceV1[];
  onClose: () => void;
};

/** A tapped citation: what each source is, before leaving the app for it. */
export const AiAssistantSourceSheet: React.FC<Props> = ({ sources, onClose }) => {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const blue = aurora.tones.blue;
  const several = sources.length > 1;

  const open = (source: AiAssistantSourceV1) => {
    if (source.url) void Linking.openURL(source.url);
    onClose();
  };

  return (
    <Modal visible={sources.length > 0} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
      {sources.length ? (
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
                {several
                  ? `${sources.length} fuentes verificadas`
                  : `Fuente ${sources[0].n} · verificada`}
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
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} bounces={false}>
            {sources.map((source, index) => {
              const site = aiAssistantSourceSiteName(source);
              const details = [source.journal, source.year].filter(Boolean).join(' · ');
              return (
                <View
                  key={source.n}
                  style={[
                    styles.item,
                    index > 0 ? [styles.divided, { borderTopColor: aurora.border }] : null,
                  ]}
                >
                  {site ? (
                    <View style={styles.siteRow}>
                      <AiAssistantSourceIcon source={source} size={18} />
                      <Text numberOfLines={1} style={[styles.site, { color: aurora.muted }]}>
                        {several ? `${source.n} · ${site}` : site}
                      </Text>
                    </View>
                  ) : null}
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
                    onPress={() => open(source)}
                    style={({ pressed }) => [
                      styles.button,
                      several ? styles.buttonSmall : null,
                      { backgroundColor: pressed ? blue.ink : blue.tone },
                    ]}
                    accessibilityRole="link"
                    accessibilityHint="Abre el artículo en el navegador"
                  >
                    <Ionicons name="open-outline" size={16} color="#ffffff" />
                    <Text numberOfLines={1} style={styles.buttonText}>
                      Abrir en {site ?? 'el navegador'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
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
    maxHeight: '80%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    paddingHorizontal: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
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
  list: { flexGrow: 0 },
  listContent: { gap: 14 },
  item: { gap: 6 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  siteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  site: { ...auroraFont('semibold'), fontSize: 12.5, flexShrink: 1 },
  title: { ...auroraFont('bold'), fontSize: 16, lineHeight: 21 },
  line: { ...auroraFont('medium'), fontSize: 13, lineHeight: 18 },
  doi: { ...auroraFont('medium'), fontSize: 12, lineHeight: 16 },
  button: {
    marginTop: 4,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonSmall: { paddingVertical: 9 },
  buttonText: { ...auroraFont('bold'), fontSize: 14, color: '#ffffff', flexShrink: 1 },
});
