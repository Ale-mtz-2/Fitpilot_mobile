import type {
  AiAssistantConversation,
  AiAssistantMemory,
  AiAssistantMemoryCategory,
  AiAssistantMessage,
  AiAssistantShare,
} from '../types/aiAssistant';
import {
  sanitizeAiAssistantCardActions,
  sanitizeAiAssistantParts,
  stripAiAssistantCardLines,
} from './aiAssistantParts';

/**
 * Converters and rules for conversations kept on the server, apart from the
 * screens and the store so they can be tested on their own.
 */

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

const isoOrNull = (value: unknown): string | null =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;

/** Title shown for a conversation that has none yet. */
export const AI_ASSISTANT_UNTITLED = 'Nueva conversación';

export const toAiAssistantConversation = (value: unknown): AiAssistantConversation | null => {
  if (!isObject(value) || !text(value.id)) return null;
  const last = isObject(value.last_message) ? value.last_message : null;
  return {
    id: value.id as string,
    title: text(value.title),
    messageCount: typeof value.message_count === 'number' ? value.message_count : 0,
    lastMessageAt: isoOrNull(value.last_message_at),
    createdAt: isoOrNull(value.created_at),
    preview: last ? text(last.preview) : null,
    shared: value.shared === true,
  };
};

export const toAiAssistantConversations = (value: unknown): AiAssistantConversation[] =>
  Array.isArray(value)
    ? value
        .map(toAiAssistantConversation)
        .filter((entry): entry is AiAssistantConversation => entry !== null)
    : [];

/** A stored message as the chat shows it; the server id becomes its id. */
export const toAiAssistantServerMessage = (value: unknown): AiAssistantMessage | null => {
  if (!isObject(value) || !text(value.id) || typeof value.content !== 'string') return null;
  if (value.role !== 'user' && value.role !== 'assistant') return null;
  const parts = value.role === 'assistant' ? sanitizeAiAssistantParts(value.parts) : undefined;
  const actions =
    value.role === 'assistant' ? sanitizeAiAssistantCardActions(value.actions) : undefined;
  return {
    id: value.id as string,
    serverId: value.id as string,
    role: value.role,
    content: value.content,
    createdAt: isoOrNull(value.created_at) ?? new Date(0).toISOString(),
    status: 'sent',
    ...(parts ? { parts } : {}),
    ...(actions ? { actions } : {}),
  };
};

export const toAiAssistantServerMessages = (value: unknown): AiAssistantMessage[] =>
  Array.isArray(value)
    ? value
        .map(toAiAssistantServerMessage)
        .filter((entry): entry is AiAssistantMessage => entry !== null)
    : [];

const CATEGORIES: readonly AiAssistantMemoryCategory[] = ['preference', 'routine', 'goal', 'other'];

export const toAiAssistantMemories = (value: unknown): AiAssistantMemory[] => {
  if (!Array.isArray(value)) return [];
  const memories: AiAssistantMemory[] = [];
  for (const entry of value) {
    if (!isObject(entry) || !text(entry.id) || !text(entry.content)) continue;
    const category = CATEGORIES.find((item) => item === entry.category) ?? 'other';
    memories.push({
      id: entry.id as string,
      content: entry.content as string,
      category,
      createdAt: isoOrNull(entry.created_at),
    });
  }
  return memories;
};

export const toAiAssistantShares = (value: unknown): AiAssistantShare[] => {
  if (!Array.isArray(value)) return [];
  const shares: AiAssistantShare[] = [];
  for (const entry of value) {
    if (!isObject(entry) || !text(entry.id)) continue;
    if (entry.kind !== 'conversation' && entry.kind !== 'memories') continue;
    const professional = isObject(entry.professional) ? entry.professional : null;
    if (!professional || typeof professional.id !== 'number') continue;
    const conversation = isObject(entry.conversation) ? entry.conversation : null;
    shares.push({
      id: entry.id as string,
      kind: entry.kind,
      professional: { id: professional.id, name: text(professional.name) },
      conversation:
        conversation && text(conversation.id)
          ? { id: conversation.id as string, title: text(conversation.title) }
          : null,
      createdAt: isoOrNull(entry.created_at),
    });
  }
  return shares;
};

/**
 * The phone's local history as the one-time upload takes it: text only
 * (cards stay as their hidden lines), delivered messages, in order.
 */
export const buildAiAssistantImport = (messages: readonly AiAssistantMessage[]) =>
  messages
    .filter((message) => message.status === 'sent' && message.content.trim())
    .slice(-200)
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, 8000),
      created_at: message.createdAt,
    }));

/** Version 4 UUID for ids the app makes, such as the one-time import id. */
export const createAiAssistantUuid = (random: () => number = Math.random): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(random() * 16);
    return (char === 'x' ? value : (value & 0x3) | 0x8).toString(16);
  });

/** "Hoy 14:05", "Ayer" or "15 dic": when a conversation last moved. */
export const describeAiAssistantConversationTime = (iso: string | null, now: Date): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  if (days === 0) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  if (days === 1) return 'Ayer';
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${date.getDate()} ${months[date.getMonth()]}`;
};

/** The conversation's line in the list: its last message without card lines. */
export const describeAiAssistantConversationPreview = (conversation: AiAssistantConversation) =>
  conversation.preview ? stripAiAssistantCardLines(conversation.preview) : 'Sin mensajes todavía';

/**
 * After `done` in a server conversation, the local question and answer learn
 * their server ids. Their own ids stay, so the bubble on screen is not
 * replaced while it is still typing the answer out.
 */
export const adoptAiAssistantServerIds = (
  messages: readonly AiAssistantMessage[],
  ids: { questionId: string; userMessageId?: string; answerId: string | null; messageId?: string },
): AiAssistantMessage[] =>
  messages.map((message) => {
    if (message.id === ids.questionId && ids.userMessageId) {
      return { ...message, serverId: ids.userMessageId };
    }
    if (ids.answerId && message.id === ids.answerId && ids.messageId) {
      return { ...message, serverId: ids.messageId };
    }
    return message;
  });

/**
 * Merges the server's latest messages with what the screen already has.
 * Messages the server knows take the server's version but keep this
 * screen's id and rating, so their bubbles are not drawn again. Local
 * messages the server does not know yet (waiting or failed) stay at the end.
 */
export const mergeAiAssistantServerMessages = (
  local: readonly AiAssistantMessage[],
  server: readonly AiAssistantMessage[],
): AiAssistantMessage[] => {
  const serverIds = new Set(server.map((message) => message.serverId ?? message.id));
  const localByServerId = new Map<string, AiAssistantMessage>();
  for (const message of local) {
    if (message.serverId) localByServerId.set(message.serverId, message);
  }
  const merged = server.map((message): AiAssistantMessage => {
    const mine = localByServerId.get(message.serverId ?? message.id);
    if (!mine) return message;
    return {
      ...message,
      id: mine.id,
      ...(mine.generationId ? { generationId: mine.generationId } : {}),
      ...(mine.quickReplies ? { quickReplies: mine.quickReplies } : {}),
      ...(mine.feedback ? { feedback: mine.feedback } : {}),
      // The longer record wins: the server's, or this screen's if it is ahead.
      ...((mine.actions?.length ?? 0) > (message.actions?.length ?? 0)
        ? { actions: mine.actions }
        : {}),
    };
  });
  const pending = local.filter(
    (message) => !(message.serverId && serverIds.has(message.serverId)) && !serverIds.has(message.id),
  );
  return [...merged, ...pending];
};
