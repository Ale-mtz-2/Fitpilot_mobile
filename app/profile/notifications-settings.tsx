import React, { useCallback, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCard,
  AuroraDetailHeader,
  IconBadge,
  type AuroraIconName,
} from '../../src/components/aurora';
import { useThemedStyles, type AppTheme } from '../../src/theme';
import { auroraFont, getAuroraTokens, useAurora, type AuroraTone } from '../../src/theme/aurora';
import { nutritionClient } from '../../src/services/api';
import { registerDevicePushTokenForUser } from '../../src/services/notifications';
import { useAuthStore } from '../../src/store/authStore';
import { getPrimaryScreenHorizontalPadding } from '../../src/utils/layout';

type NotificationPreferences = {
  push_enabled: boolean;
  meals_enabled: boolean;
  assignments_enabled: boolean;
  subscriptions_enabled: boolean;
  chat_enabled: boolean;
  health_insights_enabled: boolean;
  step_reminders_enabled: boolean;
  quiet_hours_start_min: number;
  quiet_hours_end_min: number;
};

type BooleanPrefKey = {
  [K in keyof NotificationPreferences]: NotificationPreferences[K] extends boolean ? K : never;
}[keyof NotificationPreferences];

const DEFAULT_QUIET_START_MIN = 22 * 60;
const DEFAULT_QUIET_END_MIN = 7 * 60;

function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

type SystemPermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unknown';

type BooleanRow = {
  key: BooleanPrefKey;
  title: string;
  description: string;
  icon: AuroraIconName;
  tone: AuroraTone;
};

const PLAN_ROWS: BooleanRow[] = [
  {
    key: 'meals_enabled',
    title: 'Recordatorios de comidas',
    description: 'Avisos para registrar y cumplir con tus comidas.',
    icon: 'restaurant-outline',
    tone: 'emerald',
  },
  {
    key: 'assignments_enabled',
    title: 'Planes y rutinas',
    description: 'Cuando tu profesional te asigne nuevos planes.',
    icon: 'barbell-outline',
    tone: 'violet',
  },
  {
    key: 'chat_enabled',
    title: 'Chat',
    description: 'Mensajes nuevos de tu profesional.',
    icon: 'chatbubble-outline',
    tone: 'blue',
  },
  {
    key: 'subscriptions_enabled',
    title: 'Suscripciones y alertas',
    description: 'Avisos sobre pagos y días restantes de tu paquete.',
    icon: 'ticket-outline',
    tone: 'amber',
  },
];

const INSIGHT_ROWS: BooleanRow[] = [
  {
    key: 'health_insights_enabled',
    title: 'Insights personalizados',
    description: 'Avisos basados en tu sueño, recuperación y métricas de salud conectadas.',
    icon: 'sparkles-outline',
    tone: 'rose',
  },
  {
    key: 'step_reminders_enabled',
    title: 'Recordatorios de pasos',
    description: 'Avisos cuando vas por debajo de tu meta diaria de pasos.',
    icon: 'footsteps-outline',
    tone: 'emerald',
  },
];

type AuroraSwitchProps = {
  value: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  disabled?: boolean;
  variant?: 'standard' | 'push';
};

