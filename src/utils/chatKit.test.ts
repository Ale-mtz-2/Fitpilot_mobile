import { describe, expect, it } from 'vitest';
import type { AuroraTokens } from '../theme/aurora';
import {
  endsReceivedGroup,
  formatChatDateLabel,
  formatChatTime,
  startsChatDay,
  getChatIdentityTone,
  getChatInitials,
} from './chatKit';

describe('getChatIdentityTone', () => {
  it('gives the care team blue and the copilot violet', () => {
    // The theme module loads fonts, so the test builds just the tones it reads.
    const blue = { tone: 'blue' };
    const violet = { tone: 'violet' };
    const aurora = { tones: { blue, violet } } as unknown as AuroraTokens;
    expect(getChatIdentityTone(aurora, 'professional')).toBe(blue);
    expect(getChatIdentityTone(aurora, 'copilot')).toBe(violet);
  });
});

describe('formatChatTime', () => {
  it('is empty for a missing or broken date', () => {
    expect(formatChatTime(null)).toBe('');
    expect(formatChatTime(undefined)).toBe('');
    expect(formatChatTime('not a date')).toBe('');
  });

  it('shows hours and minutes for a real date', () => {
    expect(formatChatTime('2026-12-18T15:05:00.000Z')).toMatch(/\d{1,2}:\d{2}/);
  });
});

describe('getChatInitials', () => {
  it('takes the first letter of name and last name', () => {
    expect(getChatInitials('Ana', 'Ríos', 'Ana Ríos')).toBe('AR');
  });

  it('falls back to the display name when there are no parts', () => {
    expect(getChatInitials(null, '  ', 'luis')).toBe('L');
  });
});

describe('endsReceivedGroup', () => {
  type Item = { from: string };
  const items: Item[] = [
    { from: 'ana' },
    { from: 'ana' },
    { from: 'me' },
    { from: 'ana' },
    { from: 'luis' },
    { from: 'luis' },
  ];
  const received = (item: Item) => item.from !== 'me';
  const sender = (item: Item) => item.from;

  it('marks only the last received bubble of each run', () => {
    expect(items.map((_, index) => endsReceivedGroup(items, index, received, sender))).toEqual([
      false,
      true,
      false,
      true,
      false,
      true,
    ]);
  });

  it('treats every received run as one sender when no key is given', () => {
    expect(items.map((_, index) => endsReceivedGroup(items, index, received))).toEqual([
      false,
      true,
      false,
      false,
      false,
      true,
    ]);
  });

  it('is false for an index out of range', () => {
    expect(endsReceivedGroup(items, 10, received)).toBe(false);
  });
});

describe('formatChatDateLabel', () => {
  const now = new Date(2026, 11, 18, 17, 30);

  it('says Hoy and Ayer for the last two days', () => {
    expect(formatChatDateLabel(new Date(2026, 11, 18, 8, 0).toISOString(), now)).toBe('Hoy');
    expect(formatChatDateLabel(new Date(2026, 11, 17, 23, 0).toISOString(), now)).toBe('Ayer');
  });

  it('gives an older day by its date and a broken one as empty', () => {
    expect(formatChatDateLabel(new Date(2026, 11, 2, 9, 0).toISOString(), now)).not.toMatch(/Hoy|Ayer/);
    expect(formatChatDateLabel('nope', now)).toBe('');
  });
});

describe('startsChatDay', () => {
  it('puts a chip before the first message and at each new day', () => {
    const items = [
      new Date(2026, 11, 17, 9, 0).toISOString(),
      new Date(2026, 11, 17, 18, 0).toISOString(),
      new Date(2026, 11, 18, 8, 0).toISOString(),
    ];
    expect(items.map((_, index) => startsChatDay(items, index, (item) => item))).toEqual([
      true,
      false,
      true,
    ]);
  });
});
