import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { advanceTypewriter } from '../../utils/typewriter';

// Never cut an emoji (a UTF-16 surrogate pair) in half.
const safeCut = (text: string, count: number) => {
  const code = text.charCodeAt(count - 1);
  return code >= 0xd800 && code <= 0xdbff ? count - 1 : count;
};

/**
 * Reveals `text` a few characters per frame while `active`, keeping up as
 * the text grows. With Reduce Motion on, or once skipped, the text shows
 * whole as it arrives.
 */
export const useTypewriter = (text: string, active: boolean) => {
  const reduceMotion = useReducedMotion();
  const skippedRef = useRef(false);
  const animating = active && !reduceMotion && !skippedRef.current;

  const shownRef = useRef(animating ? 0 : text.length);
  const [shown, setShown] = useState(shownRef.current);
  const lengthRef = useRef(text.length);
  lengthRef.current = text.length;

  useEffect(() => {
    if (!animating) {
      shownRef.current = lengthRef.current;
      setShown(lengthRef.current);
      return undefined;
    }
    if (shownRef.current >= lengthRef.current) {
      return undefined;
    }

    let frame = 0;
    let lastTime: number | null = null;
    const tick = (time: number) => {
      const elapsed = lastTime === null ? 16 : time - lastTime;
      lastTime = time;
      shownRef.current = advanceTypewriter(shownRef.current, lengthRef.current, elapsed);
      setShown(Math.floor(shownRef.current));
      if (shownRef.current < lengthRef.current) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animating, text.length]);

  const skip = useCallback(() => {
    skippedRef.current = true;
    shownRef.current = lengthRef.current;
    setShown(lengthRef.current);
  }, []);

  const count = animating ? Math.min(shown, text.length) : text.length;
  return {
    visibleText: text.slice(0, safeCut(text, count)),
    caughtUp: count >= text.length,
    skip,
  };
};
