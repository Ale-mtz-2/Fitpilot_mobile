import { create } from 'zustand';
import {
  clearAiAssistantHistory,
  loadAiAssistantHistory,
  saveAiAssistantHistory,
  sendAiAssistantFeedback,
  streamAiAssistantReply,
} from '../services/aiAssistant';
import {
  buildRequestMessages,
  createAiAssistantMessage,
  describeAiAssistantError,
} from '../utils/aiAssistant';
import {
  insertAiAssistantStreamedCard,
  stripAiAssistantCardLines,
} from '../utils/aiAssistantParts';
import type {
  AiAssistantContextStatuses,
  AiAssistantFeedbackRating,
  AiAssistantMessage,
} from '../types/aiAssistant';
import type { AiAssistantUiPart } from '../types/aiAssistantUi';
import type { ApiError } from '../types';

type AiAssistantState = {
  userId: string | null;
  messages: AiAssistantMessage[];
  isSending: boolean;
  isHydrated: boolean;
  /** Message shown under the conversation when the last request failed. */
  errorMessage: string | null;
  /** How each context source fared for the last answer; null before the first answer. */
  lastContext: AiAssistantContextStatuses | null;
  /** The assistant message still receiving text; not saved until it is complete. */
  streamingMessageId: string | null;
  /** The answer being typed out on screen; older answers show whole. */
  animatedMessageId: string | null;

  hydrate: (userId: string) => Promise<void>;
  send: (text: string) => Promise<void>;
  retry: () => Promise<void>;
  clear: () => Promise<void>;
  /** Called by the bubble once the typed-out answer is fully shown. */
  finishAnimation: (messageId: string) => void;
  /**
   * Thumbs up or down on an answer. Shown at once; taken back if the backend
   * does not accept it. Tapping the same rating again does nothing.
   */
  rate: (messageId: string, rating: AiAssistantFeedbackRating) => Promise<void>;
};

