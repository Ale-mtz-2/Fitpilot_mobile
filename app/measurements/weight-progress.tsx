import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  Platform,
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
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ScreenOrientation from 'expo-screen-orientation';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCallout,
  AuroraCard,
  AuroraChip,
  AuroraDateField,
  AuroraDetailHeader,
  AuroraSectionCard,
  IconBadge,
} from '../../src/components/aurora';
import { toSvgId } from '../../src/components/aurora/AuroraBackdrop';
import { LoadingSpinner } from '../../src/components/common';
import { CalendarDatePickerModal } from '../../src/components/calendar';
import { getMeasurementProgressMetricConfig } from '../../src/constants/measurements';
import { listMyMeasurements } from '../../src/services/measurements';
import { auroraFont, auroraType, useAurora, type AuroraTokens } from '../../src/theme/aurora';
import type { ApiError, MeasurementHistoryItem } from '../../src/types';
import {
  formatMeasurementDate,
  formatMeasurementNumber,
  getMeasurementDisplayDate,
  getWeightChangePreference,
  type MeasurementChangePreference,
  parseMeasurementNumber,
} from '../../src/utils/measurements';
import { convertMeasurementUnitValue } from '../../src/utils/measurementUnits';
import { buildMonotonePath, getLineChartDomain } from '../../src/utils/chartScale';
import { useMeasurementPreferenceStore } from '../../src/store/measurementPreferenceStore';
import { useWorkoutStore } from '../../src/store/workoutStore';

type RangePreset = '7d' | '30d' | '90d' | 'all' | 'custom';
type PickerTarget = 'start' | 'end' | null;

interface MeasurementRecord {
  id: string;
  value: number;
  label: string;
  fullDate: string;
  dateTimeLabel: string;
  timestamp: number | null;
  notes: string | null;
}

interface ChartPoint extends MeasurementRecord {
  x: number;
  y: number;
}

interface MeasurementProgressScreenProps {
  metricKey?: string | null;
}

// Mismo criterio que en Medidas: el peso se juzga contra el objetivo del programa. El resto
// de métricas conserva la regla de siempre (bajar en verde, subir en azul).
const getTotalChangeColor = (
  totalChange: number | null,
  metricKey: string | undefined,
  weightChangePreference: MeasurementChangePreference,
  aurora: AuroraTokens,
) => {
  if (totalChange === null || totalChange === 0) {
    return aurora.muted;
  }

  if (metricKey !== 'weight_kg') {
    return totalChange > 0 ? aurora.tones.blue.tone : aurora.tones.emerald.tone;
  }

  if (weightChangePreference === 'neutral') {
    return aurora.tones.violet.tone;
  }

  const isGoodChange =
    weightChangePreference === 'decrease' ? totalChange < 0 : totalChange > 0;
  return isGoodChange ? aurora.tones.emerald.tone : aurora.tones.amber.tone;
};

const HISTORY_PAGE_SIZE = 20;
const CHART_HEIGHT = 280;
const GRID_LINES = 4;
const CHART_HORIZONTAL_PADDING = 28;
const CHART_VERTICAL_PADDING = 20;

const rangeDateFormatter = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const recordDateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const RANGE_OPTIONS: { key: RangePreset; label: string }[] = [
  { key: '7d', label: '1 semana' },
  { key: '30d', label: '1 mes' },
  { key: '90d', label: '3 meses' },
  { key: 'all', label: 'Todo' },
  { key: 'custom', label: 'Fechas' },
];

const parseMeasurementDateTime = (value?: string | null) => {
  if (!value) {
    return null;
  }

  const normalizedValue = value.includes('T') ? value : `${value}T00:00:00`;
  const parsedDate = new Date(normalizedValue);

  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
};

const formatMeasurementDateTime = (value?: string | null) => {
  const parsedDate = parseMeasurementDateTime(value);

  if (!parsedDate) {
    return 'Sin fecha';
  }

  return recordDateTimeFormatter.format(parsedDate);
};

const formatRangeDate = (value?: Date | null) => {
  if (!value) {
    return 'Seleccionar';
  }

  return rangeDateFormatter.format(value);
};

const startOfDay = (value: Date) => {
  const nextDate = new Date(value);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
};

const endOfDay = (value: Date) => {
  const nextDate = new Date(value);
  nextDate.setHours(23, 59, 59, 999);
  return nextDate;
};

const subtractDays = (value: Date, days: number) => {
  const nextDate = new Date(value);
  nextDate.setDate(nextDate.getDate() - days);
  return nextDate;
};

