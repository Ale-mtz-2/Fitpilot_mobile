import type { AiAssistantPart } from './aiAssistantUi';

export type AiAssistantRole = 'user' | 'assistant';

export type AiAssistantMessageStatus = 'sent' | 'failed';

export type AiAssistantMessage = {
  id: string;
  /** Its id on the server, in a conversation kept there. */
  serverId?: string;
  role: AiAssistantRole;
  content: string;
  createdAt: string;
  /** Only user messages can fail; a failed one is not sent to the model again until retried. */
  status: AiAssistantMessageStatus;
  /**
   * Cards and text in order, for answers from a backend that sends cards.
   * `content` stays the whole text (with one hidden "[Tarjeta: …]" line per
   * card) because it is what goes back to the model as history.
   */
  parts?: AiAssistantPart[];
  /** Id of the answer in the backend's usage log; what feedback refers to. */
  generationId?: string;
  /** Follow-up questions the backend offers after this answer (at most 3). */
  quickReplies?: string[];
  /** The client's thumbs up or down on this answer. */
  feedback?: AiAssistantFeedbackRating;
  /** What the client did with this answer's proposal cards, oldest first. */
  actions?: AiAssistantCardAction[];
};

export type AiAssistantCardActionKind = 'food_swap' | 'daily_menu_choice';

/** One thing the client did with a proposal card. */
export type AiAssistantCardAction = {
  card_id: string;
  action: AiAssistantCardActionKind;
  status: 'applied' | 'undone' | 'failed';
  detail: { from?: string; to?: string };
  at: string;
};

export type AiAssistantFeedbackRating = 'positive' | 'negative';

export type AiAssistantRequestMessage = {
  role: AiAssistantRole;
  content: string;
};

export type AiAssistantContextSource = 'profile' | 'diet' | 'training';

/** ok: used in the answer · none: the client has no such data · error: the lookup failed. */
export type AiAssistantContextStatus = 'ok' | 'none' | 'error';

export type AiAssistantContextStatuses = Record<AiAssistantContextSource, AiAssistantContextStatus>;

export type AiAssistantReply = {
  reply: string;
  model: string;
  context: AiAssistantContextStatuses;
  /** Only when the app sent ui_capabilities and the backend knows cards. */
  parts?: AiAssistantPart[];
  /** Follow-up questions for the client to tap; only with cards. */
  quick_replies?: string[];
  /** Id of this answer in the backend's usage log. */
  generation_id?: string;
  /** Only in a server conversation: where the question and answer are stored. */
  conversation_id?: string;
  user_message_id?: string;
  message_id?: string;
};

/** A copilot conversation kept on the server. */
export type AiAssistantConversation = {
  id: string;
  title: string | null;
  messageCount: number;
  lastMessageAt: string | null;
  createdAt: string | null;
  /** The newest message, on one line. */
  preview: string | null;
  /** Shared right now with at least one professional. */
  shared: boolean;
};

export type AiAssistantMemoryCategory = 'preference' | 'routine' | 'goal' | 'other';

/** A fact the client asked the assistant to remember. */
export type AiAssistantMemory = {
  id: string;
  content: string;
  category: AiAssistantMemoryCategory;
  createdAt: string | null;
};

export type AiAssistantShareKind = 'conversation' | 'memories';

export type AiAssistantShare = {
  id: string;
  kind: AiAssistantShareKind;
  professional: { id: number; name: string | null };
  conversation: { id: string; title: string | null } | null;
  createdAt: string | null;
};

/** A professional the client works with today. */
export type AiAssistantProfessional = { id: number; name: string };

/** What a server conversation's turn sends instead of the whole history. */
export type AiAssistantConversationRequest = {
  conversationId: string;
  message: string;
  /** The local message id, so a retried question is stored once. */
  clientMessageId: string;
};
