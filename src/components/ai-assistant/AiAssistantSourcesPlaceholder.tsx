import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auroraFont, useAurora } from '../../theme/aurora';
import { Skeleton } from '../common/Skeleton';

type PillProps = {
  /** The numbers cited together, for screen readers. */
  ns: number[];
};

/**
 * Where a citation tag goes while the answer is still arriving: the tag's
 * shape, empty, until the sources are checked and the real tag replaces it.
 */
export const AiAssistantCitationPlaceholder: React.FC<PillProps> = ({ ns }) => {
  const aurora = useAurora();
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: aurora.tones.slate.soft, borderColor: aurora.border },
      ]}
      accessible
      accessibilityLabel={`${ns.length > 1 ? 'Fuentes' : 'Fuente'} ${ns.join(', ')}, verificando`}
    >
      <Skeleton width={14} height={14} borderRadius={7} />
      <Skeleton width={ns.length > 1 ? 64 : 52} height={8} borderRadius={4} />
    </View>
  );
};

type ListProps = {
  /** References seen so far; one empty card for each. */
  count: number;
  /** What follows the references, usually the reminder to see a professional. */
  note: string | null;
  /** Text is still arriving: show the cursor after the note. */
  typing?: boolean;
  /** True when nothing sits above the list, so it needs no divider. */
  flush?: boolean;
};

/**
 * The sources while the answer is still arriving: empty cards where each
 * source will show, so the reference is never seen being written.
 */
export const AiAssistantSourcesPlaceholder: React.FC<ListProps> = ({
  count,
  note,
  typing = false,
  flush = false,
}) => {
  const aurora = useAurora();
  const rows = Math.max(count, 1);

  return (
    <View
      style={[styles.wrap, { borderTopColor: aurora.border }, flush && styles.flush]}
      accessibilityLabel="Fuentes, verificando"
    >
      <Text style={[styles.label, { color: aurora.muted }]}>Fuentes</Text>
      {Array.from({ length: rows }, (_, index) => (
        <View
          key={index}
          style={[styles.card, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}
        >
          <Skeleton width={20} height={20} borderRadius={10} />
          <View style={styles.body}>
            <Skeleton width="85%" height={10} borderRadius={5} />
            <Skeleton width="55%" height={8} borderRadius={4} />
          </View>
        </View>
      ))}
      {note ? (
        <Text style={[styles.note, { color: aurora.muted }]}>
          {note}
          {typing ? ' ▍' : null}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 3,
    paddingRight: 7,
    paddingVertical: 2,
    // Sits on the line of text it is part of, like the real tag.
    marginBottom: -4,
  },
  wrap: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  flush: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
  label: { ...auroraFont('bold'), fontSize: 12, letterSpacing: 0.2 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 9,
  },
  body: { flex: 1, gap: 6, paddingTop: 2 },
  note: { ...auroraFont('medium'), fontSize: 12.5, lineHeight: 17, marginTop: 2 },
});
