import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { ProfileDetailScreen } from '../../src/components/profile/ProfileDetailScreen';
import {
  AuroraCallout,
  AuroraCard,
  AuroraSectionCard,
  IconBadge,
  PingDot,
  type AuroraIconName,
} from '../../src/components/aurora';
import { toSvgId } from '../../src/components/aurora/AuroraBackdrop';
import {
  connectedHealthService,
  type ConnectedHealthConnection,
  type ConnectedHealthDailySummary,
  type ConnectedHealthSummaryResponse,
} from '../../src/services/connectedHealth';
import {
  describeMissingConnectedHealthPermissions,
  getConnectedHealthAuthorizationRecoveryMessage,
  getConnectedHealthAvailabilityCopy,
  getConnectedHealthPermissionLabel,
  getConnectedHealthPermissionState,
  getConnectedHealthPlatformLabel,
  isConnectedHealthAuthorizationNotApplied,
} from '../../src/utils/connectedHealthAuthorization';
import { auroraFont, useAurora, type AuroraTone } from '../../src/theme/aurora';
import type {
  FitpilotHealthAvailability,
  FitpilotHealthPermissionStatus,
} from '../../modules/fitpilot-health';

type LoadState = {
  availability: FitpilotHealthAvailability | null;
  permissions: FitpilotHealthPermissionStatus | null;
  summary: ConnectedHealthSummaryResponse | null;
};

type MetricCopy = { value: string; unit: string };

const metricFormatters = {
  kcal: (value: number | null | undefined): MetricCopy =>
    value == null
      ? { value: 'Sin dato', unit: '' }
      : { value: Math.round(value).toLocaleString('es-MX'), unit: ' kcal' },
  count: (value: number | null | undefined): MetricCopy =>
    value == null
      ? { value: 'Sin dato', unit: '' }
      : { value: Math.round(value).toLocaleString('es-MX'), unit: '' },
  minutes: (value: number | null | undefined): MetricCopy =>
    value == null
      ? { value: 'Sin dato', unit: '' }
      : { value: `${Math.round(value / 60)} h ${Math.round(value % 60)}`, unit: ' min' },
  bpm: (value: number | null | undefined): MetricCopy =>
    value == null ? { value: 'Sin dato', unit: '' } : { value: `${Math.round(value)}`, unit: ' lpm' },
  ms: (value: number | null | undefined): MetricCopy =>
    value == null ? { value: 'Sin dato', unit: '' } : { value: `${Math.round(value)}`, unit: ' ms' },
  score: (value: number | null | undefined): MetricCopy =>
    value == null ? { value: 'Sin dato', unit: '' } : { value: `${Math.round(value)}`, unit: '/100' },
};

