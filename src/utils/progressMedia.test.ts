import { describe, expect, it } from 'vitest';
import type { ReviewComment } from '../types/progressMedia';
import {
  activeDrawingComments,
  angleDegrees,
  buildTechniqueRouteParams,
  checkinDelta,
  containFrame,
  describeDue,
  formatVideoTimestamp,
  nextTimerStep,
  parseDecimalInput,
  projectPoint,
  sortReviewComments,
} from './progressMedia';

const comment = (overrides: Partial<ReviewComment>): ReviewComment => ({
  id: 1,
  submission_id: 1,
  checkin_id: null,
  author_id: 8,
  author: null,
  timestamp_ms: null,
  tag: null,
  body: 'x',
  drawing: null,
  created_at: '2026-12-17T10:00:00.000Z',
  updated_at: '2026-12-17T10:00:00.000Z',
  ...overrides,
});

describe('progress media helpers', () => {
  it('formats video timestamps', () => {
    expect(formatVideoTimestamp(9_400)).toBe('0:09');
    expect(formatVideoTimestamp(75_000)).toBe('1:15');
    expect(formatVideoTimestamp(null)).toBe('0:00');
  });

  it('measures the angle at the middle point', () => {
    expect(angleDegrees({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 })).toBe(90);
    expect(angleDegrees({ x: 0, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0.5 })).toBe(180);
    expect(angleDegrees({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0.5 })).toBe(0);
  });

  it('places a letterboxed video inside its box and maps normalized points', () => {
    // 9:16 video in a 16:9 box -> pillarboxed.
    const frame = containFrame({ width: 320, height: 180 }, 9 / 16);
    expect(frame.height).toBe(180);
    expect(frame.width).toBeCloseTo(101.25);
    expect(frame.x).toBeCloseTo((320 - 101.25) / 2);
    expect(projectPoint({ x: 0.5, y: 1 }, frame)).toEqual({ x: 160, y: 180 });
  });

  it('shows a drawing for a moment after its second', () => {
    const drawn = comment({
      timestamp_ms: 4_000,
      drawing: { shapes: [{ type: 'line', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }] },
    });
    expect(activeDrawingComments([drawn], 3_900)).toHaveLength(0);
    expect(activeDrawingComments([drawn], 4_800)).toHaveLength(1);
    expect(activeDrawingComments([drawn], 6_000)).toHaveLength(0);
  });

  it('sorts timed comments first, then general ones by date', () => {
    const sorted = sortReviewComments([
      comment({ id: 1, timestamp_ms: null, created_at: '2026-12-17T11:00:00Z' }),
      comment({ id: 2, timestamp_ms: 9_000 }),
      comment({ id: 3, timestamp_ms: 4_000 }),
      comment({ id: 4, timestamp_ms: null, created_at: '2026-12-17T09:00:00Z' }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual([3, 2, 4, 1]);
  });

  it('computes the change between two check-ins', () => {
    expect(checkinDelta(80.2, 77.8)).toEqual({ value: -2.4, formatted: '−2.4' });
    expect(checkinDelta(80, 80.6)?.formatted).toBe('+0.6');
    expect(checkinDelta(null, 80)).toBeNull();
  });

  it('describes when the next check-in is due', () => {
    const now = new Date(2026, 11, 17, 9, 0);
    expect(describeDue('2026-12-17', now)).toBe('Toca hoy');
    expect(describeDue('2026-12-18', now)).toBe('Toca mañana');
    expect(describeDue('2026-12-22', now)).toBe('En 5 días');
    expect(describeDue('2026-12-14', now)).toBe('Vencido hace 3 días');
  });
});

describe('form helpers', () => {
  it('parses decimals typed with a comma or a dot', () => {
    expect(parseDecimalInput('78,4')).toBe(78.4);
    expect(parseDecimalInput(' 81.25 ')).toBe(81.25);
    expect(parseDecimalInput('')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
  });

  it('cycles the self-timer through off, 5 s and 10 s', () => {
    expect(nextTimerStep(0)).toBe(5);
    expect(nextTimerStep(5)).toBe(10);
    expect(nextTimerStep(10)).toBe(0);
  });
});

describe('buildTechniqueRouteParams', () => {
  it('carries the exercise, the log and the working set', () => {
    expect(
      buildTechniqueRouteParams({
        exerciseId: '42',
        exerciseName: 'Sentadilla trasera',
        workoutLogId: '9001',
        effortType: 'RIR',
        setNumber: 3,
        segments: [
          { id: '77', reps_completed: 8, weight_kg: 100, effort_value: 2 },
          { id: '78', reps_completed: 6, weight_kg: 80, effort_value: 0 },
        ],
      }),
    ).toEqual({
      exercise_name: 'Sentadilla trasera',
      set_number: '3',
      exercise_id: '42',
      workout_log_id: '9001',
      exercise_set_log_id: '77',
      reps: '8',
      weight_kg: '100',
      rir: '2',
    });
  });

  it('skips ids that are not numbers and effort it cannot name', () => {
    expect(
      buildTechniqueRouteParams({
        exerciseId: 'local-1',
        exerciseName: 'Remo',
        workoutLogId: null,
        effortType: 'percentage',
        setNumber: 1,
        segments: [{ id: 'tmp', reps_completed: null, weight_kg: null, effort_value: 70 }],
      }),
    ).toEqual({ exercise_name: 'Remo', set_number: '1' });
  });
});
