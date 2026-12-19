import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAurora } from '../../theme/aurora';
import type { AiAssistantSourceV1 } from '../../types/aiAssistantUi';

type Props = {
  source: Pick<AiAssistantSourceV1, 'verified' | 'site_icon' | 'site'>;
  size?: number;
};

/**
 * The icon of the site a source lives on, as the backend sent it inline (no
 * request leaves the phone for it). A source with no icon, or one that could
 * not be checked, gets a generic document.
 */
export const AiAssistantSourceIcon: React.FC<Props> = ({ source, size = 16 }) => {
  const aurora = useAurora();
  const [broken, setBroken] = useState(false);
  const icon = source.verified && !broken ? source.site_icon : null;
  const frame = { width: size, height: size, borderRadius: size / 2 };

  if (icon) {
    return (
      <View
        style={[styles.frame, frame, { borderColor: aurora.border }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Image
          source={{ uri: icon }}
          style={{ width: size * 0.78, height: size * 0.78 }}
          resizeMode="contain"
          onError={() => setBroken(true)}
        />
      </View>
    );
  }

  const tone = source.verified ? aurora.tones.blue : aurora.tones.slate;
  return (
    <View
      style={[styles.generic, frame, { backgroundColor: tone.soft }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons name="document-text-outline" size={size * 0.62} color={tone.ink} />
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    backgroundColor: '#ffffff',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  generic: { alignItems: 'center', justifyContent: 'center' },
});
