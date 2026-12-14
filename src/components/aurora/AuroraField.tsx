import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import type { AuroraIconName } from './IconBadge';

const FieldLabel = ({ children }: { children: string }) => {
  const aurora = useAurora();
  return <Text style={[styles.label, { color: aurora.text }]}>{children}</Text>;
};

const FieldNote = ({ hint, error }: { hint?: string | null; error?: string | null }) => {
  const aurora = useAurora();
  if (!error && !hint) {
    return null;
  }
  return (
    <Text
      accessibilityLiveRegion={error ? 'polite' : undefined}
      style={[
        styles.note,
        error ? auroraFont('bold') : auroraFont('medium'),
        { color: error ? aurora.tones.rose.ink : aurora.faint },
      ]}
    >
      {error ?? hint}
    </Text>
  );
};

type AuroraTextFieldProps = Omit<TextInputProps, 'style'> & {
  label?: string;
  /** Unit after the value, such as kg or mg/dL. */
  unit?: string | null;
  icon?: AuroraIconName;
  hint?: string | null;
  error?: string | null;
  /** Colour of the edge while it has the focus. */
  tone?: AuroraTone;
  /** `hero` shows one big number, the value the sheet is about. */
  size?: 'regular' | 'hero';
  style?: StyleProp<ViewStyle>;
};

/** A labelled input of the Aurora forms: a tinted box with its unit, and a hint or error below. */
export const AuroraTextField = ({
  label,
  unit,
  icon,
  hint,
  error,
  tone = 'violet',
  size = 'regular',
  multiline,
  style,
  onFocus,
  onBlur,
  accessibilityLabel,
  ...inputProps
}: AuroraTextFieldProps) => {
  const aurora = useAurora();
  const [focused, setFocused] = useState(false);
  const colors = aurora.tones[tone];
  const hero = size === 'hero';

  return (
    <View style={style}>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <View
        style={[
          styles.box,
          hero ? styles.heroBox : multiline ? styles.multilineBox : null,
          {
            backgroundColor: aurora.surface2,
            borderColor: error ? aurora.tones.rose.tone : focused ? colors.tone : aurora.borderStrong,
            boxShadow: focused ? `0px 0px 0px 4px ${error ? aurora.tones.rose.soft : colors.soft}` : undefined,
          },
        ]}
      >
        {icon ? <Ionicons name={icon} size={17} color={colors.ink} /> : null}
        <TextInput
          {...inputProps}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          placeholderTextColor={aurora.faint}
          accessibilityLabel={accessibilityLabel ?? label}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.input,
            hero ? styles.heroInput : multiline ? styles.multilineInput : null,
            { color: aurora.text },
          ]}
        />
        {unit ? (
          <Text style={[styles.unit, hero ? styles.heroUnit : null, { color: aurora.faint }]}>{unit}</Text>
        ) : null}
      </View>
      <FieldNote hint={hint} error={error} />
    </View>
  );
};

type AuroraDateFieldProps = {
  label?: string;
  value: string;
  /** A second line inside the box, such as «Toca para cambiar la fecha». */
  caption?: string;
  onPress: () => void;
  tone?: AuroraTone;
  icon?: AuroraIconName;
  error?: string | null;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** A field that opens a picker instead of taking text: the chosen date and a calendar icon. */
export const AuroraDateField = ({
  label,
  value,
  caption,
  onPress,
  tone = 'violet',
  icon = 'calendar-outline',
  error,
  accessibilityLabel,
  style,
}: AuroraDateFieldProps) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];

  return (
    <View style={style}>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? `${label ?? 'Fecha'}: ${value}. Cambiar`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.box,
          caption ? styles.dateBoxTall : null,
          {
            backgroundColor: aurora.surface2,
            borderColor: error ? aurora.tones.rose.tone : colors.line,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          },
        ]}
      >
        {caption ? null : <Ionicons name={icon} size={17} color={colors.ink} />}
        <View style={styles.dateCopy}>
          <Text numberOfLines={1} style={[caption ? styles.dateValue : styles.dateValueInline, { color: aurora.text }]}>
            {value}
          </Text>
          {caption ? <Text style={[styles.dateCaption, { color: aurora.faint }]}>{caption}</Text> : null}
        </View>
        {caption ? <Ionicons name={icon} size={20} color={colors.ink} /> : null}
      </Pressable>
      <FieldNote error={error} />
    </View>
  );
};

const styles = StyleSheet.create({
  label: {
    ...auroraFont('bold'),
    marginBottom: 6,
    fontSize: 13,
    lineHeight: 17,
  },
  note: {
    marginTop: 5,
    marginHorizontal: 2,
    fontSize: 11.5,
    lineHeight: 15,
  },
  box: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: 15,
    borderWidth: 1,
  },
  heroBox: {
    alignItems: 'baseline',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 18,
  },
  multilineBox: {
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderRadius: 16,
  },
  input: {
    ...auroraFont('bold'),
    flex: 1,
    minWidth: 0,
    height: 48,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  heroInput: {
    ...auroraFont('extrabold'),
    height: 52,
    fontSize: 44,
    letterSpacing: -0.9,
  },
  multilineInput: {
    ...auroraFont('medium'),
    height: undefined,
    minHeight: 72,
    paddingTop: 0,
    fontSize: 14.5,
    lineHeight: 21,
  },
  unit: {
    ...auroraFont('bold'),
    fontSize: 13,
  },
  heroUnit: {
    ...auroraFont('extrabold'),
    fontSize: 15,
  },
  dateBoxTall: {
    paddingVertical: 12,
    borderRadius: 16,
  },
  dateCopy: {
    flex: 1,
    minWidth: 0,
  },
  dateValue: {
    ...auroraFont('extrabold'),
    fontSize: 15.5,
    lineHeight: 20,
  },
  dateValueInline: {
    ...auroraFont('bold'),
    fontSize: 14.5,
  },
  dateCaption: {
    ...auroraFont('medium'),
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
  },
});
