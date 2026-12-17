import { useEffect, useState } from 'react';
import { useEventListener } from 'expo';
import type { VideoPlayer } from 'expo-video';

/**
 * Lo que las pantallas de video necesitan del reproductor: posición, duración, si está
 * reproduciendo y la proporción del cuadro (para dibujar encima en el lugar correcto).
 */
export const usePlayerClock = (player: VideoPlayer, intervalSeconds = 0.1) => {
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [aspect, setAspect] = useState<number | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    player.timeUpdateEventInterval = intervalSeconds;
  }, [intervalSeconds, player]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    setCurrentMs(Math.max(0, currentTime * 1000));
  });
  useEventListener(player, 'playingChange', ({ isPlaying: playing }) => {
    setIsPlaying(playing);
  });
  useEventListener(player, 'sourceLoad', ({ duration, availableVideoTracks }) => {
    setDurationMs(Math.max(0, duration * 1000));
    const size = availableVideoTracks[0]?.size;
    if (size && size.width > 0 && size.height > 0) {
      setAspect(size.width / size.height);
    }
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    setHasError(status === 'error');
    if (status === 'readyToPlay' && player.duration > 0) {
      setDurationMs(player.duration * 1000);
    }
  });

  /** Seeks and updates the shown position right away, without waiting for the next tick. */
  const seekTo = (ms: number) => {
    player.currentTime = Math.max(0, ms) / 1000;
    setCurrentMs(Math.max(0, ms));
  };

  return { currentMs, durationMs, isPlaying, aspect, hasError, seekTo };
};
