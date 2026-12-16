import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AuroraButton,
  AuroraCallout,
  AuroraChip,
  AuroraDataRows,
  AuroraSectionCard,
  AuroraSheet,
  AuroraSheetFooter,
  AuroraSheetHeader,
  IconBadge,
} from '../aurora';
import {
  CALCULATION_METADATA,
  DETAIL_MEASUREMENT_SECTIONS,
  MEASUREMENT_FIELD_LABELS,
} from '../../constants/measurements';
import type {
  MeasurementCalculationRun,
  MeasurementCalculationValue,
  MeasurementDetail,
  MeasurementWarning,
} from '../../types';
import {
  formatMeasurementDate,
  formatMeasurementNumber,
  getMeasurementDisplayDate,
  parseMeasurementNumber,
} from '../../utils/measurements';
import { convertMeasurementUnitValue } from '../../utils/measurementUnits';
import { useAppTheme, type AppTheme } from '../../theme';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';
import { useMeasurementPreferenceStore } from '../../store/measurementPreferenceStore';

interface MeasurementDetailModalProps {
  visible: boolean;
  detail: MeasurementDetail | null;
  isLoading: boolean;
  onClose: () => void;
  onEdit: () => void;
}

type DisplayCalculation = {
  code: string;
  label: string;
  shortDescription?: string;
  group: 'main' | 'ideal_weight' | 'special';
  showInPrimarySummary: boolean;
  calculation: MeasurementCalculationValue;
  missingFieldLabels: string[];
  supportText: string | null;
};

type UnavailableCalculation = {
  key: string;
  label: string;
  missingFieldLabels: string[];
};

const IDEAL_WEIGHT_SECTION_LABEL = 'Peso saludable estimado';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getCalculationMetadata = (code: string) =>
  CALCULATION_METADATA[code] ?? {
    label: code.replace(/_/g, ' '),
    patientLabel: code.replace(/_/g, ' '),
    order: 999,
    group: 'special' as const,
    showInPrimarySummary: false,
    shortDescription: undefined,
  };

const getDisplayMeasurement = (
  value: number,
  unit: string | null | undefined,
  preference: ReturnType<typeof useMeasurementPreferenceStore.getState>['preference'],
  decimals?: number,
) => {
  const convertedValue = convertMeasurementUnitValue(value, unit, preference);
  const normalizedUnit = convertedValue.unit?.trim().toLowerCase() ?? null;
  const resolvedDecimals =
    decimals ??
    (normalizedUnit === '%'
      ? 1
      : normalizedUnit === 'kg'
        ? 1
        : normalizedUnit === 'cm2'
          ? 1
          : normalizedUnit === 'kg/m2'
            ? 2
            : convertedValue.unit
              ? 2
              : 3);

  return {
    value: formatMeasurementNumber(convertedValue.value, resolvedDecimals),
    unit: convertedValue.unit,
  };
};

const formatCalculationValue = (
  calculation: MeasurementCalculationValue,
  preference: ReturnType<typeof useMeasurementPreferenceStore.getState>['preference'],
) => {
  if (calculation.value === null) {
    return '--';
  }

  const displayValue = getDisplayMeasurement(
    calculation.value,
    calculation.unit,
    preference,
  );

  return displayValue.unit
    ? `${displayValue.value} ${displayValue.unit}`
    : displayValue.value;
};

