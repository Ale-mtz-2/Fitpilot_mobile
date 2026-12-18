import { StyleSheet } from 'react-native';
import type { AppTheme } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';

/** Width of the avatar slot next to received bubbles, and its gap. */
export const CHAT_AVATAR_SLOT = 26;
export const CHAT_AVATAR_GAP = 8;

/**
 * The bubble both chats share. Yours is flat Aurora blue; the one you receive
 * is white with a hairline and a soft shadow. Radius 20 with the tail corner
 * at 6, padding 14 × 10, text 15 on 22.
 */
export const createChatBubbleStyles = (theme: AppTheme) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    bubble: {
      maxWidth: '82%',
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    sent: {
      alignSelf: 'flex-end',
      backgroundColor: aurora.tones.blue.tone,
      borderBottomRightRadius: 6,
    },
    received: {
      alignSelf: 'flex-start',
      // Always inside ChatReceivedRow, which limits the width with the avatar slot.
      maxWidth: '100%',
      flexShrink: 1,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      borderBottomLeftRadius: 6,
      boxShadow: aurora.shadow,
    },
    sending: { opacity: 0.7 },
    failed: {
      backgroundColor: aurora.tones.rose.soft,
      borderWidth: 1,
      borderColor: aurora.tones.rose.line,
    },
    text: { ...auroraFont('medium'), fontSize: 15, lineHeight: 22 },
    textSent: { color: aurora.onTone },
    textReceived: { color: aurora.text },
    // A failed bubble is pale rose, so its text goes back to the normal ink.
    textFailed: { color: aurora.text },
    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      marginTop: 4,
    },
    metaText: { ...auroraFont('semibold'), fontSize: 11, lineHeight: 14 },
    metaTextSent: { color: aurora.onTone, opacity: 0.85 },
    metaTextReceived: { color: aurora.faint },
    metaTextFailed: { color: aurora.faint },
  });
};
