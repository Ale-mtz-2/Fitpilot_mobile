import { describe, expect, it } from 'vitest';
import {
  formatDietPortionEquivalents,
  formatDietPortionGrams,
  getDietPortionDisplayItems,
  getDietPortionEquivalentsValue,
  sumDietPortionEquivalents,
} from './dietPortions';
import type { PortionDisplay } from '../types/menu-view-v2.generated';

const portion = (equivalents: number | null, grams: number | null = 100) => ({
  householdLabel: null,
  equivalents,
  grams,
});

describe('getDietPortionEquivalentsValue', () => {
  it('shows the equivalents of a portion without a display', () => {
    expect(getDietPortionEquivalentsValue(portion(4))).toBe('4 eq');
    expect(getDietPortionEquivalentsValue(portion(1.5))).toBe('1.5 eq');
    expect(getDietPortionEquivalentsValue(portion(0))).toBeNull();
    expect(getDietPortionEquivalentsValue(portion(null))).toBeNull();
  });

  it('prefers the backend display and keeps equivalents it leaves out', () => {
    expect(
      getDietPortionEquivalentsValue({
        ...portion(2),
        display: [{ key: 'equivalents', value: '2 eq', approximate: true }],
      }),
    ).toBe('≈ 2 eq');
    expect(
      getDietPortionEquivalentsValue({
        ...portion(2),
        display: [{ key: 'equivalents', value: '2', approximate: false }],
      }),
    ).toBe('2 eq');
    expect(
      getDietPortionEquivalentsValue({
        ...portion(1.5),
        display: [{ key: 'grams', value: '46 g', approximate: false }],
      }),
    ).toBe('1.5 eq');
  });
});

describe('practical portion formatting', () => {
  it('shows whole grams from 10 g up and one decimal below', () => {
    expect(formatDietPortionGrams(468.75)).toBe('469');
    expect(formatDietPortionGrams(18)).toBe('18');
    expect(formatDietPortionGrams(2.5)).toBe('2.5');
    expect(formatDietPortionGrams(0.04)).toBe('<0.1');
  });

  it('shows equivalents with at most one decimal', () => {
    expect(formatDietPortionEquivalents(0.99)).toBe('1');
    expect(formatDietPortionEquivalents(1.88)).toBe('1.9');
    expect(formatDietPortionEquivalents(1.5)).toBe('1.5');
  });

  it('reformats backend display values instead of passing them through', () => {
    const display: PortionDisplay[] = [
      { key: 'grams', value: '18.0000 g', approximate: false },
      { key: 'household', value: '0.81 taza', approximate: false },
      { key: 'equivalents', value: '0.99 eq', approximate: true },
    ];

    expect(getDietPortionDisplayItems({ ...portion(0.99, 18), display }).map((item) => item.value))
      .toEqual(['18 g', '≈ 3/4 taza', '≈ 1 eq']);
  });

  it('snaps household decimals to practical fractions within 10%', () => {
    const display: PortionDisplay[] = [
      { key: 'household', value: '1.88 pieza', approximate: true },
    ];

    expect(getDietPortionDisplayItems({ ...portion(1.5, 468.75), display })[0]?.value)
      .toBe('≈ 2 pieza');
  });

  it('leaves authored fractions and fallback amounts practical', () => {
    const display: PortionDisplay[] = [
      { key: 'household', value: '1 1/2 cda', approximate: false },
    ];

    expect(getDietPortionDisplayItems({ ...portion(1, 18), display })[0]?.value)
      .toBe('1 1/2 cda');
    expect(getDietPortionDisplayItems(portion(0.99, 468.75)).map((item) => item.value))
      .toEqual(['469 gr', '1 eq']);
  });
});

describe('sumDietPortionEquivalents', () => {
  it('adds equivalents only when every portion has them', () => {
    expect(sumDietPortionEquivalents([portion(1), portion(0.5)])).toBe('1.5 eq');
    expect(sumDietPortionEquivalents([portion(1), portion(null)])).toBeNull();
    expect(sumDietPortionEquivalents([])).toBeNull();
  });
});
