import AsyncStorage from '@react-native-async-storage/async-storage';
import { nutritionClient } from './api';
import {
  buildAiAssistantImport,
  toAiAssistantConversation,
  toAiAssistantConversations,
  toAiAssistantMemories,
  toAiAssistantServerMessages,
  toAiAssistantShares,
} from '../utils/aiAssistantConversations';
import { sanitizeStoredMessages } from '../utils/aiAssistant';
import type { ApiError } from '../types';
import type {
  AiAssistantConversation,
  AiAssistantMemory,
  AiAssistantMessage,
  AiAssistantProfessional,
  AiAssistantShare,
  AiAssistantShareKind,
} from '../types/aiAssistant';

// Under the shared cache prefix so logout (clearFitpilotPersistentCaches) wipes it.
const CACHE_PREFIX = 'fitpilot:cache:ai-assistant:';
const CONVERSATIONS_KEY = (userId: string) => `${CACHE_PREFIX}conversations:v1:${userId}`;
const MESSAGES_KEY = (userId: string, conversationId: string) =>
  `${CACHE_PREFIX}messages:v1:${userId}:${conversationId}`;
const IMPORT_KEY = (userId: string) => `${CACHE_PREFIX}import:v1:${userId}`;
const CACHED_MESSAGES = 60;

/** A backend from before server conversations answers 404 to the list. */
export const isAiAssistantConversationsUnsupported = (error: unknown) =>
  (error as ApiError | undefined)?.status === 404;

export const listAiAssistantConversations = async (cursor?: string) => {
  const response = await nutritionClient.get<{ conversations?: unknown; next_cursor?: unknown }>(
    '/ai-assistant/conversations',
    { params: cursor ? { cursor } : undefined },
  );
  return {
    conversations: toAiAssistantConversations(response.conversations),
    nextCursor: typeof response.next_cursor === 'string' ? response.next_cursor : null,
  };
};

export const createAiAssistantConversation = async (): Promise<AiAssistantConversation> => {
  const conversation = toAiAssistantConversation(
    await nutritionClient.post<unknown>('/ai-assistant/conversations', {}),
  );
  if (!conversation) throw new Error('Invalid conversation');
  return conversation;
};

export const listAiAssistantMessages = async (conversationId: string, before?: string) => {
  const response = await nutritionClient.get<{ messages?: unknown; next_before?: unknown }>(
    `/ai-assistant/conversations/${encodeURIComponent(conversationId)}/messages`,
    { params: before ? { before } : undefined },
  );
  return {
    messages: toAiAssistantServerMessages(response.messages),
    nextBefore: typeof response.next_before === 'string' ? response.next_before : null,
  };
};

export const renameAiAssistantConversation = (conversationId: string, title: string) =>
  nutritionClient.patch(`/ai-assistant/conversations/${encodeURIComponent(conversationId)}`, {
    title,
  });

/** Final on the server. With memories 'delete' it also forgets what it learned there. */
export const deleteAiAssistantConversation = (
  conversationId: string,
  memories: 'keep' | 'delete',
) =>
  nutritionClient.delete(`/ai-assistant/conversations/${encodeURIComponent(conversationId)}`, {
    params: { memories },
  });

/** Uploads the phone's history once; a retried upload with the same id is stored once. */
export const importAiAssistantHistory = async (
  importId: string,
  messages: readonly AiAssistantMessage[],
) => {
  const payload = buildAiAssistantImport(messages);
  if (!payload.length) return null;
  const response = await nutritionClient.post<{ conversation?: unknown }>(
    '/ai-assistant/conversations/import',
    { import_id: importId, messages: payload },
  );
  return toAiAssistantConversation(response.conversation);
};

export const listAiAssistantMemories = async (): Promise<AiAssistantMemory[]> => {
  const response = await nutritionClient.get<{ memories?: unknown }>('/ai-assistant/memories');
  return toAiAssistantMemories(response.memories);
};

export const deleteAiAssistantMemory = (memoryId: string) =>
  nutritionClient.delete(`/ai-assistant/memories/${encodeURIComponent(memoryId)}`);

export const deleteAllAiAssistantMemories = () => nutritionClient.delete('/ai-assistant/memories');

