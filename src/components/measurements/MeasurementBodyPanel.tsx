import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuroraButton, AuroraCard, AuroraPill, IconBadge, Sparkline } from '../aurora';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';
import {
  getMeasurementProgressMetricConfig,
  SUMMARY_METRICS,
  type MeasurementProgressMetricKey,
} from '../../constants/measurements';
import type { MeasurementPreference } from '../../store/measurementPreferenceStore';
import type { MeasurementHistoryItem } from '../../types';
import { buildMeasurementOverviewSeries } from '../../utils/measurementOverview';
import {
  formatMeasurementDate,
  getMeasurementChangeTone,
  getMeasurementDisplayDate,
  parseMeasurementNumber,
  type MeasurementChangePreference,
} from '../../utils/measurements';

export type BodySummaryMetric = {
  key: (typeof SUMMARY_METRICS)[number]['key'];
  label: string;
  unit?: string;
  value: number | null;
  change: number | null;
  previousDate: string | null;
  changePreference: MeasurementChangePreference;
};

export type BodyCalculation = {
  code: string;
  label: string;
  value: number;
  unit: string | null;
};

export type BodyPerimeter = {
  key: string;
  label: string;
  unit?: string;
  value: number | null;
};

type DisplayValue = { value: string; unit: string | null };

type MeasurementBodyPanelProps = {
  latestMeasurement: MeasurementHistoryItem;
  age: { label: string; isStale: boolean } | null;
  metrics: BodySummaryMetric[];
  missingLabel: string;
  calculations: BodyCalculation[];
  warningsCount: number;
  perimeters: BodyPerimeter[];
  measurements: MeasurementHistoryItem[];
  total: number;
  preference: MeasurementPreference;
  canLoadMore: boolean;
  isLoadingMore: boolean;
  formatValue: (value: unknown, unit?: string | null, decimals?: number) => DisplayValue;
  onLoadMore: () => void;
  onOpenMetric: (key: MeasurementProgressMetricKey) => void;
  onOpenDetail: (measurementId: string) => void;
  onCreate: () => void;
};

const HISTORY_LABELS: Record<BodySummaryMetric['key'], string> = {
  weight_kg: 'Peso',
  body_fat_pct: 'Grasa',
  muscle_mass_kg: 'Músculo',
  visceral_fat: 'Visceral',
};

const withUnit = (display: DisplayValue) =>
  display.unit ? `${display.value} ${display.unit}` : display.value;

