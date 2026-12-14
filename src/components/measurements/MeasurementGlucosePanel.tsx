import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuroraButton, AuroraCard, AuroraPill, IconBadge } from '../aurora';
import { auroraFont, auroraType, useAurora, type AuroraTone } from '../../theme/aurora';
import { GLUCOSE_CONTEXT_LABELS } from '../../constants/healthMetrics';
import type { GlucoseRecord } from '../../types';
import {
  formatGlucoseRecordedAt,
  getGlucoseRangeStatus,
  getGlucoseReferenceRange,
  hasAdditionalHealthMetrics,
} from '../../utils/healthMetrics';
import { formatMeasurementNumber } from '../../utils/measurements';

type MeasurementGlucosePanelProps = {
  latest: GlucoseRecord | null;
  records: GlucoseRecord[];
  total: number;
  isLoading: boolean;
  hasLoadedHistory: boolean;
  canLoadMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onCreate: () => void;
  onOpen: (recordId: string) => void;
};

const STATUS_TONE: Record<'low' | 'in_range' | 'high', AuroraTone> = {
  low: 'amber',
  in_range: 'emerald',
  high: 'amber',
};

// La barra va de 50 a 130 mg/dL en ayuno (y hasta 180 después de comer) para que el rango
// de referencia quede en medio con margen a ambos lados.
const getScale = (max: number) => ({ min: 50, max: max >= 130 ? 180 : 130 });

const contextLabel = (record: GlucoseRecord) =>
  record.glucose_context ? GLUCOSE_CONTEXT_LABELS[record.glucose_context] : 'Sin contexto';

