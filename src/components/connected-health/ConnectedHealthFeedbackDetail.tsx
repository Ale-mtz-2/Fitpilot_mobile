import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  AuroraButton,
  AuroraCard,
  AuroraSegmented,
  IconBadge,
  ReadinessRing,
} from '../aurora';
import { useConnectedHealthFeedback } from '../../hooks/useConnectedHealthFeedback';
import { getConnectedHealthStateCopy } from '../../utils/connectedHealthFeedback';
import { auroraFont, auroraType, useAurora, type AuroraTone } from '../../theme/aurora';
import type { ConnectedHealthFeedbackRange } from '../../types/connectedHealthFeedback';
import {
  ConnectedHealthCardSkeleton,
  ConnectedHealthEmptyState,
  ConnectedHealthErrorText,
  ConnectedHealthFreshnessBadge,
  ConnectedHealthInsightList,
  ConnectedHealthMetricTile,
} from './ConnectedHealthFeedbackParts';
import { ConnectedHealthHistoryCard } from './ConnectedHealthHistoryCard';

type RangeKey = '7' | '14' | '30';

const RANGE_OPTIONS = [
  { key: '7', label: '7 días' },
  { key: '14', label: '14 días' },
  { key: '30', label: '30 días' },
] satisfies { key: RangeKey; label: string }[];

const toRange = (value: RangeKey): ConnectedHealthFeedbackRange =>
  Number(value) as ConnectedHealthFeedbackRange;

const READINESS_TONE: Record<string, AuroraTone> = {
  good: 'emerald',
  low: 'amber',
  watch: 'amber',
};

