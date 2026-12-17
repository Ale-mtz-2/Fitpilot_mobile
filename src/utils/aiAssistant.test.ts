import { describe, expect, it } from 'vitest';
import type { AiAssistantMessage } from '../types/aiAssistant';
import {
  AI_ASSISTANT_MAX_MESSAGE_LENGTH,
  AI_ASSISTANT_MAX_REQUEST_MESSAGES,
  AI_ASSISTANT_MAX_STORED_MESSAGES,
  buildRequestMessages,
  createAiAssistantMessage,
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
