import { create } from 'zustand';
import {
  clearAiAssistantHistory,
  loadAiAssistantHistory,
  saveAiAssistantHistory,
  sendAiAssistantMessages,
} from '../services/aiAssistant';
import { buildRequestMessages, createAiAssistantMessage } from '../utils/aiAssistant';
import type {
  AiAssistantContextAvailability,
  AiAssistantMessage,
} from '../types/aiAssistant';
import type { ApiError } from '../types';

type AiAssistantState = {
  userId: string | null;
  messages: AiAssistantMessage[];
  isSending: boolean;
  isHydrated: boolean;
  /** Message shown under the conversation when the last request failed. */
  errorMessage: string | null;
  /** Which context sources the last answer used; null before the first answer. */
  lastContext: AiAssistantContextAvailability | null;

  hydrate: (userId: string) => Promise<void>;
  send: (text: string) => Promise<void>;
  retry: () => Promise<void>;
  clear: () => Promise<void>;
};

const friendlyError = (error: ApiError | undefined): string => {
  switch (error?.status) {
    case 429:
      return 'Has enviado muchos mensajes seguidos. Espera un momento e inténtalo de nuevo.';
    case 503:
      return 'El asistente no está disponible en este momento. Inténtalo de nuevo en unos minutos.';
    case 403:
      return 'El asistente solo está disponible para clientes.';
    default:
      return error?.code === 'OFFLINE' || error?.code === 'NETWORK_ERROR'
        ? error.message
        : 'No pudimos obtener una respuesta. Inténtalo de nuevo.';
  }
};

export const useAiAssistantStore = create<AiAssistantState>((set, get) => {
  // Bumped whenever the conversation is replaced (account change, clear) so a
  // late response never lands in a conversation it doesn't belong to.
  let epoch = 0;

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
    set({ isSending: true, errorMessage: null });

    try {
      const response = await sendAiAssistantMessages(requestMessages);
      if (epoch !== requestEpoch) {
        return;
      }
      set((state) => ({
        messages: [...state.messages, createAiAssistantMessage('assistant', response.reply)],
        lastContext: response.context,
        isSending: false,
      }));
      persist();
    } catch (error) {
      if (epoch !== requestEpoch) {
        return;
      }
      set((state) => {
        const messages = [...state.messages];
        const lastIndex = messages.length - 1;
        if (lastIndex >= 0 && messages[lastIndex].role === 'user') {
          messages[lastIndex] = { ...messages[lastIndex], status: 'failed' };
        }
        return {
          messages,
          isSending: false,
          errorMessage: friendlyError(error as ApiError),
        };
      });
      persist();
    }
  };

  return {
    userId: null,
    messages: [],
    isSending: false,
    isHydrated: false,
    errorMessage: null,
    lastContext: null,

    hydrate: async (userId) => {
      if (get().userId === userId && get().isHydrated) {
        return;
      }
      epoch += 1;
      set({
        userId,
        messages: [],
        isHydrated: false,
        isSending: false,
        errorMessage: null,
        lastContext: null,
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
      set({ messages: [], errorMessage: null, lastContext: null, isSending: false });
      if (userId) {
        await clearAiAssistantHistory(userId);
      }
    },
  };
});
