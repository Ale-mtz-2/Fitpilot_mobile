import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuroraButton, AuroraSheet, AuroraSheetFooter, AuroraSheetHeader, IconBadge } from '../aurora';
import { auroraFont, useAurora } from '../../theme/aurora';

type ProgressMediaConsentSheetProps = {
  visible: boolean;
  onAccept: () => void;
  onClose: () => void;
};

const POINTS: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string }[] = [
  {
    icon: 'people-outline',
    text: 'Solo tú y los profesionales con los que tienes una relación activa pueden ver tus fotos y videos.',
  },
  {
    icon: 'lock-closed-outline',
    text: 'Se guardan en un almacenamiento privado. Cada vista usa un enlace que caduca en 15 minutos.',
  },
  {
    icon: 'trash-outline',
    text: 'Puedes borrar un check-in o un video cuando quieras. Si eliminas tu cuenta, se borran todos.',
  },
  {
    icon: 'sparkles-outline',
    text: 'No se usan para entrenar modelos ni se envían al asistente de IA.',
  },
];

/** First-time explanation of who sees the client's body photos and technique videos. */
export const ProgressMediaConsentSheet = ({ visible, onAccept, onClose }: ProgressMediaConsentSheetProps) => {
  const aurora = useAurora();

  return (
    <AuroraSheet visible={visible} onClose={onClose} accessibilityLabel="Privacidad de tus fotos y videos">
      <AuroraSheetHeader
        title="Tus fotos y videos son privados"
        subtitle="Antes de compartir, esto es lo que pasa con ellos."
        onClose={onClose}
        leading={<IconBadge icon="shield-checkmark-outline" tone="violet" size={44} />}
      />
      <View style={styles.list}>
        {POINTS.map((point) => (
          <View key={point.text} style={styles.row}>
            <Ionicons name={point.icon} size={20} color={aurora.tones.violet.ink} />
            <Text style={[styles.text, auroraFont('medium'), { color: aurora.text }]}>{point.text}</Text>
          </View>
        ))}
      </View>
      <AuroraSheetFooter>
        <AuroraButton label="Ahora no" variant="soft" tone="neutral" onPress={onClose} style={styles.flex} />
        <AuroraButton label="Aceptar y continuar" tone="violet" onPress={onAccept} style={styles.flex} />
      </AuroraSheetFooter>
    </AuroraSheet>
  );
};

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    gap: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  text: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  flex: {
    flex: 1,
  },
});
