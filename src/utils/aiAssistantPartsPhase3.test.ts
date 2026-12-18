import { describe, expect, it } from 'vitest';
import {
  AI_ASSISTANT_UI_CAPABILITIES,
  describeAiAssistantExercise,
  describeAiAssistantTrendChange,
  formatAiAssistantMeasure,
  sanitizeAiAssistantGenerationId,
  sanitizeAiAssistantPart,
  sanitizeAiAssistantQuickReplies,
  validateExerciseListV1,
  validateTrendChartV1,
} from './aiAssistantParts';
import { sanitizeStoredMessages } from './aiAssistant';

const exerciseList = {
  program_name: 'Hipertrofia',
  session_name: 'Espalda',
  focus: 'Tirón',
  scheduled_date: '2026-12-18',
  status: 'pending',
  exercises: [
    {
      name: 'Movilidad de hombro',
      phase: 'warmup',
      sets: null,
      reps: null,
      duration_seconds: 300,
      rest_seconds: null,
      effort: null,
    },
    {
      name: 'Remo con barra',
      phase: 'main',
      sets: 3,
      reps: '8-12',
      duration_seconds: null,
      rest_seconds: 90,
      effort: 'RIR 1-2',
    },
  ],
  exercise_count: 2,
  total_sets: 3,
};

const trendChart = {
  metric: 'weight_kg',
  label: 'Peso',
  unit: 'kg',
  range: '3m',
  points: [
    { date: '2026-10-01', value: 82.4 },
    { date: '2026-12-15', value: 80.1 },
  ],
  first: 82.4,
  last: 80.1,
  change: -2.3,
};

describe('phase 3 card validators', () => {
  it('accepts well formed props', () => {
    expect(validateExerciseListV1(exerciseList)).toEqual(exerciseList);
    expect(validateTrendChartV1(trendChart)).toEqual(trendChart);
  });

  it('rejects malformed props', () => {
    expect(validateExerciseListV1({ ...exerciseList, exercises: [] })).toBeNull();
    expect(validateExerciseListV1({ ...exerciseList, status: 'done' })).toBeNull();
    expect(
      validateExerciseListV1({
        ...exerciseList,
        exercises: [{ ...exerciseList.exercises[1], phase: 'finisher' }],
      }),
    ).toBeNull();
    expect(validateTrendChartV1({ ...trendChart, points: [trendChart.points[0]] })).toBeNull();
    expect(validateTrendChartV1({ ...trendChart, metric: 'height_cm' })).toBeNull();
    expect(
      validateTrendChartV1({ ...trendChart, points: [{ date: 'ayer', value: 80 }, trendChart.points[1]] }),
    ).toBeNull();
  });

  it('never counts fewer exercises than it shows', () => {
    expect(validateExerciseListV1({ ...exerciseList, exercise_count: 1 })?.exercise_count).toBe(2);
  });

  it('announces both new cards and keeps them as parts', () => {
    expect(AI_ASSISTANT_UI_CAPABILITIES).toEqual(
      expect.arrayContaining(['exercise_list@1', 'trend_chart@1']),
    );
    expect(
      sanitizeAiAssistantPart({
        type: 'ui',
        id: 'ui_1',
        component: 'trend_chart',
        version: 1,
        props: trendChart,
        summary: 'Peso en los últimos 3 meses',
      }),
    ).not.toBeNull();
  });
});

describe('phase 3 card helpers', () => {
  it('describes an exercise prescription', () => {
    expect(describeAiAssistantExercise(exerciseList.exercises[1] as never)).toBe(
      '3 × 8-12 · RIR 1-2 · 1 min 30 s desc.',
    );
    expect(describeAiAssistantExercise(exerciseList.exercises[0] as never)).toBe('5 min');
  });

  it('formats measures and their change', () => {
    expect(formatAiAssistantMeasure(80.1, 'kg')).toBe('80.1 kg');
    expect(formatAiAssistantMeasure(18, '%')).toBe('18%');
    expect(describeAiAssistantTrendChange(-2.3, 'kg')).toBe('−2.3 kg');
    expect(describeAiAssistantTrendChange(0.5, 'cm')).toBe('+0.5 cm');
    expect(describeAiAssistantTrendChange(0, 'kg')).toBe('Sin cambio');
  });
});

describe('quick replies and generation id', () => {
  it('keeps at most three distinct questions', () => {
    expect(sanitizeAiAssistantQuickReplies(['a', 'a', ' b ', 7, 'c', 'd'])).toEqual(['a', 'b', 'c']);
    expect(sanitizeAiAssistantQuickReplies([])).toBeUndefined();
    expect(sanitizeAiAssistantQuickReplies('hola')).toBeUndefined();
  });

  it('accepts only a uuid as generation id', () => {
    expect(sanitizeAiAssistantGenerationId('6F1C2A3B-1234-4ABC-8DEF-0123456789AB')).toBe(
      '6f1c2a3b-1234-4abc-8def-0123456789ab',
    );
    expect(sanitizeAiAssistantGenerationId('abc')).toBeUndefined();
  });

  it('keeps the id, questions and rating of a stored answer', () => {
    const generationId = '6f1c2a3b-1234-4abc-8def-0123456789ab';
    const [answer, question] = sanitizeStoredMessages([
      {
        id: 'a1',
        role: 'assistant',
        content: 'Hola',
        createdAt: '2026-12-18T10:00:00.000Z',
        status: 'sent',
        generationId,
        quickReplies: ['¿Qué entreno hoy?'],
        feedback: 'positive',
      },
      {
        id: 'u1',
        role: 'user',
        content: 'Hola',
        createdAt: '2026-12-18T10:00:00.000Z',
        status: 'sent',
        generationId,
        feedback: 'negative',
      },
    ]);
    expect(answer).toMatchObject({
      generationId,
      quickReplies: ['¿Qué entreno hoy?'],
      feedback: 'positive',
    });
    expect(question).not.toHaveProperty('generationId');
    expect(question).not.toHaveProperty('feedback');
  });

  it('drops a rating with no answer id to refer to', () => {
    const [answer] = sanitizeStoredMessages([
      {
        id: 'a1',
        role: 'assistant',
        content: 'Hola',
        createdAt: '2026-12-18T10:00:00.000Z',
        status: 'sent',
        feedback: 'positive',
      },
    ]);
    expect(answer).not.toHaveProperty('feedback');
  });
});
