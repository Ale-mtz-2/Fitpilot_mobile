import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { AiAssistantSourceV1 } from '../../types/aiAssistantUi';
import {
  aiAssistantSourceAuthors,
  aiAssistantSourceSiteName,
} from '../../utils/aiAssistantReferences';
import { AiAssistantSourceIcon } from './AiAssistantSourceIcon';

type Props = {
  sources: AiAssistantSourceV1[];
  /** What followed the references, usually the reminder to see a professional. */
  note: string | null;
  /** True when nothing sits above the list, so it needs no divider. */
  flush?: boolean;
};

const openSource = (url: string | null) => {
  if (url) void Linking.openURL(url);
};

/**
 * The answer's sources under its text. A verified one opens its article; one
 * that could not be checked shows as the model wrote it, marked as such.
 */
export const AiAssistantSources: React.FC<Props> = ({ sources, note, flush = false }) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;

  return (
    <View
      style={[styles.wrap, { borderTopColor: aurora.border }, flush && styles.flush]}
      accessibilityLabel="Fuentes"
    >
      <Text style={[styles.label, { color: aurora.muted }]}>Fuentes</Text>
      {sources.map((source) => {
        const meta = [aiAssistantSourceAuthors(source.authors), source.journal, source.year]
          .filter(Boolean)
          .join(' · ');
        const site = aiAssistantSourceSiteName(source);
        const badge = (
          <View
            style={[
              styles.badge,
              {
                backgroundColor: source.verified ? blue.soft : aurora.tones.slate.soft,
              },
            ]}
          >
            <Text style={[styles.badgeText, { color: source.verified ? blue.ink : aurora.muted }]}>
              {source.n}
            </Text>
          </View>
        );

        if (!source.verified) {
          return (
            <View key={source.n} style={styles.row}>
              {badge}
              <View style={styles.body}>
                <Text selectable style={[styles.citation, { color: aurora.muted }]}>
                  {source.citation}
                </Text>
                <View style={styles.hostRow}>
                  <AiAssistantSourceIcon source={source} size={14} />
                  <Text style={[styles.unverified, { color: aurora.tones.amber.ink }]}>
                    Sin verificar
                  </Text>
                </View>
              </View>
            </View>
          );
        }

        return (
          <Pressable
            key={source.n}
            onPress={() => openSource(source.url)}
            style={({ pressed }) => [
              styles.row,
              styles.card,
              {
                backgroundColor: pressed ? blue.soft : aurora.surface2,
                borderColor: aurora.border,
              },
            ]}
            accessibilityRole="link"
            accessibilityLabel={`Fuente ${source.n}: ${source.title ?? source.citation}`}
            accessibilityHint="Abre el artículo en el navegador"
          >
            {badge}
            <View style={styles.body}>
              <Text numberOfLines={2} style={[styles.title, { color: aurora.text }]}>
                {source.title}
              </Text>
              {meta ? (
                <Text numberOfLines={1} style={[styles.meta, { color: aurora.muted }]}>
                  {meta}
                </Text>
              ) : null}
              {site ? (
                <View style={styles.hostRow}>
                  <AiAssistantSourceIcon source={source} size={14} />
                  <Text numberOfLines={1} style={[styles.host, { color: blue.ink }]}>
                    {site}
                  </Text>
                </View>
              ) : null}
            </View>
            <Ionicons name="open-outline" size={15} color={aurora.muted} style={styles.open} />
          </Pressable>
        );
      })}
      {note ? (
        <Text selectable style={[styles.note, { color: aurora.muted }]}>
          {note}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flush: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
  wrap: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  label: { ...auroraFont('bold'), fontSize: 12, letterSpacing: 0.2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 9,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    marginTop: 1,
  },
  badgeText: { ...auroraFont('bold'), fontSize: 11 },
  body: { flex: 1, gap: 2 },
  title: { ...auroraFont('semibold'), fontSize: 13, lineHeight: 17 },
  meta: { ...auroraFont('medium'), fontSize: 11.5, lineHeight: 15 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  host: { ...auroraFont('semibold'), fontSize: 11.5, flexShrink: 1 },
  open: { marginTop: 2 },
  citation: { ...auroraFont('medium'), fontSize: 12.5, lineHeight: 17 },
  unverified: { ...auroraFont('semibold'), fontSize: 11 },
  note: {
    ...auroraFont('medium'),
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
});