const buildAreaPath = (points: ChartPoint[], baselineY: number) => {
  if (points.length === 0) {
    return '';
  }

  const linePath = buildMonotonePath(points);
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];

  return `${linePath}L${lastPoint.x} ${baselineY} L${firstPoint.x} ${baselineY} Z`;
};

export function MeasurementProgressScreen({
  metricKey = 'weight_kg',
}: MeasurementProgressScreenProps) {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  const insets = useSafeAreaInsets();
  const rawGradientId = useId();
  const fillGradientId = toSvgId(rawGradientId);
  const lineGradientId = toSvgId(`${rawGradientId}-line`);
  const metricConfig = useMemo(
    () => getMeasurementProgressMetricConfig(metricKey),
    [metricKey],
  );
  const metricLabel = metricConfig?.label ?? 'Medición';
  const metricLabelLower = metricLabel.toLowerCase();
  const metricTitle = metricConfig?.progressTitle ?? 'Progreso de medición';
  const metricSubtitle = metricConfig?.progressSubtitle
    ?? 'Tendencia real, filtros por rango y detalle de cada registro.';
  const metricValueDecimals = metricConfig?.decimals ?? 1;
  const metricIconName = (
    metricConfig?.icon ?? 'analytics-outline'
  ) as keyof typeof Ionicons.glyphMap;
  const measurementPreference = useMeasurementPreferenceStore((state) => state.preference);
  const initializeMeasurementPreference = useMeasurementPreferenceStore((state) => state.initialize);
  const programObjective = useWorkoutStore(
    (state) => state.dashboardBootstrap?.program?.objective ?? null,
  );
  const weightChangePreference = getWeightChangePreference(programObjective);
  const { width, height } = useWindowDimensions();
  const [measurements, setMeasurements] = useState<MeasurementHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRotationEnabled, setAutoRotationEnabled] = useState(true);
  const [canUseAutoRotation, setCanUseAutoRotation] = useState(true);
  const [chartViewportWidth, setChartViewportWidth] = useState(0);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [rangePreset, setRangePreset] = useState<RangePreset>('90d');
  const [customStartDate, setCustomStartDate] = useState<Date | null>(null);
  const [customEndDate, setCustomEndDate] = useState<Date | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);

  const loadMeasurements = useCallback(async (options?: { refresh?: boolean }) => {
    const isRefresh = options?.refresh ?? false;

    if (isRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const firstPage = await listMyMeasurements(1, HISTORY_PAGE_SIZE);
      let nextMeasurements = firstPage.data;

      if (firstPage.pagination.totalPages > 1) {
        for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
          const response = await listMyMeasurements(page, HISTORY_PAGE_SIZE);
          nextMeasurements = [...nextMeasurements, ...response.data];
        }
      }

      setMeasurements(nextMeasurements);
      setError(null);
    } catch (loadError) {
      const apiError = loadError as ApiError;
      setError(apiError.message || 'No fue posible cargar el progreso de la medición.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void initializeMeasurementPreference();
  }, [initializeMeasurementPreference]);

  useEffect(() => {
    if (!metricConfig) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    void loadMeasurements();
  }, [loadMeasurements, metricConfig]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    let isActive = true;

    const syncOrientation = async () => {
      if (!autoRotationEnabled) {
        setCanUseAutoRotation(true);
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
        return;
      }

      const supportsLandscape = await ScreenOrientation
        .supportsOrientationLockAsync(ScreenOrientation.OrientationLock.LANDSCAPE)
        .catch(() => false);

      if (!isActive) {
        return;
      }

      setCanUseAutoRotation(supportsLandscape);

      if (!supportsLandscape) {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
        return;
      }

      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.DEFAULT).catch(() => {});
    };

    void syncOrientation();

    return () => {
      isActive = false;
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, [autoRotationEnabled]);

  const allRecords = useMemo<MeasurementRecord[]>(() => {
    if (!metricConfig) {
      return [];
    }

    return measurements
      .map((measurement) => {
        const rawValue = metricConfig.source === 'derived'
          ? metricConfig.getValue(measurement)
          : parseMeasurementNumber(measurement[metricConfig.fieldKey]);

        if (rawValue === null) {
          return null;
        }

        const convertedValue = convertMeasurementUnitValue(
          rawValue,
          metricConfig.unit,
          measurementPreference,
        );
        const displayDate = getMeasurementDisplayDate(measurement);
        const recordDateTime = measurement.logged_at ?? measurement.date ?? null;
        const parsedDate = parseMeasurementDateTime(recordDateTime ?? displayDate);

        return {
          id: measurement.id,
          value: convertedValue.value,
          label: formatMeasurementDate(displayDate, 'short'),
          fullDate: formatMeasurementDate(displayDate, 'long'),
          dateTimeLabel: formatMeasurementDateTime(recordDateTime ?? displayDate),
          timestamp: parsedDate?.getTime() ?? null,
          notes: measurement.notes ?? null,
        };
      })
      .filter(Boolean)
      .reverse() as MeasurementRecord[];
  }, [measurementPreference, measurements, metricConfig]);

  const availableStartDate = allRecords.find((point) => point.timestamp !== null)?.timestamp ?? null;
  const availableEndDate = [...allRecords].reverse().find((point) => point.timestamp !== null)?.timestamp ?? null;

  // Medidas compara cada cifra con la medición anterior, aunque sea de hace meses. Si en 3
  // meses no hay al menos dos registros, se abre en "Todo": antes la gráfica decía "Sin
  // cambio" justo después de que la tarjeta dijera "↓ 15 kg".
  const hasPickedInitialRangeRef = useRef(false);
  useEffect(() => {
    if (hasPickedInitialRangeRef.current || allRecords.length === 0) {
      return;
    }

    hasPickedInitialRangeRef.current = true;
    const ninetyDaysAgo = startOfDay(subtractDays(new Date(), 89)).getTime();
    const recentRecords = allRecords.filter(
      (point) => point.timestamp !== null && point.timestamp >= ninetyDaysAgo,
    );

    if (recentRecords.length < 2 && allRecords.length >= 2) {
      setRangePreset('all');
    }
  }, [allRecords]);

  const filteredRecords = useMemo(() => {
    if (rangePreset === 'all') {
      return allRecords;
    }

    if (rangePreset === 'custom') {
      if (!customStartDate || !customEndDate) {
        return allRecords;
      }

      const startTime = startOfDay(customStartDate).getTime();
      const endTime = endOfDay(customEndDate).getTime();

      return allRecords.filter((point) => (
        point.timestamp !== null &&
        point.timestamp >= startTime &&
        point.timestamp <= endTime
      ));
    }

    const today = new Date();
    const startDate = startOfDay(
      subtractDays(
        today,
        rangePreset === '7d'
          ? 6
          : rangePreset === '30d'
            ? 29
            : 89,
      ),
    ).getTime();
    const endDate = endOfDay(today).getTime();

    return allRecords.filter((point) => (
      point.timestamp !== null &&
      point.timestamp >= startDate &&
      point.timestamp <= endDate
    ));
  }, [allRecords, customEndDate, customStartDate, rangePreset]);

  useEffect(() => {
    setSelectedPointId((currentSelectedPointId) => {
      if (currentSelectedPointId && filteredRecords.some((point) => point.id === currentSelectedPointId)) {
        return currentSelectedPointId;
      }

      return filteredRecords[filteredRecords.length - 1]?.id ?? null;
    });
  }, [filteredRecords]);

  const handleSelectRangePreset = useCallback((nextPreset: RangePreset) => {
    setRangePreset(nextPreset);
    setPickerTarget(null);

    if (nextPreset === 'custom') {
      setCustomStartDate((currentStartDate) => currentStartDate ?? (
        availableStartDate ? new Date(availableStartDate) : null
      ));
      setCustomEndDate((currentEndDate) => currentEndDate ?? (
        availableEndDate ? new Date(availableEndDate) : null
      ));
    }
  }, [availableEndDate, availableStartDate]);

  const openCalendar = useCallback((target: PickerTarget) => {
    if (!target) {
      return;
    }
    setPickerTarget(target);
  }, []);

  const handleCalendarSelect = useCallback((selectedDate: Date) => {
    if (!pickerTarget) {
      return;
    }

    if (pickerTarget === 'start') {
      const nextStartDate = startOfDay(selectedDate);
      setCustomStartDate(nextStartDate);
      setCustomEndDate((currentEndDate) =>
        currentEndDate && currentEndDate < nextStartDate ? endOfDay(nextStartDate) : currentEndDate,
      );
    } else {
      const nextEndDate = endOfDay(selectedDate);
      setCustomEndDate(nextEndDate);
      setCustomStartDate((currentStartDate) =>
        currentStartDate && currentStartDate > nextEndDate ? startOfDay(nextEndDate) : currentStartDate,
      );
    }

    setPickerTarget(null);
  }, [pickerTarget]);

  const handleChartLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    setChartViewportWidth((currentWidth) =>
      Math.abs(currentWidth - nextWidth) > 1 ? nextWidth : currentWidth,
    );
  }, []);

  const chartUnit = metricConfig?.unit
    ? convertMeasurementUnitValue(1, metricConfig.unit, measurementPreference).unit ?? metricConfig.unit
    : null;
  const isLandscape = width > height;
  const fallbackChartWidth = Math.max(
    Math.min(width - (isLandscape ? 120 : 64), isLandscape ? 760 : 420),
    240,
  );
  const chartWidth = Math.max(
    (chartViewportWidth > 0 ? chartViewportWidth : fallbackChartWidth) - 8,
    240,
  );
  const chartInnerWidth = chartWidth - CHART_HORIZONTAL_PADDING * 2;
  const chartInnerHeight = CHART_HEIGHT - CHART_VERTICAL_PADDING * 2;

  const valueRange = useMemo(() => {
    if (filteredRecords.length === 0) {
      return { min: 0, max: 0, paddedMin: 0, paddedMax: 0 };
    }

    const values = filteredRecords.map((point) => point.value);
    const domain = getLineChartDomain(values);

    return {
      min: Math.min(...values),
      max: Math.max(...values),
      paddedMin: domain.min,
      paddedMax: domain.max,
    };
  }, [filteredRecords]);

  const chartPoints = useMemo<ChartPoint[]>(() => {
    if (filteredRecords.length === 0) {
      return [];
    }

    if (filteredRecords.length === 1) {
      return [
        {
          ...filteredRecords[0],
          x: CHART_HORIZONTAL_PADDING + chartInnerWidth / 2,
          y: CHART_VERTICAL_PADDING + chartInnerHeight / 2,
        },
      ];
    }

    return filteredRecords.map((point, index) => {
      const x = CHART_HORIZONTAL_PADDING + (index / (filteredRecords.length - 1)) * chartInnerWidth;
      const ratio =
        valueRange.paddedMax === valueRange.paddedMin
          ? 0.5
          : (point.value - valueRange.paddedMin) /
            (valueRange.paddedMax - valueRange.paddedMin);
      const y = CHART_VERTICAL_PADDING + chartInnerHeight - ratio * chartInnerHeight;

      return {
        ...point,
        x,
        y,
      };
    });
  }, [chartInnerHeight, chartInnerWidth, filteredRecords, valueRange.paddedMax, valueRange.paddedMin]);

  const firstPoint = filteredRecords[0] ?? null;
  const latestPoint = filteredRecords[filteredRecords.length - 1] ?? null;
  const selectedPoint = filteredRecords.find((point) => point.id === selectedPointId) ?? latestPoint;
  const totalChange = firstPoint && latestPoint
    ? latestPoint.value - firstPoint.value
    : null;
  const unitSuffix = chartUnit ? ` ${chartUnit}` : '';
  const changeLabel = totalChange === null
    ? 'Sin comparativo'
    : totalChange === 0
      ? 'Sin cambio'
      : `${totalChange > 0 ? '+' : ''}${formatMeasurementNumber(totalChange, metricValueDecimals)}${unitSuffix}`;
  const changeDirectionColor = getTotalChangeColor(
    totalChange,
    metricConfig?.key,
    weightChangePreference,
    aurora,
  );

  const linePath = buildMonotonePath(chartPoints);
  const baselineY = CHART_HEIGHT - CHART_VERTICAL_PADDING;
  const areaPath = buildAreaPath(chartPoints, baselineY);
  const minLabel = filteredRecords.length > 0
    ? formatMeasurementNumber(valueRange.min, metricValueDecimals)
    : '--';
  const maxLabel = filteredRecords.length > 0
    ? formatMeasurementNumber(valueRange.max, metricValueDecimals)
    : '--';

  const listRecords = useMemo(() => filteredRecords.slice().reverse(), [filteredRecords]);

  const metricsCards = (
    <>
      <AuroraCard elevated style={[styles.metricCard, isLandscape ? styles.metricCardLandscape : null]}>
        <Text style={[auroraType.label, { color: aurora.faint }]}>Actual</Text>
        <Text style={[auroraType.number, styles.metricValue, { color: aurora.text }]}>
          {latestPoint ? formatMeasurementNumber(latestPoint.value, metricValueDecimals) : '--'}
          <Text style={[auroraFont('semibold'), styles.metricUnit, { color: aurora.faint }]}>{unitSuffix}</Text>
        </Text>
        <Text style={[auroraType.caption, styles.metricHint, { color: aurora.faint }]}>
          {latestPoint?.fullDate ?? 'Sin fecha'}
        </Text>
      </AuroraCard>

      <AuroraCard elevated style={[styles.metricCard, isLandscape ? styles.metricCardLandscape : null]}>
        <Text style={[auroraType.label, { color: aurora.faint }]}>Cambio total</Text>
        <Text style={[auroraType.number, styles.metricValue, { color: changeDirectionColor }]}>
          {changeLabel}
        </Text>
        <Text style={[auroraType.caption, styles.metricHint, { color: aurora.faint }]}>
          {filteredRecords.length} {filteredRecords.length === 1 ? 'registro' : 'registros'}
        </Text>
      </AuroraCard>

      {selectedPoint ? (
        <LinearGradient
          colors={violet.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.metricCard,
            styles.selectedMetricCard,
            isLandscape ? styles.metricCardLandscape : null,
          ]}
        >
          <Text style={[auroraType.label, styles.selectedCaption, { color: aurora.onTone }]}>
            Registro seleccionado
          </Text>
          <Text style={[auroraFont('extrabold'), styles.selectedMetricValue, { color: aurora.onTone }]}>
            {formatMeasurementNumber(selectedPoint.value, metricValueDecimals)}{unitSuffix}
          </Text>
          <Text style={[auroraType.caption, styles.selectedCaption, { color: aurora.onTone }]}>
            {selectedPoint.dateTimeLabel}
          </Text>
        </LinearGradient>
      ) : null}
    </>
  );

  if (!metricConfig) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
        <AuroraBackdrop width={width} height={Math.max(600, height * 0.8) + insets.top} palette="body" />
        <AuroraDetailHeader
          title="Progreso no disponible"
          eyebrow="Medidas"
          subtitle="La medida seleccionada no tiene una vista de progreso configurada."
          tone="violet"
          onBack={() => router.back()}
        />
        <View style={styles.scrollContent}>
          <AuroraCard elevated style={styles.errorCard}>
            <Text style={[auroraType.headline, { color: aurora.text }]}>
              No fue posible abrir esta medición
            </Text>
            <Text style={[auroraType.body, styles.errorText, { color: aurora.muted }]}>
              Regresa a la pantalla anterior y selecciona una medida compatible.
            </Text>
          </AuroraCard>
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading && measurements.length === 0) {
    return <LoadingSpinner fullScreen text={`Cargando progreso de ${metricLabelLower}...`} />;
  }

  const backdropHeight = Math.max(600, height * 0.8) + insets.top;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
      <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
      <AuroraDetailHeader
        eyebrow={`Medidas · ${metricLabel}`}
        title={metricTitle}
        subtitle={metricSubtitle}
        tone="violet"
        titleSize={25}
        onBack={() => router.back()}
        accessory={
          <Pressable
            onPress={() => setAutoRotationEnabled((currentValue) => !currentValue)}
            accessibilityRole="switch"
            accessibilityState={{ checked: autoRotationEnabled }}
            accessibilityLabel="Auto rotacion"
            style={({ pressed }) => [
              styles.autoButton,
              {
                backgroundColor: autoRotationEnabled ? violet.tone : aurora.surface2,
                borderColor: autoRotationEnabled ? violet.tone : aurora.border,
              },
              pressed ? styles.pressed : null,
            ]}
          >
            <Ionicons
              name="phone-landscape-outline"
              size={16}
              color={autoRotationEnabled ? aurora.onTone : aurora.muted}
            />
            <Text
              style={[
                auroraFont('bold'),
                styles.autoButtonText,
                { color: autoRotationEnabled ? aurora.onTone : aurora.muted },
              ]}
            >
              Auto
            </Text>
          </Pressable>
        }
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadMeasurements({ refresh: true })}
            tintColor={violet.tone}
          />
        }
      >
        {!canUseAutoRotation ? (
          <AuroraCallout
            tone="amber"
            icon="warning-outline"
            text="Este build no permite landscape todavía. Auto se mantendrá en vertical hasta que recompiles la app."
            style={styles.inlineNotice}
          />
        ) : null}

        {error ? (
          <AuroraCard elevated style={styles.errorCard}>
            <Text style={[auroraType.headline, { color: aurora.text }]}>
              No fue posible cargar el progreso de {metricLabelLower}
            </Text>
            <Text style={[auroraType.body, styles.errorText, { color: aurora.muted }]}>{error}</Text>
            <AuroraButton
              label="Reintentar"
              variant="soft"
              tone="violet"
              height={44}
              onPress={() => void loadMeasurements()}
              style={styles.retryButton}
            />
          </AuroraCard>
        ) : null}

        {!error && allRecords.length === 0 ? (
          <AuroraCard elevated style={styles.emptyCard}>
            <IconBadge icon={metricIconName} tone="violet" size={48} />
            <Text style={[auroraType.title, styles.emptyTitle, { color: aurora.text }]}>
              Todavía no hay registros de {metricLabelLower}
            </Text>
            <Text style={[auroraType.body, styles.emptyText, { color: aurora.muted }]}>
              En cuanto existan registros válidos de {metricLabelLower}, aquí vas a poder revisar la evolución completa.
            </Text>
          </AuroraCard>
        ) : (
          <>
            {isLandscape ? (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.metricsRowLandscapeScroll}
                contentContainerStyle={[styles.metricsRow, styles.metricsRowLandscape]}
              >
                {metricsCards}
              </ScrollView>
            ) : (
              <View style={styles.metricsRow}>
                {metricsCards}
              </View>
            )}

            <View style={styles.rangeSection}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.rangeChipsRow}
                accessible
                accessibilityLabel="Rango"
              >
                {RANGE_OPTIONS.map((option) => {
                  const isActive = rangePreset === option.key;

                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => handleSelectRangePreset(option.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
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

              {rangePreset === 'custom' ? (
                <View style={styles.customRangeRow}>
                  <AuroraDateField
                    label="Desde"
                    value={formatRangeDate(customStartDate)}
                    onPress={() => openCalendar('start')}
                    tone="violet"
                    style={styles.dateField}
                  />
                  <AuroraDateField
                    label="Hasta"
                    value={formatRangeDate(customEndDate)}
                    onPress={() => openCalendar('end')}
                    tone="violet"
                    style={styles.dateField}
                  />
                </View>
              ) : null}
            </View>

            <AuroraSectionCard
              title="Tendencia"
              description="Evolución de tus registros en el rango elegido."
              accessory={
                <View
                  style={[
                    styles.chipPill,
                    { backgroundColor: aurora.surface2, borderColor: aurora.border },
                  ]}
                >
                  <Ionicons name="phone-landscape-outline" size={13} color={aurora.muted} />
                  <Text style={[auroraFont('bold'), styles.chipPillText, { color: aurora.muted }]}>
                    Gira para ampliar
                  </Text>
                </View>
              }
            >
              <View style={styles.chartLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: violet.tone }]} />
                  <Text style={[auroraFont('semibold'), styles.legendText, { color: aurora.faint }]}>
                    Máximo <Text style={{ color: aurora.text }}>{maxLabel}{unitSuffix}</Text>
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.legendDotRing, { borderColor: violet.tone }]} />
                  <Text style={[auroraFont('semibold'), styles.legendText, { color: aurora.faint }]}>
                    Mínimo <Text style={{ color: aurora.text }}>{minLabel}{unitSuffix}</Text>
                  </Text>
                </View>
              </View>

              {filteredRecords.length > 0 ? (
                <>
                  <View style={styles.chartWrapper} onLayout={handleChartLayout}>
                    <Svg width={chartWidth} height={CHART_HEIGHT}>
                      <Defs>
                        <SvgGradient id={fillGradientId} x1="0" y1="0" x2="0" y2="1">
                          <Stop
                            offset="0"
                            stopColor={violet.tone}
                            stopOpacity={aurora.isDark ? '0.32' : '0.25'}
                          />
                          <Stop
                            offset="1"
                            stopColor={violet.tone}
                            stopOpacity={aurora.isDark ? '0.06' : '0.02'}
                          />
                        </SvgGradient>
                        <SvgGradient id={lineGradientId} x1="0" y1="0" x2="1" y2="0">
                          <Stop offset="0" stopColor={violet.tone} />
                          <Stop offset="1" stopColor={violet.tone2} />
                        </SvgGradient>
                      </Defs>

                      {Array.from({ length: GRID_LINES }).map((_, index) => {
                        const y =
                          CHART_VERTICAL_PADDING +
                          (index / (GRID_LINES - 1)) * chartInnerHeight;

                        return (
                          <Line
                            key={`grid-${index}`}
                            x1={CHART_HORIZONTAL_PADDING}
                            y1={y}
                            x2={chartWidth - CHART_HORIZONTAL_PADDING}
                            y2={y}
                            stroke={aurora.border}
                            strokeDasharray="4 8"
                            strokeWidth={1}
                          />
                        );
                      })}

                      {areaPath ? <Path d={areaPath} fill={`url(#${fillGradientId})`} /> : null}

                      {linePath ? (
                        <Path
                          d={linePath}
                          fill="none"
                          stroke={`url(#${lineGradientId})`}
                          strokeWidth={3}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ) : null}

                      {chartPoints.map((point, index) => (
                        <React.Fragment key={point.id}>
                          {selectedPoint?.id === point.id ? (
                            <Circle cx={point.x} cy={point.y} r={10} fill={violet.soft} />
                          ) : null}
                          <Circle
                            cx={point.x}
                            cy={point.y}
                            r={12}
                            fill="transparent"
                            onPress={() => setSelectedPointId(point.id)}
                          />
                          <Circle
                            cx={point.x}
                            cy={point.y}
                            r={
                              selectedPoint?.id === point.id
                                ? 6
                                : index === chartPoints.length - 1
                                  ? 5
                                  : 4
                            }
                            fill={
                              selectedPoint?.id === point.id || index === chartPoints.length - 1
                                ? violet.tone
                                : aurora.surface
                            }
                            stroke={violet.tone}
                            strokeWidth={2}
                            onPress={() => setSelectedPointId(point.id)}
                          />
                        </React.Fragment>
                      ))}
                    </Svg>
                  </View>

                  <View style={styles.axisLabels}>
                    <View style={styles.axisLabelGroup}>
                      <Text style={[auroraType.label, { color: aurora.faint }]}>Inicio</Text>
                      <Text style={[auroraFont('bold'), styles.axisLabelText, { color: aurora.text }]}>
                        {firstPoint?.label ?? '--'}
                      </Text>
                    </View>
                    <View style={[styles.axisLabelGroup, styles.axisLabelGroupRight]}>
                      <Text style={[auroraType.label, { color: aurora.faint }]}>Actual</Text>
                      <Text style={[auroraFont('bold'), styles.axisLabelText, { color: aurora.text }]}>
                        {latestPoint?.label ?? '--'}
                      </Text>
                    </View>
                  </View>

                  {filteredRecords.length === 1 ? (
                    <AuroraCallout
                      tone="amber"
                      icon="information-circle-outline"
                      text="Necesitas una segunda medición para ver una tendencia completa."
                      style={styles.singlePointHint}
                    />
                  ) : null}
                </>
              ) : (
                <View style={styles.filteredEmptyState}>
                  <IconBadge icon="calendar-outline" tone="violet" size={40} />
                  <Text style={[auroraType.headline, styles.filteredEmptyTitle, { color: aurora.text }]}>
                    No hay registros en este rango
                  </Text>
                  <Text style={[auroraType.body, styles.filteredEmptyText, { color: aurora.muted }]}>
                    Ajusta el periodo o selecciona fechas distintas para ver la gráfica.
                  </Text>
                </View>
              )}
            </AuroraSectionCard>

            <AuroraSectionCard
              title="Registros del rango"
              description={`Lista simple del periodo actual para revisar ${metricLabelLower} y fecha de cada medición.`}
              accessory={
                <AuroraChip
                  label={`${filteredRecords.length} ${filteredRecords.length === 1 ? 'registro' : 'registros'}`}
                />
              }
            >
              {listRecords.length > 0 ? (
                <View style={styles.recordList}>
                  {listRecords.map((record) => {
                    const isSelected = selectedPoint?.id === record.id;
                    const dateParts = record.label.split(' ');
                    const tileDay = dateParts[0] && dateParts[0].length <= 2 ? dateParts[0] : '—';
                    const tileMonth = dateParts[1] ?? '';

                    return (
                      <Pressable
                        key={record.id}
                        onPress={() => setSelectedPointId(record.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={`${formatMeasurementNumber(record.value, 1)}${unitSuffix}, ${record.dateTimeLabel}`}
                        style={({ pressed }) => [
                          styles.recordRow,
                          {
                            backgroundColor: isSelected ? violet.soft : aurora.surface2,
                            borderColor: isSelected ? violet.line : aurora.border,
                          },
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        <View
                          style={[
                            styles.recordDateTile,
                            { backgroundColor: aurora.surface, borderColor: aurora.border },
                          ]}
                        >
                          <Text style={[auroraFont('extrabold'), styles.recordMonth, { color: violet.ink }]}>
                            {tileMonth}
                          </Text>
                          <Text style={[auroraFont('extrabold'), styles.recordDay, { color: aurora.text }]}>
                            {tileDay}
                          </Text>
                        </View>
                        <View style={styles.recordCopy}>
                          <Text style={[auroraFont('extrabold'), styles.recordValue, { color: aurora.text }]}>
                            {formatMeasurementNumber(record.value, 1)}{unitSuffix}
                          </Text>
                          <Text style={[auroraType.caption, styles.recordDate, { color: aurora.faint }]}>
                            {record.dateTimeLabel}
                          </Text>
                          {record.notes ? (
                            <Text
                              numberOfLines={2}
                              style={[auroraType.caption, styles.recordNote, { color: aurora.muted }]}
                            >
                              {record.notes}
                            </Text>
                          ) : null}
                        </View>
                        <View
                          style={[
                            styles.recordState,
                            { backgroundColor: isSelected ? violet.soft : aurora.surface3 },
                          ]}
                        >
                          <Ionicons
                            name={isSelected ? 'checkmark' : 'chevron-forward-outline'}
                            size={16}
                            color={isSelected ? violet.ink : aurora.faint}
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.recordsEmpty}>
                  <Text style={[auroraType.caption, { color: aurora.faint }]}>
                    No hay registros que mostrar en este periodo.
                  </Text>
                </View>
              )}
            </AuroraSectionCard>
          </>
        )}
      </ScrollView>

      <CalendarDatePickerModal
        visible={Boolean(pickerTarget && rangePreset === 'custom')}
        title={pickerTarget === 'start' ? 'Selecciona fecha inicial' : 'Selecciona fecha final'}
        subtitle="Elige el día que quieres usar para este rango."
        selectedDate={pickerTarget === 'start' ? customStartDate : customEndDate}
        minDate={pickerTarget === 'end' ? customStartDate : null}
        maxDate={pickerTarget === 'start' ? customEndDate : null}
        onClose={() => setPickerTarget(null)}
        onSelect={handleCalendarSelect}
      />
    </SafeAreaView>
  );
}

export default function WeightProgressScreen() {
  return <MeasurementProgressScreen metricKey="weight_kg" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  autoButton: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  autoButtonText: {
    fontSize: 11,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 32,
    gap: 14,
  },
  inlineNotice: {
    marginTop: 2,
  },
  errorCard: {
    marginTop: 2,
  },
  errorText: {
    marginTop: 8,
    marginBottom: 14,
    lineHeight: 20,
  },
  retryButton: {
    alignSelf: 'flex-start',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  emptyTitle: {
    textAlign: 'center',
  },
  emptyText: {
    textAlign: 'center',
    lineHeight: 20,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricsRowLandscape: {
    flexWrap: 'nowrap',
    paddingRight: 18,
  },
  metricsRowLandscapeScroll: {
    marginBottom: 2,
  },
  metricCard: {
    width: '48%',
    flexGrow: 1,
    padding: 16,
    borderRadius: 22,
  },
  metricCardLandscape: {
    width: 220,
    flexGrow: 0,
    flexShrink: 0,
  },
  selectedMetricCard: {
    width: '100%',
    flexBasis: '100%',
    padding: 16,
    borderRadius: 22,
  },
  selectedCaption: {
    opacity: 0.85,
  },
  metricValue: {
    marginTop: 8,
  },
  metricUnit: {
    fontSize: 15,
  },
  metricHint: {
    marginTop: 8,
  },
  selectedMetricValue: {
    marginTop: 8,
    fontSize: 22,
    lineHeight: 27,
    fontVariant: ['tabular-nums'],
  },
  rangeSection: {
    gap: 10,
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
  customRangeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dateField: {
    flex: 1,
    minWidth: 0,
  },
  chipPill: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipPillText: {
    fontSize: 11.5,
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
  axisLabels: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  axisLabelGroup: {
    flex: 1,
  },
  axisLabelGroupRight: {
    alignItems: 'flex-end',
  },
  axisLabelText: {
    marginTop: 3,
    fontSize: 12.5,
  },
  singlePointHint: {
    marginTop: 12,
  },
  filteredEmptyState: {
    marginTop: 16,
    minHeight: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  filteredEmptyTitle: {
    textAlign: 'center',
  },
  filteredEmptyText: {
    textAlign: 'center',
    lineHeight: 19,
  },
  recordList: {
    marginTop: 14,
    gap: 8,
  },
  recordRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  recordDateTile: {
    width: 46,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  recordMonth: {
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  recordDay: {
    fontSize: 18,
    lineHeight: 21,
  },
  recordCopy: {
    flex: 1,
    minWidth: 0,
  },
  recordValue: {
    fontSize: 16,
  },
  recordDate: {
    marginTop: 2,
  },
  recordNote: {
    marginTop: 4,
  },
  recordState: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordsEmpty: {
    marginTop: 14,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
});
