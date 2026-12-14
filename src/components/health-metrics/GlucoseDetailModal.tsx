import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AuroraButton,
  AuroraCallout,
  AuroraDataRows,
  AuroraSectionCard,
  AuroraSheet,
  AuroraSheetFooter,
  AuroraSheetHeader,
  IconBadge,
} from '../aurora';
import { GLUCOSE_CONTEXT_LABELS } from '../../constants/healthMetrics';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';
import type { GlucoseContext, GlucoseRecord } from '../../types';
import {
  formatMeasurementNumber,
  parseMeasurementNumber,
} from '../../utils/measurements';
import {
  formatGlucoseRecordedAt,
  hasAdditionalHealthMetrics,
} from '../../utils/healthMetrics';

interface GlucoseDetailModalProps {
  visible: boolean;
  record: GlucoseRecord | null;
  isLoading: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const HERO_TEXT = '#fff8ef';
const HERO_SOFT = 'rgba(255, 248, 239, 0.85)';

const GLUCOSE_SCALE_MIN = 40;
const GLUCOSE_SCALE_MAX = 200;

const glucosePercent = (value: number) =>
  Math.max(
    0,
    Math.min(
      100,
      ((value - GLUCOSE_SCALE_MIN) /
        (GLUCOSE_SCALE_MAX - GLUCOSE_SCALE_MIN)) *
        100,
    ),
  );

type GlucoseReference = { min: number; max: number; note: string };

const GLUCOSE_REFERENCES: Partial<Record<GlucoseContext, GlucoseReference>> = {
  ayuno: { min: 70, max: 100, note: 'En rango 70–100 en ayuno' },
  posprandial: {
    min: 70,
    max: 140,
    note: 'En rango: menos de 140 después de comer',
  },
};

export const GlucoseDetailModal: React.FC<GlucoseDetailModalProps> = ({
  visible,
  record,
  isLoading,
  isDeleting,
  onClose,
  onEdit,
  onDelete,
}) => {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();

  const mixedRecord = hasAdditionalHealthMetrics(record);
  const oxygenValue = parseMeasurementNumber(record?.oxygen_saturation_pct);
  const additionalMetrics = useMemo(() => {
    if (!record) {
      return [];
    }

    const metrics: { label: string; value: string }[] = [];

    if (record.systolic_mmhg !== null || record.diastolic_mmhg !== null) {
      metrics.push({
        label: 'Presión arterial',
        value:
          record.systolic_mmhg !== null && record.diastolic_mmhg !== null
            ? `${record.systolic_mmhg}/${record.diastolic_mmhg} mmHg`
            : 'Registro parcial',
      });
    }

    if (record.heart_rate_bpm !== null) {
      metrics.push({
        label: 'Frecuencia cardíaca',
        value: `${record.heart_rate_bpm} bpm`,
      });
    }

    if (oxygenValue !== null) {
      metrics.push({
        label: 'Saturación de oxígeno',
        value: `${formatMeasurementNumber(oxygenValue, 1)} %`,
      });
    }

    return metrics;
  }, [oxygenValue, record]);

  const displayValue = record?.glucose_mg_dl
    ? formatMeasurementNumber(record.glucose_mg_dl, 0)
    : '--';
  const displayContext = record?.glucose_context
    ? GLUCOSE_CONTEXT_LABELS[record.glucose_context]
    : 'Sin contexto';

  const amber = aurora.tones.amber;
  const numericValue = parseMeasurementNumber(record?.glucose_mg_dl);
  const reference =
    record && record.glucose_context
      ? GLUCOSE_REFERENCES[record.glucose_context]
      : undefined;
  const inRange =
    reference && numericValue !== null
      ? numericValue >= reference.min && numericValue <= reference.max
      : null;
  const rangeNote = !reference
    ? 'Las lecturas casuales no tienen un rango de referencia fijo.'
    : inRange
      ? reference.note
      : `Fuera del rango ${reference.min}–${reference.max}`;
  const readAt = record ? formatGlucoseRecordedAt(record.recorded_at, 'long') : 'Sin fecha';

  return (
    <AuroraSheet
      visible={visible}
      onClose={onClose}
      topInset={insets.top + 12}
      backgroundColor={aurora.ground}
      accessibilityLabel="Detalle de glucosa"
    >
      <AuroraSheetHeader
        title="Detalle de glucosa"
        subtitle={record ? readAt : 'Detalle del registro'}
        onClose={onClose}
        leading={<IconBadge icon="flame-outline" tone="amber" variant="solid" size={44} />}
      />

      {isLoading ? (
        <View style={styles.state}>
          <ActivityIndicator color={amber.tone} />
          <Text style={[styles.stateText, auroraFont('medium'), { color: aurora.muted }]}>
            Cargando detalle...
          </Text>
        </View>
      ) : !record ? (
        <View style={styles.state}>
          <Ionicons name="alert-circle-outline" size={40} color={aurora.faint} />
          <Text style={[styles.stateText, auroraFont('medium'), { color: aurora.muted }]}>
            No fue posible cargar el detalle de este registro.
          </Text>
        </View>
      ) : (
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={styles.hero}
            accessible
            accessibilityLabel={`Última lectura: ${displayValue} mg/dL en ${displayContext.toLowerCase()}, ${readAt}`}
          >
            <LinearGradient
              colors={amber.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroGlow} />
            <Text
              style={[styles.heroEyebrow, auroraType.label, { color: HERO_SOFT }]}
            >
              Última lectura
            </Text>
            <Text style={[styles.heroValue, auroraFont('extrabold'), { color: HERO_TEXT }]}>
              {displayValue}
              <Text
                style={[styles.heroUnit, auroraFont('extrabold'), { color: HERO_SOFT }]}
              >
                {' '}
                mg/dL
              </Text>
            </Text>
            <View style={styles.heroMeta}>
              <View style={styles.heroChip}>
                <Text
                  style={[styles.heroChipText, auroraFont('extrabold'), { color: HERO_TEXT }]}
                >
                  {displayContext}
                </Text>
              </View>
              <Text
                style={[styles.heroDate, auroraFont('semibold'), { color: HERO_SOFT }]}
              >
                {formatGlucoseRecordedAt(record.recorded_at, 'short')}
              </Text>
            </View>

            <View
              style={styles.heroGauge}
              importantForAccessibility="no-hide-descendants"
            >
              <View style={styles.heroGaugeTrack} />
              {reference ? (
                <View
                  style={[
                    styles.heroGaugeBand,
                    {
                      left: `${glucosePercent(reference.min)}%`,
                      width: `${
                        glucosePercent(reference.max) - glucosePercent(reference.min)
                      }%`,
                    },
                  ]}
                />
              ) : null}
              {numericValue !== null ? (
                <View
                  style={[
                    styles.heroGaugeMarker,
                    {
                      left: `${glucosePercent(numericValue)}%`,
                      backgroundColor: amber.gradient[0],
                    },
                  ]}
                />
              ) : null}
            </View>
            <View style={styles.heroScale}>
              <Text style={[styles.heroScaleEnd, auroraFont('bold'), { color: HERO_SOFT }]}>
                {GLUCOSE_SCALE_MIN}
              </Text>
              <Text style={[styles.heroScaleNote, auroraFont('bold'), { color: HERO_SOFT }]}>
                {rangeNote}
              </Text>
              <Text style={[styles.heroScaleEnd, auroraFont('bold'), { color: HERO_SOFT }]}>
                {GLUCOSE_SCALE_MAX}
              </Text>
            </View>
          </View>

          {record.notes ? (
            <AuroraSectionCard title="Notas">
              <Text style={[styles.notesText, auroraFont('medium'), { color: aurora.muted }]}>
                {record.notes}
              </Text>
            </AuroraSectionCard>
          ) : null}

          {additionalMetrics.length > 0 ? (
            <AuroraSectionCard
              title="Otras métricas del registro"
              description="Este registro también incluye otros datos clínicos."
            >
              <AuroraDataRows
                rows={additionalMetrics.map((metric) => ({
                  key: metric.label,
                  label: metric.label,
                  value: metric.value,
                }))}
                style={styles.metricList}
              />
            </AuroraSectionCard>
          ) : null}

          {mixedRecord ? (
            <View
              accessible
              accessibilityLabel="Eliminación bloqueada: no puedes eliminar este registro desde la app porque también incluye otras métricas clínicas."
            >
              <AuroraCallout
                tone="amber"
                icon="warning-outline"
                title="Eliminación bloqueada"
                text="No puedes eliminar este registro desde la app porque también incluye otras métricas clínicas."
              />
            </View>
          ) : null}
        </ScrollView>
      )}

      <AuroraSheetFooter>
        <AuroraButton
          label="Cerrar"
          variant="outline"
          tone="neutral"
          height={54}
          onPress={onClose}
          style={styles.footerButton}
        />
        <AuroraButton
          label="Editar"
          icon="create-outline"
          variant="soft"
          tone="violet"
          height={54}
          onPress={onEdit}
          disabled={!record || isLoading}
          style={styles.footerButton}
        />
        <AuroraButton
          label="Eliminar"
          icon="trash-outline"
          variant="soft"
          tone="rose"
          height={54}
          onPress={onDelete}
          loading={isDeleting}
          disabled={!record || isLoading || mixedRecord}
          style={[
            styles.footerButton,
            mixedRecord ? { backgroundColor: aurora.surface3, borderColor: aurora.border } : null,
          ]}
        />
      </AuroraSheetFooter>
    </AuroraSheet>
  );
};

const styles = StyleSheet.create({
  content: {
    flex: 1,
  },
  contentContainer: {
    gap: 12,
    padding: 16,
    paddingBottom: 28,
  },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
  },
  stateText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  hero: {
    position: 'relative',
    overflow: 'hidden',
    padding: 20,
    borderRadius: 28,
  },
  heroGlow: {
    position: 'absolute',
    right: -60,
    top: -80,
    width: 240,
    height: 220,
    borderRadius: 120,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  heroEyebrow: {
    position: 'relative',
    fontSize: 11,
    lineHeight: 15,
  },
  heroValue: {
    position: 'relative',
    marginTop: 6,
    fontSize: 64,
    lineHeight: 66,
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: {
    fontSize: 18,
    letterSpacing: 0,
  },
  heroMeta: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  heroChip: {
    height: 26,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  heroChipText: {
    fontSize: 13,
  },
  heroDate: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  heroGauge: {
    position: 'relative',
    height: 26,
    marginTop: 16,
  },
  heroGaugeTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 9,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  heroGaugeBand: {
    position: 'absolute',
    top: 9,
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
  },
  heroGaugeMarker: {
    position: 'absolute',
    top: 2,
    width: 22,
    height: 22,
    marginLeft: -11,
    borderRadius: 11,
    borderWidth: 5,
    borderColor: '#ffffff',
  },
  heroScale: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  heroScaleEnd: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  heroScaleNote: {
    flexShrink: 1,
    fontSize: 11.5,
    textAlign: 'center',
  },
  notesText: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
  },
  metricList: {
    marginTop: 12,
  },
  footerButton: {
    flex: 1,
  },
});
