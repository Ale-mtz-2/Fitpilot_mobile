import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AiAssistantChatScreen } from '../../src/components/ai-assistant/AiAssistantChatScreen';

/** One conversation kept on the server; "new" starts one on the first question. */
export default function AiAssistantConversationRoute() {
  const { conversationId } = useLocalSearchParams<{ conversationId?: string }>();
  const id = typeof conversationId === 'string' && conversationId !== 'new' ? conversationId : null;
  // A new key per conversation, so moving between them starts clean.
  return <AiAssistantChatScreen key={id ?? 'new'} conversationId={id} />;
}
