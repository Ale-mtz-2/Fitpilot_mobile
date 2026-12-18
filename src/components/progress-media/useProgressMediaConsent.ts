import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '../../store/authStore';

// La primera vez que el cliente va a compartir fotos o videos, se le explica quién los verá y
// se le pide aceptar. Se recuerda por usuario en el teléfono.
const CONSENT_VERSION = 1;
const keyFor = (userId: string) => `fitpilot:progress-media:consent:v${CONSENT_VERSION}:${userId}`;

export const useProgressMediaConsent = () => {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [accepted, setAccepted] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setAccepted(null);
      return;
    }
    AsyncStorage.getItem(keyFor(userId))
      .then((value) => {
        if (active) {
          setAccepted(value === 'accepted');
        }
      })
      .catch(() => {
        if (active) {
          setAccepted(false);
        }
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const accept = useCallback(async () => {
    setAccepted(true);
    if (userId) {
      await AsyncStorage.setItem(keyFor(userId), 'accepted').catch(() => undefined);
    }
  }, [userId]);

  return { accepted, accept };
};
