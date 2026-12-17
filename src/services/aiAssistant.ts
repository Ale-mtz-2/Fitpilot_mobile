import AsyncStorage from '@react-native-async-storage/async-storage';
import { nutritionClient } from './api';
import { getTodayDateKey } from '../utils/date';
import {
  AI_ASSISTANT_MAX_STORED_MESSAGES,
  sanitizeStoredMessages,
} from '../utils/aiAssistant';
import type {
  AiAssistantMessage,
  AiAssistantReply,
  AiAssistantRequestMessage,
} from '../types/aiAssistant';

// LLM answers take longer than the default 30 s request timeout used elsewhere.
const AI_ASSISTANT_TIMEOUT_MS = 60_000;
// Under the shared cache prefix so logout (clearFitpilotPersistentCaches) wipes it.
const HISTORY_KEY_PREFIX = 'fitpilot:cache:ai-assistant:history:v1:';

export const sendAiAssistantMessages = (messages: AiAssistantRequestMessage[]) =>
  nutritionClient.post<AiAssistantReply>(
    '/ai-assistant/chat',
    { messages, local_date: getTodayDateKey() },
    { timeout: AI_ASSISTANT_TIMEOUT_MS },
  );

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
