import { describe, expect, it } from 'vitest';
import type { AiAssistantMessage } from '../types/aiAssistant';
import {
  AI_ASSISTANT_EMPTY_PREVIEW,
  AI_ASSISTANT_MAX_MESSAGE_LENGTH,
  AI_ASSISTANT_MAX_REQUEST_MESSAGES,
  AI_ASSISTANT_MAX_STORED_MESSAGES,
  buildRequestMessages,
  AI_ASSISTANT_PREVIEW_MAX_LENGTH,
  createAiAssistantMessage,
  describeAiAssistantError,
  describeAiAssistantPreview,
  describeUnavailableContext,
  sanitizeStoredMessages,
} from './aiAssistant';

const msg = (
  role: 'user' | 'assistant',
  content: string,
  status: 'sent' | 'failed' = 'sent',
): AiAssistantMessage => ({ ...createAiAssistantMessage(role, content), status });

describe('createAiAssistantMessage', () => {
  it('creates unique ids even within the same millisecond', () => {
    const now = new Date('2026-12-17T10:00:00Z');
    const a = createAiAssistantMessage('user', 'hola', now);
    const b = createAiAssistantMessage('user', 'hola', now);
    expect(a.id).not.toBe(b.id);
    expect(a.status).toBe('sent');
  });
});

describe('buildRequestMessages', () => {
  it('skips failed messages and empty content', () => {
    const result = buildRequestMessages([
      msg('user', 'primera', 'failed'),
      msg('user', '   '),
      msg('user', 'segunda'),
    ]);
    expect(result).toEqual([{ role: 'user', content: 'segunda' }]);
  });

  it('keeps only the last N messages and starts on a user turn', () => {
    const history: AiAssistantMessage[] = [];
    for (let i = 0; i < 15; i += 1) {
      history.push(msg('user', `u${i}`), msg('assistant', `a${i}`));
    }
    history.push(msg('user', 'final'));

    const result = buildRequestMessages(history);
    expect(result.length).toBeLessThanOrEqual(AI_ASSISTANT_MAX_REQUEST_MESSAGES);
    expect(result[0].role).toBe('user');
    expect(result[result.length - 1]).toEqual({ role: 'user', content: 'final' });
  });

  it('truncates overly long content to the server limit', () => {
    const [only] = buildRequestMessages([msg('user', 'x'.repeat(5000))]);
    expect(only.content).toHaveLength(AI_ASSISTANT_MAX_MESSAGE_LENGTH);
  });
});

describe('sanitizeStoredMessages', () => {
  it('drops malformed entries and non-arrays', () => {
    expect(sanitizeStoredMessages(null)).toEqual([]);
    expect(sanitizeStoredMessages('x')).toEqual([]);
    const good = msg('user', 'ok');
    expect(
      sanitizeStoredMessages([good, null, { id: 1 }, { ...good, role: 'system' }]),
    ).toEqual([good]);
  });

  it('caps stored history', () => {
    const many = Array.from({ length: AI_ASSISTANT_MAX_STORED_MESSAGES + 10 }, (_, i) =>
      msg('user', `m${i}`),
    );
    const result = sanitizeStoredMessages(many);
    expect(result).toHaveLength(AI_ASSISTANT_MAX_STORED_MESSAGES);
    expect(result[result.length - 1].content).toBe(`m${many.length - 1}`);
  });
});

describe('describeUnavailableContext', () => {
  it('names only the sources whose lookup failed', () => {
    expect(describeUnavailableContext(null)).toBeNull();
    expect(describeUnavailableContext({ profile: 'ok', diet: 'none', training: 'ok' })).toBeNull();
    expect(describeUnavailableContext({ profile: 'ok', diet: 'error', training: 'none' })).toBe(
      'tu dieta de hoy',
    );
    expect(describeUnavailableContext({ profile: 'error', diet: 'ok', training: 'error' })).toBe(
      'tu perfil y tu entrenamiento',
    );
    expect(
      describeUnavailableContext({ profile: 'error', diet: 'error', training: 'error' }),
    ).toBe('tu perfil, tu dieta de hoy y tu entrenamiento');
  });
});