/** Contenido de la pestaña Glucosa: la última lectura con su rango y el historial. */
export function MeasurementGlucosePanel({
  latest,
  records,
  total,
  isLoading,
  hasLoadedHistory,
  canLoadMore,
  isLoadingMore,
  onLoadMore,
  onCreate,
  onOpen,
}: MeasurementGlucosePanelProps) {
  const aurora = useAurora();
  const violet = aurora.tones.violet;

  if (!latest && isLoading) {
    return (
      <AuroraCard radius={28} style={styles.loading}>
        <ActivityIndicator color={aurora.tones.amber.tone} />
        <Text style={[auroraType.caption, { color: aurora.faint }]}>Cargando tus glucosas…</Text>
      </AuroraCard>
    );
  }

  if (!latest) {
    return (
      <AuroraCard elevated radius={28} padding={24} style={styles.empty}>
        <IconBadge icon="water-outline" tone="amber" size={64} />
        <Text style={[styles.emptyTitle, { color: aurora.text }]}>
          Todavía no tienes glucosas registradas
        </Text>
        <Text style={[styles.emptyText, { color: aurora.muted }]}>
          Guarda tu primera lectura para compartir el seguimiento con tu nutriólogo.
        </Text>
        <AuroraButton
          label="Registrar mi primera glucosa"
          icon="add"
          tone="violet"
          height={50}
          onPress={onCreate}
          style={styles.emptyButton}
        />
      </AuroraCard>
    );
  }

  const status = getGlucoseRangeStatus(latest.glucose_mg_dl, latest.glucose_context);
  const range = getGlucoseReferenceRange(latest.glucose_context);
  const scale = range ? getScale(range.max) : null;
  const toPercent = (value: number) =>
    scale ? Math.min(100, Math.max(0, ((value - scale.min) / (scale.max - scale.min)) * 100)) : 0;

  return (
    <View style={styles.stack}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver el detalle del último registro: ${formatMeasurementNumber(latest.glucose_mg_dl, 0)} mg/dL, ${contextLabel(latest).toLowerCase()}`}
        onPress={() => onOpen(latest.id)}
      >
        <AuroraCard elevated radius={28} padding={20}>
          <View style={styles.rowBetween}>
            <View style={styles.row}>
              <IconBadge icon="water-outline" tone="amber" size={40} />
              <Text style={[auroraType.label, { color: aurora.faint }]}>Último registro</Text>
            </View>
            {hasAdditionalHealthMetrics(latest) ? (
              <AuroraPill label="Registro mixto" tone="slate" />
            ) : null}
          </View>
          <View style={styles.valueRow}>
            <Text style={[styles.value, { color: aurora.text }]}>
              {formatMeasurementNumber(latest.glucose_mg_dl, 0)}
              <Text style={[styles.valueUnit, { color: aurora.faint }]}> mg/dL</Text>
            </Text>
            {status ? (
              <View style={styles.valueBadge}>
                <AuroraPill label={status.label} tone={STATUS_TONE[status.key]} />
              </View>
            ) : null}
          </View>
          <Text style={[styles.caption, { color: aurora.faint }]}>
            {contextLabel(latest)} · {formatGlucoseRecordedAt(latest.recorded_at, 'short')}
          </Text>
          {range && scale && latest.glucose_mg_dl != null ? (
            <View accessible={false} importantForAccessibility="no-hide-descendants">
              <View style={styles.bar}>
                <View style={[styles.track, { backgroundColor: aurora.surface3 }]} />
                <View
                  style={[
                    styles.track,
                    {
                      left: `${toPercent(range.min)}%`,
                      width: `${toPercent(range.max) - toPercent(range.min)}%`,
                      backgroundColor: aurora.tones.emerald.tone,
                      borderRadius: 0,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.marker,
                    {
                      left: `${toPercent(latest.glucose_mg_dl)}%`,
                      backgroundColor: aurora.text,
                      borderColor: aurora.surface,
                    },
                  ]}
                />
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.scale, { color: aurora.faint }]}>{scale.min}</Text>
                <Text style={[styles.scale, { color: aurora.faint }]}>{range.label}</Text>
                <Text style={[styles.scale, { color: aurora.faint }]}>{scale.max}</Text>
              </View>
            </View>
          ) : null}
          {latest.notes ? (
            <Text
              numberOfLines={2}
              style={[styles.note, { color: aurora.muted, backgroundColor: aurora.surface2 }]}
            >
              {latest.notes}
            </Text>
          ) : null}
        </AuroraCard>
      </Pressable>

      {hasLoadedHistory ? (
        <AuroraCard radius={24}>
          <View style={styles.header}>
            <View style={styles.flexCopy}>
              <Text style={[auroraType.headline, { color: aurora.text }]}>Historial de glucosa</Text>
              <Text style={[styles.caption, { color: aurora.faint }]}>
                {total === 1 ? '1 registro' : `${total} registros`}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={onCreate} hitSlop={8} style={styles.link}>
              <Text style={[styles.linkText, { color: violet.ink }]}>Registrar nueva</Text>
            </Pressable>
          </View>
          {records.length ? (
            <View style={styles.list}>
              {records.map((record) => {
                const recordStatus = getGlucoseRangeStatus(
                  record.glucose_mg_dl,
                  record.glucose_context,
                );
                return (
                  <Pressable
                    key={record.id}
                    accessibilityRole="button"
                    onPress={() => onOpen(record.id)}
                    style={[
                      styles.item,
                      { backgroundColor: aurora.surface2, borderColor: aurora.border },
                    ]}
                  >
                    <View style={styles.row}>
                      <View style={styles.flexCopy}>
                        <Text style={[styles.itemValue, { color: aurora.text }]}>
                          {formatMeasurementNumber(record.glucose_mg_dl, 0)}
                          <Text style={[styles.itemUnit, { color: aurora.faint }]}> mg/dL</Text>
                        </Text>
                        <Text style={[styles.caption, { color: aurora.faint }]}>
                          {contextLabel(record)} · {formatGlucoseRecordedAt(record.recorded_at, 'short')}
                        </Text>
                      </View>
                      {recordStatus ? (
                        <AuroraPill label={recordStatus.label} tone={STATUS_TONE[recordStatus.key]} />
                      ) : null}
                      <Ionicons name="chevron-forward" size={16} color={aurora.faint} />
                    </View>
                    {record.notes ? (
                      <Text numberOfLines={2} style={[styles.itemNote, { color: aurora.muted }]}>
                        {record.notes}
                      </Text>
                    ) : null}
                    {hasAdditionalHealthMetrics(record) ? (
                      <View style={styles.itemBadge}>
                        <AuroraPill label="Incluye otras métricas clínicas" tone="slate" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={[styles.caption, styles.listEmpty, { color: aurora.faint }]}>
              Cuando registres lecturas, aquí aparecerá el historial completo.
            </Text>
          )}
          {canLoadMore ? (
            <AuroraButton
              label="Cargar más"
              variant="outline"
              tone="violet"
              height={46}
              loading={isLoadingMore}
              onPress={onLoadMore}
              style={styles.loadMore}
            />
          ) : null}
        </AuroraCard>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flexCopy: { flex: 1, minWidth: 0 },
  loading: { minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: 10 },
  empty: { alignItems: 'center', gap: 8 },
  emptyTitle: {
    ...auroraFont('extrabold'),
    fontSize: 20,
    lineHeight: 25,
    textAlign: 'center',
    marginTop: 10,
  },
  emptyText: { ...auroraType.caption, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  emptyButton: { alignSelf: 'stretch', marginTop: 12 },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 14 },
  value: {
    ...auroraFont('extrabold'),
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  valueUnit: { ...auroraFont('bold'), fontSize: 16, letterSpacing: 0 },
  valueBadge: { marginBottom: 9 },
  caption: { ...auroraType.caption, marginTop: 4 },
  bar: { height: 34, marginTop: 10, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, height: 6, borderRadius: 3 },
  marker: {
    position: 'absolute',
    width: 16,
    height: 16,
    marginLeft: -8,
    borderRadius: 8,
    borderWidth: 3,
  },
  scale: { ...auroraFont('semibold'), fontSize: 11 },
  note: {
    ...auroraType.caption,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  link: { minHeight: 32, justifyContent: 'center' },
  linkText: { ...auroraFont('bold'), fontSize: 13 },
  list: { gap: 8, marginTop: 12 },
  listEmpty: { marginTop: 12 },
  item: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1 },
  itemValue: { ...auroraFont('extrabold'), fontSize: 16, fontVariant: ['tabular-nums'] },
  itemUnit: { ...auroraFont('bold'), fontSize: 12 },
  itemNote: { ...auroraType.caption, fontSize: 12.5, lineHeight: 18, marginTop: 8 },
  itemBadge: { marginTop: 8 },
  loadMore: { marginTop: 14 },
});
