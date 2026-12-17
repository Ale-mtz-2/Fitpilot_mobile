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

export type AiAssistantContextAvailability = {
  profile: boolean;
  diet: boolean;
  training: boolean;
};

export type AiAssistantReply = {
  reply: string;
  model: string;
  context: AiAssistantContextAvailability;
};
