import type { ClientDietPortion } from '../types';

export type DietPortionDisplayItem = {
  key: 'grams' | 'household' | 'equivalents';
  label: string;
  value: string;
};

const GRAM_ONLY_PATTERN = /(^|\s)(g|gr|gramo|gramos)$/i;
const FRACTION_TEXT_PATTERN = /^\d+\s+\d+\/\d+\b|^\d+\/\d+\b/;
const FRACTION_GLYPH_PATTERN = /[½¼¾⅓⅔]/;

const trimDecimal = (value: number, decimals: number) =>
  String(Number(value.toFixed(decimals)));

/**
 * Kitchen-practical grams: whole grams from 10 g up, one decimal below that
 * (2.5 g of cocoa matters, 468.75 g does not). Never shows a bare 0 for a
 * positive amount.
 */
export const formatDietPortionGrams = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) {
    return String(value);
  }

  if (value >= 10) {
    return String(Math.round(value));
  }

  const formatted = trimDecimal(value, 1);
  return formatted === '0' ? '<0.1' : formatted;
};

/** Equivalents at most one decimal: 0.99 → "1", 1.88 → "1.9", 1.5 → "1.5". */
export const formatDietPortionEquivalents = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) {
    return String(value);
  }

  const formatted = trimDecimal(value, 1);
  return formatted === '0' ? '<0.1' : formatted;
};

const normalizeUnitName = (unit: string) =>
  unit
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const practicalFractionsForUnit = (unit: string): readonly number[] | null => {
  const normalized = normalizeUnitName(unit);

  if (/taza/.test(normalized)) {
    return [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];
  }

  if (/cda|cdita|cuchar|pieza|reb/.test(normalized)) {
    return [0, 1 / 4, 1 / 2, 3 / 4, 1];
  }

  return null;
};

const formatFractionLabel = (value: number): string => {
  const whole = Math.floor(value);
  const part = value - whole;

  for (const [numerator, denominator] of [
    [1, 4],
    [1, 3],
    [1, 2],
    [2, 3],
    [3, 4],
  ] as const) {
    if (Math.abs(part - numerator / denominator) < 1e-9) {
      return `${whole ? `${whole} ` : ''}${numerator}/${denominator}`;
    }
  }

  return trimDecimal(value, 1);
};

/**
 * Snap a household amount to the nearest practical fraction (3/4 taza,
 * 2 piezas) when it is within 10% — the grams chip keeps the exact amount.
 */
const snapHouseholdAmount = (
  value: number,
  unit: string,
): { text: string; snapped: boolean } | null => {
  const fractions = practicalFractionsForUnit(unit);
  if (!fractions || value <= 0) {
    return null;
  }

  const candidates = fractions
    .map((fraction) => Math.floor(value) + fraction)
    .filter((candidate) => candidate > 0);
  const closest = candidates.sort(
    (left, right) => Math.abs(left - value) - Math.abs(right - value),
  )[0];

  if (closest === undefined || Math.abs(closest - value) / value > 0.1) {
    return null;
  }

  return { text: formatFractionLabel(closest), snapped: closest !== value };
};

type SanitizedDisplayValue = { value: string; approximate: boolean };

/**
 * Reformat one backend display string ("18.0000 g", "0.81 taza") with the
 * practical rules above. Fraction strings, "<0.01 ..." thresholds and
 * non-numeric labels pass through untouched.
 */