/** Contenido de la pestaña Corporal: última medición, composición, indicadores, perímetros e historial. */
export function MeasurementBodyPanel({
  latestMeasurement,
  age,
  metrics,
  missingLabel,
  calculations,
  warningsCount,
  perimeters,
  measurements,
  total,
  preference,
  canLoadMore,
  isLoadingMore,
  formatValue,
  onLoadMore,
  onOpenMetric,
  onOpenDetail,
  onCreate,
}: MeasurementBodyPanelProps) {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  const weight = metrics.find((metric) => metric.key === 'weight_kg') ?? null;
  const composition = metrics.filter((metric) => metric.key !== 'weight_kg');

  // Una línea por perímetro con lo que ya está cargado: basta para ver la tendencia.
  const perimeterSeries = useMemo(
    () =>
      Object.fromEntries(
        perimeters.map((field) => [
          field.key,
          buildMeasurementOverviewSeries(
            measurements,
            field.key as MeasurementProgressMetricKey,
            preference,
          ).map((point) => point.value),
        ]),
      ) as Record<string, number[]>,
    [measurements, perimeters, preference],
  );

  const renderChange = (metric: BodySummaryMetric, size: 'sm' | 'md' = 'sm') => {
    if (metric.change === null) {
      return <AuroraPill label="Sin comparativo" tone="slate" size={size} />;
    }
    const display = formatValue(Math.abs(metric.change), metric.unit, 2);
    const sign = metric.change > 0 ? '+' : metric.change < 0 ? '−' : '';
    const isPercent = display.unit === '%';
    return (
      <AuroraPill
        label={`${sign}${display.value}${isPercent ? ' pts' : display.unit ? ` ${display.unit}` : ''}`}
        tone={getMeasurementChangeTone(metric.change, metric.changePreference)}
        size={size}
      />
    );
  };

  const metricPressProps = (key: string, label: string) => {
    const config = getMeasurementProgressMetricConfig(key);
    return config
      ? {
          accessibilityRole: 'button' as const,
          accessibilityLabel: `Ver progreso de ${label.toLowerCase()}`,
          onPress: () => onOpenMetric(config.key),
        }
      : { disabled: true };
  };

  return (
    <View style={styles.stack}>
      <View style={styles.metaRow}>
        <Text style={[styles.metaLabel, { color: aurora.muted }]}>Última medición</Text>
        {age ? (
          <AuroraPill
            label={age.label}
            tone={age.isStale ? 'amber' : 'slate'}
            icon="time-outline"
          />
        ) : null}
        <Text style={[styles.metaDate, { color: aurora.faint }]}>
          {formatMeasurementDate(getMeasurementDisplayDate(latestMeasurement), 'short')}
        </Text>
      </View>

      {weight ? (
        <Pressable {...metricPressProps(weight.key, weight.label)}>
          <AuroraCard elevated radius={28} padding={20} style={styles.weightCard}>
            <View style={styles.rowBetween}>
              <View style={styles.row}>
                <IconBadge icon="scale-outline" tone="violet" size={40} />
                <Text style={[auroraType.label, { color: aurora.faint }]}>Peso</Text>
              </View>
              <AuroraPill label="Ver gráfica" tone="violet" icon="analytics-outline" />
            </View>
            <View style={styles.weightValueRow}>
              <Text style={[styles.weightValue, { color: aurora.text }]}>
                {formatValue(weight.value, weight.unit, 1).value}
                <Text style={[styles.weightUnit, { color: aurora.faint }]}>
                  {' '}
                  {formatValue(weight.value, weight.unit, 1).unit}
                </Text>
              </Text>
              <View style={styles.valueBadge}>{renderChange(weight, 'sm')}</View>
            </View>
            <Text style={[styles.caption, { color: aurora.faint }]}>
              {weight.previousDate
                ? `vs. ${formatMeasurementDate(weight.previousDate, 'short')} · toca para ver el progreso completo`
                : 'Toca para ver el progreso completo'}
            </Text>
          </AuroraCard>
        </Pressable>
      ) : null}

      {composition.length ? (
        <View style={styles.section}>
          <Text style={[auroraType.title, styles.sectionTitle, { color: aurora.text }]}>
            Composición
          </Text>
          <AuroraCard padding={6} radius={24}>
            {composition.map((metric) => {
              const display = formatValue(metric.value, metric.unit, 1);
              return (
                <Pressable
                  key={metric.key}
                  {...metricPressProps(metric.key, metric.label)}
                  style={({ pressed }) => [
                    styles.listRow,
                    pressed ? { backgroundColor: aurora.surface2 } : null,
                  ]}
                >
                  <View style={styles.flexCopy}>
                    <Text style={[styles.rowTitle, { color: aurora.text }]}>{metric.label}</Text>
                    <Text style={[styles.caption, { color: aurora.faint }]}>
                      {metric.previousDate
                        ? `vs. ${formatMeasurementDate(metric.previousDate, 'short')}`
                        : 'Sin medición previa'}
                    </Text>
                  </View>
                  <Text style={[styles.rowValue, { color: aurora.text }]}>
                    {display.value}
                    {display.unit ? (
                      <Text style={[styles.rowUnit, { color: aurora.faint }]}> {display.unit}</Text>
                    ) : null}
                  </Text>
                  {renderChange(metric)}
                  <Ionicons name="chevron-forward" size={16} color={aurora.faint} />
                </Pressable>
              );
            })}
          </AuroraCard>
        </View>
      ) : null}

      {missingLabel ? (
        <Text style={[styles.caption, styles.missing, { color: aurora.faint }]}>
          Tu última medición no incluye {missingLabel}.
        </Text>
      ) : null}

      {calculations.length ? (
        <AuroraCard radius={24}>
          <View style={styles.sectionHeader}>
            <View style={styles.flexCopy}>
              <Text style={[auroraType.headline, { color: aurora.text }]}>
                Indicadores calculados
              </Text>
              <Text style={[styles.caption, { color: aurora.faint }]}>
                Derivados de tu registro más reciente.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ver detalle de la medición"
              onPress={() => onOpenDetail(latestMeasurement.id)}
              hitSlop={8}
              style={styles.link}
            >
              <Text style={[styles.linkText, { color: violet.ink }]}>Ver detalle</Text>
            </Pressable>
          </View>
          <View style={styles.grid}>
            {calculations.map((calculation) => {
              const display = formatValue(
                calculation.value,
                calculation.unit,
                calculation.unit ? 2 : 3,
              );
              const hasProgress = Boolean(getMeasurementProgressMetricConfig(calculation.code));
              return (
                <Pressable
                  key={calculation.code}
                  {...metricPressProps(calculation.code, calculation.label)}
                  style={[
                    styles.tile,
                    { backgroundColor: aurora.surface2, borderColor: aurora.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text
                      numberOfLines={2}
                      style={[styles.tileLabel, styles.flexCopy, { color: aurora.faint }]}
                    >
                      {calculation.label}
                    </Text>
                    {hasProgress ? (
                      <Ionicons name="analytics-outline" size={13} color={violet.ink} />
                    ) : null}
                  </View>
                  <Text style={[styles.tileValue, { color: aurora.text }]}>
                    {display.value}
                    {display.unit ? (
                      <Text style={[styles.rowUnit, { color: aurora.faint }]}> {display.unit}</Text>
                    ) : null}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {warningsCount > 0 ? (
            <View style={[styles.notice, { backgroundColor: aurora.tones.amber.soft }]}>
              <Ionicons name="warning-outline" size={15} color={aurora.tones.amber.ink} />
              <Text style={[styles.noticeText, { color: aurora.tones.amber.ink }]}>
                {warningsCount === 1
                  ? '1 advertencia en este cálculo. Revisa el detalle.'
                  : `${warningsCount} advertencias en este cálculo. Revisa el detalle.`}
              </Text>
            </View>
          ) : null}
        </AuroraCard>
      ) : null}

      {perimeters.length ? (
        <AuroraCard radius={24}>
          <Text style={[auroraType.headline, { color: aurora.text }]}>Perímetros</Text>
          <Text style={[styles.caption, { color: aurora.faint }]}>
            Solo las medidas de tu último registro.
          </Text>
          <View style={[styles.grid, styles.gridSpaced]}>
            {perimeters.map((field) => {
              const display = formatValue(field.value, field.unit, 1);
              const values = perimeterSeries[field.key] ?? [];
              return (
                <Pressable
                  key={field.key}
                  {...metricPressProps(field.key, field.label)}
                  style={[
                    styles.tile,
                    { backgroundColor: aurora.surface2, borderColor: aurora.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Ionicons name="resize-outline" size={16} color={aurora.faint} />
                    {values.length > 1 ? (
                      <Sparkline
                        values={values.slice(-8)}
                        width={48}
                        height={18}
                        area={false}
                        color={violet.tone}
                      />
                    ) : null}
                  </View>
                  <Text style={[styles.tileLabel, { color: aurora.faint }]}>{field.label}</Text>
                  <Text style={[styles.tileValue, { color: aurora.text }]}>
                    {display.value}
                    {display.unit ? (
                      <Text style={[styles.rowUnit, { color: aurora.faint }]}> {display.unit}</Text>
                    ) : null}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </AuroraCard>
      ) : null}

      <AuroraCard radius={24}>
        <View style={styles.sectionHeader}>
          <View style={styles.flexCopy}>
            <Text style={[auroraType.headline, { color: aurora.text }]}>Historial</Text>
            <Text style={[styles.caption, { color: aurora.faint }]}>
              {total === 1 ? '1 registro' : `${total} registros`}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onCreate}
            hitSlop={8}
            style={styles.link}
          >
            <Text style={[styles.linkText, { color: violet.ink }]}>Registrar nueva</Text>
          </Pressable>
        </View>
        <View style={styles.historyList}>
          {measurements.map((measurement) => {
            const values = SUMMARY_METRICS.flatMap((metric) => {
              const value = parseMeasurementNumber(measurement[metric.key]);
              return value === null
                ? []
                : [{ key: metric.key, label: HISTORY_LABELS[metric.key], text: withUnit(formatValue(value, metric.unit, 1)) }];
            });
            return (
              <Pressable
                key={measurement.id}
                accessibilityRole="button"
                accessibilityLabel={`Ver medición del ${formatMeasurementDate(getMeasurementDisplayDate(measurement), 'long')}`}
                onPress={() => onOpenDetail(measurement.id)}
                style={[
                  styles.historyRow,
                  { backgroundColor: aurora.surface2, borderColor: aurora.border },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.historyDate, { color: aurora.text }]}>
                    {formatMeasurementDate(getMeasurementDisplayDate(measurement), 'short')}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={aurora.faint} />
                </View>
                {values.length ? (
                  <View style={styles.historyValues}>
                    {values.map((item) => (
                      <View key={item.key}>
                        <Text style={[styles.historyLabel, { color: aurora.faint }]}>
                          {item.label}
                        </Text>
                        <Text style={[styles.historyValue, { color: aurora.text }]}>
                          {item.text}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {measurement.notes ? (
                  <Text numberOfLines={2} style={[styles.historyNote, { color: aurora.muted }]}>
                    {measurement.notes}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  section: { gap: 12 },
  sectionTitle: { marginHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flexCopy: { flex: 1, minWidth: 0 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginHorizontal: 4 },
  metaLabel: { ...auroraFont('bold'), fontSize: 12.5 },
  metaDate: { ...auroraFont('medium'), fontSize: 12.5 },
  weightCard: { gap: 0 },
  weightValueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 14 },
  weightValue: {
    ...auroraFont('extrabold'),
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  weightUnit: { ...auroraFont('bold'), fontSize: 18, letterSpacing: 0 },
  valueBadge: { marginBottom: 9 },
  caption: { ...auroraType.caption, marginTop: 4 },
  missing: { marginHorizontal: 4, marginTop: -6 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  rowTitle: { ...auroraFont('bold'), fontSize: 14 },
  rowValue: { ...auroraFont('extrabold'), fontSize: 18, fontVariant: ['tabular-nums'] },
  rowUnit: { ...auroraFont('bold'), fontSize: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  link: { minHeight: 32, justifyContent: 'center' },
  linkText: { ...auroraFont('bold'), fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  gridSpaced: { marginTop: 14 },
  tile: {
    flexBasis: '46%',
    flexGrow: 1,
    minHeight: 76,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  tileLabel: { ...auroraFont('bold'), fontSize: 11.5 },
  tileValue: { ...auroraFont('extrabold'), fontSize: 20, fontVariant: ['tabular-nums'] },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 12,
  },
  noticeText: { ...auroraFont('semibold'), flex: 1, fontSize: 12, lineHeight: 17 },
  historyList: { gap: 8, marginTop: 12 },
  historyRow: { padding: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1 },
  historyDate: { ...auroraFont('extrabold'), fontSize: 13.5 },
  historyValues: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 8 },
  historyLabel: { ...auroraFont('semibold'), fontSize: 11 },
  historyValue: { ...auroraFont('extrabold'), fontSize: 14, marginTop: 1, fontVariant: ['tabular-nums'] },
  historyNote: { ...auroraType.caption, fontSize: 12.5, lineHeight: 18, marginTop: 8 },
  loadMore: { marginTop: 14 },
});