/** The board's switch: a 52×32 track with a sprung thumb; on the push hero it sits on indigo. */
const AuroraSwitch = ({
  value,
  onPress,
  accessibilityLabel,
  disabled = false,
  variant = 'standard',
}: AuroraSwitchProps) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(value ? 20 : 0);

  useEffect(() => {
    offset.value = reduceMotion
      ? value
        ? 20
        : 0
      : withTiming(value ? 20 : 0, { duration: 250, easing: Easing.bezier(0.34, 1.36, 0.64, 1) });
  }, [offset, reduceMotion, value]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  const offTrack = variant === 'push' ? 'rgba(255, 255, 255, 0.18)' : aurora.surface3;

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={[styles.switchTrack, { backgroundColor: offTrack, opacity: disabled ? 0.5 : 1 }]}
    >
      {value ? (
        <LinearGradient
          colors={variant === 'push' ? ['#a5b4fc', '#ffffff'] : aurora.tones.blue.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Animated.View
        style={[
          styles.switchThumb,
          thumbStyle,
          { backgroundColor: variant === 'push' && value ? '#312e81' : '#ffffff' },
        ]}
      />
    </Pressable>
  );
};

export default function NotificationsSettingsScreen() {
  const styles = useThemedStyles(createStyles);
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const horizontalPadding = getPrimaryScreenHorizontalPadding(width, height);
  const userId = useAuthStore((state) => state.user?.id);
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    push_enabled: true,
    meals_enabled: true,
    assignments_enabled: true,
    subscriptions_enabled: true,
    chat_enabled: true,
    health_insights_enabled: true,
    step_reminders_enabled: true,
    quiet_hours_start_min: DEFAULT_QUIET_START_MIN,
    quiet_hours_end_min: DEFAULT_QUIET_END_MIN,
  });
  const [systemStatus, setSystemStatus] = useState<SystemPermissionStatus>('unknown');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const refreshSystemStatus = useCallback(async () => {
    try {
      const { status, canAskAgain } = await Notifications.getPermissionsAsync();
      if (status === 'granted') {
        setSystemStatus('granted');
      } else if (status === 'denied' && !canAskAgain) {
        setSystemStatus('denied');
      } else {
        setSystemStatus('undetermined');
      }
    } catch {
      setSystemStatus('unknown');
    }
  }, []);

  useEffect(() => {
    void loadPreferences();
    void refreshSystemStatus();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshSystemStatus();
      }
    });
    return () => subscription.remove();
  }, [refreshSystemStatus]);

  const loadPreferences = async () => {
    try {
      const response = await nutritionClient.get<{
        push_enabled?: boolean;
        meals_enabled?: boolean;
        assignments_enabled?: boolean;
        subscriptions_enabled?: boolean;
        chat_enabled?: boolean;
        health_insights_enabled?: boolean;
        step_reminders_enabled?: boolean;
        quiet_hours_start_min?: number;
        quiet_hours_end_min?: number;
      }>('/users/notification-preferences');

      setPreferences({
        push_enabled: response.push_enabled ?? true,
        meals_enabled: response.meals_enabled ?? true,
        assignments_enabled: response.assignments_enabled ?? true,
        subscriptions_enabled: response.subscriptions_enabled ?? true,
        chat_enabled: response.chat_enabled ?? true,
        health_insights_enabled: response.health_insights_enabled ?? true,
        step_reminders_enabled: response.step_reminders_enabled ?? true,
        quiet_hours_start_min: response.quiet_hours_start_min ?? DEFAULT_QUIET_START_MIN,
        quiet_hours_end_min: response.quiet_hours_end_min ?? DEFAULT_QUIET_END_MIN,
      });
    } catch (error) {
      console.error('Failed to load preferences', error);
      Alert.alert('Error', 'No se pudieron cargar tus preferencias de notificaciones.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      let nextPreferences = preferences;

      if (preferences.push_enabled) {
        const registeredPushToken = userId
          ? await registerDevicePushTokenForUser(userId, { force: true })
          : false;

        if (!registeredPushToken) {
          nextPreferences = { ...preferences, push_enabled: false };
          setPreferences(nextPreferences);
          await nutritionClient.post('/users/notification-preferences', nextPreferences);
          Alert.alert(
            'Notificaciones',
            'No se pudieron activar las notificaciones en este dispositivo. Revisa los permisos de Android para FitPilot, tu conexión e intenta de nuevo.',
          );
          return;
        }
      }

      await nutritionClient.post('/users/notification-preferences', nextPreferences);
      Alert.alert('Éxito', 'Tus preferencias de notificaciones se guardaron correctamente.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error) {
      console.error('Failed to save preferences', error);
      Alert.alert('Error', 'No se pudieron guardar tus preferencias.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleSwitch = (key: BooleanPrefKey) => {
    setPreferences((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleTogglePushEnabled = async () => {
    const turningOn = !preferences.push_enabled;
    if (!turningOn) {
      toggleSwitch('push_enabled');
      return;
    }
    if (systemStatus === 'granted') {
      toggleSwitch('push_enabled');
      return;
    }
    if (systemStatus === 'denied') {
      Alert.alert(
        'Permiso bloqueado',
        'Has desactivado las notificaciones en los ajustes del sistema. Ábrelos para reactivarlas.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Abrir ajustes', onPress: () => void Linking.openSettings() },
        ],
      );
      return;
    }
    if (userId) {
      await registerDevicePushTokenForUser(userId);
    }
    await refreshSystemStatus();
    const result = await Notifications.getPermissionsAsync();
    if (result.status === 'granted') {
      toggleSwitch('push_enabled');
    }
  };

  const showDeniedBanner = systemStatus === 'denied';
  const quietHoursEnabled =
    preferences.quiet_hours_start_min !== preferences.quiet_hours_end_min;
  const rowsDisabled = !preferences.push_enabled;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const renderBooleanRow = (row: BooleanRow, index: number) => (
    <View key={row.key} style={[styles.settingRow, index > 0 ? styles.rowDivider : null]}>
      <IconBadge icon={row.icon} tone={row.tone} variant="solid" size={38} />
      <View style={styles.textContainer}>
        <Text style={styles.settingTitle}>{row.title}</Text>
        <Text style={styles.settingDescription}>{row.description}</Text>
      </View>
      <AuroraSwitch
        value={preferences[row.key]}
        onPress={() => toggleSwitch(row.key)}
        accessibilityLabel={row.title}
        disabled={rowsDisabled}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <AuroraBackdrop width={width} height={460} palette="profile" />
      <View style={{ paddingHorizontal: horizontalPadding, paddingTop: insets.top }}>
        <AuroraDetailHeader
          eyebrow="Perfil · preferencias"
          title="Notificaciones"
          subtitle="Configura qué tipo de avisos quieres recibir en tu dispositivo."
          titleSize={26}
          onBack={handleBack}
          backLabel="Volver a Perfil"
        />
      </View>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.body}>
          {showDeniedBanner ? (
            <View style={styles.deniedBanner}>
              <Ionicons
                name="notifications-off-outline"
                size={20}
                color={aurora.tones.amber.ink}
                style={styles.deniedIcon}
              />
              <View style={styles.deniedCopy}>
                <Text style={styles.deniedTitle}>Notificaciones bloqueadas</Text>
                <Text style={styles.deniedBody}>
                  Las desactivaste en los ajustes del sistema. Ábrelos para reactivarlas.
                </Text>
                <AuroraButton
                  label="Abrir ajustes"
                  variant="soft"
                  tone="amber"
                  height={40}
                  onPress={() => void Linking.openSettings()}
                  style={styles.deniedButton}
                />
              </View>
            </View>
          ) : null}

          {isLoading ? (
            <AuroraCard padding={0} radius={22} style={styles.loaderCard}>
              <ActivityIndicator size="large" color={aurora.tones.blue.tone} style={styles.loader} />
            </AuroraCard>
          ) : (
            <>
              <LinearGradient
                colors={['#1e1b4b', '#312e81', '#4f46e5']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.pushHero}
              >
                <LinearGradient
                  colors={['#ffffff', '#c7d2fe']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.pushIconTile}
                >
                  <Ionicons name="notifications-outline" size={20} color="#312e81" />
                </LinearGradient>
                <View style={styles.pushCopy}>
                  <Text style={styles.pushTitle}>Notificaciones push</Text>
                  <Text style={styles.pushDescription}>
                    Activar o desactivar todas las notificaciones push.
                  </Text>
                </View>
                <AuroraSwitch
                  variant="push"
                  value={preferences.push_enabled && systemStatus === 'granted'}
                  onPress={() => void handleTogglePushEnabled()}
                  accessibilityLabel="Notificaciones push"
                />
              </LinearGradient>

              <View style={rowsDisabled ? styles.groupDimmed : null}>
                <Text accessibilityRole="header" style={styles.sectionLabel}>
                  Tu plan
                </Text>
                <AuroraCard padding={0} radius={22} style={styles.groupCard}>
                  {PLAN_ROWS.map(renderBooleanRow)}
                </AuroraCard>
              </View>

              <View style={rowsDisabled ? styles.groupDimmed : null}>
                <Text accessibilityRole="header" style={styles.sectionLabel}>
                  Insights de salud
                </Text>
                <AuroraCard padding={0} radius={22} style={styles.groupCard}>
                  {INSIGHT_ROWS.map(renderBooleanRow)}
                  <View style={[styles.settingRow, styles.rowDivider]}>
                    <IconBadge icon="moon-outline" tone="slate" variant="solid" size={38} />
                    <View style={styles.textContainer}>
                      <Text style={styles.settingTitle}>Modo no molestar</Text>
                      <Text style={styles.settingDescription}>
                        {quietHoursEnabled
                          ? `Silencio de ${formatMinutes(preferences.quiet_hours_start_min)} a ${formatMinutes(preferences.quiet_hours_end_min)}.`
                          : 'No se silenciarán notificaciones por horario.'}
                      </Text>
                    </View>
                    <AuroraSwitch
                      value={quietHoursEnabled}
                      onPress={() =>
                        setPreferences((prev) => ({
                          ...prev,
                          quiet_hours_start_min: quietHoursEnabled ? 0 : DEFAULT_QUIET_START_MIN,
                          quiet_hours_end_min: quietHoursEnabled ? 0 : DEFAULT_QUIET_END_MIN,
                        }))
                      }
                      accessibilityLabel="Modo no molestar"
                      disabled={rowsDisabled}
                    />
                  </View>
                </AuroraCard>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingHorizontal: horizontalPadding, paddingBottom: insets.bottom + 12 },
        ]}
      >
        <View style={styles.footerActions}>
          <AuroraButton
            label="Cancelar"
            variant="outline"
            tone="neutral"
            height={54}
            onPress={() => router.back()}
            style={styles.footerButtonCancel}
          />
          <AuroraButton
            label="Guardar"
            height={54}
            loading={isSaving}
            onPress={() => void handleSave()}
            style={styles.footerButtonSave}
          />
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: AppTheme) => {
  const aurora = getAuroraTokens(theme.isDark);
  const amber = aurora.tones.amber;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: aurora.ground,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 28,
    },
    body: {
      marginTop: 18,
    },
    deniedBanner: {
      flexDirection: 'row',
      gap: 12,
      marginBottom: 14,
      padding: 14,
      borderRadius: 22,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: amber.line,
      boxShadow: `0px 0px 0px 4px ${amber.soft}, ${aurora.shadow}`,
    },
    deniedIcon: {
      marginTop: 1,
    },
    deniedCopy: {
      flex: 1,
      minWidth: 0,
    },
    deniedTitle: {
      ...auroraFont('extrabold'),
      fontSize: 14.5,
      lineHeight: 19,
      color: aurora.text,
    },
    deniedBody: {
      ...auroraFont('medium'),
      marginTop: 3,
      fontSize: 12.5,
      lineHeight: 18,
      color: aurora.muted,
    },
    deniedButton: {
      alignSelf: 'flex-start',
      marginTop: 10,
    },
    loaderCard: {
      overflow: 'hidden',
    },
    loader: {
      marginVertical: 36,
    },
    pushHero: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      padding: 16,
      borderRadius: 24,
      boxShadow: '0px 24px 40px -24px rgba(49, 46, 129, 0.85)',
    },
    pushIconTile: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pushCopy: {
      flex: 1,
      minWidth: 0,
    },
    pushTitle: {
      ...auroraFont('extrabold'),
      fontSize: 16,
      lineHeight: 21,
      color: '#ffffff',
    },
    pushDescription: {
      ...auroraFont('medium'),
      marginTop: 2,
      fontSize: 12.5,
      lineHeight: 18,
      color: '#c7d2fe',
    },
    groupDimmed: {
      opacity: 0.55,
    },
    sectionLabel: {
      ...auroraFont('extrabold'),
      marginTop: 22,
      marginBottom: 10,
      marginHorizontal: 6,
      fontSize: 11,
      lineHeight: 15,
      letterSpacing: 1.54,
      textTransform: 'uppercase',
      color: aurora.faint,
    },
    groupCard: {
      overflow: 'hidden',
      paddingVertical: 4,
    },
    settingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      minHeight: 68,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    rowDivider: {
      borderTopWidth: 1,
      borderTopColor: aurora.border,
    },
    textContainer: {
      flex: 1,
      minWidth: 0,
    },
    settingTitle: {
      ...auroraFont('bold'),
      fontSize: 15,
      lineHeight: 20,
      color: aurora.text,
    },
    settingDescription: {
      ...auroraFont('medium'),
      marginTop: 2,
      fontSize: 12.5,
      lineHeight: 18,
      color: aurora.faint,
    },
    footer: {
      paddingTop: 12,
      backgroundColor: aurora.glass,
      borderTopWidth: 1,
      borderTopColor: aurora.border,
    },
    footerActions: {
      flexDirection: 'row',
      gap: 10,
    },
    footerButtonCancel: {
      flex: 1,
    },
    footerButtonSave: {
      flex: 1.5,
    },
  });
};

const styles = StyleSheet.create({
  switchTrack: {
    width: 52,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
  },
  switchThumb: {
    position: 'absolute',
    top: 3,
    left: 3,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    boxShadow: '0px 2px 6px rgba(15, 23, 42, 0.25)',
  },
});
