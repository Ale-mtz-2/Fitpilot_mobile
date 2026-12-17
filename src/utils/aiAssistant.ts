import type {
  AiAssistantMessage,
  AiAssistantRequestMessage,
  AiAssistantRole,
} from '../types/aiAssistant';

/** Mirrors the backend limits (ai-assistant DTO). */
export const AI_ASSISTANT_MAX_REQUEST_MESSAGES = 20;
export const AI_ASSISTANT_MAX_MESSAGE_LENGTH = 2000;
/** Local history cap; older messages are dropped so storage and the list stay small. */
export const AI_ASSISTANT_MAX_STORED_MESSAGES = 100;

let idCounter = 0;

export const createAiAssistantMessage = (
  role: AiAssistantRole,
  content: string,
  now: Date = new Date(),
): AiAssistantMessage => {
  idCounter += 1;
  return {
    id: `${now.getTime().toString(36)}-${idCounter.toString(36)}`,
    role,
    content,
    createdAt: now.toISOString(),
    status: 'sent',
  };
};

/**
 * Builds the payload for the backend: only delivered messages, truncated to the
 * server limit, starting on a user turn and ending with the pending user message.
 */
export const buildRequestMessages = (
  history: AiAssistantMessage[],
): AiAssistantRequestMessage[] => {
  const delivered = history
    .filter((message) => message.status === 'sent' && message.content.trim().length > 0)
    .map<AiAssistantRequestMessage>((message) => ({
      role: message.role,
      content: message.content.trim().slice(0, AI_ASSISTANT_MAX_MESSAGE_LENGTH),
    }));

  let window = delivered.slice(-AI_ASSISTANT_MAX_REQUEST_MESSAGES);
  while (window.length > 0 && window[0].role !== 'user') {
    window = window.slice(1);
  }
  return window;
};

const isRole = (value: unknown): value is AiAssistantRole =>
  value === 'user' || value === 'assistant';

/** Defensive parse of whatever was persisted; drops anything malformed. */
export const sanitizeStoredMessages = (value: unknown): AiAssistantMessage[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const messages: AiAssistantMessage[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<AiAssistantMessage>;
    if (
      typeof candidate.id !== 'string' ||
      !isRole(candidate.role) ||
      typeof candidate.content !== 'string' ||
      typeof candidate.createdAt !== 'string'
    ) {
      continue;
    }
    messages.push({
      id: candidate.id,
      role: candidate.role,
      content: candidate.content,
      createdAt: candidate.createdAt,
      // A message that was in flight when the app closed never got an answer.
      status: candidate.status === 'failed' ? 'failed' : 'sent',
    });
  }

  return messages.slice(-AI_ASSISTANT_MAX_STORED_MESSAGES);
};

export const AI_ASSISTANT_SUGGESTIONS = [
  '¿Para qué sirve la vitamina A?',
  '¿Qué como antes de entrenar hoy?',
  '¿Cómo voy con mi proteína del día?',
  'Explícame mi rutina de esta semana',
] as const;