const getFieldLabel = (fieldKey: string) => {
  const directLabel = MEASUREMENT_FIELD_LABELS[fieldKey];

  if (directLabel) {
    return directLabel.toLocaleLowerCase('es-MX');
  }

  return fieldKey
    .replace(/_/g, ' ')
    .replace(/\bcm\b|\bkg\b|\bmm\b|\bpct\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('es-MX');
};

const getUniqueFieldLabels = (fieldKeys: string[]) =>
  Array.from(new Set(fieldKeys.map((fieldKey) => getFieldLabel(fieldKey))));

const getRunStatusPresentation = (
  run: MeasurementCalculationRun | null,
  observationCount: number,
  unavailableCount: number,
  theme: AppTheme,
) => {
  const status = run?.status ?? 'completed';

  if (status === 'failed') {
    return {
      label: 'Requiere revision',
      description:
        'No pudimos completar varias estimaciones para este registro.',
      backgroundColor: `${theme.colors.error}18`,
      textColor: theme.colors.error,
      icon: 'alert-circle-outline' as const,
    };
  }

  if (status === 'partial') {
    return {
      label: 'Con observaciones',
      description:
        observationCount > 0
          ? `Encontramos ${observationCount} observacion${
              observationCount === 1 ? '' : 'es'
            } para revisar.`
          : unavailableCount > 0
            ? 'Algunos indicadores todavía no se pueden estimar con este registro.'
            : 'Tus resultados necesitan una revision breve.',
      backgroundColor: `${theme.colors.warning}18`,
      textColor: theme.colors.warning,
      icon: 'warning-outline' as const,
    };
  }

  if (status === 'running') {
    return {
      label: 'Actualizando',
      description: 'Estamos recalculando esta medición.',
      backgroundColor: `${theme.colors.primary}18`,
      textColor: theme.colors.primary,
      icon: 'refresh-outline' as const,
    };
  }

  return {
    label: 'Listo',
    description:
      unavailableCount > 0
        ? 'Tus indicadores principales están listos y algunos extras aún no se pueden estimar.'
        : 'Tus indicadores están listos para consulta.',
    backgroundColor: `${theme.colors.success}18`,
    textColor: theme.colors.success,
    icon: 'checkmark-circle-outline' as const,
  };
};

const getFrisanchoSupportText = (
  calculation: MeasurementCalculationValue,
  fallback?: string,
) => {
  if (!isRecord(calculation.details)) {
    return fallback ?? null;
  }

  const assessment = calculation.details.assessment;

  if (isRecord(assessment) && typeof assessment.classification === 'string') {
    return assessment.classification;
  }

  return fallback ?? null;
};

const getWarningMessage = (
  warning: MeasurementWarning,
  missingFieldLabels: string[],
) => {
  if (warning.calculation === 'frisancho_indicators') {
    return 'Con las medidas capturadas no se pudo obtener una referencia muscular confiable.';
  }

  if (warning.code === 'calculation_error') {
    return 'Este indicador necesita revisión antes de mostrarse con confianza.';
  }

  if (missingFieldLabels.length > 0) {
    return `Para estimarlo falto capturar: ${missingFieldLabels.join(', ')}.`;
  }

  return warning.message;
};

const getDeltaCopy = (
  deltaFromPatient: number | null,
  unit: string,
  preference: ReturnType<typeof useMeasurementPreferenceStore.getState>['preference'],
) => {
  if (deltaFromPatient === null) {
    return null;
  }

  const displayDelta = getDisplayMeasurement(
    Math.abs(deltaFromPatient),
    unit,
    preference,
    1,
  );

  if (deltaFromPatient === 0) {
    return 'Coincide con tu peso actual.';
  }

  return deltaFromPatient > 0
    ? `${displayDelta.value} ${displayDelta.unit} por encima de tu peso actual.`
    : `${displayDelta.value} ${displayDelta.unit} por debajo de tu peso actual.`;
};

export const MeasurementDetailModal: React.FC<MeasurementDetailModalProps> = ({
  visible,
  detail,
  isLoading,
  onClose,
  onEdit,
}) => {
  const { theme } = useAppTheme();
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const measurementPreference = useMeasurementPreferenceStore(
    (state) => state.preference,
  );
  const initializeMeasurementPreference = useMeasurementPreferenceStore(
    (state) => state.initialize,
  );
  const [showIdealWeightFormulas, setShowIdealWeightFormulas] = useState(false);

  useEffect(() => {
    void initializeMeasurementPreference();
  }, [initializeMeasurementPreference]);

  useEffect(() => {
    if (!visible) {
      setShowIdealWeightFormulas(false);
    }
  }, [visible]);

  const displayCalculations = useMemo(() => {
    if (!detail) {
      return [] as DisplayCalculation[];
    }

    return Object.entries(detail.calculations)
      .map(([code, calculation]) => {
        const metadata = getCalculationMetadata(code);
        const missingFieldLabels = getUniqueFieldLabels(
          detail.missingFieldsByCalculation[code] ?? [],
        );

        return {
          code,
          label: metadata.patientLabel,
          shortDescription: metadata.shortDescription,
          group: metadata.group,
          showInPrimarySummary: metadata.showInPrimarySummary,
          calculation,
          missingFieldLabels,
          supportText:
            code === 'frisancho_indicators'
              ? getFrisanchoSupportText(calculation, metadata.shortDescription)
              : metadata.shortDescription ?? null,
        } satisfies DisplayCalculation;
      })
      .sort((leftCalculation, rightCalculation) => {
        const leftOrder = getCalculationMetadata(leftCalculation.code).order;
        const rightOrder = getCalculationMetadata(rightCalculation.code).order;
        return leftOrder - rightOrder;
      });
  }, [detail]);

  const primaryCalculations = useMemo(
    () =>
      displayCalculations.filter(
        (calculation) =>
          calculation.calculation.status === 'computed' &&
          calculation.showInPrimarySummary &&
          calculation.group !== 'ideal_weight',
      ),
    [displayCalculations],
  );

  const unavailableCalculations = useMemo(() => {
    const nextUnavailableCalculations: UnavailableCalculation[] = [];
    const idealWeightMissingFields = new Set<string>();

    displayCalculations.forEach((calculation) => {
      if (calculation.calculation.status !== 'skipped') {
        return;
      }

      if (calculation.group === 'ideal_weight') {
        calculation.missingFieldLabels.forEach((fieldLabel) =>
          idealWeightMissingFields.add(fieldLabel),
        );
        return;
      }

      nextUnavailableCalculations.push({
        key: calculation.code,
        label: calculation.label,
        missingFieldLabels: calculation.missingFieldLabels,
      });
    });

    if (idealWeightMissingFields.size > 0) {
      nextUnavailableCalculations.unshift({
        key: 'ideal_weight',
        label: IDEAL_WEIGHT_SECTION_LABEL,
        missingFieldLabels: Array.from(idealWeightMissingFields),
      });
    }

    return nextUnavailableCalculations;
  }, [displayCalculations]);

  const observationWarnings = useMemo(() => {
    if (!detail) {
      return [];
    }

    return detail.warnings
      .filter((warning) => {
        const calculation = detail.calculations[warning.calculation];
        const missingFields =
          detail.missingFieldsByCalculation[warning.calculation] ?? [];

        return !(
          calculation?.status === 'skipped' &&
          missingFields.length > 0
        );
      })
      .map((warning) => {
        const missingFieldLabels = getUniqueFieldLabels(
          warning.missingFields ?? [],
        );

        return {
          ...warning,
          label: getCalculationMetadata(warning.calculation).patientLabel,
          message: getWarningMessage(warning, missingFieldLabels),
        };
      });
  }, [detail]);

  const idealWeightChart = detail?.charts.idealWeightComparison ?? null;
  const idealWeightEntries = useMemo(
    () =>
      idealWeightChart?.entries.filter((entry) => entry.kind === 'theoretical') ??
      [],
    [idealWeightChart],
  );

  const runPresentation = useMemo(
    () =>
      getRunStatusPresentation(
        detail?.calculationRun ?? null,
        observationWarnings.length,
        unavailableCalculations.length,
        theme,
      ),
    [
      detail?.calculationRun,
      observationWarnings.length,
      unavailableCalculations.length,
      theme,
    ],
  );

  const measurementDate = detail
    ? formatMeasurementDate(getMeasurementDisplayDate(detail.measurement), 'long')
    : 'Detalle de medición';

  const idealWeightPatientValue =
    idealWeightChart?.patientWeight !== null &&
    idealWeightChart?.patientWeight !== undefined
      ? getDisplayMeasurement(
          idealWeightChart.patientWeight,
          idealWeightChart.unit,
          measurementPreference,
          1,
        )
      : null;

  const idealWeightAverageValue =
    idealWeightChart?.theoreticalWeightAverage !== null &&
    idealWeightChart?.theoreticalWeightAverage !== undefined
      ? getDisplayMeasurement(
          idealWeightChart.theoreticalWeightAverage,
          idealWeightChart.unit,
          measurementPreference,
          1,
        )
      : null;

  const idealWeightRangeValue = useMemo(() => {
    if (!idealWeightChart?.theoreticalWeightRange) {
      return null;
    }

    const minimumValue = getDisplayMeasurement(
      idealWeightChart.theoreticalWeightRange.min,
      idealWeightChart.unit,
      measurementPreference,
      1,
    );
    const maximumValue = getDisplayMeasurement(
      idealWeightChart.theoreticalWeightRange.max,
      idealWeightChart.unit,
      measurementPreference,
      1,
    );

    return {
      value: `${minimumValue.value} - ${maximumValue.value}`,
      unit: minimumValue.unit,
    };
  }, [idealWeightChart, measurementPreference]);

  const violet = aurora.tones.violet;
  const runStatus = detail?.calculationRun?.status ?? 'completed';
  const statusTone =
    runStatus === 'failed'
      ? 'rose'
      : runStatus === 'partial'
        ? 'amber'
        : runStatus === 'running'
          ? 'violet'
          : 'emerald';
  const formulaDotColors = [
    violet.tone,
    violet.tone2,
    aurora.tones.blue.tone2,
    violet.ink,
    aurora.tones.rose.tone2,
  ];

  return (
    <AuroraSheet
      visible={visible}
      onClose={onClose}
      topInset={insets.top + 12}
      backgroundColor={aurora.ground}
      accessibilityLabel="Detalle de medición"
    >
      <View style={[styles.header, { borderBottomColor: aurora.border }]}>
        <View style={styles.eyebrow}>
          <Text style={[auroraType.label, { color: violet.ink }]}>
            Medidas · registro
          </Text>
        </View>
        <AuroraSheetHeader
          title="Detalle de medición"
          subtitle={measurementDate}
          onClose={onClose}
        />
      </View>

      {isLoading ? (
        <View style={styles.state} accessible accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={violet.tone} />
          <Text style={[styles.stateText, auroraFont('bold'), { color: aurora.muted }]}>
            Cargando detalle...
          </Text>
        </View>
      ) : !detail ? (
        <View style={styles.state} accessible accessibilityRole="alert">
          <View style={styles.stateIcon}>
            <IconBadge icon="alert-circle-outline" tone="slate" size={56} />
          </View>
          <Text style={[styles.stateTitle, auroraFont('bold'), { color: aurora.text }]}>
            No fue posible cargar el detalle de esta medición.
          </Text>
        </View>
      ) : (
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <AuroraSectionCard
            title="Resumen de tu medición"
            description={`Registro del ${measurementDate}.`}
            accessory={
              <AuroraChip
                label={runPresentation.label}
                icon={runPresentation.icon}
                tone={statusTone}
              />
            }
          >
            <Text style={[styles.summaryText, auroraFont('medium'), { color: aurora.muted }]}>
              {runPresentation.description}
            </Text>
            {detail.measurement.notes ? (
              <AuroraCallout
                tone="violet"
                icon="create-outline"
                title="Tu anotación"
                text={detail.measurement.notes}
                style={styles.callout}
              />
            ) : null}
          </AuroraSectionCard>

          {primaryCalculations.length > 0 ? (
            <AuroraSectionCard
              title="Indicadores de tu medición"
              description="Estimaciones calculadas con tus datos."
            >
              <View style={styles.metricGrid}>
                {primaryCalculations.map((calculation) => (
                  <View
                    key={calculation.code}
                    style={[
                      styles.metricItem,
                      styles.metricCard,
                      { backgroundColor: aurora.surface2, borderColor: aurora.border },
                    ]}
                  >
                    <Text style={[styles.metricLabel, { color: aurora.muted }]}>
                      {calculation.label}
                    </Text>
                    <Text style={[styles.metricValue, { color: aurora.text }]}>
                      {formatCalculationValue(
                        calculation.calculation,
                        measurementPreference,
                      )}
                    </Text>
                    {calculation.supportText ? (
                      <Text style={[styles.metricHint, { color: aurora.faint }]}>
                        {calculation.supportText}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            </AuroraSectionCard>
          ) : null}

          {idealWeightChart ? (
            <AuroraSectionCard
              title={IDEAL_WEIGHT_SECTION_LABEL}
              description="Tomamos varias referencias para darte un rango orientativo."
            >
              <View style={styles.idealGrid}>
                {idealWeightPatientValue ? (
                  <View
                    style={[
                      styles.idealItem,
                      styles.idealCard,
                      { backgroundColor: aurora.surface2, borderColor: aurora.border },
                    ]}
                  >
                    <Text style={[styles.idealLabel, { color: aurora.faint }]}>
                      Tu peso actual
                    </Text>
                    <Text style={[styles.idealValue, { color: aurora.text }]}>
                      {idealWeightPatientValue.value}
                      {idealWeightPatientValue.unit ? (
                        <Text style={[styles.idealUnit, { color: aurora.faint }]}>
                          {' '}
                          {idealWeightPatientValue.unit}
                        </Text>
                      ) : null}
                    </Text>
                  </View>
                ) : null}

                {idealWeightRangeValue ? (
                  <View
                    style={[
                      styles.idealItem,
                      styles.idealCard,
                      { backgroundColor: violet.soft, borderColor: violet.line },
                    ]}
                  >
                    <Text style={[styles.idealLabel, { color: violet.ink }]}>
                      Rango estimado
                    </Text>
                    <Text style={[styles.idealValue, { color: aurora.text }]}>
                      {idealWeightRangeValue.value}
                      {idealWeightRangeValue.unit ? (
                        <Text style={[styles.idealUnit, { color: aurora.faint }]}>
                          {' '}
                          {idealWeightRangeValue.unit}
                        </Text>
                      ) : null}
                    </Text>
                  </View>
                ) : null}

                {idealWeightAverageValue ? (
                  <View
                    style={[
                      styles.idealItem,
                      styles.idealCard,
                      { backgroundColor: aurora.surface2, borderColor: aurora.border },
                    ]}
                  >
                    <Text style={[styles.idealLabel, { color: aurora.faint }]}>
                      Promedio de referencia
                    </Text>
                    <Text style={[styles.idealValue, { color: aurora.text }]}>
                      {idealWeightAverageValue.value}
                      {idealWeightAverageValue.unit ? (
                        <Text style={[styles.idealUnit, { color: aurora.faint }]}>
                          {' '}
                          {idealWeightAverageValue.unit}
                        </Text>
                      ) : null}
                    </Text>
                  </View>
                ) : null}
              </View>

              {idealWeightEntries.length > 0 ? (
                <View style={styles.formulaSection}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showIdealWeightFormulas }}
                    onPress={() =>
                      setShowIdealWeightFormulas(
                        (currentState) => !currentState,
                      )
                    }
                    style={styles.expandButton}
                  >
                    <Text style={[styles.expandText, { color: violet.ink }]}>
                      {showIdealWeightFormulas
                        ? 'Ocultar fórmulas usadas'
                        : 'Ver fórmulas usadas'}
                    </Text>
                    <Ionicons
                      name={
                        showIdealWeightFormulas
                          ? 'chevron-up-outline'
                          : 'chevron-down-outline'
                      }
                      size={16}
                      color={violet.ink}
                    />
                  </Pressable>

                  {showIdealWeightFormulas ? (
                    <View style={styles.formulaList}>
                      {idealWeightEntries.map((entry, index) => {
                        const displayValue = getDisplayMeasurement(
                          entry.value,
                          idealWeightChart.unit,
                          measurementPreference,
                          1,
                        );
                        const deltaCopy = getDeltaCopy(
                          entry.deltaFromPatient,
                          idealWeightChart.unit,
                          measurementPreference,
                        );

                        return (
                          <View
                            key={entry.key}
                            style={[
                              styles.formulaCard,
                              {
                                backgroundColor: aurora.surface2,
                                borderColor: aurora.border,
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.formulaDot,
                                {
                                  backgroundColor:
                                    formulaDotColors[
                                      index % formulaDotColors.length
                                    ],
                                },
                              ]}
                            />
                            <View style={styles.formulaCopy}>
                              <Text style={[styles.formulaLabel, { color: aurora.text }]}>
                                {entry.label}
                              </Text>
                              {deltaCopy ? (
                                <Text style={[styles.formulaDelta, { color: aurora.faint }]}>
                                  {deltaCopy}
                                </Text>
                              ) : null}
                            </View>
                            <Text style={[styles.formulaValue, { color: aurora.text }]}>
                              {displayValue.value}
                              {displayValue.unit ? (
                                <Text style={[styles.formulaUnit, { color: aurora.faint }]}>
                                  {' '}
                                  {displayValue.unit}
                                </Text>
                              ) : null}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </AuroraSectionCard>
          ) : null}

          {unavailableCalculations.length > 0 ? (
            <AuroraSectionCard
              title="No pudimos estimar todavía"
              description="Agrega estas medidas en futuras mediciones para completar más indicadores."
            >
              <View style={styles.unavailableList}>
                {unavailableCalculations.map((calculation) => (
                  <AuroraCallout
                    key={calculation.key}
                    variant="dashed"
                    tone="violet"
                    icon="add-outline"
                    title={calculation.label}
                    text={`Para estimarlo faltó capturar: ${calculation.missingFieldLabels.join(', ')}.`}
                  />
                ))}
              </View>
            </AuroraSectionCard>
          ) : null}

          {observationWarnings.length > 0 ? (
            <AuroraSectionCard
              title="Observaciones"
              description="Estos puntos ayudan a interpretar mejor tu registro."
            >
              <View style={styles.warningList}>
                {observationWarnings.map((warning) => (
                  <AuroraCallout
                    key={`${warning.calculation}-${warning.code}`}
                    tone="amber"
                    icon="warning-outline"
                    title={warning.label}
                    text={warning.message}
                  />
                ))}
              </View>
            </AuroraSectionCard>
          ) : null}

          <View style={styles.sectionIntro}>
            <Text style={[styles.introTitle, { color: aurora.text }]}>
              Medidas registradas
            </Text>
            <Text style={[styles.introDescription, { color: aurora.faint }]}>
              Estas son las medidas guardadas en este registro.
            </Text>
          </View>

          {DETAIL_MEASUREMENT_SECTIONS.map((section) => {
            const rows = section.fields
              .map((field) => {
                const value = detail.measurement[field.key];
                const numericValue = parseMeasurementNumber(value);

                if (numericValue === null) {
                  return null;
                }

                const convertedValue = convertMeasurementUnitValue(
                  numericValue,
                  field.unit,
                  measurementPreference,
                );

                return {
                  key: field.key,
                  label: field.label,
                  value: formatMeasurementNumber(
                    convertedValue.value,
                    convertedValue.unit === '%' ? 1 : 1,
                  ),
                  unit: convertedValue.unit ?? undefined,
                };
              })
              .filter(Boolean) as {
              key: string;
              label: string;
              value: string;
              unit?: string;
            }[];

            if (rows.length === 0) {
              return null;
            }

            return (
              <AuroraSectionCard
                key={section.title}
                title={section.title}
                description={section.description}
              >
                <AuroraDataRows rows={rows} style={styles.rows} />
              </AuroraSectionCard>
            );
          })}
        </ScrollView>
      )}

      <AuroraSheetFooter variant="glass">
        <AuroraButton
          label="Cerrar"
          variant="outline"
          tone="neutral"
          height={54}
          onPress={onClose}
          style={styles.close}
        />
        <AuroraButton
          label="Editar"
          icon="create-outline"
          tone="violet"
          height={54}
          onPress={onEdit}
          disabled={isLoading || !detail}
          style={styles.edit}
        />
      </AuroraSheetFooter>
    </AuroraSheet>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  eyebrow: {
    paddingHorizontal: 18,
    paddingTop: 2,
  },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 32,
    paddingTop: 60,
  },
  stateIcon: {
    marginBottom: 12,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
  },
  stateTitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    gap: 14,
    padding: 16,
    paddingBottom: 24,
  },
  summaryText: {
    marginTop: 12,
    fontSize: 13.5,
    lineHeight: 20,
  },
  callout: {
    marginTop: 12,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 8,
    marginTop: 14,
  },
  metricItem: {
    flexBasis: '48%',
    flexGrow: 1,
  },
  metricCard: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  metricLabel: {
    ...auroraFont('bold'),
    fontSize: 12,
    lineHeight: 16,
  },
  metricValue: {
    ...auroraFont('extrabold'),
    marginTop: 6,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.2,
  },
  metricUnit: {
    ...auroraFont('bold'),
    fontSize: 12,
  },
  metricHint: {
    ...auroraFont('medium'),
    marginTop: 6,
    fontSize: 11.5,
    lineHeight: 16,
  },
  idealGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 14,
  },
  idealItem: {
    flex: 1,
  },
  idealCard: {
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  idealLabel: {
    ...auroraFont('bold'),
    fontSize: 11,
    lineHeight: 15,
  },
  idealValue: {
    ...auroraFont('extrabold'),
    marginTop: 4,
    fontSize: 16,
    lineHeight: 20,
  },
  idealUnit: {
    ...auroraFont('bold'),
    fontSize: 11,
  },
  formulaSection: {
    marginTop: 12,
  },
  expandButton: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  expandText: {
    ...auroraFont('extrabold'),
    fontSize: 13.5,
  },
  formulaList: {
    gap: 6,
    marginTop: 2,
  },
  formulaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  formulaDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  formulaCopy: {
    flex: 1,
    minWidth: 0,
  },
  formulaLabel: {
    ...auroraFont('extrabold'),
    fontSize: 13.5,
    lineHeight: 18,
  },
  formulaDelta: {
    ...auroraFont('medium'),
    marginTop: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  formulaValue: {
    ...auroraFont('extrabold'),
    fontSize: 15,
  },
  formulaUnit: {
    ...auroraFont('bold'),
    fontSize: 11,
  },
  unavailableList: {
    gap: 6,
    marginTop: 12,
  },
  warningList: {
    gap: 10,
    marginTop: 12,
  },
  sectionIntro: {
    marginTop: 2,
    marginBottom: 2,
  },
  introTitle: {
    ...auroraFont('extrabold'),
    fontSize: 16,
    lineHeight: 21,
  },
  introDescription: {
    ...auroraFont('medium'),
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 18,
  },
  rows: {
    marginTop: 6,
  },
  close: {
    flex: 1,
  },
  edit: {
    flex: 1.4,
  },
});
