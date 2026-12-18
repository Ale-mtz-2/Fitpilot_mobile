import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  ChartSkeleton,
  FloatingButton,
  ListItemSkeleton,
  ProfileShortcutButton,
  StatCardSkeleton,
  TabScreenWrapper,
} from '../../src/components/common';
import {
  GlucoseDetailModal,
  GlucoseFormModal,
} from '../../src/components/health-metrics';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCard,
  AuroraSegmented,
  IconBadge,
} from '../../src/components/aurora';
import { MeasurementBodyPanel } from '../../src/components/measurements/MeasurementBodyPanel';
import { MeasurementGlucosePanel } from '../../src/components/measurements/MeasurementGlucosePanel';
import { MeasurementOverview } from '../../src/components/measurements/MeasurementOverview';
import { ProgressMediaPanel } from '../../src/components/progress-media/ProgressMediaPanel';
import { PROGRESS_MEDIA_ENABLED } from '../../src/utils/progressMediaFeature';
import { auroraFont, auroraType, getAuroraTokens, useAurora } from '../../src/theme/aurora';
import { ConnectedHealthFeedbackDetail } from '../../src/components/connected-health';
import {
  MeasurementCreateMenuModal,
  MeasurementDetailModal,
  MeasurementFormModal,
} from '../../src/components/measurements';
import {
  CALCULATION_METADATA,
  type MeasurementProgressMetricKey,
  PERIMETER_CARD_FIELDS,
  RECENT_CALCULATION_CODES,
  SUMMARY_METRICS,
} from '../../src/constants/measurements';
import {
  fontSize,
  spacing,
} from '../../src/constants/colors';
import {
  useBottomTabBarContentInset,
  useBottomTabBarScroll,
} from '../../src/hooks/useBottomTabBarVisibility';
import { useGlucoseRecords } from '../../src/hooks/useGlucoseRecords';
import {
  createMyMeasurement,
  getMyMeasurementDetail,
  listMyMeasurements,
  updateMyMeasurement,
} from '../../src/services/measurements';
import { useAuthStore } from '../../src/store/authStore';
import { toast } from '../../src/store/toastStore';
import { useWorkoutStore } from '../../src/store/workoutStore';
import {
  type MeasurementPreference,
  useMeasurementPreferenceStore,
} from '../../src/store/measurementPreferenceStore';
import { useThemedStyles, type AppTheme } from '../../src/theme';
import type {
  ApiError,
  CreateOwnMeasurementPayload,
  MeasurementDetail,
  MeasurementHistoryItem,
  MeasurementPagination,
} from '../../src/types';
import { GLUCOSE_CONTEXT_LABELS } from '../../src/constants/healthMetrics';
import {
  formatGlucoseRecordedAt,
  hasAdditionalHealthMetrics,
} from '../../src/utils/healthMetrics';
import { hapticError, hapticSuccess } from '../../src/utils/haptics';
import { getPrimaryScreenHorizontalPadding } from '../../src/utils/layout';
import { convertMeasurementUnitValue } from '../../src/utils/measurementUnits';
import {
  calculateMeasurementChange,
  describeMeasurementAge,
  findPreviousMeasurementWithValue,
  formatMeasurementDate,
  formatMeasurementNumber,
  getMeasurementDisplayDate,
  getWeightChangePreference,
  type MeasurementChangePreference,
  parseMeasurementNumber,
} from '../../src/utils/measurements';

const HISTORY_PAGE_SIZE = 20;

type MeasurementsTab = 'summary' | 'body' | 'glucose' | 'health' | 'photos';
type MeasurementCreateAction = 'body' | 'glucose';

const MEASUREMENTS_TABS = [
  { key: 'summary', label: 'Resumen' },
  { key: 'body', label: 'Corporal' },
  { key: 'glucose', label: 'Glucosa' },
  { key: 'health', label: 'Salud' },
  // The key stays 'photos': the check-in reminder opens /(tabs)/measurements?initialTab=photos.
  { key: 'photos', label: 'Check-in' },
] satisfies { key: MeasurementsTab; label: string }[];

const VISIBLE_MEASUREMENTS_TABS = PROGRESS_MEDIA_ENABLED
  ? MEASUREMENTS_TABS
  : MEASUREMENTS_TABS.filter((tab) => tab.key !== 'photos');

// Las unidades que de verdad ve el usuario. El nombre de la preferencia ("Mexico") no dice
// nada en la cabecera.
const UNIT_SYSTEM_LABELS: Record<MeasurementPreference, string> = {
  mx: 'kg · cm',
  us: 'lb · in',
};

