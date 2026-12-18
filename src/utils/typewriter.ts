/** Slowest reveal, so a short answer still reads like typing. */
export const TYPEWRITER_MIN_CHARS_PER_SECOND = 45;
/**
 * The reveal speeds up with the text still hidden, catching up in about this
 * long: a whole answer that arrives at once takes a couple of seconds, and a
 * streamed one stays just behind the network.
 */
export const TYPEWRITER_CATCH_UP_SECONDS = 0.5;

/**
 * How many characters to show after `elapsedMs`, given how many are shown
 * and how many exist. Fractions carry over in `shown`; render
 * `Math.floor(shown)` characters.
 */
export const advanceTypewriter = (
  shown: number,
  available: number,
  elapsedMs: number,
): number => {
  if (shown >= available) {
    return available;
  }
  const hidden = available - shown;
  const charsPerSecond = Math.max(
    TYPEWRITER_MIN_CHARS_PER_SECOND,
    hidden / TYPEWRITER_CATCH_UP_SECONDS,
  );
  // A long pause (app in background) must not dump everything in one frame.
  const seconds = Math.min(Math.max(elapsedMs, 0), 100) / 1000;
  return Math.min(available, shown + charsPerSecond * seconds);
};
