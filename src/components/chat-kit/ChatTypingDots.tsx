import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAurora } from '../../theme/aurora';
import { getChatIdentityTone, type ChatIdentity } from '../../utils/chatKit';

const DOTS = [0, 1, 2] as const;
const STEP_MS = 160;
const RISE_MS = 280;

const Dot: React.FC<{ index: number; color: string; still: boolean }> = ({ index, color, still }) => {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (still) {
      progress.value = 0;
      return;
    }
    // Each dot rises and fades in a little after the one before it, then
    // rests, so the three read as a wave while the other side writes.
    progress.value = withDelay(
      index * STEP_MS,
      withRepeat(
        withSequence(
          withTiming(1, { duration: RISE_MS, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: RISE_MS, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: STEP_MS * (DOTS.length - 1) }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(progress);
  }, [index, progress, still]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + progress.value * 0.65,
    transform: [{ translateY: -4 * progress.value }],
  }));

  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
};

type Props = {
  /** Gray dots for the care team, violet for the copilot. */
  identity: ChatIdentity;
  /** What a screen reader says, e.g. "Ana está escribiendo". */
  label: string;
};

/** Three dots that bounce while the other side is writing; the same in both chats. */
export const ChatTypingDots: React.FC<Props> = ({ identity, label }) => {
  const aurora = useAurora();
  const color = identity === 'copilot' ? getChatIdentityTone(aurora, identity).tone : aurora.muted;
  // With reduced motion the dots stay still and only the label is read out.
  const still = useReducedMotion();
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      {DOTS.map((index) => (
        <Dot key={index} index={index} color={color} still={still} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 22, paddingHorizontal: 2 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
});