const sanitizeDisplayValue = (
  key: DietPortionDisplayItem['key'],
  rawValue: string,
  approximate: boolean,
): SanitizedDisplayValue => {
  const raw = rawValue.trim();

  if (
    raw.startsWith('<') ||
    FRACTION_TEXT_PATTERN.test(raw) ||
    FRACTION_GLYPH_PATTERN.test(raw)
  ) {
    return { value: raw, approximate };
  }

  const match = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(raw);
  if (!match) {
    return { value: raw, approximate };
  }

  const numericValue = Number(match[1].replace(',', '.'));
  const suffix = match[2]?.trim() ?? '';
  const withSuffix = (formatted: string) =>
    suffix ? `${formatted} ${suffix}` : formatted;

  if (key === 'grams') {
    return { value: withSuffix(formatDietPortionGrams(numericValue)), approximate };
  }

  if (key === 'equivalents') {
    return {
      value: withSuffix(formatDietPortionEquivalents(numericValue)),
      approximate,
    };
  }

  const snapped = snapHouseholdAmount(numericValue, suffix);
  if (snapped) {
    return {
      value: withSuffix(snapped.text),
      approximate: approximate || snapped.snapped,
    };
  }

  const formatted = numericValue > 0 && trimDecimal(numericValue, 1) === '0'
    ? '<0.1'
    : trimDecimal(numericValue, 1);

  return {
    value: withSuffix(formatted),
    approximate: approximate || Number(formatted) !== numericValue,
  };
};

const getGramsDisplayValue = (portion: ClientDietPortion) => {
  if (portion.grams === null) {
    return null;
  }

  return `${formatDietPortionGrams(portion.grams)} gr`;
};

const getHouseholdDisplayValue = (portion: ClientDietPortion) => {
  const householdLabel = portion.householdLabel?.trim();
  if (!householdLabel) {
    return null;
  }

  if (GRAM_ONLY_PATTERN.test(householdLabel) && portion.grams !== null) {
    return null;
  }

  return sanitizeDisplayValue('household', householdLabel, false).value;
};

const getEquivalentsDisplayValue = (portion: ClientDietPortion) => {
  if (portion.equivalents === null) {
    return null;
  }

  return `${formatDietPortionEquivalents(portion.equivalents)} eq`;
};

/**
 * The portion's equivalents as the client sees them, also when the backend's display leaves them
 * out: plans are built in equivalents, so they stay next to grams and household measures.
 */
export const getDietPortionEquivalentsValue = (portion: ClientDietPortion): string | null => {
  const shown = portion.display?.find((item) => item.key === 'equivalents');
  if (shown) {
    const sanitized = sanitizeDisplayValue('equivalents', shown.value, shown.approximate);
    const value = /eq/i.test(shown.value)
      ? sanitized.value
      : `${sanitized.value} eq`;
    return `${shown.approximate ? '≈ ' : ''}${value}`;
  }

  return portion.equivalents !== null && portion.equivalents > 0 ? getEquivalentsDisplayValue(portion) : null;
};

/** Equivalents of several portions together, or null when any of them lacks them. */
export const sumDietPortionEquivalents = (portions: ClientDietPortion[]): string | null => {
  let total = 0;
  for (const portion of portions) {
    if (portion.equivalents === null || portion.equivalents <= 0) {
      return null;
    }
    total += portion.equivalents;
  }

  return portions.length ? `${formatDietPortionEquivalents(total)} eq` : null;
};

export const getDietPortionDisplayItems = (
  portion: ClientDietPortion,
): DietPortionDisplayItem[] => {
  if (portion.display) {
    return portion.display.map((item) => {
      const sanitized = sanitizeDisplayValue(item.key, item.value, item.approximate);
      return {
        key: item.key,
        label: item.key === 'grams' ? 'Gramos' : item.key === 'household' ? 'Unidad casera' : 'Alimentos equivalentes',
        value: `${sanitized.approximate ? '≈ ' : ''}${sanitized.value}`,
      };
    });
  }

  const gramsValue = getGramsDisplayValue(portion);
  const householdValue = getHouseholdDisplayValue(portion);
  const equivalentsValue = getEquivalentsDisplayValue(portion);

  return [
    gramsValue
      ? {
          key: 'grams',
          label: 'Gramos',
          value: gramsValue,
        }
      : null,
    householdValue
      ? {
          key: 'household',
          label: 'Unidad casera',
          value: householdValue,
        }
      : null,
    equivalentsValue
      ? {
          key: 'equivalents',
          label: 'Alimentos equivalentes',
          value: equivalentsValue,
        }
      : null,
  ].filter((item): item is DietPortionDisplayItem => item !== null);
};
