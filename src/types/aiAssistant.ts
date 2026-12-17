export type AiAssistantRole = 'user' | 'assistant';

export type AiAssistantMessageStatus = 'sent' | 'failed';

export type AiAssistantMessage = {
  id: string;
  role: AiAssistantRole;
  content: string;
  createdAt: string;
  /** Only user messages can fail; a failed one is not sent to the model again until retried. */
  status: AiAssistantMessageStatus;
};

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
};
