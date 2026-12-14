import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, useAurora } from '../../theme/aurora';

type AuthTextFieldProps = TextInputProps & {
  label: string;
  /** Marks the field in rose, as after a failed sign-in. */
  invalid?: boolean;
};

const FIELD_HEIGHT = 58;

/**
 * Sign-in field that sits straight on the backdrop, with no card around it. The label rests
 * inside the field like a placeholder and floats to the top while focused or filled. Passing
 * `secureTextEntry` (even `false`) adds the show/hide toggle.
 */
export const AuthTextField = ({
  label,
  invalid = false,
  secureTextEntry,
  value,
  style,
  onFocus,
  onBlur,
  ...rest
}: AuthTextFieldProps) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const [isFocused, setIsFocused] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const blue = aurora.tones.blue;
  const rose = aurora.tones.rose;
  const isPassword = secureTextEntry !== undefined;
  const isFloating = isFocused || Boolean(value);
  const float = useSharedValue(isFloating ? 1 : 0);

  useEffect(() => {
    const target = isFloating ? 1 : 0;
    float.value = reduceMotion ? target : withTiming(target, { duration: 180 });
  }, [float, isFloating, reduceMotion]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(float.value, [0, 1], [0, -10]) },
      { scale: interpolate(float.value, [0, 1], [1, 0.78]) },
    ],
  }));

  const ring = invalid ? rose : blue;
  const borderColor = invalid ? rose.tone : isFocused ? blue.tone : aurora.borderStrong;
  const labelColor = invalid ? rose.ink : isFocused ? blue.ink : aurora.faint;

  return (
    <View
      style={[
        styles.field,
        {
          backgroundColor: aurora.isDark ? 'rgba(15, 26, 43, 0.72)' : 'rgba(255, 255, 255, 0.74)',
          borderColor,
          boxShadow: isFocused ? `0px 0px 0px 4px ${ring.soft}` : undefined,
        },
      ]}
    >
      <Animated.Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        numberOfLines={1}
        style={[styles.label, { color: labelColor }, labelStyle]}
      >
        {label}
      </Animated.Text>
      <TextInput
        accessibilityLabel={label}
        selectionColor={blue.tone}
        cursorColor={blue.tone}
        secureTextEntry={isPassword && !isRevealed}
        value={value}
        onFocus={(event) => {
          setIsFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setIsFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, isPassword ? styles.inputWithToggle : null, { color: aurora.text }, style]}
        {...rest}
      />
      {isPassword ? (
        <Pressable
          onPress={() => setIsRevealed((current) => !current)}
          accessibilityRole="button"
          accessibilityLabel={isRevealed ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          style={styles.reveal}
        >
          <Ionicons name={isRevealed ? 'eye-off-outline' : 'eye-outline'} size={20} color={aurora.faint} />
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  field: {
    height: FIELD_HEIGHT,
    borderRadius: 16,
    borderWidth: 1,
  },
  label: {
    ...auroraFont('medium'),
    position: 'absolute',
    left: 17,
    right: 56,
    top: 18,
    fontSize: 16,
    lineHeight: 20,
    transformOrigin: 'left top',
  },
  input: {
    ...auroraFont('semibold'),
    flex: 1,
    paddingTop: 22,
    paddingBottom: 4,
    paddingHorizontal: 16,
    fontSize: 16,
    ...Platform.select({ android: { includeFontPadding: false, textAlignVertical: 'center' as const } }),
  },
  inputWithToggle: {
    paddingRight: 56,
  },
  reveal: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
});
