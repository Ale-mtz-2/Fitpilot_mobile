import type { GlucoseRecord } from '../types/healthMetrics';
import { getTodayDateInput, isValidMeasurementDateInput } from './measurements';

const longDateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const shortDateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const TIME_INPUT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const padNumber = (value: number) => value.toString().padStart(2, '0');

const parseRecordedAt = (value?: string | null) => {
  if (!value) {
    return null;
  }

  const parsedDate = new Date(value);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
};

export const getCurrentTimeInput = () => {
  const now = new Date();
  return `${padNumber(now.getHours())}:${padNumber(now.getMinutes())}`;
};

export const isValidTimeInput = (value: string) =>
  TIME_INPUT_REGEX.test(value.trim());

export const buildRecordedAtFromInputs = (
  dateInput: string,
  timeInput: string,
) => {
  const normalizedDateInput = dateInput.trim();
  const normalizedTimeInput = timeInput.trim();

  if (
    !isValidMeasurementDateInput(normalizedDateInput) ||
    !isValidTimeInput(normalizedTimeInput)
  ) {
    return null;
  }

  const [year, month, day] = normalizedDateInput
    .split('-')
    .map((segment) => Number.parseInt(segment, 10));
  const [hours, minutes] = normalizedTimeInput
    .split(':')
    .map((segment) => Number.parseInt(segment, 10));

  return new Date(year, month - 1, day, hours, minutes, 0, 0).toISOString();
};

export const splitRecordedAtToLocalInputs = (value?: string | null) => {
  const parsedDate = parseRecordedAt(value);

  if (!parsedDate) {
    return {
      dateInput: getTodayDateInput(),
      timeInput: getCurrentTimeInput(),
    };
  }

  return {
    dateInput: `${parsedDate.getFullYear()}-${padNumber(parsedDate.getMonth() + 1)}-${padNumber(parsedDate.getDate())}`,
    timeInput: `${padNumber(parsedDate.getHours())}:${padNumber(parsedDate.getMinutes())}`,
  };
};

export const formatGlucoseRecordedAt = (
  value?: string | null,
  variant: 'long' | 'short' = 'long',
) => {
  const parsedDate = parseRecordedAt(value);

  if (!parsedDate) {
    return 'Sin fecha';
  }

  return variant === 'long'
    ? longDateTimeFormatter.format(parsedDate)
    : shortDateTimeFormatter.format(parsedDate);
};

export const hasAdditionalHealthMetrics = (
  record?:
    | Pick<
        GlucoseRecord,
        | 'systolic_mmhg'
        | 'diastolic_mmhg'
        | 'heart_rate_bpm'
        | 'oxygen_saturation_pct'
      >
    | null,
) =>
  Boolean(
    record &&
      (
        record.systolic_mmhg !== null ||
        record.diastolic_mmhg !== null ||
        record.heart_rate_bpm !== null ||
        record.oxygen_saturation_pct !== null
      ),
  );

export type GlucoseRangeStatus = {
  key: 'low' | 'in_range' | 'high';
  label: string;
  /** Límites del rango de referencia para el contexto, en mg/dL. */
  min: number;
  max: number;
};

// Rangos de referencia habituales: en ayuno 70–99 mg/dL; después de comer, por debajo de 140.
// Una lectura casual no tiene un rango claro, así que no se califica.
const GLUCOSE_REFERENCE_RANGES: Partial<Record<NonNullable<GlucoseRecord['glucose_context']>, { min: number; max: number; label: string }>> = {
  ayuno: { min: 70, max: 99, label: 'Rango en ayuno 70–99' },
  posprandial: { min: 70, max: 139, label: 'Rango posprandial 70–139' },
};

export const getGlucoseReferenceRange = (context?: GlucoseRecord['glucose_context']) =>
  context ? (GLUCOSE_REFERENCE_RANGES[context] ?? null) : null;

export const getGlucoseRangeStatus = (
  value: number | null | undefined,
  context?: GlucoseRecord['glucose_context'],
): GlucoseRangeStatus | null => {
  const range = getGlucoseReferenceRange(context);
  if (!range || value == null || !Number.isFinite(value)) {
    return null;
  }
  if (value < range.min) {
    return { key: 'low', label: 'Bajo', min: range.min, max: range.max };
  }
  if (value > range.max) {
    return { key: 'high', label: 'Alto', min: range.min, max: range.max };
  }
  return { key: 'in_range', label: 'En rango', min: range.min, max: range.max };
};
