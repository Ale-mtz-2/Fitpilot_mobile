import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, useAurora } from '../../theme/aurora';
import { ChatAiBadge } from './ChatAiBadge';

type ButtonProps = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows a spinner in the button's place, e.g. while the chat refreshes. */
  busy?: boolean;
};

/** A 44 round button with no frame, for the two ends of the header. */
export const ChatHeaderButton: React.FC<ButtonProps> = ({ icon, label, onPress, disabled, busy }) => {
  const aurora = useAurora();
  if (busy) {
    return (
      <View style={styles.button}>
        <ActivityIndicator size="small" color={aurora.muted} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.button,
        disabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Ionicons name={icon} size={22} color={aurora.text} />
    </Pressable>
  );
};

type Props = {
  onBack: () => void;
  backLabel?: string;
  avatar: React.ReactNode;
  title: string;
  /** The professional's role, or "Asistente FitPilot". */
  subtitle: string;
  /** Marks the copilot: an "IA" tag after the subtitle. */
  showAiBadge?: boolean;
  /** A tap on the IA tag, e.g. to show the full AI notice again. */
  onAiBadgePress?: () => void;
  /** Usually a ChatHeaderButton with the conversation's options. */
  right?: React.ReactNode;
};

/** Glass bar with a hairline: back, avatar of 40, title of 17 and subtitle of 13. */
export const ChatHeader: React.FC<Props> = ({
  onBack,
  backLabel = 'Volver',
  avatar,
  title,
  subtitle,
  showAiBadge = false,
  onAiBadgePress,
  right,
}) => {
  const aurora = useAurora();
  return (
    <View
      style={[styles.header, { backgroundColor: aurora.glass, borderBottomColor: aurora.border }]}
    >
      <ChatHeaderButton icon="chevron-back" label={backLabel} onPress={onBack} />
      {avatar}
      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: aurora.text }]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <View style={styles.subtitleRow}>
          <Text style={[styles.subtitle, { color: aurora.faint }]} numberOfLines={1}>
            {subtitle}
          </Text>
          {showAiBadge && onAiBadgePress ? (
            <Pressable
              onPress={onAiBadgePress}
              accessibilityRole="button"
              accessibilityLabel="Sobre las respuestas con IA"
              hitSlop={12}
              style={({ pressed }) => (pressed ? styles.pressed : null)}
            >
              <ChatAiBadge />
            </Pressable>
          ) : showAiBadge ? (
            <ChatAiBadge />
          ) : null}
        </View>
      </View>
      {right}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 6,
    paddingRight: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  titleBlock: { flex: 1, minWidth: 0 },
  title: { ...auroraFont('extrabold'), fontSize: 17, lineHeight: 22 },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  subtitle: { ...auroraFont('semibold'), fontSize: 13, lineHeight: 17, flexShrink: 1 },
});
