import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetch as expoFetch } from 'expo/fetch';
import {
  createHttpApiError,
  createTransportApiError,
  getAccessToken,
  getNutritionApiUrl,
  handleUnauthorizedResponse,
  nutritionClient,
  refreshAccessToken,
} from './api';
import { useConnectivityStore } from '../store/connectivityStore';
import { getTodayDateKey } from '../utils/date';
import {
  AI_ASSISTANT_MAX_STORED_MESSAGES,
  sanitizeStoredMessages,
} from '../utils/aiAssistant';
import {
  AI_ASSISTANT_UI_CAPABILITIES,
  sanitizeAiAssistantGenerationId,
  sanitizeAiAssistantPart,
  sanitizeAiAssistantParts,
  sanitizeAiAssistantQuickReplies,
} from '../utils/aiAssistantParts';
import {
  createServerSentEventParser,
  type ServerSentEvent,
} from '../utils/serverSentEvents';
import type { ApiError } from '../types';
import type {
  AiAssistantContextStatuses,
  AiAssistantConversationRequest,
  AiAssistantFeedbackRating,
  AiAssistantMessage,
  AiAssistantReply,
  AiAssistantRequestMessage,
} from '../types/aiAssistant';
import type { AiAssistantUiPart } from '../types/aiAssistantUi';

// LLM answers take longer than the default 30 s request timeout used elsewhere.
const AI_ASSISTANT_TIMEOUT_MS = 60_000;
// A stream that sends nothing for this long is treated as a dropped connection.
const AI_ASSISTANT_STREAM_IDLE_TIMEOUT_MS = 45_000;
// Under the shared cache prefix so logout (clearFitpilotPersistentCaches) wipes it.
const HISTORY_KEY_PREFIX = 'fitpilot:cache:ai-assistant:history:v1:';

/** The cards this app can draw; a backend without cards ignores it. */
const uiCapabilities = () => ({ components: [...AI_ASSISTANT_UI_CAPABILITIES] });

/**
 * The whole history (local conversations), or one question in a
 * conversation the server keeps.
 */
export type AiAssistantChatRequest = AiAssistantRequestMessage[] | AiAssistantConversationRequest;

const requestBody = (request: AiAssistantChatRequest) => ({
  ...(Array.isArray(request)
    ? { messages: request }
    : {
        conversation_id: request.conversationId,
        message: request.message,
        client_message_id: request.clientMessageId,
      }),
  local_date: getTodayDateKey(),
  ui_capabilities: uiCapabilities(),
});

/**
 * Keeps only the parts this app can draw, and the quick replies and
 * generation id when they are well formed; absent fields stay absent.
 */
const withSafeParts = (reply: AiAssistantReply): AiAssistantReply => {
  const parts = sanitizeAiAssistantParts(reply.parts);
  const quickReplies = sanitizeAiAssistantQuickReplies(reply.quick_replies);
  const generationId = sanitizeAiAssistantGenerationId(reply.generation_id);
  const {
    parts: _parts,
    quick_replies: _quickReplies,
    generation_id: _generationId,
    conversation_id: _conversationId,
    user_message_id: _userMessageId,
    message_id: _messageId,
    ...rest
  } = reply;
  const id = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
  const conversationId = id(reply.conversation_id);
  return {
    ...rest,
    ...(parts ? { parts } : {}),
    ...(quickReplies ? { quick_replies: quickReplies } : {}),
    ...(generationId ? { generation_id: generationId } : {}),
    ...(conversationId
      ? {
          conversation_id: conversationId,
          ...(id(reply.user_message_id) ? { user_message_id: id(reply.user_message_id) } : {}),
          ...(id(reply.message_id) ? { message_id: id(reply.message_id) } : {}),
        }
      : {}),
  };
};

export const sendAiAssistantMessages = async (request: AiAssistantChatRequest) =>
  withSafeParts(
    await nutritionClient.post<AiAssistantReply>('/ai-assistant/chat', requestBody(request), {
      timeout: AI_ASSISTANT_TIMEOUT_MS,
    }),
  );

export type AiAssistantStreamHandlers = {
  /** Which context sources the answer uses; arrives before any text. */
  onContext?: (context: AiAssistantContextStatuses) => void;
  /** A whole card, before any text, with its position among the cards. */
  onPart?: (part: AiAssistantUiPart, index: number) => void;
  /** Text to append to the answer, as the model writes it. */
  onDelta: (text: string) => void;
  /** Aborting it stops the request; the promise then rejects with code ABORTED. */
  signal?: AbortSignal;
};

const readJson = async (response: { text: () => Promise<string> }): Promise<unknown> => {
  try {
    return JSON.parse(await response.text()) as unknown;
  } catch {
    return null;
  }
};