export const useAiAssistantStore = create<AiAssistantState>((set, get) => {
  // Bumped whenever the conversation is replaced (account change, clear) so a
  // late response never lands in a conversation it doesn't belong to.
  let epoch = 0;
  let activeRequest: AbortController | null = null;

  const cancelActiveRequest = () => {
    activeRequest?.abort();
    activeRequest = null;
  };

  const persist = () => {
    const { userId, messages } = get();
    if (userId) {
      void saveAiAssistantHistory(userId, messages);
    }
  };

  // Sends the conversation as it stands; the last delivered message must be the user's.
  const requestReply = async () => {
    const requestMessages = buildRequestMessages(get().messages);
    if (requestMessages.length === 0) {
      return;
    }

    const requestEpoch = epoch;
    const request = new AbortController();
    activeRequest = request;
    set({ isSending: true, errorMessage: null });

    // Created with the first card or piece of text, then grown in place.
    let answerId: string | null = null;
    const updateAnswer = (
      change: (message: AiAssistantMessage) => AiAssistantMessage,
    ) => {
      if (epoch !== requestEpoch) {
        return;
      }
      if (!answerId) {
        const answer = change(createAiAssistantMessage('assistant', ''));
        answerId = answer.id;
        set((state) => ({
          messages: [...state.messages, answer],
          streamingMessageId: answer.id,
          animatedMessageId: answer.id,
        }));
        return;
      }
      const id = answerId;
      set((state) => ({
        messages: state.messages.map((message) => (message.id === id ? change(message) : message)),
      }));
    };
    const appendToAnswer = (text: string) =>
      updateAnswer((message) => ({ ...message, content: message.content + text }));
    // Cards come whole, before the text; they are dropped with the answer if
    // the stream breaks before `done`.
    const addCard = (part: AiAssistantUiPart, index: number) =>
      updateAnswer((message) => ({
        ...message,
        parts: insertAiAssistantStreamedCard(message.parts, part, index),
      }));

    try {
      const response = await streamAiAssistantReply(requestMessages, {
        signal: request.signal,
        onPart: addCard,
        onDelta: appendToAnswer,
      });
      if (epoch !== requestEpoch) {
        return;
      }
      if (!answerId) {
        appendToAnswer(response.reply);
      }
      const id = answerId;
      // The final reply and parts are what to keep; the streamed ones only had
      // to look right.
      set((state) => ({
        messages: state.messages.map((message) => {
          if (message.id !== id) return message;
          const { parts: _streamed, ...rest } = message;
          return {
            ...rest,
            content: response.reply,
            ...(response.parts ? { parts: response.parts } : {}),
            ...(response.generation_id ? { generationId: response.generation_id } : {}),
            ...(response.quick_replies ? { quickReplies: response.quick_replies } : {}),
          };
        }),
        lastContext: response.context,
        isSending: false,
        streamingMessageId: null,
      }));
      persist();
    } catch (error) {
      if (epoch !== requestEpoch) {
        return;
      }
      const partialId = answerId;
      set((state) => {
        // A half-written answer is dropped so the question can be retried.
        const messages = state.messages.filter((message) => message.id !== partialId);
        const lastIndex = messages.length - 1;
        if (lastIndex >= 0 && messages[lastIndex].role === 'user') {
          messages[lastIndex] = { ...messages[lastIndex], status: 'failed' };
        }
        return {
          messages,
          isSending: false,
          streamingMessageId: null,
          animatedMessageId: null,
          errorMessage: describeAiAssistantError(error as ApiError),
        };
      });
      persist();
    } finally {
      if (activeRequest === request) {
        activeRequest = null;
      }
    }
  };

  return {
    userId: null,
    messages: [],
    isSending: false,
    isHydrated: false,
    errorMessage: null,
    lastContext: null,
    streamingMessageId: null,
    animatedMessageId: null,

    hydrate: async (userId) => {
      if (get().userId === userId && get().isHydrated) {
        return;
      }
      epoch += 1;
      cancelActiveRequest();
      set({
        userId,
        messages: [],
        isHydrated: false,
        isSending: false,
        errorMessage: null,
        lastContext: null,
        streamingMessageId: null,
        animatedMessageId: null,
      });
      const messages = await loadAiAssistantHistory(userId);
      if (get().userId === userId) {
        set({ messages, isHydrated: true });
      }
    },

    send: async (text) => {
      const content = text.trim();
      if (!content || get().isSending || !get().userId) {
        return;
      }
      set((state) => ({
        messages: [...state.messages, createAiAssistantMessage('user', content)],
      }));
      persist();
      await requestReply();
    },

    retry: async () => {
      if (get().isSending) {
        return;
      }
      const messages = get().messages;
      const last = messages[messages.length - 1];
      if (!last || last.role !== 'user' || last.status !== 'failed') {
        return;
      }
      set({
        messages: [...messages.slice(0, -1), { ...last, status: 'sent' }],
      });
      await requestReply();
    },

    clear: async () => {
      const { userId } = get();
      epoch += 1;
      cancelActiveRequest();
      set({
        messages: [],
        errorMessage: null,
        lastContext: null,
        isSending: false,
        streamingMessageId: null,
        animatedMessageId: null,
      });
      if (userId) {
        await clearAiAssistantHistory(userId);
      }
    },

    finishAnimation: (messageId) => {
      if (get().animatedMessageId === messageId && get().streamingMessageId !== messageId) {
        set({ animatedMessageId: null });
      }
    },

    rate: async (messageId, rating) => {
      const message = get().messages.find((entry) => entry.id === messageId);
      if (!message?.generationId || message.role !== 'assistant' || message.feedback === rating) {
        return;
      }
      const previous = message.feedback;
      const requestEpoch = epoch;
      const setFeedback = (feedback: AiAssistantFeedbackRating | undefined) => {
        set((state) => ({
          messages: state.messages.map((entry) => {
            if (entry.id !== messageId) return entry;
            const { feedback: _old, ...rest } = entry;
            return feedback ? { ...rest, feedback } : rest;
          }),
        }));
        persist();
      };
      setFeedback(rating);
      try {
        await sendAiAssistantFeedback({
          generationId: message.generationId,
          rating,
          reply: stripAiAssistantCardLines(message.content),
        });
      } catch {
        // The rating is a nicety: if it did not reach the backend, show it as
        // it was so the client can try again.
        if (epoch === requestEpoch) {
          setFeedback(previous);
        }
      }
    },
  };
});
