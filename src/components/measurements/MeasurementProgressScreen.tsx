import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import {
  AuroraBackdrop,
  AuroraCard,
  AuroraChip,
  AuroraDetailHeader,
  AuroraSectionCard,
  IconBadge,
} from '../aurora';
import { toSvgId } from '../aurora/AuroraBackdrop';
import { LoadingSpinner } from '../common';
import {
  getMeasurementProgressMetricConfig,
} from '../../constants/measurements';
import { listMyMeasurements } from '../../services/measurements';
import { useMeasurementPreferenceStore } from '../../store/measurementPreferenceStore';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';
import type { ApiError, MeasurementHistoryItem } from '../../types';
import {
  formatMeasurementDate,
  formatMeasurementNumber,
  getMeasurementDisplayDate,
  parseMeasurementNumber,
} from '../../utils/measurements';
import { convertMeasurementUnitValue, getMeasurementDisplayUnit } from '../../utils/measurementUnits';

type RangePreset = '7d' | '30d' | '90d' | 'all';

type ProgressRecord = {
  id: string;
  date: string;
  timestamp: number;
  value: number;
};

const HISTORY_PAGE_SIZE = 100;
const CHART_HEIGHT = 220;
const CHART_PADDING_X = 24;
const CHART_PADDING_Y = 20;
const RANGE_OPTIONS: { key: RangePreset; label: string }[] = [
  { key: '7d', label: '1 semana' },
  { key: '30d', label: '1 mes' },
  { key: '90d', label: '3 meses' },
  { key: 'all', label: 'Todo' },
];

const parseMeasurementDate = (value?: string | null) => {
  if (!value) {
    return null;
  }

  const normalized = value.includes('T') ? value : `${value}T00:00:00`;
  const parsed = new Date(normalized);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const resolveRangeStart = (range: RangePreset) => {
  if (range === 'all') {
    return null;
  }

  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const next = new Date();
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() - (days - 1));
  return next.getTime();
};

const buildChartPath = (points: { x: number; y: number }[]) => {
  if (points.length === 0) {
    return '';
  }

  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
};

const loadAllMeasurements = async () => {
  const allMeasurements: MeasurementHistoryItem[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = await listMyMeasurements(page, HISTORY_PAGE_SIZE);
    allMeasurements.push(...response.data);
    totalPages = response.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);

  return allMeasurements;
};

interface MeasurementProgressScreenProps {
  metricKey?: string | null;
}