export const listAiAssistantShares = async (): Promise<{
  shares: AiAssistantShare[];
  professionals: AiAssistantProfessional[];
}> => {
  const response = await nutritionClient.get<{ shares?: unknown; professionals?: unknown }>(
    '/ai-assistant/shares',
  );
  const professionals = Array.isArray(response.professionals)
    ? response.professionals.filter(
        (entry): entry is AiAssistantProfessional =>
          Boolean(entry) &&
          typeof (entry as AiAssistantProfessional).id === 'number' &&
          typeof (entry as AiAssistantProfessional).name === 'string',
      )
    : [];
  return { shares: toAiAssistantShares(response.shares), professionals };
};

export const createAiAssistantShare = (input: {
  professionalId: number;
  kind: AiAssistantShareKind;
  conversationId?: string;
}) =>
  nutritionClient.post('/ai-assistant/shares', {
    professional_id: input.professionalId,
    kind: input.kind,
    ...(input.conversationId ? { conversation_id: input.conversationId } : {}),
  });

export const revokeAiAssistantShare = (shareId: string) =>
  nutritionClient.delete(`/ai-assistant/shares/${encodeURIComponent(shareId)}`);

// ---- Local cache, to open fast and without connection ----

export const loadCachedAiAssistantConversations = async (
  userId: string,
): Promise<AiAssistantConversation[]> => {
  try {
    const stored = await AsyncStorage.getItem(CONVERSATIONS_KEY(userId));
    if (!stored) return [];
    const parsed = JSON.parse(stored) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(
          (entry): entry is AiAssistantConversation =>
            Boolean(entry) && typeof (entry as AiAssistantConversation).id === 'string',
        )
      : [];
  } catch {
    return [];
  }
};

export const saveCachedAiAssistantConversations = async (
  userId: string,
  conversations: AiAssistantConversation[],
) => {
  try {
    await AsyncStorage.setItem(CONVERSATIONS_KEY(userId), JSON.stringify(conversations.slice(0, 50)));
  } catch {
    // Best-effort cache.
  }
};

export const loadCachedAiAssistantMessages = async (
  userId: string,
  conversationId: string,
): Promise<AiAssistantMessage[]> => {
  try {
    const stored = await AsyncStorage.getItem(MESSAGES_KEY(userId, conversationId));
    return stored ? sanitizeStoredMessages(JSON.parse(stored)) : [];
  } catch {
    return [];
  }
};

export const saveCachedAiAssistantMessages = async (
  userId: string,
  conversationId: string,
  messages: AiAssistantMessage[],
) => {
  try {
    await AsyncStorage.setItem(
      MESSAGES_KEY(userId, conversationId),
      JSON.stringify(messages.slice(-CACHED_MESSAGES)),
    );
  } catch {
    // Best-effort cache.
  }
};

export const clearCachedAiAssistantMessages = async (userId: string, conversationId: string) => {
  try {
    await AsyncStorage.removeItem(MESSAGES_KEY(userId, conversationId));
  } catch {
    // Best-effort.
  }
};

/** The id of the one-time upload, made once per account and device. */
export const getAiAssistantImportState = async (
  userId: string,
): Promise<{ importId: string | null; done: boolean }> => {
  try {
    const stored = await AsyncStorage.getItem(IMPORT_KEY(userId));
    if (!stored) return { importId: null, done: false };
    const parsed = JSON.parse(stored) as { importId?: unknown; done?: unknown };
    return {
      importId: typeof parsed.importId === 'string' ? parsed.importId : null,
      done: parsed.done === true,
    };
  } catch {
    return { importId: null, done: false };
  }
};

export const setAiAssistantImportState = async (
  userId: string,
  state: { importId: string; done: boolean },
) => {
  try {
    await AsyncStorage.setItem(IMPORT_KEY(userId), JSON.stringify(state));
  } catch {
    // Best-effort; the server stores a retried upload once.
  }
};

/**
 * Records what the client did with a proposal card. The change itself already
 * went through the diet endpoints; this is the record, kept with the message
 * in a server conversation.
 */
export const recordAiAssistantAction = (input: {
  action: 'food_swap' | 'daily_menu_choice';
  status: 'applied' | 'undone' | 'failed';
  cardId: string;
  conversationId?: string | null;
  messageId?: string | null;
  detail?: { from?: string; to?: string };
}) =>
  nutritionClient.post('/ai-assistant/actions', {
    action: input.action,
    status: input.status,
    card_id: input.cardId,
    ...(input.conversationId && input.messageId
      ? { conversation_id: input.conversationId, message_id: input.messageId }
      : {}),
    ...(input.detail ? { detail: input.detail } : {}),
  });
