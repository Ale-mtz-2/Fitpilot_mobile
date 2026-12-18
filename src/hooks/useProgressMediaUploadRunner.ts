import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { useConnectivityStore } from '../store/connectivityStore';
import {
  getNextRetryAt,
  useProgressMediaUploadStore,
} from '../store/progressMediaUploadStore';

/**
 * Keeps the progress photo and technique video uploads moving: loads the signed-in client's
 * pending queue, and runs it when the app opens, comes back to the foreground, gets its
 * network back, or a scheduled retry comes due.
 */
export function useProgressMediaUploadRunner(): void {
  const userId = useAuthStore((state) => (state.isAuthenticated ? state.user?.id ?? null : null));
  const isOffline = useConnectivityStore((state) => state.isOffline);
  const hydrate = useProgressMediaUploadStore((state) => state.hydrate);
  const process = useProgressMediaUploadStore((state) => state.process);
  const nextRetryAt = useProgressMediaUploadStore((state) => getNextRetryAt(state.jobs));

  useEffect(() => {
    void hydrate(userId).then(() => {
      if (userId) {
        void process();
      }
    });
  }, [hydrate, process, userId]);

  useEffect(() => {
    if (!isOffline && userId) {
      void process();
    }
  }, [isOffline, process, userId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void process();
      }
    });
    return () => subscription.remove();
  }, [process]);

  useEffect(() => {
    if (nextRetryAt === null || !userId) {
      return;
    }
    const delay = Math.max(1_000, nextRetryAt - Date.now());
    const timer = setTimeout(() => void process(), delay);
    return () => clearTimeout(timer);
  }, [nextRetryAt, process, userId]);
}
