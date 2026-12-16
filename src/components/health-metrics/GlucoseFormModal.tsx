import React, { useEffect, useMemo, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AuroraButton,
  AuroraSectionCard,
  AuroraSheet,
  AuroraSheetFooter,
  AuroraSheetHeader,
  AuroraTextField,
  IconBadge,
} from '../aurora';
import {
  GLUCOSE_CONTEXT_LABELS,
  GLUCOSE_CONTEXT_OPTIONS,
} from '../../constants/healthMetrics';
import { auroraFont, useAurora } from '../../theme/aurora';
import type {
  CreateOwnGlucosePayload,
  GlucoseContext,
  GlucoseRecord,
} from '../../types';
import {
  getTodayDateInput,
  isValidMeasurementDateInput,
  parseMeasurementNumber,
} from '../../utils/measurements';
import {
  buildRecordedAtFromInputs,
  getCurrentTimeInput,
  isValidTimeInput,
  splitRecordedAtToLocalInputs,
} from '../../utils/healthMetrics';

type GlucoseFormState = {
  date: string;
  time: string;
  glucose: string;
  context: GlucoseContext;
  notes: string;
};

interface GlucoseFormModalProps {
  visible: boolean;
  isSubmitting: boolean;
  initialRecord?: GlucoseRecord | null;
  submissionError?: string | null;
  onClearSubmissionError?: () => void;
  onClose: () => void;
  onSubmit: (payload: CreateOwnGlucosePayload) => Promise<void>;
}

const createInitialFormState = (
  record?: GlucoseRecord | null,
): GlucoseFormState => {
  const { dateInput, timeInput } = splitRecordedAtToLocalInputs(
    record?.recorded_at,
  );

  return {
    date: dateInput || getTodayDateInput(),
    time: timeInput || getCurrentTimeInput(),
    glucose:
      record?.glucose_mg_dl !== null && record?.glucose_mg_dl !== undefined
        ? `${record.glucose_mg_dl}`
        : '',
    context: record?.glucose_context ?? 'ayuno',
    notes: record?.notes ?? '',
  };
};

/** Copy shown under each context choice on the board. Display only; the values are unchanged. */
const CONTEXT_HINTS: Record<GlucoseContext, string> = {
  ayuno: '8 h sin comer',
  posprandial: '2 h tras comer',
  casual: 'Cualquier hora',
};

type GlucoseBand = {
  min: number;
  max: number;
  inRange: string;
  outOfRange: string;
};

const GLUCOSE_BANDS: Partial<Record<GlucoseContext, GlucoseBand>> = {
  ayuno: {
    min: 70,
    max: 100,
    inRange: 'En rango 70–100 en ayuno',
    outOfRange: 'Fuera del rango de ayuno (70–100)',
  },
  posprandial: {
    min: 70,
    max: 140,
    inRange: 'En rango: menos de 140 después de comer',
    outOfRange: 'Por encima de 140 después de comer',
  },
};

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

/** Presentational gauge data derived from what is already typed in the form. */
const getGlucoseGauge = (raw: string, context: GlucoseContext) => {
  const trimmed = raw.trim();
  const numeric = /^\d+$/.test(trimmed) ? parseInt(trimmed, 10) : null;
  const invalid = trimmed.length > 0 && !(numeric !== null && numeric > 0);
  const band = GLUCOSE_BANDS[context];
  const inBand = band && numeric !== null ? numeric >= band.min && numeric <= band.max : null;

  let note: string;
  let noteTone: 'rose' | 'faint' | 'emerald' | 'amber';
  if (invalid) {
    note = 'La glucosa debe ser un entero positivo en mg/dL.';
    noteTone = 'rose';
  } else if (numeric === null) {
    note = band
      ? `Referencia: ${band.inRange.replace('En rango', '').replace(/^[:\s]+/, '')}.`
      : 'Las lecturas casuales no tienen un rango de referencia fijo.';
    noteTone = 'faint';
  } else if (!band) {
    note = 'Las lecturas casuales no tienen un rango de referencia fijo.';
    noteTone = 'faint';
  } else if (inBand) {
    note = band.inRange;
    noteTone = 'emerald';
  } else {
    note = `${band.outOfRange}. Tu profesional verá la lectura con su contexto.`;
    noteTone = 'amber';
  }

  return {
    note,
    noteTone,
    hasBand: Boolean(band),
    hasValue: numeric !== null && !invalid,
    bandLeft: band ? glucosePercent(band.min) : 0,
    bandWidth: band ? glucosePercent(band.max) - glucosePercent(band.min) : 0,
    markerLeft: numeric !== null ? glucosePercent(numeric) : 0,
    markerTone: (invalid
      ? 'rose'
      : inBand === false
        ? 'amber'
        : band
          ? 'emerald'
          : 'violet') as 'rose' | 'amber' | 'emerald' | 'violet',
  } as const;
};