/** Pestaña Salud de Medidas: recuperación, métricas, historial y señales de salud conectada. */
export const ConnectedHealthFeedbackDetail: React.FC = () => {
  const aurora = useAurora();
  const [rangeKey, setRangeKey] = useState<RangeKey>('14');
  const range = toRange(rangeKey);
  const {
    feedback,
    history,
    isLoading,
    isRefreshing,
    isSyncing,
    needsPermissionUpgradeCta,
    missingPermissionsLabel,
    connectionState,
    syncError,
    error,
    sync,
    requestPermissions,
    openSettings,
    refresh,
  } = useConnectedHealthFeedback({
    days: range,
    autoSync: true,
  });
  const stateCopy = getConnectedHealthStateCopy(connectionState, feedback.sourceLabel);
  const readinessTone = READINESS_TONE[feedback.readiness.status] ?? 'violet';
  const showLoading = isLoading && !feedback.hasRealData;

  return (
    <View style={styles.container}>
      <AuroraCard elevated radius={28} padding={20} style={styles.hero}>
        <View style={styles.heroHeader}>
          <IconBadge icon="pulse-outline" tone="rose" variant="solid" size={44} />
          <View style={styles.flexCopy}>
            <Text style={[auroraType.label, { color: aurora.tones.rose.ink }]}>Salud</Text>
            <Text style={[auroraType.title, { color: aurora.text }]}>Recuperación y energía</Text>
          </View>
        </View>

        <View style={styles.badgeRow}>
          <ConnectedHealthFreshnessBadge feedback={feedback} isSyncing={isSyncing} />
          {feedback.latestDateLabel ? (
            <Text style={[styles.caption, { color: aurora.faint }]}>
              Datos hasta {feedback.latestDateLabel}
            </Text>
          ) : null}
        </View>

        <AuroraSegmented
          variant="tone"
          tone="violet"
          accessibilityLabel="Periodo"
          options={RANGE_OPTIONS}
          value={rangeKey}
          onChange={setRangeKey}
        />

        {showLoading ? (
          <ConnectedHealthCardSkeleton />
        ) : feedback.hasRealData ? (
          <View style={[styles.readiness, { backgroundColor: aurora.surface2 }]}>
            <ReadinessRing
              score={feedback.readiness.score == null ? null : Math.round(feedback.readiness.score)}
              tone={readinessTone}
              size={86}
              stroke={8}
            />
            <View style={styles.flexCopy}>
              <Text style={[styles.readinessTitle, { color: aurora.text }]}>
                {feedback.readiness.title}
              </Text>
              <Text style={[styles.readinessMessage, { color: aurora.muted }]}>
                {feedback.readiness.message}
              </Text>
            </View>
          </View>
        ) : (
          <ConnectedHealthEmptyState
            title={stateCopy.title}
            message={stateCopy.message}
            action={{
              label:
                stateCopy.action === 'permissions'
                  ? 'Conceder permisos'
                  : stateCopy.action === 'settings'
                    ? `Abrir ${feedback.sourceLabel}`
                    : 'Sincronizar ahora',
              icon:
                stateCopy.action === 'permissions'
                  ? 'key-outline'
                  : stateCopy.action === 'settings'
                    ? 'open-outline'
                    : 'sync-outline',
              onPress: () => {
                if (stateCopy.action === 'permissions') {
                  void requestPermissions();
                  return;
                }
                if (stateCopy.action === 'settings') {
                  void openSettings();
                  return;
                }

                void sync();
              },
              loading: isSyncing,
            }}
          />
        )}

        {needsPermissionUpgradeCta && feedback.hasRealData ? (
          <View style={[styles.notice, { backgroundColor: aurora.tones.amber.soft }]}>
            <Ionicons name="warning-outline" size={15} color={aurora.tones.amber.ink} />
            <Text style={[styles.noticeText, { color: aurora.tones.amber.ink }]}>
              Permisos incompletos
              {missingPermissionsLabel ? `: faltan ${missingPermissionsLabel}` : ''}. Actívalos
              en Ajustes para completar tu recuperación.
            </Text>
          </View>
        ) : null}

        <ConnectedHealthErrorText
          message={syncError ?? error ?? feedback.lastSyncErrorMessage}
        />

        {/* Los datos ya se releen del dispositivo al entrar y al volver a la pantalla;
            subirlos al backend ocurre solo y en silencio. Lo único que queda aquí es el
            acceso a la configuración. */}
        {feedback.hasRealData ? (
          <AuroraButton
            label="Ajustes de salud conectada"
            icon="options-outline"
            variant="outline"
            tone="neutral"
            height={46}
            onPress={() => router.push('/profile/connected-health' as never)}
          />
        ) : null}
      </AuroraCard>

      {feedback.hasRealData ? (
        <>
          <AuroraCard radius={24}>
            <View style={styles.sectionHeader}>
              <Text style={[auroraType.headline, styles.flexCopy, { color: aurora.text }]}>
                Métricas relevantes
              </Text>
              <AuroraButton
                label="Refrescar"
                icon="refresh"
                variant="ghost"
                tone="violet"
                height={40}
                loading={isRefreshing}
                disabled={isSyncing}
                onPress={() => {
                  void refresh();
                }}
              />
            </View>
            <View style={styles.metricsGrid}>
              {feedback.metrics.map((metric) => (
                <ConnectedHealthMetricTile key={metric.key} metric={metric} compact />
              ))}
            </View>
          </AuroraCard>

          <ConnectedHealthHistoryCard history={history} isRefreshing={isRefreshing} />

          {feedback.insights.length ? (
            <AuroraCard radius={24}>
              <View style={styles.sectionHeader}>
                <Text style={[auroraType.headline, styles.flexCopy, { color: aurora.text }]}>
                  Señales accionables
                </Text>
                <Text style={[styles.caption, { color: aurora.faint }]}>{range} días</Text>
              </View>
              <ConnectedHealthInsightList insights={feedback.insights} />
            </AuroraCard>
          ) : null}
        </>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 16 },
  hero: { gap: 14 },
  heroHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flexCopy: { flex: 1, minWidth: 0 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  caption: { ...auroraType.caption },
  readiness: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 14,
    borderRadius: 20,
  },
  readinessTitle: { ...auroraFont('extrabold'), fontSize: 16 },
  readinessMessage: { ...auroraType.caption, fontSize: 13, lineHeight: 19, marginTop: 4 },
  notice: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  noticeText: { ...auroraFont('semibold'), flex: 1, fontSize: 12.5, lineHeight: 18 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
});
