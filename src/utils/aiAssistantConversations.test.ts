import { describe, expect, it } from 'vitest';
import {
  adoptAiAssistantServerIds,
  buildAiAssistantImport,
  createAiAssistantUuid,
  describeAiAssistantConversationPreview,
  describeAiAssistantConversationTime,
  mergeAiAssistantServerMessages,
  toAiAssistantConversations,
  toAiAssistantMemories,
  toAiAssistantServerMessages,
  toAiAssistantShares,
} from './aiAssistantConversations';
import { sanitizeStoredMessages } from './aiAssistant';
import { AI_ASSISTANT_UI_CAPABILITIES, validateMemorySavedV1 } from './aiAssistantParts';
import type { AiAssistantMessage } from '../types/aiAssistant';

const message = (
  id: string,
  role: 'user' | 'assistant',
  content: string,
  extra: Partial<AiAssistantMessage> = {},
): AiAssistantMessage => ({
  id,
  role,
  content,
  createdAt: '2026-12-18T10:00:00.000Z',
  status: 'sent',
  ...extra,
});

describe('server converters', () => {
  it('reads conversations and drops malformed rows', () => {
    expect(
      toAiAssistantConversations([
        {
          id: 'c1',
          title: '¿Qué ceno?',
          message_count: 2,
          last_message_at: '2026-12-18T10:00:00.000Z',
          created_at: '2026-12-18T09:00:00.000Z',
          last_message: { role: 'assistant', preview: 'Pollo con arroz' },
          shared: true,
        },
        { title: 'sin id' },
      ]),
    ).toEqual([
      {
        id: 'c1',
        title: '¿Qué ceno?',
        messageCount: 2,
        lastMessageAt: '2026-12-18T10:00:00.000Z',
        createdAt: '2026-12-18T09:00:00.000Z',
        preview: 'Pollo con arroz',
        shared: true,
      },
    ]);
  });

  it('reads messages with their server id and only cards the app can draw', () => {
    const [question, answer] = toAiAssistantServerMessages([
      { id: 'm1', role: 'user', content: 'hola', created_at: '2026-12-18T10:00:00.000Z' },
      {
        id: 'm2',
        role: 'assistant',
        content: 'Hola',
        parts: [{ type: 'ui', id: 'ui_1', component: 'unknown', version: 1, props: {}, summary: 'x' }],
        created_at: '2026-12-18T10:00:01.000Z',
      },
      { id: 'm3', role: 'system', content: 'no' },
    ]);
    expect(question).toMatchObject({ id: 'm1', serverId: 'm1', role: 'user', status: 'sent' });
    expect(answer).not.toHaveProperty('parts');
  });

  it('reads memories and shares', () => {
    expect(
      toAiAssistantMemories([
        { id: 'a', content: 'No le gusta el pescado', category: 'preference' },
        { id: 'b', content: 'Algo', category: 'rara' },
        { id: 'c' },
      ]).map((entry) => entry.category),
    ).toEqual(['preference', 'other']);
    expect(
      toAiAssistantShares([
        {
          id: 's1',
          kind: 'conversation',
          professional: { id: 50, name: 'Dra. Ruiz' },
          conversation: { id: 'c1', title: 'Cena' },
        },
        { id: 's2', kind: 'memories', professional: { id: 50, name: null } },
        { id: 's3', kind: 'otro', professional: { id: 50 } },
      ]),
    ).toHaveLength(2);
  });
});

describe('buildAiAssistantImport', () => {
  it('uploads delivered messages with their dates, text only', () => {
    expect(
      buildAiAssistantImport([
        message('1', 'user', 'hola'),
        message('2', 'assistant', '[Tarjeta: Comida 1]\n\nAvena', {
          parts: [{ type: 'text', text: 'Avena' }],
        }),
        message('3', 'user', 'no llegó', { status: 'failed' }),
      ]),
    ).toEqual([
      { role: 'user', content: 'hola', created_at: '2026-12-18T10:00:00.000Z' },
      {
        role: 'assistant',
        content: '[Tarjeta: Comida 1]\n\nAvena',
        created_at: '2026-12-18T10:00:00.000Z',
      },
    ]);
  });
});

describe('server ids', () => {
  it('adds server ids without changing the ids on screen', () => {
    const messages = adoptAiAssistantServerIds(
      [message('local-q', 'user', 'hola'), message('local-a', 'assistant', 'Hola')],
      { questionId: 'local-q', userMessageId: 'srv-q', answerId: 'local-a', messageId: 'srv-a' },
    );
    expect(messages.map((entry) => [entry.id, entry.serverId])).toEqual([
      ['local-q', 'srv-q'],
      ['local-a', 'srv-a'],
    ]);
  });

  it('merges a fresh page with what the screen has', () => {
    const local = [
      message('local-q', 'user', 'hola', { serverId: 'srv-q' }),
      message('local-a', 'assistant', 'Hola', {
        serverId: 'srv-a',
        generationId: 'gen-1',
        feedback: 'positive',
      }),
      message('local-failed', 'user', '¿y mañana?', { status: 'failed' }),
    ];
    const server = toAiAssistantServerMessages([
      { id: 'srv-0', role: 'user', content: 'antes' },
      { id: 'srv-q', role: 'user', content: 'hola' },
      { id: 'srv-a', role: 'assistant', content: 'Hola' },
    ]);

    const merged = mergeAiAssistantServerMessages(local, server);

    expect(merged.map((entry) => entry.id)).toEqual(['srv-0', 'local-q', 'local-a', 'local-failed']);
    expect(merged[2]).toMatchObject({ generationId: 'gen-1', feedback: 'positive' });
  });

  it('keeps the server id in the local cache', () => {
    expect(sanitizeStoredMessages([message('a', 'user', 'hola', { serverId: 'srv' })])[0]).toMatchObject({
      serverId: 'srv',
    });
  });
});

describe('list helpers', () => {
  it('describes when a conversation last moved', () => {
    const now = new Date(2026, 11, 18, 15, 0);
    expect(describeAiAssistantConversationTime(new Date(2026, 11, 18, 9, 5).toISOString(), now)).toBe(
      '09:05',
    );
    expect(describeAiAssistantConversationTime(new Date(2026, 11, 17, 9, 5).toISOString(), now)).toBe(
      'Ayer',
    );
    expect(describeAiAssistantConversationTime(new Date(2026, 10, 3).toISOString(), now)).toBe('3 nov');
    expect(describeAiAssistantConversationTime(null, now)).toBe('');
  });

  it('shows a preview without card lines', () => {
    expect(
      describeAiAssistantConversationPreview({
        id: 'c',
        title: null,
        messageCount: 0,
        lastMessageAt: null,
        createdAt: null,
        preview: null,
        shared: false,
      }),
    ).toBe('Sin mensajes todavía');
  });

  it('makes version 4 uuids', () => {
    expect(createAiAssistantUuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe('memory_saved@1', () => {
  it('is announced and validated', () => {
    expect(AI_ASSISTANT_UI_CAPABILITIES).toContain('memory_saved@1');
    expect(
      validateMemorySavedV1({ memory_id: 'm1', content: 'No le gusta el pescado', category: 'preference' }),
    ).toEqual({ memory_id: 'm1', content: 'No le gusta el pescado', category: 'preference' });
    expect(validateMemorySavedV1({ memory_id: 'm1', content: 'x', category: 'salud' })).toBeNull();
  });
});