const parseEventData = (event: ServerSentEvent): Record<string, unknown> => {
  try {
    const data = JSON.parse(event.data) as unknown;
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

const abortedError = (): ApiError => {
  const error = new Error('Request aborted') as ApiError;
  error.code = 'ABORTED';
  return error;
};

/**
 * Asks for an answer and hands its text over while the model writes it
 * (POST /ai-assistant/chat/stream, server-sent events). Resolves with the
 * whole reply, which is the text to keep, or rejects with an ApiError as
 * sendAiAssistantMessages does. A backend without the stream endpoint gets
 * the regular request instead, its answer passed on in one piece.
 *
 * expo/fetch rather than axios: only it exposes the body while it arrives.
 */
export const streamAiAssistantReply = async (
  request: AiAssistantChatRequest,
  handlers: AiAssistantStreamHandlers,
): Promise<AiAssistantReply> => {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (handlers.signal?.aborted) {
    throw abortedError();
  }
  handlers.signal?.addEventListener('abort', abort);

  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const resetIdleTimer = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, AI_ASSISTANT_STREAM_IDLE_TIMEOUT_MS);
  };

  // Network failures, timeouts and aborts all surface as a rejected fetch or read.
  const transport = async <T>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch {
      if (handlers.signal?.aborted) {
        throw abortedError();
      }
      throw createTransportApiError(timedOut);
    }
  };

  const body = JSON.stringify(requestBody(request));
  const open = (token: string | null) =>
    expoFetch(`${getNutritionApiUrl()}/ai-assistant/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body,
      signal: controller.signal,
    });

  try {
    resetIdleTimer();
    let response = await transport(async () => open(await getAccessToken()));

    if (response.status === 401) {
      const token = await refreshAccessToken();
      if (token) {
        response = await transport(() => open(token));
      }
      if (!token || response.status === 401) {
        await handleUnauthorizedResponse();
        throw createHttpApiError(401, null, 'Tu sesión expiró. Inicia sesión de nuevo.');
      }
    }

    if (response.status === 404) {
      const reply = await sendAiAssistantMessages(request);
      handlers.onContext?.(reply.context);
      handlers.onDelta(reply.reply);
      return reply;
    }

    if (!response.ok || !response.body) {
      throw createHttpApiError(response.status, await readJson(response));
    }
    useConnectivityStore.getState().noteBackendReachable();

    const parser = createServerSentEventParser();
    const decoder = new TextDecoder();
    const reader = response.body.getReader();
    const result: { reply: AiAssistantReply | null } = { reply: null };
    // Set once the server has sent its last event (done or error) or ended the body.
    let finished = false;

    const handle = (events: ServerSentEvent[]) => {
      for (const event of events) {
        const data = parseEventData(event);
        if (event.event === 'context') {
          handlers.onContext?.(data.context as AiAssistantContextStatuses);
        } else if (event.event === 'ui') {
          const part = sanitizeAiAssistantPart(data.part);
          if (part?.type === 'ui' && typeof data.index === 'number') {
            handlers.onPart?.(part, data.index);
          }
        } else if (event.event === 'delta') {
          if (typeof data.text === 'string' && data.text) {
            handlers.onDelta(data.text);
          }
        } else if (event.event === 'done') {
          finished = true;
          if (typeof data.reply === 'string') {
            result.reply = withSafeParts(data as unknown as AiAssistantReply);
          }
        } else if (event.event === 'error') {
          finished = true;
          throw createHttpApiError(typeof data.status === 'number' ? data.status : 503, data);
        }
      }
    };

    try {
      while (!finished) {
        resetIdleTimer();
        const { done, value } = await transport(() => reader.read());
        if (done) {
          finished = true;
          handle(parser.flush());
          break;
        }
        handle(parser.push(decoder.decode(value, { stream: true })));
      }
    } finally {
      if (finished) {
        // The server ends the body right after its last event, and expo/fetch
        // closes the stream when the native request completes. Cancelling
        // here races that close, which then throws "The stream is not in a
        // state that permits close" (expo 54): only let the reader go.
        try {
          reader.releaseLock();
        } catch {
          // Nothing to release.
        }
      } else {
        // Early exit (abort, timeout, broken connection): stop the download.
        reader.cancel().catch(() => undefined);
      }
    }

    if (!result.reply) {
      // The connection closed before the answer was complete.
      throw createTransportApiError(false);
    }
    return result.reply;
  } finally {
    clearTimeout(idleTimer);
    handlers.signal?.removeEventListener('abort', abort);
  }
};

// What the backend keeps of the answer next to the rating.
const MAX_FEEDBACK_REPLY_LENGTH = 8000;

/**
 * The client's thumbs up or down on one answer (POST /ai-assistant/feedback).
 * Rating the same answer again replaces the earlier rating.
 */
export const sendAiAssistantFeedback = async (input: {
  generationId: string;
  rating: AiAssistantFeedbackRating;
  reply: string;
}): Promise<void> => {
  await nutritionClient.post('/ai-assistant/feedback', {
    generation_id: input.generationId,
    rating: input.rating,
    reply: input.reply.slice(0, MAX_FEEDBACK_REPLY_LENGTH),
  });
};

const historyKey = (userId: number | string) => `${HISTORY_KEY_PREFIX}${userId}`;

/** History is stored per user so a shared device never shows someone else's conversation. */
export const loadAiAssistantHistory = async (
  userId: number | string,
): Promise<AiAssistantMessage[]> => {
  try {
    const stored = await AsyncStorage.getItem(historyKey(userId));
    return stored ? sanitizeStoredMessages(JSON.parse(stored)) : [];
  } catch {
    return [];
  }
};

export const saveAiAssistantHistory = async (
  userId: number | string,
  messages: AiAssistantMessage[],
): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      historyKey(userId),
      JSON.stringify(messages.slice(-AI_ASSISTANT_MAX_STORED_MESSAGES)),
    );
  } catch {
    // Local history is best-effort; the conversation keeps working in memory.
  }
};

export const clearAiAssistantHistory = async (userId: number | string): Promise<void> => {
  try {
    await AsyncStorage.removeItem(historyKey(userId));
  } catch {
    // Best-effort.
  }
};
