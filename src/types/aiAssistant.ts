import type { AiAssistantPart } from './aiAssistantUi';

export type AiAssistantRole = 'user' | 'assistant';

export type AiAssistantMessageStatus = 'sent' | 'failed';

export type AiAssistantMessage = {
  id: string;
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
};
