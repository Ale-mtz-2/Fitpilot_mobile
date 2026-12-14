import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Skeleton } from '../common';
import { AuroraButton, IconBadge, PingDot } from '../aurora';
import {
  auroraFont,
  auroraType,
  useAurora,
  type AuroraTokens,
  type AuroraTone,
} from '../../theme/aurora';
import type {
  ConnectedHealthFeedbackModel,
  ConnectedHealthInsight,
  ConnectedHealthInsightTone,
  ConnectedHealthMetricCard,
} from '../../types/connectedHealthFeedback';

type HealthAction = {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
};

const TONE_BY_INSIGHT: Record<ConnectedHealthInsightTone, AuroraTone> = {
  positive: 'emerald',
  warning: 'amber',
  neutral: 'violet',
};

const toneColors = (aurora: AuroraTokens, tone: ConnectedHealthInsightTone) =>
  aurora.tones[TONE_BY_INSIGHT[tone]];

const getInsightIcon = (tone: ConnectedHealthInsightTone) => {
  if (tone === 'positive') {
    return 'checkmark-circle-outline' as const;
  }

  if (tone === 'warning') {
    return 'alert-circle-outline' as const;
  }

  return 'information-circle-outline' as const;
};

/** «Health Connect · hace 1 min»: verde con pulso si los datos están al día, ámbar si no. */
export const ConnectedHealthFreshnessBadge = ({
  feedback,
  isSyncing,
}: {
  feedback: ConnectedHealthFeedbackModel;
  isSyncing?: boolean;
}) => {
  const aurora = useAurora();
  const colors = toneColors(aurora, feedback.isStale ? 'warning' : 'positive');

  return (
    <View style={[styles.badge, { backgroundColor: colors.soft }]}>
      {isSyncing ? (
        <ActivityIndicator color={colors.tone} size="small" />
      ) : feedback.isStale ? (
        <Ionicons name="time-outline" size={13} color={colors.ink} />
      ) : (
        <PingDot color={colors.tone} size={6} />
      )}
      <Text numberOfLines={1} style={[styles.badgeText, { color: colors.ink }]}>
        {isSyncing ? 'Sincronizando' : `${feedback.sourceLabel} · ${feedback.freshnessLabel}`}
      </Text>
    </View>
  );
};

