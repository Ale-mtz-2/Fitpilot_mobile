import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AURORA_SCRIM, AuroraButton, IconBadge } from '../aurora';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';

export interface MeasurementCreateActionOption<T extends string = string> {
  key: T;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Colour of the option's badge; violet by default. */
  tone?: AuroraTone;
  /** A line under the description, such as the last record of that kind. */
  detail?: string | null;
}

interface MeasurementCreateMenuModalProps<T extends string = string> {
  visible: boolean;
  title?: string;
  subtitle?: string;
  options: MeasurementCreateActionOption<T>[];
  onClose: () => void;
  onSelect: (key: T) => void;
}

/** The kinds of record the user can add, on a card that floats above the bottom of the screen. */
export function MeasurementCreateMenuModal<T extends string = string>({
  visible,
  title = 'Registrar nueva medida',
  subtitle = 'Elige el tipo de registro que quieres guardar.',
  options,
  onClose,
  onSelect,
}: MeasurementCreateMenuModalProps<T>) {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.root, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: AURORA_SCRIM }]}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: aurora.surface, borderColor: aurora.border, boxShadow: aurora.shadowLg },
          ]}
        >
          <View style={styles.header}>
            <View
              pointerEvents="none"
              style={[styles.glow, { backgroundColor: aurora.tones.violet.soft }]}
            />
            <Text accessibilityRole="header" style={[styles.title, { color: aurora.text }]}>
              {title}
            </Text>
            <Text style={[styles.subtitle, { color: aurora.muted }]}>{subtitle}</Text>
          </View>

          <View style={styles.options}>
            {options.map((option) => {
              const tone = option.tone ?? 'violet';
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityLabel={[option.title, option.description, option.detail].filter(Boolean).join('. ')}
                  onPress={() => onSelect(option.key)}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      backgroundColor: aurora.surface2,
                      borderColor: pressed ? aurora.tones[tone].line : aurora.border,
                      transform: [{ scale: pressed ? 0.98 : 1 }],
                    },
                  ]}
                >
                  <IconBadge icon={option.icon} tone={tone} variant="solid" size={52} />
                  <View style={styles.optionCopy}>
                    <Text style={[styles.optionTitle, { color: aurora.text }]}>{option.title}</Text>
                    <Text style={[styles.optionDescription, { color: aurora.muted }]}>
                      {option.description}
                    </Text>
                    {option.detail ? (
                      <Text style={[styles.optionDetail, { color: aurora.tones[tone].ink }]}>
                        {option.detail}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={aurora.faint} />
                </Pressable>
              );
            })}
          </View>

          <AuroraButton
            label="Cancelar"
            variant="outline"
            tone="neutral"
            height={52}
            onPress={onClose}
            style={styles.cancel}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
  },
  card: {
    overflow: 'hidden',
    borderRadius: 30,
    borderWidth: 1,
  },
  header: {
    paddingTop: 22,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  glow: {
    position: 'absolute',
    right: -40,
    top: -60,
    width: 200,
    height: 160,
    borderRadius: 100,
    opacity: 0.9,
  },
  title: {
    ...auroraFont('extrabold'),
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  subtitle: {
    ...auroraFont('medium'),
    marginTop: 4,
    fontSize: 13.5,
    lineHeight: 19,
  },
  options: {
    gap: 8,
    paddingHorizontal: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingLeft: 12,
    paddingRight: 14,
    borderRadius: 22,
    borderWidth: 1,
  },
  optionCopy: {
    flex: 1,
    minWidth: 0,
  },
  optionTitle: {
    ...auroraFont('extrabold'),
    fontSize: 16,
    lineHeight: 21,
  },
  optionDescription: {
    ...auroraFont('medium'),
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
  },
  optionDetail: {
    ...auroraFont('bold'),
    marginTop: 6,
    fontSize: 11.5,
    lineHeight: 15,
  },
  cancel: {
    margin: 12,
    marginTop: 12,
    marginBottom: 14,
  },
});