const resolveTabParam = (value: string | undefined): MeasurementsTab | null => {
  if (
    value === 'summary' ||
    value === 'body' ||
    value === 'glucose' ||
    value === 'health' ||
    (value === 'photos' && PROGRESS_MEDIA_ENABLED)
  ) {
    return value;
  }
  return null;
};

const CREATE_ACTIONS = [
  {
    key: 'body',
    title: 'Medición corporal',
    description: 'Peso, composición, perímetros y observaciones del registro.',
    icon: 'analytics-outline',
    tone: 'violet',
  },
  {
    key: 'glucose',
    title: 'Glucosa',
    description: 'Lectura con fecha, hora y contexto clínico.',
    icon: 'water-outline',
    tone: 'amber',
  },
] satisfies {
  key: MeasurementCreateAction;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: 'violet' | 'amber';
}[];

/** "grasa corporal, masa muscular y grasa visceral" */
const formatSpanishList = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;

export default function MeasurementsScreen() {
  const { width, height } = useWindowDimensions();
  const horizontalPadding = getPrimaryScreenHorizontalPadding(width, height);
  const isFocused = useIsFocused();
  const aurora = useAurora();
  const styles = useThemedStyles(createStyles);
  const scrollViewRef = useRef<ScrollView>(null);
  const tabBarScroll = useBottomTabBarScroll();
  const contentInsetBottom = useBottomTabBarContentInset(72);
  const user = useAuthStore((state) => state.user);
  const programObjective = useWorkoutStore(
    (state) => state.dashboardBootstrap?.program?.objective ?? null,
  );
  const weightChangePreference = getWeightChangePreference(programObjective);
  const measurementPreference = useMeasurementPreferenceStore(
    (state) => state.preference,
  );
  const initializeMeasurementPreference = useMeasurementPreferenceStore(
    (state) => state.initialize,
  );
  const wasFocusedRef = useRef(false);
  const params = useLocalSearchParams<{ initialTab?: string }>();
  const [activeTab, setActiveTab] = useState<MeasurementsTab>(
    resolveTabParam(params.initialTab) ?? 'summary',
  );
  useEffect(() => {
    const nextTab = resolveTabParam(params.initialTab);
    if (!nextTab) {
      return;
    }
    // Consumir el parámetro de navegación una sola vez y limpiarlo: así el efecto
    // no se re-dispara al cambiar de pestaña el usuario (no revierte su navegación)
    // ni re-monta <ConnectedHealthFeedbackDetail /> en bucle.
    setActiveTab(nextTab);
    router.setParams({ initialTab: undefined });
  }, [params.initialTab]);
  const [measurements, setMeasurements] = useState<MeasurementHistoryItem[]>([]);
  const [pagination, setPagination] = useState<MeasurementPagination | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, MeasurementDetail>>(
    {},
  );
  const [hasLoadedMeasurements, setHasLoadedMeasurements] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isDetailVisible, setIsDetailVisible] = useState(false);
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string | null>(
    null,
  );
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [editingMeasurementId, setEditingMeasurementId] = useState<string | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [measurementSubmissionError, setMeasurementSubmissionError] = useState<
    string | null
  >(null);
  const [glucoseSubmissionError, setGlucoseSubmissionError] = useState<
    string | null
  >(null);
  const [isCreateMenuVisible, setIsCreateMenuVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    records: glucoseRecords,
    pagination: glucosePagination,
    latestRecord: latestGlucoseRecord,
    latestError: glucoseLatestError,
    historyError: glucoseHistoryError,
    hasLoadedHistory: hasLoadedGlucoseHistory,
    isLoadingLatest: isLoadingLatestGlucose,
    isLoadingHistory: isLoadingGlucoseHistory,
    isLoadingMore: isLoadingMoreGlucose,
    isDetailVisible: isGlucoseDetailVisible,
    selectedRecord: selectedGlucoseRecord,
    isDetailLoading: isGlucoseDetailLoading,
    isFormVisible: isGlucoseFormVisible,
    editingRecord: editingGlucoseRecord,
    isSubmitting: isSubmittingGlucose,
    isDeleting: isDeletingGlucose,
    loadLatestPreview: loadLatestGlucosePreview,
    ensureHistoryLoaded: ensureGlucoseHistoryLoaded,
    refreshData: refreshGlucoseData,
    loadMore: loadMoreGlucose,
    openDetail: openGlucoseDetailRecord,
    closeDetail: closeGlucoseDetail,
    openCreateForm: openCreateGlucoseForm,
    openEditForm: openEditGlucoseForm,
    closeForm: closeGlucoseForm,
    submitRecord: submitGlucoseRecord,
    deleteSelectedRecord: deleteSelectedGlucoseRecord,
    resetUi: resetGlucoseUi,
  } = useGlucoseRecords(HISTORY_PAGE_SIZE);

  const latestMeasurement = measurements[0] ?? null;
  const latestMeasurementDetail = latestMeasurement
    ? detailCache[latestMeasurement.id] ?? null
    : null;
  const selectedMeasurementDetail = selectedMeasurementId
    ? detailCache[selectedMeasurementId] ?? null
    : null;
  const selectedMeasurement = selectedMeasurementId
    ? selectedMeasurementDetail?.measurement ??
      measurements.find((measurement) => measurement.id === selectedMeasurementId) ??
      null
    : null;
  const editingMeasurement = editingMeasurementId
    ? detailCache[editingMeasurementId]?.measurement ??
      measurements.find((measurement) => measurement.id === editingMeasurementId) ??
      null
    : null;
  const defaultHeightCm = useMemo(() => {
    const latestMeasurementWithHeight = measurements.find(
      (measurement) => parseMeasurementNumber(measurement.height_cm) !== null,
    );
    const heightValue = latestMeasurementWithHeight?.height_cm;

    if (heightValue === null || heightValue === undefined) {
      return null;
    }

    return String(heightValue);
  }, [measurements]);

  const loadMeasurements = useCallback(
    async ({ page = 1, append = false }: { page?: number; append?: boolean } = {}) => {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setError(null);
      }

      try {
        const response = await listMyMeasurements(page, HISTORY_PAGE_SIZE);

        setMeasurements((currentMeasurements) =>
          append ? [...currentMeasurements, ...response.data] : response.data,
        );
        setPagination(response.pagination);

        if (!append) {
          const latest = response.data[0];
          setDetailCache({});

          if (latest) {
            const detail = await getMyMeasurementDetail(latest.id);
            setDetailCache({ [latest.id]: detail });
          }
        }
      } catch (loadError) {
        const apiError = loadError as ApiError;
        setError(apiError.message || 'No fue posible cargar tus medidas.');
      } finally {
        setHasLoadedMeasurements(true);
        setIsLoading(false);
        setIsRefreshing(false);
        setIsLoadingMore(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadMeasurements();
  }, [loadMeasurements]);

  useEffect(() => {
    void initializeMeasurementPreference();
  }, [initializeMeasurementPreference]);

  useEffect(() => {
    if (!isFocused) {
      wasFocusedRef.current = false;
      setIsDetailVisible(false);
      setSelectedMeasurementId(null);
      setIsDetailLoading(false);
      setIsFormVisible(false);
      setEditingMeasurementId(null);
      setMeasurementSubmissionError(null);
      setGlucoseSubmissionError(null);
      setIsCreateMenuVisible(false);
      resetGlucoseUi();
      return;
    }

    void loadLatestGlucosePreview();
  }, [isFocused, loadLatestGlucosePreview, resetGlucoseUi]);

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    const didRegainFocus = !wasFocusedRef.current;
    wasFocusedRef.current = true;

    if (didRegainFocus && ((!hasLoadedMeasurements && !isLoading) || error)) {
      setIsLoading(true);
      void loadMeasurements();
    }
  }, [
    error,
    isFocused,
    isLoading,
    loadMeasurements,
    hasLoadedMeasurements,
  ]);

  useEffect(() => {
    if (!isFocused || (activeTab !== 'glucose' && activeTab !== 'summary')) {
      return;
    }

    void ensureGlucoseHistoryLoaded();
  }, [activeTab, ensureGlucoseHistoryLoaded, isFocused]);

  const summaryMetrics = useMemo(() => {
    if (!latestMeasurement) {
      return [];
    }

    return SUMMARY_METRICS.map((metric) => {
      const previousMeasurement = findPreviousMeasurementWithValue(measurements, metric.key);
      const changePreference: MeasurementChangePreference =
        metric.key === 'weight_kg'
          ? weightChangePreference
          : metric.emphasizeDecrease
            ? 'decrease'
            : 'increase';

      return {
        ...metric,
        value: parseMeasurementNumber(latestMeasurement[metric.key]),
        change: calculateMeasurementChange(measurements, metric.key),
        previousDate: previousMeasurement
          ? getMeasurementDisplayDate(previousMeasurement)
          : null,
        changePreference,
      };
    });
  }, [latestMeasurement, measurements, weightChangePreference]);

  const visibleSummaryMetrics = useMemo(
    () => summaryMetrics.filter((metric) => metric.value !== null),
    [summaryMetrics],
  );

  // Las que no trae la última medición se nombran en una línea en vez de pintar tarjetas
  // vacías con "--" y un "Ver gráfica" que no lleva a nada nuevo.
  const missingSummaryMetricsLabel = formatSpanishList(
    summaryMetrics
      .filter((metric) => metric.value === null)
      .map((metric) => metric.label.toLowerCase()),
  );

  const latestMeasurementAge = latestMeasurement
    ? describeMeasurementAge(getMeasurementDisplayDate(latestMeasurement))
    : null;

  const perimeterCards = useMemo(() => {
    if (!latestMeasurement) {
      return [];
    }

    return PERIMETER_CARD_FIELDS.map((field) => ({
      ...field,
      value: parseMeasurementNumber(latestMeasurement[field.key]),
    })).filter((field) => field.value !== null);
  }, [latestMeasurement]);

  const recentCalculations = useMemo(() => {
    if (!latestMeasurementDetail) {
      return [];
    }

    return RECENT_CALCULATION_CODES.map((code) => {
      const calculation = latestMeasurementDetail.calculations[code];

      if (!calculation || calculation.status !== 'computed' || calculation.value === null) {
        return null;
      }

      return {
        code,
        label: CALCULATION_METADATA[code]?.label ?? code,
        value: calculation.value,
        unit: calculation.unit,
      };
    }).filter(Boolean) as {
      code: string;
      label: string;
      value: number;
      unit: string | null;
    }[];
  }, [latestMeasurementDetail]);

  const summaryGlucoseRecord = latestGlucoseRecord;
  // Each option of the «Registrar» menu says when that kind was last recorded.
  const createActions = useMemo(
    () =>
      CREATE_ACTIONS.map((action) => {
        if (action.key === 'body') {
          return {
            ...action,
            detail: latestMeasurement
              ? `Última: ${formatMeasurementDate(getMeasurementDisplayDate(latestMeasurement), 'short')}${
                  latestMeasurementAge ? ` · ${latestMeasurementAge.label.toLowerCase()}` : ''
                }`
              : null,
          };
        }
        const glucose = summaryGlucoseRecord?.glucose_mg_dl;
        return {
          ...action,
          detail:
            summaryGlucoseRecord && glucose != null
              ? `Última: ${formatGlucoseRecordedAt(summaryGlucoseRecord.recorded_at, 'short')} · ${glucose} mg/dL${
                  summaryGlucoseRecord.glucose_context
                    ? ` · ${GLUCOSE_CONTEXT_LABELS[summaryGlucoseRecord.glucose_context].toLowerCase()}`
                    : ''
                }`
              : null,
        };
      }),
    [latestMeasurement, latestMeasurementAge, summaryGlucoseRecord],
  );
  const getDisplayMeasurement = useCallback(
    (value: unknown, unit?: string | null, decimals = 1) => {
      const numericValue = parseMeasurementNumber(value);

      if (numericValue === null) {
        return {
          value: '--',
          unit: unit?.trim() ?? null,
        };
      }

      const convertedValue = convertMeasurementUnitValue(
        numericValue,
        unit,
        measurementPreference,
      );

      return {
        value: formatMeasurementNumber(
          convertedValue.value,
          convertedValue.unit === '%' ? 1 : decimals,
        ),
        unit: convertedValue.unit,
      };
    },
    [measurementPreference],
  );

  const closeMeasurementDetail = useCallback(() => {
    setIsDetailVisible(false);
    setSelectedMeasurementId(null);
    setIsDetailLoading(false);
  }, []);

  const openCreateMeasurementForm = useCallback(() => {
    setEditingMeasurementId(null);
    setIsFormVisible(true);
  }, []);

  const closeMeasurementForm = useCallback(() => {
    setIsFormVisible(false);
    setEditingMeasurementId(null);
    setMeasurementSubmissionError(null);
  }, []);

  const clearMeasurementSubmissionError = useCallback(() => {
    setMeasurementSubmissionError(null);
  }, []);

  const clearGlucoseSubmissionError = useCallback(() => {
    setGlucoseSubmissionError(null);
  }, []);

  const isMeasurementEditable = useCallback(
    (measurement: MeasurementHistoryItem | null) => {
      if (!measurement) {
        return false;
      }

      const authenticatedUserId = Number(user?.id);

      return (
        Number.isFinite(authenticatedUserId) &&
        measurement.recorded_by_user_id === authenticatedUserId
      );
    },
    [user?.id],
  );

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);

    try {
      await Promise.all([loadMeasurements(), refreshGlucoseData()]);
    } finally {
      setIsRefreshing(false);
    }
  }, [loadMeasurements, refreshGlucoseData]);

  const handleLoadMore = useCallback(async () => {
    if (!pagination || measurements.length >= pagination.total || isLoadingMore) {
      return;
    }

    await loadMeasurements({
      page: pagination.page + 1,
      append: true,
    });
  }, [isLoadingMore, loadMeasurements, measurements.length, pagination]);

  const handleOpenMeasurementProgress = useCallback(
    (metricKey: MeasurementProgressMetricKey) => {
      router.push({
        pathname: '/measurements/progress/[metric]',
        params: { metric: metricKey },
      });
    },
    [],
  );

  const openMeasurementDetail = useCallback(
    async (measurementId: string) => {
      setSelectedMeasurementId(measurementId);
      setIsDetailVisible(true);

      if (detailCache[measurementId]) {
        return;
      }

      setIsDetailLoading(true);

      try {
        const detail = await getMyMeasurementDetail(measurementId);
        setDetailCache((currentCache) => ({
          ...currentCache,
          [measurementId]: detail,
        }));
      } catch (detailError) {
        const apiError = detailError as ApiError;
        closeMeasurementDetail();
        hapticError();
        toast.error(apiError.message || 'No fue posible cargar el detalle.');
      } finally {
        setIsDetailLoading(false);
      }
    },
    [closeMeasurementDetail, detailCache],
  );

  const handleEditMeasurement = useCallback(() => {
    if (!selectedMeasurement) {
      return;
    }

    if (!isMeasurementEditable(selectedMeasurement)) {
      hapticError();
      Alert.alert(
        'Edición no disponible',
        'Solo puedes editar mediciones registradas por ti desde la app.',
      );
      return;
    }

    setEditingMeasurementId(selectedMeasurement.id);
    closeMeasurementDetail();
    setIsFormVisible(true);
  }, [closeMeasurementDetail, isMeasurementEditable, selectedMeasurement]);

  const handleSubmitMeasurement = useCallback(
    async (payload: CreateOwnMeasurementPayload) => {
      setIsSubmitting(true);
      setMeasurementSubmissionError(null);

      try {
        const savedMeasurement = editingMeasurementId
          ? await updateMyMeasurement(editingMeasurementId, payload)
          : await createMyMeasurement(payload);

        closeMeasurementDetail();
        closeMeasurementForm();
        await loadMeasurements();
        setDetailCache((currentCache) => ({
          ...currentCache,
          [savedMeasurement.measurement.id]: savedMeasurement,
        }));
        hapticSuccess();
        toast.success(
          editingMeasurementId ? 'Medición actualizada' : 'Medición registrada',
          editingMeasurementId
            ? 'Tus cambios se guardaron correctamente.'
            : 'Tus medidas se actualizaron correctamente.',
        );
      } catch (saveError) {
        const apiError = saveError as ApiError;
        hapticError();
        setMeasurementSubmissionError(
          apiError.message || 'No fue posible guardar la medición.',
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [closeMeasurementDetail, closeMeasurementForm, editingMeasurementId, loadMeasurements],
  );

  const handleTabChange = useCallback(
    (nextTab: MeasurementsTab) => {
      setActiveTab(nextTab);
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });

      if (nextTab === 'glucose') {
        void ensureGlucoseHistoryLoaded();
      }
    },
    [ensureGlucoseHistoryLoaded],
  );

  const handleSelectCreateAction = useCallback(
    (action: MeasurementCreateAction) => {
      setIsCreateMenuVisible(false);

      if (action === 'body') {
        openCreateMeasurementForm();
        return;
      }

      openCreateGlucoseForm();
    },
    [openCreateGlucoseForm, openCreateMeasurementForm],
  );

  const handleOpenGlucoseDetail = useCallback(
    async (recordId: string) => {
      try {
        await openGlucoseDetailRecord(recordId);
      } catch (detailError) {
        const message =
          detailError instanceof Error
            ? detailError.message
            : 'No fue posible cargar el detalle.';

        hapticError();
        toast.error(message);
      }
    },
    [openGlucoseDetailRecord],
  );

  const handleSubmitGlucose = useCallback(
    async (payload: Parameters<typeof submitGlucoseRecord>[0]) => {
      setGlucoseSubmissionError(null);

      try {
        const result = await submitGlucoseRecord(payload);

        hapticSuccess();
        toast.success(
          result.mode === 'updated' ? 'Glucosa actualizada' : 'Glucosa registrada',
          result.mode === 'updated'
            ? 'Tu lectura se actualizó correctamente.'
            : 'Tu lectura se guardó correctamente.',
        );
      } catch (saveError) {
        const apiError = saveError as ApiError;
        hapticError();
        setGlucoseSubmissionError(
          apiError.message || 'No fue posible guardar la glucosa.',
        );
      }
    },
    [submitGlucoseRecord],
  );

  const handleCloseGlucoseForm = useCallback(() => {
    setGlucoseSubmissionError(null);
    closeGlucoseForm();
  }, [closeGlucoseForm]);

  const confirmDeleteGlucose = useCallback(async () => {
    try {
      const wasDeleted = await deleteSelectedGlucoseRecord();

      if (wasDeleted) {
        hapticSuccess();
        toast.success('Registro eliminado', 'La lectura se eliminó correctamente.');
      }
    } catch (deleteError) {
      const apiError = deleteError as ApiError;
      hapticError();
      Alert.alert(
        'No se pudo eliminar',
        apiError.message || 'No fue posible eliminar la lectura.',
      );
    }
  }, [deleteSelectedGlucoseRecord]);

  const handleDeleteGlucose = useCallback(() => {
    if (!selectedGlucoseRecord) {
      return;
    }

    if (hasAdditionalHealthMetrics(selectedGlucoseRecord)) {
      hapticError();
      Alert.alert(
        'Eliminación no disponible',
        'Este registro también incluye otras métricas clínicas y no puede eliminarse desde la app.',
      );
      return;
    }

    Alert.alert(
      'Eliminar registro',
      'Esta acción eliminará tu lectura de glucosa.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            void confirmDeleteGlucose();
          },
        },
      ],
    );
  }, [confirmDeleteGlucose, selectedGlucoseRecord]);

  const measurementErrorCard = error ? (
    <AuroraCard radius={24} style={styles.errorCard}>
      <Text style={styles.errorTitle}>No fue posible cargar tus medidas</Text>
      <Text style={styles.errorText}>{error}</Text>
      <AuroraButton
        label="Reintentar"
        icon="refresh"
        variant="soft"
        tone="violet"
        height={46}
        onPress={() => void loadMeasurements()}
      />
    </AuroraCard>
  ) : null;

  const glucoseErrorCard = glucoseHistoryError ? (
    <AuroraCard radius={24} style={styles.errorCard}>
      <Text style={styles.errorTitle}>No fue posible cargar tus glucosas</Text>
      <Text style={styles.errorText}>{glucoseHistoryError}</Text>
      <AuroraButton
        label="Reintentar"
        icon="refresh"
        variant="soft"
        tone="violet"
        height={46}
        onPress={() =>
          void (hasLoadedGlucoseHistory
            ? refreshGlucoseData()
            : ensureGlucoseHistoryLoaded())
        }
      />
    </AuroraCard>
  ) : null;

  if (isLoading) {
    return (
      <TabScreenWrapper>
        <SafeAreaView style={styles.container} edges={['top']}>
          <AuroraBackdrop width={width} height={Math.max(600, height * 0.8)} palette="body" />
          <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
            <View style={styles.headerCopy}>
              <StatCardSkeleton />
            </View>
            <ProfileShortcutButton />
          </View>
          <View style={[styles.tabsWrap, { paddingHorizontal: horizontalPadding }]}>
            <View style={styles.skeletonStatRow}>
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </View>
          </View>
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingHorizontal: horizontalPadding, paddingBottom: contentInsetBottom },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <ChartSkeleton />
            <ListItemSkeleton />
            <ListItemSkeleton />
            <ListItemSkeleton />
          </ScrollView>
        </SafeAreaView>
      </TabScreenWrapper>
    );
  }

  return (
    <TabScreenWrapper>
      <SafeAreaView style={styles.container} edges={['top']}>
        <AuroraBackdrop width={width} height={Math.max(600, height * 0.8)} palette="body" />
        <ScrollView
          ref={scrollViewRef}
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding, paddingBottom: contentInsetBottom },
          ]}
          onScroll={tabBarScroll.onScroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={aurora.tones.violet.tone}
            />
          }
          scrollEventThrottle={tabBarScroll.scrollEventThrottle}
        >
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>MEDIDAS</Text>
              <Text style={styles.title}>Tu cuerpo</Text>
              <Text style={styles.subtitle}>
                {PROGRESS_MEDIA_ENABLED ? 'Composición, glucosa, salud y fotos' : 'Composición, glucosa y salud'}
              </Text>
              <Text style={styles.preferenceText}>
                {UNIT_SYSTEM_LABELS[measurementPreference]}
              </Text>
            </View>
            <ProfileShortcutButton />
          </View>

          <View style={styles.tabsWrap}>
            <AuroraSegmented
              variant="tone"
              tone="violet"
              accessibilityLabel="Secciones de medidas"
              options={VISIBLE_MEASUREMENTS_TABS}
              value={activeTab}
              onChange={handleTabChange}
            />
          </View>

          {activeTab === 'summary' ? (
            <>
              {measurementErrorCard}
              <MeasurementOverview
                measurements={measurements}
                pagination={pagination}
                preference={measurementPreference}
                weightPreference={weightChangePreference}
                measurementError={error}
                glucose={summaryGlucoseRecord}
                glucoseRecords={glucoseRecords}
                glucoseLoading={isLoadingLatestGlucose}
                glucoseError={glucoseLatestError}
                onRetryGlucose={() => void loadLatestGlucosePreview()}
                onCreateBody={openCreateMeasurementForm}
                onCreateGlucose={openCreateGlucoseForm}
                onOpenMetric={handleOpenMeasurementProgress}
                onBody={() => handleTabChange('body')}
                onGlucose={() => handleTabChange('glucose')}
                onHealth={() => handleTabChange('health')}
              />
            </>
          ) : null}

          {activeTab === 'health' ? <ConnectedHealthFeedbackDetail /> : null}

          {activeTab === 'photos' && PROGRESS_MEDIA_ENABLED ? <ProgressMediaPanel /> : null}

          {activeTab === 'body' ? (
            <>
              {measurementErrorCard}

              {!error && !latestMeasurement ? (
                <AuroraCard elevated radius={28} padding={24} style={styles.emptyCard}>
                  <IconBadge icon="analytics-outline" tone="violet" size={64} />
                  <Text style={styles.emptyTitle}>
                    Todavía no tienes mediciones registradas
                  </Text>
                  <Text style={styles.emptyText}>
                    Captura tu primer registro para empezar a ver peso,
                    composición y perímetros.
                  </Text>
                  <AuroraButton
                    label="Registrar mi primera medición"
                    icon="add"
                    tone="violet"
                    height={50}
                    onPress={openCreateMeasurementForm}
                    style={styles.emptyButton}
                  />
                </AuroraCard>
              ) : null}

              {latestMeasurement ? (
                <MeasurementBodyPanel
                  latestMeasurement={latestMeasurement}
                  age={latestMeasurementAge}
                  metrics={visibleSummaryMetrics}
                  missingLabel={missingSummaryMetricsLabel}
                  calculations={latestMeasurementDetail ? recentCalculations : []}
                  warningsCount={latestMeasurementDetail?.warnings.length ?? 0}
                  perimeters={perimeterCards}
                  measurements={measurements}
                  total={pagination?.total ?? measurements.length}
                  preference={measurementPreference}
                  canLoadMore={Boolean(pagination && measurements.length < pagination.total)}
                  isLoadingMore={isLoadingMore}
                  formatValue={getDisplayMeasurement}
                  onLoadMore={() => void handleLoadMore()}
                  onOpenMetric={handleOpenMeasurementProgress}
                  onOpenDetail={(id) => void openMeasurementDetail(id)}
                  onCreate={openCreateMeasurementForm}
                />
              ) : null}
            </>
          ) : null}

          {activeTab === 'glucose' ? (
            <>
              {glucoseErrorCard}
              <MeasurementGlucosePanel
                latest={summaryGlucoseRecord}
                records={glucoseRecords}
                total={glucosePagination?.total ?? glucoseRecords.length}
                isLoading={
                  (!hasLoadedGlucoseHistory && isLoadingGlucoseHistory) || isLoadingLatestGlucose
                }
                hasLoadedHistory={hasLoadedGlucoseHistory}
                canLoadMore={Boolean(
                  glucosePagination && glucoseRecords.length < glucosePagination.total,
                )}
                isLoadingMore={isLoadingMoreGlucose}
                onLoadMore={() => void loadMoreGlucose()}
                onCreate={openCreateGlucoseForm}
                onOpen={(id) => void handleOpenGlucoseDetail(id)}
              />
            </>
          ) : null}
        </ScrollView>

        {/* En Resumen cada tarjeta ya tiene su botón de registrar y el flotante tapaba sus
            acciones al hacer scroll; en Salud no hay nada que registrar a mano. */}
        {activeTab === 'body' || activeTab === 'glucose' ? (
          <FloatingButton
            accessibilityLabel="Registrar nueva medida"
            icon={<Ionicons name="add-outline" size={28} color={aurora.onTone} />}
            onPress={() => setIsCreateMenuVisible(true)}
            bottomOffset={100}
            gradientColors={aurora.tones.violet.gradient}
          />
        ) : null}

        <MeasurementCreateMenuModal
          visible={isFocused && isCreateMenuVisible}
          options={createActions}
          onClose={() => setIsCreateMenuVisible(false)}
          onSelect={handleSelectCreateAction}
        />

        <MeasurementDetailModal
          visible={isFocused && isDetailVisible}
          detail={selectedMeasurementDetail}
          isLoading={isDetailLoading}
          onClose={closeMeasurementDetail}
          onEdit={handleEditMeasurement}
        />

        <MeasurementFormModal
          visible={isFocused && isFormVisible}
          isSubmitting={isSubmitting}
          initialMeasurement={editingMeasurement}
          defaultHeightCm={defaultHeightCm}
          submissionError={measurementSubmissionError}
          onClearSubmissionError={clearMeasurementSubmissionError}
          onClose={closeMeasurementForm}
          onSubmit={handleSubmitMeasurement}
        />

        <GlucoseDetailModal
          visible={isFocused && isGlucoseDetailVisible}
          record={selectedGlucoseRecord}
          isLoading={isGlucoseDetailLoading}
          isDeleting={isDeletingGlucose}
          onClose={closeGlucoseDetail}
          onEdit={openEditGlucoseForm}
          onDelete={handleDeleteGlucose}
        />

        <GlucoseFormModal
          visible={isFocused && isGlucoseFormVisible}
          isSubmitting={isSubmittingGlucose}
          initialRecord={editingGlucoseRecord}
          submissionError={glucoseSubmissionError}
          onClearSubmissionError={clearGlucoseSubmissionError}
          onClose={handleCloseGlucoseForm}
          onSubmit={handleSubmitGlucose}
        />
      </SafeAreaView>
    </TabScreenWrapper>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: getAuroraTokens(theme.isDark).ground,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
      backgroundColor: 'transparent',
    },
    headerCopy: {
      flex: 1,
      minWidth: 0,
    },
    eyebrow: {
      ...auroraType.label,
      color: getAuroraTokens(theme.isDark).tones.violet.ink,
      marginBottom: 5,
    },
    title: {
      ...auroraType.display,
      color: getAuroraTokens(theme.isDark).text,
    },
    subtitle: {
      ...auroraFont('medium'),
      marginTop: spacing.xs,
      fontSize: fontSize.sm,
      color: getAuroraTokens(theme.isDark).faint,
    },
    preferenceText: {
      ...auroraFont('bold'),
      alignSelf: 'flex-start',
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 8,
      backgroundColor: getAuroraTokens(theme.isDark).tones.violet.soft,
      marginTop: spacing.xs,
      fontSize: fontSize.xs,
      color: getAuroraTokens(theme.isDark).tones.violet.ink,
    },
    tabsWrap: {
      paddingBottom: spacing.md,
    },
    skeletonStatRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    scrollView: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    scrollContent: {
      paddingBottom: spacing.xxl,
      gap: spacing.md,
    },
    errorCard: {
      marginBottom: spacing.sm,
    },
    errorTitle: {
      fontSize: fontSize.lg,
      ...auroraFont('semibold'),
      color: getAuroraTokens(theme.isDark).text,
    },
    errorText: {
      marginTop: spacing.sm,
      marginBottom: spacing.md,
      fontSize: fontSize.sm,
      color: getAuroraTokens(theme.isDark).muted,
    },
    emptyCard: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    emptyTitle: {
      ...auroraFont('extrabold'),
      marginTop: 10,
      fontSize: 20,
      lineHeight: 25,
      color: getAuroraTokens(theme.isDark).text,
      textAlign: 'center',
    },
    emptyText: {
      ...auroraType.caption,
      fontSize: 14,
      lineHeight: 21,
      color: getAuroraTokens(theme.isDark).muted,
      textAlign: 'center',
    },
    emptyButton: {
      alignSelf: 'stretch',
      marginTop: 12,
    },
  });