export const ConnectedHealthMetricTile = ({
  metric,
  compact = false,
}: {
  metric: ConnectedHealthMetricCard;
  compact?: boolean;
}) => {
  const aurora = useAurora();
  const colors = toneColors(aurora, metric.tone);

  return (
    <View
      style={[
        styles.metricTile,
        compact ? styles.metricTileCompact : null,
        { backgroundColor: aurora.surface2, borderColor: aurora.border },
      ]}
    >
      <View style={styles.metricHeader}>
        <Ionicons name={metric.icon} size={14} color={colors.tone} />
        <Text style={[styles.metricLabel, { color: aurora.faint }]} numberOfLines={1}>
          {metric.label}
        </Text>
      </View>
      <Text
        style={[styles.metricValue, compact ? styles.metricValueCompact : null, { color: aurora.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {metric.value}
      </Text>
      <Text style={[styles.metricHelper, { color: aurora.faint }]} numberOfLines={compact ? 1 : 2}>
        {metric.trendLabel ?? metric.helper}
      </Text>
    </View>
  );
};

export const ConnectedHealthInsightList = ({
  insights,
}: {
  insights: ConnectedHealthInsight[];
}) => {
  const aurora = useAurora();

  if (!insights.length) {
    return null;
  }

  return (
    <View style={styles.insightsList}>
      {insights.map((insight) => (
        <View key={insight.id} style={[styles.insightRow, { backgroundColor: aurora.surface2 }]}>
          <IconBadge
            icon={getInsightIcon(insight.tone)}
            tone={TONE_BY_INSIGHT[insight.tone]}
            size={34}
          />
          <View style={styles.insightCopy}>
            <Text style={[styles.insightTitle, { color: aurora.text }]}>{insight.title}</Text>
            <Text style={[styles.insightMessage, { color: aurora.muted }]}>{insight.message}</Text>
            <Text style={[styles.insightSource, { color: aurora.faint }]}>
              Fuente: {insight.source}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
};

export const ConnectedHealthEmptyState = ({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: HealthAction;
}) => {
  const aurora = useAurora();

  return (
    <View
      style={[
        styles.emptyState,
        { backgroundColor: aurora.surface2, borderColor: aurora.borderStrong },
      ]}
    >
      <IconBadge icon={action?.icon ?? 'pulse-outline'} tone="rose" size={52} />
      <Text style={[styles.emptyTitle, { color: aurora.text }]}>{title}</Text>
      <Text style={[styles.emptyMessage, { color: aurora.muted }]}>{message}</Text>
      {action ? (
        <AuroraButton
          label={action.label}
          icon={action.icon}
          tone="rose"
          height={48}
          loading={action.loading}
          disabled={action.disabled}
          onPress={action.onPress}
          style={styles.emptyAction}
        />
      ) : null}
    </View>
  );
};

export const ConnectedHealthInlineAction = ({ action }: { action: HealthAction }) => (
  <AuroraButton
    label={action.label}
    icon={action.icon}
    variant="soft"
    tone="violet"
    height={44}
    loading={action.loading}
    disabled={action.disabled}
    onPress={action.onPress}
  />
);

export const ConnectedHealthErrorText = ({ message }: { message?: string | null }) => {
  const aurora = useAurora();

  if (!message) {
    return null;
  }

  return <Text style={[styles.errorText, { color: aurora.tones.amber.ink }]}>{message}</Text>;
};

export const ConnectedHealthCardSkeleton = ({ compact = false }: { compact?: boolean }) => (
  <View style={styles.skeletonWrap}>
    <Skeleton width="52%" height={18} />
    <Skeleton width="82%" height={14} style={styles.skeletonLine} />
    <View style={styles.skeletonGrid}>
      {Array.from({ length: compact ? 4 : 6 }, (_, index) => (
        <Skeleton
          key={`health-feedback-skeleton-${index}`}
          width={compact ? '48%' : '31%'}
          height={compact ? 76 : 92}
          borderRadius={16}
        />
      ))}
    </View>
  </View>
);

const styles = StyleSheet.create({
  badge: {
    height: 26,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    maxWidth: '100%',
  },
  badgeText: { ...auroraFont('bold'), fontSize: 11.5, flexShrink: 1 },
  metricTile: {
    width: '48%',
    minWidth: 0,
    minHeight: 96,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  metricTileCompact: { minHeight: 84 },
  metricHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metricLabel: { ...auroraFont('bold'), flex: 1, fontSize: 12 },
  metricValue: {
    ...auroraFont('extrabold'),
    fontSize: 21,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  metricValueCompact: { fontSize: 19 },
  metricHelper: { ...auroraFont('medium'), fontSize: 11.5, lineHeight: 16 },
  insightsList: { gap: 10 },
  insightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, borderRadius: 16 },
  insightCopy: { flex: 1, gap: 3 },
  insightTitle: { ...auroraFont('extrabold'), fontSize: 14 },
  insightMessage: { ...auroraType.caption, fontSize: 12.5, lineHeight: 18 },
  insightSource: { ...auroraFont('medium'), fontSize: 11, lineHeight: 15 },
  emptyState: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 20,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  emptyTitle: { ...auroraFont('extrabold'), fontSize: 16, marginTop: 8, textAlign: 'center' },
  emptyMessage: { ...auroraType.caption, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  emptyAction: { alignSelf: 'stretch', marginTop: 10 },
  errorText: { ...auroraFont('medium'), fontSize: 12, lineHeight: 17 },
  skeletonWrap: { gap: 8 },
  skeletonLine: { marginTop: 4 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
