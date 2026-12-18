import { describe, expect, it } from 'vitest';
import { createServerSentEventParser } from './serverSentEvents';
import { TYPEWRITER_MIN_CHARS_PER_SECOND, advanceTypewriter } from './typewriter';

describe('createServerSentEventParser', () => {
  it('returns events whose lines arrive cut in two', () => {
    const parser = createServerSentEventParser();
    const text =
      'event: context\ndata: {"model":"m"}\n\nevent: delta\ndata: {"text":"Ho"}\n\n' +
      'event: delta\r\ndata: {"text":"la"}\r\n\r\n';
    const events = [];
    for (let index = 0; index < text.length; index += 7) {
      events.push(...parser.push(text.slice(index, index + 7)));
    }
    expect(events).toEqual([
      { event: 'context', data: '{"model":"m"}' },
      { event: 'delta', data: '{"text":"Ho"}' },
      { event: 'delta', data: '{"text":"la"}' },
    ]);
  });

  it('ignores comments and joins multi-line data', () => {
    const parser = createServerSentEventParser();
    expect(parser.push(': ping\n\ndata: a\ndata: b\n\n')).toEqual([
      { event: 'message', data: 'a\nb' },
    ]);
  });

  it('flushes a last event that has no blank line after it', () => {
    const parser = createServerSentEventParser();
    expect(parser.push('event: done\ndata: {}')).toEqual([]);
    expect(parser.flush()).toEqual([{ event: 'done', data: '{}' }]);
  });
});

describe('advanceTypewriter', () => {
  it('reveals a short text at the minimum speed', () => {
    const shown = advanceTypewriter(0, 3, 16);
    expect(shown).toBeCloseTo((TYPEWRITER_MIN_CHARS_PER_SECOND * 16) / 1000);
  });

  it('speeds up when a lot of text is waiting', () => {
    expect(advanceTypewriter(0, 600, 16)).toBeGreaterThan(advanceTypewriter(0, 20, 16));
  });

  it('shows a whole answer in a few seconds of frames', () => {
    let shown = 0;
    let frames = 0;
    while (Math.floor(shown) < 800 && frames < 1000) {
      shown = advanceTypewriter(shown, 800, 16);
      frames += 1;
    }
    expect(frames * 16).toBeLessThan(4000);
  });

  it('never goes past the text or backwards', () => {
    expect(advanceTypewriter(10, 10, 16)).toBe(10);
    expect(advanceTypewriter(12, 10, 16)).toBe(10);
    expect(advanceTypewriter(5, 10, -50)).toBe(5);
  });

  it('caps a long pause to one short step', () => {
    expect(advanceTypewriter(0, 1000, 60_000)).toBeLessThan(250);
  });
});
