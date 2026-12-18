import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useAiAssistantStore } from '../../../store/aiAssistantStore';
import type { AiAssistantCardActionKind } from '../../../types/aiAssistant';
import type { AiAssistantCardContext } from './registry';

type Detail = { from?: string; to?: string };

/**
 * Confirm, apply and undo for the cards that propose a change. Nothing
 * changes until the client confirms; each result goes on the message so the
 * card shows it later, and to the backend's record.
 */
export const useAiAssistantCardAction = (
  context: AiAssistantCardContext,
  kind: AiAssistantCardActionKind,
) => {
  const recordCardAction = useAiAssistantStore((state) => state.recordCardAction);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const applied = context.lastAction?.status === 'applied' ? context.lastAction : null;
  // An answer still arriving has no id to record on yet.
  const ready = Boolean(context.messageId) && !busy;

  const record = useCallback(
    (status: 'applied' | 'undone' | 'failed', detail: Detail) => {
      if (!context.messageId) return;
      recordCardAction(context.messageId, {
        card_id: context.cardId,
        action: kind,
        status,
        detail,
      });
    },
    [context.cardId, context.messageId, kind, recordCardAction],
  );

  const run = useCallback(
    async (work: () => Promise<unknown>, status: 'applied' | 'undone', detail: Detail) => {
      setBusy(true);
      setError(null);
      try {
        await work();
        record(status, detail);
      } catch {
        setError(
          status === 'applied'
            ? 'No se pudo hacer el cambio. Inténtalo de nuevo.'
            : 'No se pudo deshacer. Inténtalo de nuevo.',
        );
        record('failed', detail);
      } finally {
        setBusy(false);
      }
    },
    [record],
  );

  /** Asks first; applies only on "confirm". */
  const confirmAndApply = useCallback(
    (options: {
      title: string;
      message: string;
      confirm: string;
      work: () => Promise<unknown>;
      detail: Detail;
    }) => {
      if (!ready) return;
      Alert.alert(options.title, options.message, [
        { text: 'Cancelar', style: 'cancel' },
        { text: options.confirm, onPress: () => void run(options.work, 'applied', options.detail) },
      ]);
    },
    [ready, run],
  );

  const undo = useCallback(
    (work: () => Promise<unknown>, detail: Detail) => {
      if (!ready) return;
      void run(work, 'undone', detail);
    },
    [ready, run],
  );

  return { applied, busy, error, ready, confirmAndApply, undo };
};
