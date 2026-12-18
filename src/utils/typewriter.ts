/** Slowest reveal, so the last words of an answer still read like typing. */
export const TYPEWRITER_MIN_CHARS_PER_SECOND = 80;
/**
 * Fastest reveal. Some providers (Gemini) send the whole answer in one burst
 * after a pause; without a ceiling it would flash on screen in about a
 * second. At this pace a typical answer (~900 characters) takes 5–6 s.
 */
export const TYPEWRITER_MAX_CHARS_PER_SECOND = 180;
/**
 * Between those limits the reveal speeds up with the text still hidden,
 * catching up in about this long, so an answer streamed token by token stays
 * just behind the network.
 */
export const TYPEWRITER_CATCH_UP_SECONDS = 1;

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
  const charsPerSecond = Math.min(
    TYPEWRITER_MAX_CHARS_PER_SECOND,
    Math.max(TYPEWRITER_MIN_CHARS_PER_SECOND, hidden / TYPEWRITER_CATCH_UP_SECONDS),
  );
  // A long pause (app in background) must not dump everything in one frame.
  const seconds = Math.min(Math.max(elapsedMs, 0), 100) / 1000;
  return Math.min(available, shown + charsPerSecond * seconds);
};