export const GlucoseFormModal: React.FC<GlucoseFormModalProps> = ({
  visible,
  isSubmitting,
  initialRecord = null,
  submissionError = null,
  onClearSubmissionError,
  onClose,
  onSubmit,
}) => {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const [formState, setFormState] = useState<GlucoseFormState>(
    createInitialFormState(initialRecord),
  );

  useEffect(() => {
    if (!visible) {
      setFormState(createInitialFormState(null));
      return;
    }

    setFormState(createInitialFormState(initialRecord));
  }, [initialRecord, visible]);

  const title = initialRecord ? 'Editar glucosa' : 'Registrar glucosa';
  const subtitle = initialRecord
    ? 'Actualiza la lectura para mantener el seguimiento al día.'
    : 'Comparte tu lectura para que tu nutriólogo vea la tendencia real.';

  const payload = useMemo(() => {
    const recordedAt = buildRecordedAtFromInputs(formState.date, formState.time);
    const parsedGlucose = parseMeasurementNumber(formState.glucose);

    if (
      !recordedAt ||
      parsedGlucose === null ||
      !Number.isInteger(parsedGlucose) ||
      parsedGlucose <= 0
    ) {
      return null;
    }

    return {
      recorded_at: recordedAt,
      glucose_mg_dl: parsedGlucose,
      glucose_context: formState.context,
      notes: formState.notes.trim() ? formState.notes.trim() : null,
    } satisfies CreateOwnGlucosePayload;
  }, [formState]);

  const handleChangeField = (field: keyof GlucoseFormState, value: string) => {
    onClearSubmissionError?.();
    setFormState((currentState) => ({
      ...currentState,
      [field]: value,
    }));
  };

  const handleSubmit = async () => {
    onClearSubmissionError?.();

    if (!isValidMeasurementDateInput(formState.date.trim())) {
      Alert.alert('Fecha inválida', 'Captura la fecha en formato YYYY-MM-DD.');
      return;
    }

    if (!isValidTimeInput(formState.time.trim())) {
      Alert.alert('Hora inválida', 'Captura la hora en formato HH:mm.');
      return;
    }

    const parsedGlucose = parseMeasurementNumber(formState.glucose);

    if (
      parsedGlucose === null ||
      !Number.isInteger(parsedGlucose) ||
      parsedGlucose <= 0
    ) {
      Alert.alert(
        'Dato inválido',
        'La glucosa debe ser un entero positivo en mg/dL.',
      );
      return;
    }

    if (!payload) {
      Alert.alert(
        'Dato inválido',
        'No fue posible construir la fecha y hora del registro.',
      );
      return;
    }

    await onSubmit(payload);
  };

  const amber = aurora.tones.amber;
  const gauge = getGlucoseGauge(formState.glucose, formState.context);
  const noteColor =
    gauge.noteTone === 'faint' ? aurora.faint : aurora.tones[gauge.noteTone].ink;

  return (
    <AuroraSheet
      visible={visible}
      onClose={onClose}
      topInset={insets.top + 12}
      backgroundColor={aurora.ground}
      accessibilityLabel={title}
    >
      <AuroraSheetHeader
        title={title}
        subtitle={subtitle}
        onClose={onClose}
        leading={<IconBadge icon="flame-outline" tone="amber" variant="solid" size={44} />}
      />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <AuroraSectionCard
          title="Lectura"
          description="Registra la fecha, hora y valor exacto en mg/dL."
        >
          <AuroraTextField
            label="Glucosa (mg/dL)"
            size="hero"
            unit="mg/dL"
            tone="amber"
            value={formState.glucose}
            onChangeText={(value) => handleChangeField('glucose', value)}
            placeholder="95"
            keyboardType="numeric"
            accessibilityLabel="Glucosa (mg/dL)"
          />

          <View
            style={styles.gauge}
            importantForAccessibility="no-hide-descendants"
          >
            <View style={[styles.gaugeTrack, { backgroundColor: aurora.surface3 }]} />
            {gauge.hasBand ? (
              <View
                style={[
                  styles.gaugeBand,
                  {
                    left: `${gauge.bandLeft}%`,
                    width: `${gauge.bandWidth}%`,
                    backgroundColor: aurora.tones.emerald.tone,
                  },
                ]}
              />
            ) : null}
            {gauge.hasValue ? (
              <View
                style={[
                  styles.gaugeMarker,
                  {
                    left: `${gauge.markerLeft}%`,
                    backgroundColor: aurora.surface,
                    borderColor: aurora.tones[gauge.markerTone].tone,
                  },
                ]}
              />
            ) : null}
          </View>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.gaugeNote,
              auroraFont('bold'),
              { color: noteColor },
            ]}
          >
            {gauge.note}
          </Text>

          <View style={styles.dateTimeRow}>
            <AuroraTextField
              label="Fecha"
              icon="calendar-outline"
              tone="amber"
              value={formState.date}
              onChangeText={(value) => handleChangeField('date', value)}
              placeholder="2026-03-30"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel={`Fecha de la lectura: ${formState.date}. Cambiar`}
              style={styles.dateField}
            />
            <AuroraTextField
              label="Hora"
              icon="time-outline"
              tone="amber"
              value={formState.time}
              onChangeText={(value) => handleChangeField('time', value)}
              placeholder="08:30"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel={`Hora de la lectura: ${formState.time || 'sin hora'}`}
              style={styles.timeField}
            />
          </View>
        </AuroraSectionCard>

        <AuroraSectionCard
          title="Contexto"
          description="Elige el momento clínico de la lectura."
        >
          <View
            style={styles.contextGrid}
            accessibilityRole="radiogroup"
            accessibilityLabel="Contexto"
          >
            {GLUCOSE_CONTEXT_OPTIONS.map((option) => {
              const isSelected = option.value === formState.context;
              const hint = CONTEXT_HINTS[option.value];

              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={`${option.label}, ${hint}`}
                  onPress={() => handleChangeField('context', option.value)}
                  style={({ pressed }) => [
                    styles.contextChip,
                    isSelected
                      ? {
                          borderColor: amber.tone,
                          boxShadow: `0px 12px 22px -14px ${amber.tone}`,
                        }
                      : {
                          backgroundColor: aurora.surface2,
                          borderColor: aurora.borderStrong,
                        },
                    { transform: [{ scale: pressed ? 0.97 : 1 }] },
                  ]}
                >
                  {isSelected ? (
                    <LinearGradient
                      colors={amber.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.contextLabel,
                      auroraFont('extrabold'),
                      { color: isSelected ? aurora.onTone : aurora.text },
                    ]}
                  >
                    {option.label}
                  </Text>
                  <Text
                    style={[
                      styles.contextHint,
                      auroraFont('semibold'),
                      {
                        color: isSelected
                          ? 'rgba(255, 255, 255, 0.82)'
                          : aurora.faint,
                      },
                    ]}
                  >
                    {hint}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </AuroraSectionCard>

        <AuroraSectionCard title="Notas">
          <AuroraTextField
            multiline
            tone="amber"
            accessibilityLabel="Notas"
            value={formState.notes}
            onChangeText={(value) => handleChangeField('notes', value)}
            placeholder={`Ej. ${GLUCOSE_CONTEXT_LABELS[formState.context].toLowerCase()}, sin síntomas, después de caminar.`}
            style={styles.notes}
          />
        </AuroraSectionCard>
      </ScrollView>

      <AuroraSheetFooter variant="glass" error={submissionError}>
        <AuroraButton
          label="Cancelar"
          variant="outline"
          tone="neutral"
          height={54}
          onPress={onClose}
          style={styles.cancel}
        />
        <AuroraButton
          label={initialRecord ? 'Guardar cambios' : 'Guardar glucosa'}
          icon="checkmark"
          tone="amber"
          height={54}
          loading={isSubmitting}
          onPress={() => void handleSubmit()}
          style={styles.save}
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
    gap: 14,
    padding: 16,
    paddingBottom: 28,
  },
  gauge: {
    position: 'relative',
    height: 28,
    marginTop: 10,
  },
  gaugeTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 10,
    height: 8,
    borderRadius: 4,
  },
  gaugeBand: {
    position: 'absolute',
    top: 10,
    height: 8,
  },
  gaugeMarker: {
    position: 'absolute',
    top: 3,
    width: 22,
    height: 22,
    marginLeft: -11,
    borderRadius: 11,
    borderWidth: 5,
  },
  gaugeNote: {
    marginTop: 6,
    fontSize: 12.5,
    lineHeight: 18,
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  dateField: {
    flex: 1.35,
  },
  timeField: {
    flex: 1,
  },
  contextGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
  },
  contextChip: {
    flex: 1,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  contextLabel: {
    fontSize: 14,
    lineHeight: 18,
  },
  contextHint: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  notes: {
    marginTop: 10,
  },
  cancel: {
    flex: 1,
  },
  save: {
    flex: 1.5,
  },
});