export const MeasurementProgressScreen: React.FC<MeasurementProgressScreenProps> = ({
  metricKey,
}) => {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  const insets = useSafeAreaInsets();
  const rawGradientId = useId();
  const fillGradientId = toSvgId(rawGradientId);
  const lineGradientId = toSvgId(`${rawGradientId}-line`);
  const { width, height } = useWindowDimensions();
  const measurementPreference = useMeasurementPreferenceStore((state) => state.preference);
  const initializeMeasurementPreference = useMeasurementPreferenceStore((state) => state.initialize);
  const [range, setRange] = useState<RangePreset>('30d');
  const [measurements, setMeasurements] = useState<MeasurementHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const metricConfig = useMemo(
    () => getMeasurementProgressMetricConfig(metricKey),
    [metricKey],
  );

  const loadMeasurements = useCallback(async () => {
    try {
      setError(null);
      const allMeasurements = await loadAllMeasurements();
      setMeasurements(allMeasurements);
    } catch (loadError) {
      const apiError = loadError as ApiError;
      setError(apiError.message || 'No fue posible cargar el progreso de esta medida.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void initializeMeasurementPreference();
    void loadMeasurements();
  }, [initializeMeasurementPreference, loadMeasurements]);

  const allRecords = useMemo(() => {
    if (!metricConfig) {
      return [];
    }

    return measurements
      .map((measurement) => {
        const measurementDate = getMeasurementDisplayDate(measurement);
        const parsedDate = parseMeasurementDate(measurementDate);

        if (!parsedDate) {
          return null;
        }

        const metricValue = metricConfig.source === 'field'
          ? parseMeasurementNumber(measurement[metricConfig.fieldKey])
          : metricConfig.getValue(measurement);

        if (metricValue === null) {
          return null;
        }

        const convertedValue = convertMeasurementUnitValue(
          metricValue,
          metricConfig.unit,
          measurementPreference,
        );

        return {
          id: measurement.id,
          date: measurementDate ?? '',
          timestamp: parsedDate.getTime(),
          value: convertedValue.value,
        } satisfies ProgressRecord;
      })
      .filter(Boolean)
      .sort((left, right) => left!.timestamp - right!.timestamp) as ProgressRecord[];
  }, [measurementPreference, measurements, metricConfig]);

  const visibleRecords = useMemo(() => {
    const rangeStart = resolveRangeStart(range);

    if (rangeStart === null) {
      return allRecords;
    }

    return allRecords.filter((record) => record.timestamp >= rangeStart);
  }, [allRecords, range]);

  const recentRecords = useMemo(
    () => [...visibleRecords].sort((left, right) => right.timestamp - left.timestamp).slice(0, 8),
    [visibleRecords],
  );

  const chartWidth = Math.max(Math.min(width - 18 * 2, 520), 260);
  const chartPoints = useMemo(() => {
    if (visibleRecords.length === 0) {
      return [];
    }

    const values = visibleRecords.map((record) => record.value);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const effectiveRange = maxValue - minValue || 1;
    const usableWidth = chartWidth - CHART_PADDING_X * 2;
    const usableHeight = CHART_HEIGHT - CHART_PADDING_Y * 2;

    if (visibleRecords.length === 1) {
      return [
        {
          x: chartWidth / 2,
          y:
            CHART_PADDING_Y +
            usableHeight -
            ((visibleRecords[0].value - minValue) / effectiveRange) * usableHeight,
        },
      ];
    }

    return visibleRecords.map((record, index) => ({
      x: CHART_PADDING_X + (index / (visibleRecords.length - 1)) * usableWidth,
      y:
        CHART_PADDING_Y +
        usableHeight -
        ((record.value - minValue) / effectiveRange) * usableHeight,
    }));
  }, [chartWidth, visibleRecords]);

  const chartPath = useMemo(() => buildChartPath(chartPoints), [chartPoints]);

  const latestRecord = visibleRecords[visibleRecords.length - 1] ?? null;
  const firstRecord = visibleRecords[0] ?? null;
  const delta = latestRecord && firstRecord
    ? latestRecord.value - firstRecord.value
    : null;
  const displayUnit = metricConfig
    ? getMeasurementDisplayUnit(metricConfig.unit, measurementPreference) ?? metricConfig.unit
    : null;

  if (isLoading) {
    return <LoadingSpinner fullScreen text="Cargando progreso..." />;
  }

  const backdropHeight = Math.max(600, height * 0.8) + insets.top;

  if (!metricConfig) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
        <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
        <AuroraDetailHeader
          title="Medidas"
          tone="violet"
          onBack={() => router.back()}
        />
        <View style={styles.centerState}>
          <IconBadge icon="analytics-outline" tone="violet" size={48} />
          <Text style={[auroraType.title, { color: aurora.text }]}>Medida no disponible</Text>
          <Text style={[auroraType.body, styles.centerText, { color: aurora.muted }]}>
            Esta gráfica no está configurada todavía.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
      <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
      <AuroraDetailHeader
        eyebrow={`Medidas · ${metricConfig.label}`}
        title={metricConfig.progressTitle}
        subtitle={metricConfig.progressSubtitle}
        tone="violet"
        titleSize={25}
        onBack={() => router.back()}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              void loadMeasurements();
            }}
            tintColor={violet.tone}
          />
        }
      >
        <View style={styles.rangeSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rangeChipsRow}
            accessible
            accessibilityLabel="Rango"
          >
            {RANGE_OPTIONS.map((option) => {
              const isActive = range === option.key;

              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  onPress={() => setRange(option.key)}
                  style={({ pressed }) => [
                    styles.rangeChip,
                    {
                      backgroundColor: isActive ? violet.tone : aurora.surface,
                      borderColor: isActive ? violet.tone : aurora.borderStrong,
                    },
                    pressed ? styles.pressed : null,
                  ]}
                >
                  {isActive ? (
                    <LinearGradient
                      colors={violet.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                  ) : null}
                  <Text
                    style={[
                      auroraFont(isActive ? 'extrabold' : 'bold'),
                      styles.rangeChipText,
                      { color: isActive ? aurora.onTone : aurora.text },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {error ? (
          <AuroraCard elevated style={styles.sectionCard}>
            <Text style={[auroraType.headline, { color: aurora.text }]}>
              No fue posible cargar el progreso
            </Text>
            <Text style={[auroraType.body, styles.sectionDescription, { color: aurora.muted }]}>
              {error}
            </Text>
          </AuroraCard>
        ) : null}

        {!error && visibleRecords.length === 0 ? (
          <AuroraCard elevated style={styles.sectionCard}>
            <Text style={[auroraType.headline, { color: aurora.text }]}>
              Sin datos para este rango
            </Text>
            <Text style={[auroraType.body, styles.sectionDescription, { color: aurora.muted }]}>
              Cambia el filtro o registra nuevas mediciones para ver la tendencia.
            </Text>
          </AuroraCard>
        ) : null}

        {!error && visibleRecords.length > 0 ? (
          <>
            <View style={styles.kpiRow}>
              <AuroraCard elevated style={styles.kpiBlock}>
                <Text style={[auroraType.label, { color: aurora.faint }]}>Actual</Text>
                <Text style={[auroraType.number, styles.kpiValue, { color: aurora.text }]}>
                  {latestRecord ? formatMeasurementNumber(latestRecord.value, metricConfig.decimals ?? 1) : '--'}
                  {displayUnit ? (
                    <Text style={[auroraFont('semibold'), styles.kpiUnit, { color: aurora.faint }]}>
                      {` ${displayUnit}`}
                    </Text>
                  ) : null}
                </Text>
                <Text style={[auroraType.caption, styles.kpiHint, { color: aurora.faint }]}>
                  {latestRecord ? formatMeasurementDate(latestRecord.date, 'long') : 'Sin fecha'}
                </Text>
              </AuroraCard>

              <AuroraCard elevated style={styles.kpiBlock}>
                <Text style={[auroraType.label, { color: aurora.faint }]}>Cambio total</Text>
                <Text
                  style={[
                    auroraType.number,
                    styles.kpiValue,
                    {
                      color: delta !== null
                        ? delta >= 0
                          ? aurora.tones.emerald.ink
                          : aurora.tones.amber.ink
                        : aurora.text,
                    },
                  ]}
                >
                  {delta === null
                    ? '--'
                    : `${delta > 0 ? '+' : ''}${formatMeasurementNumber(
                        delta,
                        metricConfig.decimals ?? 1,
                      )}`}
                  {displayUnit ? (
                    <Text style={[auroraFont('semibold'), styles.kpiUnit, { color: aurora.faint }]}>
                      {` ${displayUnit}`}
                    </Text>
                  ) : null}
                </Text>
                <Text style={[auroraType.caption, styles.kpiHint, { color: aurora.faint }]}>
                  {visibleRecords.length} {visibleRecords.length === 1 ? 'registro' : 'registros'}
                </Text>
              </AuroraCard>
            </View>

            <AuroraSectionCard
              title="Tendencia"
              accessory={displayUnit ? <AuroraChip label={displayUnit} /> : null}
            >
              <View style={styles.chartLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: violet.tone }]} />
                  <Text style={[auroraFont('semibold'), styles.legendText, { color: aurora.faint }]}>
                    Máximo{' '}
                    <Text style={{ color: aurora.text }}>
                      {formatMeasurementNumber(Math.max(...visibleRecords.map((record) => record.value)), metricConfig.decimals ?? 1)}
                      {displayUnit ? ` ${displayUnit}` : ''}
                    </Text>
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.legendDotRing, { borderColor: violet.tone }]} />
                  <Text style={[auroraFont('semibold'), styles.legendText, { color: aurora.faint }]}>
                    Mínimo{' '}
                    <Text style={{ color: aurora.text }}>
                      {formatMeasurementNumber(Math.min(...visibleRecords.map((record) => record.value)), metricConfig.decimals ?? 1)}
                      {displayUnit ? ` ${displayUnit}` : ''}
                    </Text>
                  </Text>
                </View>
              </View>

              <View style={styles.chartWrapper}>
                <Svg width={chartWidth} height={CHART_HEIGHT}>
                  <Defs>
                    <SvgGradient id={fillGradientId} x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={violet.tone} stopOpacity={aurora.isDark ? '0.32' : '0.25'} />
                      <Stop offset="1" stopColor={violet.tone} stopOpacity="0" />
                    </SvgGradient>
                    <SvgGradient id={lineGradientId} x1="0" y1="0" x2="1" y2="0">
                      <Stop offset="0" stopColor={violet.tone} />
                      <Stop offset="1" stopColor={violet.tone2} />
                    </SvgGradient>
                  </Defs>
                  {[0, 1, 2, 3].map((lineIndex) => {
                    const y =
                      CHART_PADDING_Y +
                      (lineIndex / 3) * (CHART_HEIGHT - CHART_PADDING_Y * 2);

                    return (
                      <Line
                        key={lineIndex}
                        x1={CHART_PADDING_X}
                        x2={chartWidth - CHART_PADDING_X}
                        y1={y}
                        y2={y}
                        stroke={aurora.border}
                        strokeWidth={1}
                        strokeDasharray="3 4"
                      />
                    );
                  })}
                  {chartPath ? (
                    <Path
                      d={`${chartPath} L ${chartPoints[chartPoints.length - 1].x} ${CHART_HEIGHT - CHART_PADDING_Y} L ${chartPoints[0].x} ${CHART_HEIGHT - CHART_PADDING_Y} Z`}
                      fill={`url(#${fillGradientId})`}
                    />
                  ) : null}
                  {chartPath ? (
                    <Path
                      d={chartPath}
                      stroke={`url(#${lineGradientId})`}
                      strokeWidth={3}
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}
                  {chartPoints.map((point, index) => (
                    <Circle
                      key={index}
                      cx={point.x}
                      cy={point.y}
                      r={index === chartPoints.length - 1 ? 6 : 4}
                      fill={aurora.surface}
                      stroke={violet.tone}
                      strokeWidth={2}
                    />
                  ))}
                </Svg>
              </View>

              <View style={styles.chartAxisLabels}>
                <View style={styles.axisGroup}>
                  <Text style={[auroraType.label, { color: aurora.faint }]}>Inicio</Text>
                  <Text style={[auroraFont('bold'), styles.axisText, { color: aurora.text }]}>
                    {formatMeasurementDate(visibleRecords[0]?.date, 'short')}
                  </Text>
                </View>
                <View style={[styles.axisGroup, styles.axisGroupRight]}>
                  <Text style={[auroraType.label, { color: aurora.faint }]}>Actual</Text>
                  <Text style={[auroraFont('bold'), styles.axisText, { color: aurora.text }]}>
                    {formatMeasurementDate(visibleRecords[visibleRecords.length - 1]?.date, 'short')}
                  </Text>
                </View>
              </View>
            </AuroraSectionCard>

            <AuroraSectionCard
              title="Registros del rango"
              description="Últimos registros dentro del rango seleccionado."
              accessory={<AuroraChip label={`${recentRecords.length}`} />}
            >
              <View style={styles.historyList}>
                {recentRecords.map((record) => {
                  const dateParts = formatMeasurementDate(record.date, 'short').split(' ');
                  const tileDay = dateParts[0] && dateParts[0].length <= 2 ? dateParts[0] : '—';
                  const tileMonth = dateParts[1] ?? '';

                  return (
                    <View
                      key={record.id}
                      style={[
                        styles.historyRow,
                        { backgroundColor: aurora.surface2, borderColor: aurora.border },
                      ]}
                    >
                      <View
                        style={[
                          styles.historyDateTile,
                          { backgroundColor: aurora.surface, borderColor: aurora.border },
                        ]}
                      >
                        <Text style={[auroraFont('extrabold'), styles.historyMonth, { color: violet.ink }]}>
                          {tileMonth}
                        </Text>
                        <Text style={[auroraFont('extrabold'), styles.historyDay, { color: aurora.text }]}>
                          {tileDay}
                        </Text>
                      </View>
                      <View style={styles.historyCopy}>
                        <Text style={[auroraFont('extrabold'), styles.historyValue, { color: aurora.text }]}>
                          {formatMeasurementNumber(record.value, metricConfig.decimals ?? 1)}
                          {displayUnit ? (
                            <Text style={[auroraFont('semibold'), styles.historyUnit, { color: aurora.faint }]}>
                              {` ${displayUnit}`}
                            </Text>
                          ) : null}
                        </Text>
                        <Text style={[auroraType.caption, styles.historyHint, { color: aurora.faint }]}>
                          {formatMeasurementDate(record.date, 'long')}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </AuroraSectionCard>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 32,
    gap: 14,
  },
  rangeSection: {
    marginTop: 2,
  },
  rangeChipsRow: {
    gap: 6,
    paddingBottom: 2,
  },
  rangeChip: {
    height: 40,
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rangeChipText: {
    fontSize: 13,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
  sectionCard: {
    marginTop: 0,
  },
  sectionDescription: {
    marginTop: 8,
    lineHeight: 20,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 12,
  },
  centerText: {
    textAlign: 'center',
    lineHeight: 20,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiBlock: {
    flex: 1,
    padding: 16,
    borderRadius: 22,
  },
  kpiValue: {
    marginTop: 8,
  },
  kpiUnit: {
    fontSize: 15,
  },
  kpiHint: {
    marginTop: 8,
  },
  chartLegend: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendDotRing: {
    borderWidth: 2,
    backgroundColor: 'transparent',
  },
  legendText: {
    fontSize: 12,
  },
  chartWrapper: {
    marginTop: 16,
    width: '100%',
    alignItems: 'center',
  },
  chartAxisLabels: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  axisGroup: {
    flex: 1,
  },
  axisGroupRight: {
    alignItems: 'flex-end',
  },
  axisText: {
    marginTop: 3,
    fontSize: 12.5,
  },
  historyList: {
    marginTop: 14,
    gap: 8,
  },
  historyRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  historyDateTile: {
    width: 46,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  historyMonth: {
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  historyDay: {
    fontSize: 18,
    lineHeight: 21,
  },
  historyCopy: {
    flex: 1,
    minWidth: 0,
  },
  historyValue: {
    fontSize: 16,
  },
  historyUnit: {
    fontSize: 13,
  },
  historyHint: {
    marginTop: 2,
  },
});