const formatDateTime = (value?: string | null) => {
  if (!value) {
    return 'Sin sincronizar';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Sin sincronizar';
  }

  return parsed.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getLatestSummary = (
  summary: ConnectedHealthSummaryResponse | null,
): ConnectedHealthDailySummary | null => summary?.summaries?.[0] ?? null;

const getPrimaryConnection = (
  summary: ConnectedHealthSummaryResponse | null,
): ConnectedHealthConnection | null => summary?.connections?.[0] ?? null;

export default function ConnectedHealthScreen() {
  const aurora = useAurora();
  const glowId = toSvgId(useId());
  const [state, setState] = useState<LoadState>({
    availability: null,
    permissions: null,
    summary: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSharingSaving, setIsSharingSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primaryConnection = getPrimaryConnection(state.summary);
  const latestSummary = getLatestSummary(state.summary);
  const latestSyncAt =
    primaryConnection?.last_sync_at ?? state.summary?.latest_sync?.completed_at ?? null;
  const isAvailable = state.availability?.available ?? false;
  const availabilityCopy = getConnectedHealthAvailabilityCopy(state.availability);
  const permissionState = getConnectedHealthPermissionState(state.permissions);
  const isSharing = primaryConnection?.sharing_enabled ?? false;
  const lastSyncError =
    state.summary?.latest_sync?.status === 'failed'
      ? (state.summary.latest_sync.error_message ?? null)
      : null;

  const load = useCallback(async () => {
    setError(null);
    try {
      const availability = await connectedHealthService.isAvailable();
      const [permissions, summary] = await Promise.all([
        connectedHealthService.getGrantedPermissions().catch(() => null),
        connectedHealthService.getSummary(30).catch(() => null),
      ]);
      setState({ availability, permissions, summary });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar salud conectada.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Al volver de Health Connect (diálogo de permisos o los ajustes de la app) la pantalla
  // relee el dispositivo: sin esto, los permisos concedidos fuera de FitPilot se quedaban
  // pintados como "sin conceder" hasta remontar la pantalla.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void load();
      }
    });
    return () => subscription.remove();
  }, [load]);

  const permissionRows = useMemo(() => {
    const granted = state.permissions?.granted ?? [];
    const missing = state.permissions?.missing ?? [];
    const all = Array.from(new Set([...granted, ...missing]));

    return all.map((permission) => ({
      label: getConnectedHealthPermissionLabel(permission),
      granted: granted.includes(permission),
    }));
  }, [state.permissions]);

  const grantedCount = permissionRows.filter((permission) => permission.granted).length;

  const metrics: {
    key: string;
    icon: AuroraIconName;
    tone: AuroraTone;
    label: string;
    value: string;
    unit: string;
  }[] = [
    {
      key: 'total-energy',
      icon: 'flame-outline',
      tone: 'amber',
      label: 'Kcal totales',
      ...metricFormatters.kcal(latestSummary?.total_energy_kcal),
    },
    {
      key: 'active-energy',
      icon: 'flash-outline',
      tone: 'amber',
      label: 'Kcal activas',
      ...metricFormatters.kcal(latestSummary?.active_energy_kcal),
    },
    {
      key: 'steps',
      icon: 'footsteps-outline',
      tone: 'emerald',
      label: 'Pasos',
      ...metricFormatters.count(latestSummary?.steps),
    },
    {
      key: 'exercise',
      icon: 'barbell-outline',
      tone: 'blue',
      label: 'Ejercicio',
      ...metricFormatters.minutes(latestSummary?.exercise_minutes),
    },
    {
      key: 'sleep',
      icon: 'moon-outline',
      tone: 'violet',
      label: 'Sueño',
      ...metricFormatters.minutes(latestSummary?.sleep_minutes),
    },
    {
      key: 'recovery',
      icon: 'speedometer-outline',
      tone: 'rose',
      label: 'Recuperación',
      ...metricFormatters.score(latestSummary?.recovery_score),
    },
    {
      key: 'resting-hr',
      icon: 'heart-outline',
      tone: 'rose',
      label: 'FC reposo',
      ...metricFormatters.bpm(latestSummary?.resting_hr_bpm),
    },
    {
      key: 'hrv',
      icon: 'pulse-outline',
      tone: 'violet',
      label: 'HRV',
      ...metricFormatters.ms(latestSummary?.hrv_ms),
    },
  ];

  const handleRequestPermissions = async () => {
    setIsRequesting(true);
    setError(null);
    try {
      const previousGranted = state.permissions?.granted.length ?? 0;
      const permissions = await connectedHealthService.requestPermissions();
      setState((current) => ({ ...current, permissions }));

      if (isConnectedHealthAuthorizationNotApplied(permissions)) {
        // iOS: la hoja de Salud no se aplicó. Los avisos de abajo hablan de Health Connect o
        // dan por buena la petición; aquí lo que sirve son los pasos de recuperación, junto
        // al botón "Abrir ajustes" de esta misma pantalla.
        setError(getConnectedHealthAuthorizationRecoveryMessage());
        return;
      }

      if (!permissions.granted.length) {
        // Health Connect deja de presentar el diálogo tras dos rechazos del mismo
        // conjunto de permisos: a partir de ahí la única vía es la propia app de Health
        // Connect, así que ofrecemos abrirla en lugar de repetir el intento.
        Alert.alert(
          'Sin permisos',
          Platform.OS === 'android'
            ? 'No se activó ningún permiso. Si el diálogo ya no aparece, ábrelos directamente en Health Connect.'
            : 'No se activó ningún permiso. Revisa los ajustes de salud y vuelve a intentar.',
          Platform.OS === 'android'
            ? [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Abrir Health Connect',
                  onPress: () => {
                    void connectedHealthService.openSettings();
                  },
                },
              ]
            : undefined,
        );
        return;
      }

      if (permissions.missing.length && permissions.granted.length === previousGranted) {
        // Se pidieron los que faltaban y no cambió nada: mismo callejón, con datos.
        Alert.alert(
          'Permisos sin cambios',
          'Los permisos que faltan no se activaron. Concédelos en Health Connect para completar tus métricas.',
          [
            { text: 'Ahora no', style: 'cancel' },
            {
              text: 'Abrir Health Connect',
              onPress: () => {
                void connectedHealthService.openSettings();
              },
            },
          ],
        );
        return;
      }

      Alert.alert(
        'Permisos',
        permissions.missing.length
          ? 'Permisos actualizados. Aún faltan algunos: puedes completarlos cuando quieras.'
          : 'Permisos actualizados. Ya puedes sincronizar tus datos.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron solicitar permisos.');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    setError(null);
    try {
      // Botón explícito: pide permisos (iOS) antes de sincronizar si aún no se concedieron.
      await connectedHealthService.sync(30, { ensureAuthorization: true });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo sincronizar.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSharingChange = async (enabled: boolean) => {
    if (!primaryConnection) {
      return;
    }

    setIsSharingSaving(true);
    setError(null);
    try {
      await connectedHealthService.setSharing(enabled, primaryConnection.platform);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el consentimiento.');
    } finally {
      setIsSharingSaving(false);
    }
  };

  const syncDisabled = !isAvailable || isRequesting || isSyncing;
  const connectDisabled = !isAvailable || isSyncing || isRequesting;
  const openSettingsLabel =
    availabilityCopy.actionLabel ??
    (Platform.OS === 'android' ? 'Abrir Health Connect' : 'Abrir ajustes');

  return (
    <ProfileDetailScreen
      title="Salud conectada"
      subtitle="Datos de solo lectura para kcal, entrenamiento y recuperación."
      backdrop="profile"
    >
      {isLoading ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Cargando salud conectada"
          style={styles.loadingState}
        >
          <ActivityIndicator size="large" color={aurora.tones.rose.tone} />
          <Text style={[styles.loadingText, { color: aurora.muted }]}>
            Cargando salud conectada…
          </Text>
        </View>
      ) : (
        <View style={styles.content}>
          <Animated.View entering={FadeInDown.duration(560)} style={styles.hero}>
            <LinearGradient
              colors={['#3b0716', '#6b0f2a', '#9f1239']}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="none" style={styles.heroGlow}>
              <Svg width={220} height={220}>
                <Defs>
                  <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
                    <Stop offset="0" stopColor="#fb7185" stopOpacity={0.45} />
                    <Stop offset="0.7" stopColor="#fb7185" stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle cx={110} cy={110} r={110} fill={`url(#${glowId})`} />
              </Svg>
            </View>

            <View style={styles.heroHeader}>
              <LinearGradient
                colors={['#ffffff', '#fecdd3']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroTile}
              >
                <Ionicons
                  name={isAvailable ? 'pulse' : 'alert-circle-outline'}
                  size={24}
                  color="#9f1239"
                />
              </LinearGradient>
              <View style={styles.heroCopy}>
                <Text accessibilityRole="header" style={styles.heroTitle}>
                  {isAvailable
                    ? getConnectedHealthPlatformLabel(state.availability?.platform)
                    : availabilityCopy.title}
                </Text>
                <View style={styles.lastReadRow}>
                  {isAvailable ? <PingDot color="#6ee7b7" size={7} /> : null}
                  <Text style={styles.lastReadText}>
                    {isAvailable
                      ? `Última lectura: ${formatDateTime(latestSyncAt)}`
                      : availabilityCopy.message}
                  </Text>
                </View>
              </View>
            </View>

            {isAvailable && permissionState === 'partial' ? (
              <View style={styles.heroWarning}>
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color="#fde68a"
                  style={styles.heroWarningIcon}
                />
                <Text style={styles.heroWarningText}>
                  <Text style={styles.heroWarningLead}>Permisos incompletos:</Text>
                  {' faltan '}
                  {describeMissingConnectedHealthPermissions(state.permissions)}.
                </Text>
              </View>
            ) : null}

            <View style={styles.heroActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isSyncing ? 'Sincronizando' : 'Sincronizar 30 días'}
                accessibilityState={{ disabled: syncDisabled, busy: isSyncing }}
                disabled={syncDisabled}
                onPress={() => {
                  void handleSync();
                }}
                style={({ pressed }) => [
                  styles.syncButton,
                  syncDisabled ? styles.buttonDisabled : null,
                  pressed ? styles.buttonPressed : null,
                ]}
              >
                <LinearGradient
                  colors={['#ffffff', '#ffe4e6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                {isSyncing ? (
                  <ActivityIndicator size="small" color="#6b0f2a" />
                ) : (
                  <Ionicons name="sync-outline" size={17} color="#6b0f2a" />
                )}
                <Text style={styles.syncButtonText}>
                  {isSyncing ? 'Sincronizando…' : 'Sincronizar 30 días'}
                </Text>
              </Pressable>

              <View style={styles.heroSecondaryRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Conectar permisos"
                  accessibilityState={{ disabled: connectDisabled, busy: isRequesting }}
                  disabled={connectDisabled}
                  onPress={() => {
                    void handleRequestPermissions();
                  }}
                  style={({ pressed }) => [
                    styles.heroSecondaryButton,
                    connectDisabled ? styles.buttonDisabled : null,
                    pressed ? styles.buttonPressed : null,
                  ]}
                >
                  {isRequesting ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Ionicons name="key-outline" size={16} color="#ffffff" />
                  )}
                  <Text numberOfLines={1} style={styles.heroSecondaryText}>
                    Conectar permisos
                  </Text>
                </Pressable>
                {/* Sin `disabled`: es la única salida cuando Health Connect está
                    desactualizado o desactivado. */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={openSettingsLabel}
                  onPress={() => {
                    void connectedHealthService.openSettings();
                  }}
                  style={({ pressed }) => [
                    styles.heroSecondaryButton,
                    pressed ? styles.buttonPressed : null,
                  ]}
                >
                  <Ionicons name="open-outline" size={16} color="#ffffff" />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={styles.heroSecondaryText}
                  >
                    {openSettingsLabel}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Animated.View>

          {error || lastSyncError ? (
            <AuroraCallout
              tone="rose"
              icon="alert-circle-outline"
              text={error ?? lastSyncError}
            />
          ) : null}

          <AuroraCard padding={16} radius={24}>
            <View style={styles.consentRow}>
              <LinearGradient
                colors={aurora.tones.blue.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.consentAvatar}
              >
                <Ionicons name="person-outline" size={20} color={aurora.onTone} />
              </LinearGradient>
              <View style={styles.consentCopy}>
                <Text accessibilityRole="header" style={[styles.consentTitle, { color: aurora.text }]}>
                  Compartir con tu entrenador
                </Text>
                <Text style={[styles.consentSubtitle, { color: aurora.faint }]}>
                  Consentimiento para tu entrenador
                </Text>
              </View>
              <RoseSwitch
                value={isSharing}
                onChange={(value) => {
                  void handleSharingChange(value);
                }}
                disabled={!primaryConnection || isSharingSaving}
                busy={isSharingSaving}
                accessibilityLabel="Compartir con tu entrenador"
              />
            </View>
            <Text style={[styles.consentText, { color: aurora.muted }]}>
              {isSharing
                ? 'Tu entrenador solo ve agregados diarios y sesiones resumidas, con la fuente y qué tan recientes son.'
                : 'Tu entrenador no ve tus datos de salud. Tus métricas siguen visibles para ti en FitPilot.'}
            </Text>
          </AuroraCard>

          <View>
            <View style={styles.todayHeader}>
              <Text accessibilityRole="header" style={[styles.todayTitle, { color: aurora.text }]}>
                Lo último que leímos
              </Text>
              <Text style={[styles.todayLabel, { color: aurora.faint }]}>Hoy</Text>
            </View>
            <View style={styles.metricsGrid}>
              {metrics.map((metric) => (
                <MetricTile
                  key={metric.key}
                  icon={metric.icon}
                  tone={metric.tone}
                  label={metric.label}
                  value={metric.value}
                  unit={metric.unit}
                />
              ))}
            </View>
          </View>

          {state.summary?.recommendations.suggested_tdee_kcal ? (
            <AuroraSectionCard title="Señal de kcal">
              <Text style={[styles.kcalValue, { color: aurora.text }]}>
                {state.summary.recommendations.suggested_tdee_kcal.toLocaleString('es-MX')}
                <Text style={[styles.kcalUnit, { color: aurora.faint }]}>
                  {' kcal · gasto observado'}
                </Text>
              </Text>
              <Text style={[styles.sectionCopy, { color: aurora.muted }]}>
                Se muestra como recomendación para el profesional; no cambia tu plan
                automáticamente.
              </Text>
            </AuroraSectionCard>
          ) : null}

          <AuroraSectionCard
            title="Permisos"
            accessory={
              permissionRows.length > 0 ? (
                <Text style={[styles.grantedLabel, { color: aurora.faint }]}>
                  {grantedCount} de {permissionRows.length} activos
                </Text>
              ) : undefined
            }
          >
            {permissionRows.length > 0 ? (
              <View style={styles.permissionGrid}>
                {permissionRows.map((permission) => (
                  <View
                    key={permission.label}
                    accessible
                    accessibilityLabel={`${permission.label}: ${
                      permission.granted ? 'activo' : 'sin conceder'
                    }`}
                    style={[
                      styles.permissionRow,
                      { borderBottomColor: aurora.border },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.permissionLabel,
                        { color: permission.granted ? aurora.text : aurora.faint },
                      ]}
                    >
                      {permission.label}
                    </Text>
                    {permission.granted ? (
                      <View
                        style={[
                          styles.permissionMark,
                          { backgroundColor: aurora.tones.emerald.tone },
                        ]}
                      >
                        <Ionicons name="checkmark" size={12} color="#ffffff" />
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.permissionMark,
                          styles.permissionMarkMissing,
                          { borderColor: aurora.borderStrong },
                        ]}
                      >
                        <Ionicons name="remove" size={12} color={aurora.faint} />
                      </View>
                    )}
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.emptyText, { color: aurora.muted }]}>
                Sin permisos registrados todavía.
              </Text>
            )}
          </AuroraSectionCard>

          <Text style={[styles.sourceText, { color: aurora.faint }]}>
            Fuente: {getConnectedHealthPlatformLabel(primaryConnection?.platform)}. Rango
            visible: {state.summary?.range.start_date ?? '--'} a{' '}
            {state.summary?.range.end_date ?? '--'}.
          </Text>
        </View>
      )}
    </ProfileDetailScreen>
  );
}

type MetricTileProps = {
  icon: AuroraIconName;
  tone: AuroraTone;
  label: string;
  value: string;
  unit: string;
};

const MetricTile = ({ icon, tone, label, value, unit }: MetricTileProps) => {
  const aurora = useAurora();

  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${unit}`}
      style={[
        styles.metricTile,
        {
          backgroundColor: aurora.surface,
          borderColor: aurora.border,
          boxShadow: aurora.shadow,
        },
      ]}
    >
      <View style={styles.metricHead}>
        <IconBadge icon={icon} tone={tone} variant="soft" size={28} />
        <Text numberOfLines={1} style={[styles.metricLabel, { color: aurora.faint }]}>
          {label}
        </Text>
      </View>
      <Text style={[styles.metricValue, { color: aurora.text }]}>
        {value}
        {unit ? <Text style={[styles.metricUnit, { color: aurora.faint }]}>{unit}</Text> : null}
      </Text>
    </View>
  );
};

type RoseSwitchProps = {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel: string;
};

/** The Aurora switch (as in health-setup): rose gradient track when on, sprung thumb. */
const RoseSwitch = ({
  value,
  onChange,
  disabled,
  busy,
  accessibilityLabel,
}: RoseSwitchProps) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(value ? 20 : 0);

  useEffect(() => {
    offset.value = reduceMotion
      ? value
        ? 20
        : 0
      : withTiming(value ? 20 : 0, {
          duration: 250,
          easing: Easing.bezier(0.34, 1.36, 0.64, 1),
        });
  }, [offset, reduceMotion, value]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  const switchStyle: StyleProp<ViewStyle> = [
    styles.switchTrack,
    { backgroundColor: aurora.surface3, opacity: disabled ? 0.5 : 1 },
  ];

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled, busy }}
      onPress={() => onChange(!value)}
      disabled={disabled}
      hitSlop={6}
      style={switchStyle}
    >
      {value ? (
        <LinearGradient
          colors={aurora.tones.rose.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Animated.View style={[styles.switchThumb, thumbStyle]} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  loadingState: {
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    ...auroraFont('medium'),
    fontSize: 13,
    lineHeight: 18,
  },
  content: {
    gap: 14,
  },
  hero: {
    padding: 18,
    borderRadius: 28,
    overflow: 'hidden',
    boxShadow: '0px 30px 50px -30px rgba(76, 5, 25, 0.85)',
  },
  heroGlow: {
    position: 'absolute',
    right: -50,
    top: -60,
    width: 220,
    height: 220,
  },
  heroHeader: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroTile: {
    width: 52,
    height: 52,
    flexShrink: 0,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 12px 24px -12px rgba(0, 0, 0, 0.5)',
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
  },
  heroTitle: {
    ...auroraFont('extrabold'),
    fontSize: 18,
    lineHeight: 23,
    color: '#fff1f4',
  },
  lastReadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 3,
  },
  lastReadText: {
    ...auroraFont('medium'),
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#fecdd3',
    fontVariant: ['tabular-nums'],
  },
  heroWarning: {
    position: 'relative',
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  heroWarningIcon: {
    marginTop: 1,
  },
  heroWarningText: {
    ...auroraFont('medium'),
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#fff1f4',
  },
  heroWarningLead: {
    ...auroraFont('extrabold'),
  },
  heroActions: {
    position: 'relative',
    gap: 8,
    marginTop: 16,
  },
  syncButton: {
    height: 50,
    borderRadius: 16,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  syncButtonText: {
    ...auroraFont('extrabold'),
    fontSize: 15,
    color: '#6b0f2a',
  },
  heroSecondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  heroSecondaryButton: {
    flex: 1,
    minWidth: 0,
    height: 46,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  heroSecondaryText: {
    ...auroraFont('extrabold'),
    flexShrink: 1,
    fontSize: 13.5,
    color: '#ffffff',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonPressed: {
    transform: [{ scale: 0.97 }],
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  consentAvatar: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consentCopy: {
    flex: 1,
    minWidth: 0,
  },
  consentTitle: {
    ...auroraFont('extrabold'),
    fontSize: 15,
    lineHeight: 20,
  },
  consentSubtitle: {
    ...auroraFont('medium'),
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  consentText: {
    ...auroraFont('medium'),
    marginTop: 12,
    fontSize: 13,
    lineHeight: 19.5,
  },
  switchTrack: {
    width: 52,
    height: 32,
    flexShrink: 0,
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
  todayHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  todayTitle: {
    ...auroraFont('extrabold'),
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.18,
  },
  todayLabel: {
    ...auroraFont('bold'),
    fontSize: 12,
    lineHeight: 16,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  metricTile: {
    flexBasis: '48%',
    flexGrow: 1,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  metricHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metricLabel: {
    ...auroraFont('bold'),
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  metricValue: {
    ...auroraFont('extrabold'),
    marginTop: 10,
    fontSize: 20,
    lineHeight: 22,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  metricUnit: {
    ...auroraFont('bold'),
    fontSize: 12,
  },
  kcalValue: {
    ...auroraFont('extrabold'),
    marginTop: 8,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.52,
    fontVariant: ['tabular-nums'],
  },
  kcalUnit: {
    ...auroraFont('bold'),
    fontSize: 13,
  },
  sectionCopy: {
    ...auroraFont('medium'),
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19.5,
  },
  grantedLabel: {
    ...auroraFont('bold'),
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  permissionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    marginTop: 8,
  },
  permissionRow: {
    flexBasis: '46%',
    flexGrow: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderBottomWidth: 1,
  },
  permissionLabel: {
    ...auroraFont('semibold'),
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    lineHeight: 18,
  },
  permissionMark: {
    width: 22,
    height: 22,
    flexShrink: 0,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionMarkMissing: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
  },
  emptyText: {
    ...auroraFont('medium'),
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
  },
  sourceText: {
    ...auroraFont('medium'),
    paddingHorizontal: 4,
    fontSize: 12,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
});
