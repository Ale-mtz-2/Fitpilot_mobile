import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemedStyles } from '../../theme';
import { auroraFont, useAurora } from '../../theme/aurora';
import { getChatIdentityTone, type ChatIdentity } from '../../utils/chatKit';
import { CHAT_AVATAR_GAP, CHAT_AVATAR_SLOT, createChatBubbleStyles } from './chatBubbleStyles';
import { ChatTypingDots } from './ChatTypingDots';

/**
 * A received message: the avatar of 26 next to the last bubble of each group,
 * an empty slot of the same width next to the others so the bubbles line up.
 */
export const ChatReceivedRow: React.FC<{
  avatar?: React.ReactNode;
  /** Cards take the whole width next to the slot; bubbles stay narrower. */
  fill?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ avatar, fill = false, children, style }) => (
  <View style={[styles.receivedRow, fill ? styles.receivedRowFill : null, style]}>
    <View style={styles.avatarSlot}>{avatar ?? null}</View>
    <View style={[styles.receivedContent, fill ? styles.receivedContentFill : null]}>{children}</View>
  </View>
);

/** Time under the text; the care team chat adds the read ticks after it. */
export const ChatMessageMeta: React.FC<{
  side: 'sent' | 'received';
  failed?: boolean;
  children?: React.ReactNode;
  /** "IA · 1:05 p.m." on the left, with the feedback buttons on the right. */
  trailing?: React.ReactNode;
  text: string;
}> = ({ side, failed = false, text, children, trailing }) => {
  const bubble = useThemedStyles(createChatBubbleStyles);
  return (
    <View style={[bubble.meta, trailing ? styles.metaSpread : null]}>
      <View style={styles.metaStart}>
        <Text
          style={[
            bubble.metaText,
            failed
              ? bubble.metaTextFailed
              : side === 'sent'
                ? bubble.metaTextSent
                : bubble.metaTextReceived,
          ]}
        >
          {text}
        </Text>
        {children}
      </View>
      {trailing}
    </View>
  );
};

/** "No se envió · Reintentar" under a bubble that did not go out; the same in both chats. */
export const ChatFailedRetry: React.FC<{ onPress: () => void; disabled?: boolean }> = ({
  onPress,
  disabled,
}) => {
  const aurora = useAurora();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="No se envió. Reintentar"
      accessibilityState={{ disabled: Boolean(disabled) }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.retry,
        disabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Ionicons name="refresh" size={13} color={aurora.tones.rose.ink} />
      <Text style={[styles.retryText, { color: aurora.tones.rose.ink }]}>No se envió · Reintentar</Text>
    </Pressable>
  );
};

/** The three dots inside a received bubble, next to the avatar of whoever writes. */
export const ChatTypingBubble: React.FC<{
  identity: ChatIdentity;
  avatar: React.ReactNode;
  label: string;
}> = ({ identity, avatar, label }) => {
  const bubble = useThemedStyles(createChatBubbleStyles);
  return (
    <ChatReceivedRow avatar={avatar} style={styles.typingRow}>
      <View style={[bubble.bubble, bubble.received]} accessibilityLiveRegion="polite">
        <ChatTypingDots identity={identity} label={label} />
      </View>
    </ChatReceivedRow>
  );
};

/** A suggestion to tap, in the colour of whoever answers. */
export const ChatSuggestionChip: React.FC<{
  identity: ChatIdentity;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}> = ({ identity, label, onPress, disabled, accessibilityLabel, accessibilityHint }) => {
  const aurora = useAurora();
  const tone = getChatIdentityTone(aurora, identity);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: tone.line, backgroundColor: tone.soft },
        disabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Text style={[styles.chipText, { color: tone.ink }]}>{label}</Text>
    </Pressable>
  );
};

/** An empty chat: a large avatar, one question and the suggestions. */
export const ChatEmptyState: React.FC<{
  avatar: React.ReactNode;
  title: string;
  copy: string;
  children?: React.ReactNode;
}> = ({ avatar, title, copy, children }) => {
  const aurora = useAurora();
  return (
    <View style={styles.empty}>
      {avatar}
      <Text style={[styles.emptyTitle, { color: aurora.text }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.emptyCopy, { color: aurora.muted }]}>{copy}</Text>
      {children ? <View style={styles.emptyChips}>{children}</View> : null}
    </View>
  );
};

/** The day chip between messages: "Hoy", "Ayer" or a date. */
export const ChatDateChip: React.FC<{ label: string }> = ({ label }) => {
  const aurora = useAurora();
  if (!label) return null;
  return (
    <View
      style={[styles.dateChip, { backgroundColor: aurora.glass, borderColor: aurora.glassBorder }]}
    >
      <Text style={[styles.dateChipText, { color: aurora.muted }]}>{label}</Text>
    </View>
  );
};

/** The glass bar the composer of both chats sits on. */
export const useChatComposerBarStyle = (): ViewStyle => {
  const aurora = useAurora();
  return {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: aurora.border,
    backgroundColor: aurora.glass,
  };
};

const COMPOSER_BOTTOM = 14;
const ANDROID_NAV_BAR_FALLBACK_INSET = 16;

/**
 * Space under the composer: 14, plus the home indicator or navigation bar
 * while the keyboard is closed. The glass bar reaches the bottom edge.
 */
export const useChatComposerBottomPadding = (): number => {
  const insets = useSafeAreaInsets();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    COMPOSER_BOTTOM +
    (isKeyboardVisible
      ? 0
      : Math.max(insets.bottom, Platform.OS === 'android' ? ANDROID_NAV_BAR_FALLBACK_INSET : 0))
  );
};

const styles = StyleSheet.create({
  receivedRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: CHAT_AVATAR_GAP,
    // 82 % of the row like the sent bubbles, measured from the avatar's edge.
    maxWidth: '88%',
  },
  receivedRowFill: { maxWidth: '100%' },
  avatarSlot: { width: CHAT_AVATAR_SLOT },
  receivedContent: { flexShrink: 1, minWidth: 0 },
  receivedContentFill: { flex: 1 },
  metaSpread: { justifyContent: 'space-between' },
  metaStart: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  retry: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 4,
  },
  retryText: { ...auroraFont('bold'), fontSize: 12 },
  typingRow: { marginTop: 2 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  chipText: { ...auroraFont('semibold'), fontSize: 13 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 24,
    paddingHorizontal: 8,
  },
  emptyTitle: { ...auroraFont('extrabold'), fontSize: 20, lineHeight: 26, textAlign: 'center' },
  emptyCopy: {
    ...auroraFont('medium'),
    maxWidth: 300,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  dateChip: {
    alignSelf: 'center',
    marginVertical: 4,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  dateChipText: { ...auroraFont('bold'), fontSize: 11 },
  emptyChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
});
