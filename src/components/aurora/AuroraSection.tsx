import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import { AuroraCard } from './AuroraCard';
import type { AuroraIconName } from './IconBadge';

type AuroraSectionCardProps = Omit<ViewProps, 'children'> & {
  title: string;
  description?: string | null;
  /** Something at the end of the title row, such as a unit pill or a status badge. */
  accessory?: React.ReactNode;
  children?: React.ReactNode;
};

/** A card that groups one part of a sheet under a title and a short line. */
export const AuroraSectionCard = ({ title, description, accessory, children, style, ...rest }: AuroraSectionCardProps) => {
  const aurora = useAurora();

  return (
    <AuroraCard {...rest} padding={16} radius={24} style={style}>
      <View style={styles.head}>
        <View style={styles.headCopy}>
          <Text accessibilityRole="header" style={[styles.title, { color: aurora.text }]}>
            {title}
          </Text>
          {description ? <Text style={[styles.description, { color: aurora.faint }]}>{description}</Text> : null}
        </View>
        {accessory}
      </View>
      {children}
    </AuroraCard>
  );
};

type AuroraChipProps = {
  label: string;
  tone?: AuroraTone;
  icon?: AuroraIconName;
  style?: StyleProp<ViewStyle>;
};

/** A small tinted pill: a unit, a state or a tag. */
export const AuroraChip = ({ label, tone = 'violet', icon, style }: AuroraChipProps) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];

  return (
    <View style={[styles.chip, { backgroundColor: colors.soft, borderColor: colors.line }, style]}>
      {icon ? <Ionicons name={icon} size={13} color={colors.ink} /> : null}
      <Text numberOfLines={1} style={[styles.chipText, { color: colors.ink }]}>
        {label}
      </Text>
    </View>
  );
};

type AuroraCalloutProps = {
  tone: AuroraTone;
  icon: AuroraIconName;
  title?: string;
  text?: string | null;
  /** Something at the end, such as a switch. */
  accessory?: React.ReactNode;
  /** `dashed` marks something still missing. */
  variant?: 'soft' | 'dashed';
  style?: StyleProp<ViewStyle>;
};

/** A tinted note inside a card: an annotation, a warning or an option to switch on. */
export const AuroraCallout = ({ tone, icon, title, text, accessory, variant = 'soft', style }: AuroraCalloutProps) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];
  const dashed = variant === 'dashed';

  return (
    <View
      style={[
        styles.callout,
        dashed
          ? { backgroundColor: aurora.surface2, borderColor: aurora.borderStrong, borderStyle: 'dashed' }
          : { backgroundColor: colors.soft, borderColor: colors.line },
        style,
      ]}
    >
      {dashed ? (
        <View style={[styles.calloutBadge, { backgroundColor: aurora.surface3 }]}>
          <Ionicons name={icon} size={16} color={aurora.faint} />
        </View>
      ) : (
        <Ionicons name={icon} size={18} color={colors.ink} style={styles.calloutIcon} />
      )}
      <View style={styles.calloutCopy}>
        {title ? (
          <Text style={[styles.calloutTitle, { color: dashed ? aurora.text : colors.ink }]}>{title}</Text>
        ) : null}
        {text ? (
          <Text style={[styles.calloutText, title ? styles.calloutTextAfterTitle : null, { color: dashed ? aurora.muted : aurora.text }]}>
            {text}
          </Text>
        ) : null}
      </View>
      {accessory}
    </View>
  );
};

export type AuroraDataRow = { key: string; label: string; value: string; unit?: string | null };

/** Label and value pairs on an inset panel, one per line. */
export const AuroraDataRows = ({ rows, style }: { rows: AuroraDataRow[]; style?: StyleProp<ViewStyle> }) => {
  const aurora = useAurora();

  return (
    <View style={[styles.rows, { backgroundColor: aurora.surface2, borderColor: aurora.border }, style]}>
      {rows.map((row, index) => (
        <View
          key={row.key}
          accessible
          accessibilityLabel={`${row.label}: ${row.value}${row.unit ? ` ${row.unit}` : ''}`}
          style={[
            styles.row,
            index < rows.length - 1 ? { borderBottomWidth: 1, borderBottomColor: aurora.border } : null,
          ]}
        >
          <Text style={[styles.rowLabel, { color: aurora.muted }]}>{row.label}</Text>
          <Text style={[styles.rowValue, { color: aurora.text }]}>
            {row.value}
            {row.unit ? <Text style={[styles.rowUnit, { color: aurora.faint }]}> {row.unit}</Text> : null}
          </Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  headCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...auroraFont('extrabold'),
    fontSize: 16,
    lineHeight: 21,
  },
  description: {
    ...auroraFont('medium'),
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 18,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    ...auroraFont('extrabold'),
    fontSize: 11.5,
  },
  callout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  calloutIcon: {
    alignSelf: 'flex-start',
    marginTop: 1,
  },
  calloutBadge: {
    alignSelf: 'flex-start',
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutCopy: {
    flex: 1,
    minWidth: 0,
  },
  calloutTitle: {
    ...auroraFont('extrabold'),
    fontSize: 13.5,
    lineHeight: 18,
  },
  calloutText: {
    ...auroraFont('medium'),
    fontSize: 13,
    lineHeight: 19,
  },
  calloutTextAfterTitle: {
    marginTop: 2,
  },
  rows: {
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
  },
  row: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
  },
  rowLabel: {
    ...auroraFont('medium'),
    flex: 1,
    fontSize: 13.5,
  },
  rowValue: {
    ...auroraFont('extrabold'),
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  rowUnit: {
    ...auroraFont('bold'),
    fontSize: 11.5,
  },
});