describe('describeAiAssistantError', () => {
  const apiError = (status?: number, code?: string, message = 'x') => ({ message, status, code });

  it('explains the assistant limits by code', () => {
    expect(describeAiAssistantError(apiError(429, 'AI_ASSISTANT_USER_LIMIT'))).toContain(
      'límite diario de mensajes',
    );
    expect(describeAiAssistantError(apiError(503, 'AI_ASSISTANT_QUOTA_EXHAUSTED'))).toContain(
      'límite de uso de hoy',
    );
    expect(describeAiAssistantError(apiError(503, 'AI_ASSISTANT_BUSY'))).toContain('saturado');
  });

  it('keeps connectivity messages and falls back by status', () => {
    expect(describeAiAssistantError(apiError(undefined, 'OFFLINE', 'Sin conexión'))).toBe(
      'Sin conexión',
    );
    expect(describeAiAssistantError(apiError(503, 'AI_ASSISTANT_UNAVAILABLE'))).toContain(
      'no está disponible',
    );
    expect(describeAiAssistantError(apiError(403))).toContain('solo está disponible para clientes');
    expect(describeAiAssistantError(undefined)).toBe(
      'No pudimos obtener una respuesta. Inténtalo de nuevo.',
    );
  });
});

describe('describeAiAssistantPreview', () => {
  it('invites to ask when there is no history', () => {
    expect(describeAiAssistantPreview([])).toBe(AI_ASSISTANT_EMPTY_PREVIEW);
    expect(describeAiAssistantPreview(null)).toBe(AI_ASSISTANT_EMPTY_PREVIEW);
    expect(describeAiAssistantPreview(undefined)).toBe(AI_ASSISTANT_EMPTY_PREVIEW);
  });

  it('shows the last message, whoever wrote it', () => {
    expect(
      describeAiAssistantPreview([msg('user', '¿Qué ceno?'), msg('assistant', 'Pollo con arroz.')]),
    ).toBe('Pollo con arroz.');
    expect(
      describeAiAssistantPreview([msg('assistant', 'Hola'), msg('user', '¿Y mañana?', 'failed')]),
    ).toBe('¿Y mañana?');
  });

  it('skips messages without text', () => {
    expect(describeAiAssistantPreview([msg('user', 'Hola'), msg('assistant', '  \n ')])).toBe('Hola');
    expect(describeAiAssistantPreview([msg('assistant', '   ')])).toBe(AI_ASSISTANT_EMPTY_PREVIEW);
  });

  it('puts the text on one line', () => {
    expect(describeAiAssistantPreview([msg('assistant', '  Primero:\n\n  agua.\tLuego, fruta. ')])).toBe(
      'Primero: agua. Luego, fruta.',
    );
  });

  it('shortens long messages', () => {
    const preview = describeAiAssistantPreview([msg('assistant', 'palabra '.repeat(60))]);
    expect(preview.length).toBeLessThanOrEqual(AI_ASSISTANT_PREVIEW_MAX_LENGTH);
    expect(preview.endsWith('…')).toBe(true);
    expect(preview).not.toMatch(/\s…$/);
  });
});

describe('stored answers with cards', () => {
  const ring = {
    type: 'ui',
    id: 'ui_1',
    component: 'macro_rings',
    version: 1,
    summary: 'Macros de hoy',
    props: {
      date: '2026-12-18',
      menu_title: null,
      plan: { calories_kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 60 },
      target: { calories_kcal: null, protein_g: null, carbs_g: null, fat_g: null },
    },
  };

  it('keeps valid cards and drops the rest', () => {
    const stored = [
      { ...msg('assistant', '[Tarjeta: Macros de hoy]\n\nVas bien.'), parts: [ring, { ...ring, id: 'ui_2', component: 'nope' }] },
    ];
    const [message] = sanitizeStoredMessages(stored);
    expect(message.parts).toHaveLength(1);
  });

  it('previews the text without the card lines', () => {
    expect(describeAiAssistantPreview([msg('assistant', '[Tarjeta: Macros de hoy]\n\nVas bien.')])).toBe(
      'Vas bien.',
    );
  });
});
