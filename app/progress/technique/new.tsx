import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { VideoView, useVideoPlayer } from 'expo-video';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCallout,
  AuroraChip,
  AuroraDetailHeader,
  AuroraSectionCard,
  AuroraTextField,
  IconBadge,
} from '../../../src/components/aurora';
import { ProgressMediaConsentSheet } from '../../../src/components/progress-media/ProgressMediaConsentSheet';
import { VideoTimeline } from '../../../src/components/progress-media/VideoTimeline';
import { useProgressMediaConsent } from '../../../src/components/progress-media/useProgressMediaConsent';
import { usePlayerClock } from '../../../src/components/progress-media/usePlayerClock';
import { useConnectivityStore } from '../../../src/store/connectivityStore';
import { useMeasurementPreferenceStore } from '../../../src/store/measurementPreferenceStore';
import { useProgressMediaUploadStore } from '../../../src/store/progressMediaUploadStore';
import { toast } from '../../../src/store/toastStore';
import { auroraFont, useAurora } from '../../../src/theme/aurora';
import type { SetSnapshot } from '../../../src/types/progressMedia';
import { hapticError, hapticImpactLight, hapticSuccess } from '../../../src/utils/haptics';
import { convertMeasurementUnitValue } from '../../../src/utils/measurementUnits';
import {
  MAX_VIDEO_DURATION_MS,
  TECHNIQUE_FOCUS_OPTIONS,
  formatVideoTimestamp,
} from '../../../src/utils/progressMedia';
import { prepareVideoForUpload, videoMimeType } from '../../../src/utils/progressMediaFiles';
import { createJobId } from '../../../src/utils/progressMediaQueue';

type PickedVideo = {
  uri: string;
  mimeType: string;
  durationMs: number;
  width: number | null;
  height: number | null;
};

type Params = {
  exercise_id?: string;
  exercise_name?: string;
  workout_log_id?: string;
  exercise_set_log_id?: string;
  set_number?: string;
  reps?: string;
  weight_kg?: string;
  rir?: string;
  rpe?: string;
};

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const DURATION_TOLERANCE_MS = 1_500;
const MAX_FOCUS = 6;
const MIN_TRIM_MS = 1_000;

const positiveInt = (value: string | undefined) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

const nonNegative = (value: string | undefined) => {
  if (value === undefined || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const readSetSnapshot = (params: Params): SetSnapshot | undefined => {
  const snapshot: SetSnapshot = {
    set_number: positiveInt(params.set_number),
    reps: nonNegative(params.reps),
    weight_kg: nonNegative(params.weight_kg),
    rir: nonNegative(params.rir),
    rpe: nonNegative(params.rpe),
  };
  const entries = Object.entries(snapshot).filter(([, value]) => value !== undefined);
  return entries.length > 0 ? (Object.fromEntries(entries) as SetSnapshot) : undefined;
};

export default function NewTechniqueVideoScreen() {
  const aurora = useAurora();
  const blue = aurora.tones.blue;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<Params>();
  const isOffline = useConnectivityStore((state) => state.isOffline);
  const preference = useMeasurementPreferenceStore((state) => state.preference);
  const enqueue = useProgressMediaUploadStore((state) => state.enqueue);
  const consent = useProgressMediaConsent();

  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [exerciseName, setExerciseName] = useState(params.exercise_name ?? '');
  const [focus, setFocus] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [trimStart, setTrimStart] = useState<number | null>(null);
  const [trimEnd, setTrimEnd] = useState<number | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const setSnapshot = useMemo(() => readSetSnapshot(params), [params]);
  const fromWorkout = Boolean(params.exercise_id || params.workout_log_id);

  const player = useVideoPlayer(video?.uri ?? null, (instance) => {
    instance.loop = true;
    instance.muted = false;
  });
  const clock = usePlayerClock(player);
  const durationMs = clock.durationMs || video?.durationMs || 0;
  const rangeStart = trimStart ?? 0;
  const rangeEnd = trimEnd ?? durationMs;
  const hasTrim = trimStart !== null || trimEnd !== null;

  // Con recorte, la vista previa repite solo ese tramo.
  useEffect(() => {
    if (!hasTrim || !clock.isPlaying || durationMs <= 0) {
      return;
    }
    if (clock.currentMs > rangeEnd || clock.currentMs < rangeStart - 250) {
      clock.seekTo(rangeStart);
    }
  }, [clock, durationMs, hasTrim, rangeEnd, rangeStart]);

  const snapshotLabel = useMemo(() => {
    if (!setSnapshot) {
      return null;
    }
    const parts: string[] = [];
    if (setSnapshot.set_number) {
      parts.push(`Serie ${setSnapshot.set_number}`);
    }
    if (setSnapshot.reps !== undefined) {
      parts.push(`${setSnapshot.reps} reps`);
    }
    if (setSnapshot.weight_kg !== undefined && setSnapshot.weight_kg > 0) {
      const weight = convertMeasurementUnitValue(setSnapshot.weight_kg, 'kg', preference);
      parts.push(`${Math.round(weight.value * 10) / 10} ${weight.unit ?? 'kg'}`);
    }
    if (setSnapshot.rir !== undefined) {
      parts.push(`RIR ${setSnapshot.rir}`);
    } else if (setSnapshot.rpe !== undefined) {
      parts.push(`RPE ${setSnapshot.rpe}`);
    }
    return parts.join(' · ');
  }, [preference, setSnapshot]);

  const acceptAsset = useCallback((asset: ImagePicker.ImagePickerAsset) => {
    const mimeType = videoMimeType(asset.uri, asset.mimeType);
    if (!mimeType) {
      hapticError();
      Alert.alert('Formato no compatible', 'Usa un video MP4 o MOV.');
      return;
    }
    const assetDuration = asset.duration ?? 0;
    if (assetDuration > MAX_VIDEO_DURATION_MS + DURATION_TOLERANCE_MS) {
      hapticError();
      Alert.alert(
        'El video dura más de 60 s',
        'Recórtalo en tu galería o graba solo la serie (1 a 3 repeticiones bastan).',
      );
      return;
    }
    if ((asset.fileSize ?? 0) > MAX_VIDEO_BYTES) {
      hapticError();
      Alert.alert('El video pesa más de 50 MB', 'Grábalo más corto o en 720p.');
      return;
    }
    setTrimStart(null);
    setTrimEnd(null);
    setVideo({
      uri: asset.uri,
      mimeType,
      durationMs: assetDuration,
      width: asset.width || null,
      height: asset.height || null,
    });
  }, []);

  const record = useCallback(async () => {
    setIsPicking(true);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Activa la cámara', 'Necesitamos la cámara para grabar tu serie.', [
          { text: 'Ahora no', style: 'cancel' },
          { text: 'Abrir ajustes', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['videos'],
        videoMaxDuration: MAX_VIDEO_DURATION_MS / 1000,
        videoQuality: ImagePicker.UIImagePickerControllerQualityType.IFrame1280x720,
        cameraType: ImagePicker.CameraType.back,
      });
      const asset = result.canceled ? null : result.assets?.[0];
      if (asset) {
        acceptAsset(asset);
      }
    } catch {
      toast.error('No pudimos abrir la cámara');
    } finally {
      setIsPicking(false);
    }
  }, [acceptAsset]);

  const pickFromLibrary = useCallback(async () => {
    setIsPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        // En iOS el editor del sistema recorta a 60 s; en Android se valida la duración.
        allowsEditing: Platform.OS === 'ios',
        videoMaxDuration: MAX_VIDEO_DURATION_MS / 1000,
        videoQuality: ImagePicker.UIImagePickerControllerQualityType.IFrame1280x720,
        // H.264 en lugar de HEVC para que el panel web lo reproduzca en cualquier navegador.
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      const asset = result.canceled ? null : result.assets?.[0];
      if (asset) {
        acceptAsset(asset);
      }
    } catch {
      toast.error('No pudimos abrir tu galería');
    } finally {
      setIsPicking(false);
    }
  }, [acceptAsset]);

  const markStart = () => {
    const at = Math.round(clock.currentMs);
    if (at >= rangeEnd - MIN_TRIM_MS) {
      hapticError();
      return;
    }
    hapticImpactLight();
    setTrimStart(at > 250 ? at : null);
  };

  const markEnd = () => {
    const at = Math.round(clock.currentMs);
    if (at <= rangeStart + MIN_TRIM_MS) {
      hapticError();
      return;
    }
    hapticImpactLight();
    setTrimEnd(durationMs - at > 250 ? at : null);
  };

  const toggleFocus = (option: string) => {
    setFocus((current) => {
      if (current.includes(option)) {
        return current.filter((item) => item !== option);
      }
      return current.length >= MAX_FOCUS ? current : [...current, option];
    });
  };

  const submit = async () => {
    if (!video || isSubmitting) {
      return;
    }
    const name = exerciseName.trim();
    if (!name) {
      setNameError('Escribe qué ejercicio es.');
      hapticError();
      return;
    }
    setNameError(null);
    setIsSubmitting(true);
    player.pause();
    try {
      const file = await prepareVideoForUpload({
        uri: video.uri,
        mimeType: video.mimeType,
        durationMs: durationMs || video.durationMs,
        width: video.width,
        height: video.height,
        thumbnailAtMs: trimStart ?? Math.min(1_000, durationMs / 2),
      });
      const trimmedNote = note.trim();
      await enqueue({
        id: createJobId(),
        createdAt: new Date().toISOString(),
        label: name,
        files: [file],
        payload: {
          type: 'technique',
          submission: {
            exercise_name: name.slice(0, 160),
            ...(positiveInt(params.exercise_id) ? { exercise_id: positiveInt(params.exercise_id) } : {}),
            ...(positiveInt(params.workout_log_id) ? { workout_log_id: positiveInt(params.workout_log_id) } : {}),
            ...(positiveInt(params.exercise_set_log_id)
              ? { exercise_set_log_id: positiveInt(params.exercise_set_log_id) }
              : {}),
            ...(setSnapshot ? { set_snapshot: setSnapshot } : {}),
            ...(focus.length > 0 ? { focus_areas: focus } : {}),
            ...(trimmedNote ? { client_note: trimmedNote } : {}),
            ...(trimStart !== null ? { trim_start_ms: trimStart } : {}),
            ...(trimEnd !== null ? { trim_end_ms: trimEnd } : {}),
          },
        },
        status: 'pending',
        attempts: 0,
        nextAttemptAt: null,
        error: null,
        resultId: null,
      });
      hapticSuccess();
      toast.info(
        isOffline ? 'Video guardado' : 'Subiendo tu video',
        isOffline ? 'Se sube solo cuando vuelvas a tener conexión.' : 'Te avisamos cuando tu entrenador lo revise.',
      );
      router.back();
    } catch (error) {
      hapticError();
      toast.error('No pudimos preparar el video', (error as Error)?.message || undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  const leave = () => {
    if (!video) {
      router.back();
      return;
    }
    Alert.alert('¿Descartar el video?', 'No se enviará a tu entrenador.', [
      { text: 'Seguir', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          player.pause();
          router.back();
        },
      },
    ]);
  };

  const videoBoxWidth = Math.min(width, 560) - 36;
  const videoBoxHeight = Math.min(videoBoxWidth * 1.25, height * 0.5);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
      <AuroraBackdrop width={width} height={Math.max(560, height * 0.7) + insets.top} palette="body" />
      <AuroraDetailHeader
        eyebrow="Video de técnica"
        title={params.exercise_name ? params.exercise_name : 'Enviar video'}
        subtitle="Tu entrenador lo revisa y te deja comentarios en el segundo exacto."
        tone="blue"
        onBack={leave}
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!video ? (
            <AuroraSectionCard title="Graba una serie" description="1 a 3 repeticiones bastan. Máximo 60 segundos.">
              <View style={styles.tips}>
                {[
                  { icon: 'body-outline' as const, text: 'Todo tu cuerpo y la barra a cuadro' },
                  { icon: 'phone-portrait-outline' as const, text: 'Teléfono apoyado, de lado y a la altura de la cadera' },
                  { icon: 'sunny-outline' as const, text: 'Buena luz, sin contraluz' },
                ].map((tip) => (
                  <View key={tip.text} style={styles.tip}>
                    <IconBadge icon={tip.icon} tone="blue" size={32} />
                    <Text style={[styles.tipText, auroraFont('semibold'), { color: aurora.text }]}>{tip.text}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.pickButtons}>
                <AuroraButton
                  label="Grabar video"
                  icon="videocam"
                  tone="blue"
                  height={52}
                  loading={isPicking}
                  onPress={() => void record()}
                />
                <AuroraButton
                  label="Elegir de la galería"
                  icon="images-outline"
                  tone="blue"
                  variant="outline"
                  height={48}
                  disabled={isPicking}
                  onPress={() => void pickFromLibrary()}
                />
              </View>
            </AuroraSectionCard>
          ) : (
            <View style={styles.videoBlock}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={clock.isPlaying ? 'Pausar' : 'Reproducir'}
                onPress={() => (clock.isPlaying ? player.pause() : player.play())}
                style={[styles.videoBox, { width: videoBoxWidth, height: videoBoxHeight }]}
              >
                <VideoView
                  player={player}
                  style={StyleSheet.absoluteFill}
                  contentFit="contain"
                  nativeControls={false}
                />
                {!clock.isPlaying ? (
                  <View pointerEvents="none" style={styles.playBadge}>
                    <Ionicons name="play" size={30} color="#fff" />
                  </View>
                ) : null}
                <View pointerEvents="none" style={styles.timeBadge}>
                  <Text style={[styles.timeBadgeText, auroraFont('bold')]}>
                    {formatVideoTimestamp(clock.currentMs)} / {formatVideoTimestamp(durationMs)}
                  </Text>
                </View>
              </Pressable>

              <VideoTimeline
                durationMs={durationMs}
                positionMs={clock.currentMs}
                onSeek={clock.seekTo}
                onScrubStart={() => player.pause()}
                range={hasTrim ? { startMs: rangeStart, endMs: rangeEnd } : null}
                trackColor={aurora.surface3}
                fillColor={blue.tone}
                rangeColor={aurora.tones.amber.tone}
                thumbColor={blue.tone}
              />

              <View style={styles.trimRow}>
                <AuroraButton label="Inicio aquí" icon="arrow-forward" tone="amber" variant="soft" height={40} style={styles.flex} onPress={markStart} />
                <AuroraButton label="Fin aquí" icon="arrow-back" tone="amber" variant="soft" height={40} style={styles.flex} onPress={markEnd} />
              </View>
              <View style={styles.trimInfo}>
                <Text style={[styles.trimText, auroraFont('medium'), { color: aurora.faint }]}>
                  {hasTrim
                    ? `Tu entrenador verá de ${formatVideoTimestamp(rangeStart)} a ${formatVideoTimestamp(rangeEnd)}.`
                    : 'Opcional: marca dónde empieza y termina la serie.'}
                </Text>
                {hasTrim ? (
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => {
                      setTrimStart(null);
                      setTrimEnd(null);
                    }}
                  >
                    <Text style={[styles.link, auroraFont('bold'), { color: blue.ink }]}>Quitar</Text>
                  </Pressable>
                ) : null}
              </View>
              <AuroraButton
                label="Cambiar video"
                icon="swap-horizontal"
                variant="ghost"
                tone="neutral"
                height={40}
                onPress={() => {
                  player.pause();
                  setVideo(null);
                }}
              />
            </View>
          )}

          <AuroraSectionCard title="Ejercicio" accessory={fromWorkout ? <AuroraChip label="De tu entreno" tone="blue" icon="barbell-outline" /> : null}>
            <View style={styles.fieldGap}>
              <AuroraTextField
                value={exerciseName}
                onChangeText={(text) => {
                  setExerciseName(text);
                  if (nameError) {
                    setNameError(null);
                  }
                }}
                placeholder="Sentadilla trasera"
                maxLength={160}
                error={nameError}
                editable={!params.exercise_name}
                tone="blue"
              />
              {snapshotLabel ? <AuroraChip label={snapshotLabel} tone="slate" icon="stats-chart-outline" /> : null}
            </View>
          </AuroraSectionCard>

          <AuroraSectionCard title="¿En qué te fijas?" description="Elige hasta 6. Tu entrenador lo verá primero.">
            <View style={styles.chips}>
              {TECHNIQUE_FOCUS_OPTIONS.map((option) => {
                const selected = focus.includes(option);
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() => toggleFocus(option)}
                    style={({ pressed }) => [
                      styles.focusChip,
                      {
                        backgroundColor: selected ? blue.tone : aurora.surface2,
                        borderColor: selected ? blue.tone : aurora.border,
                      },
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    {selected ? <Ionicons name="checkmark" size={14} color={aurora.onTone} /> : null}
                    <Text style={[styles.focusText, auroraFont('bold'), { color: selected ? aurora.onTone : aurora.text }]}>
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </AuroraSectionCard>

          <AuroraSectionCard title="Nota para tu entrenador">
            <View style={styles.fieldGap}>
              <AuroraTextField
                value={note}
                onChangeText={setNote}
                placeholder="Sentí la espalda baja en la última repetición…"
                multiline
                maxLength={1000}
                tone="blue"
              />
            </View>
          </AuroraSectionCard>

          {isOffline ? (
            <AuroraCallout
              tone="amber"
              icon="cloud-offline-outline"
              title="Sin conexión"
              text="Guardamos el video en el teléfono y se sube solo cuando vuelvas a tener red."
            />
          ) : null}

          <AuroraButton
            label="Enviar a revisión"
            icon="paper-plane-outline"
            tone="blue"
            height={54}
            loading={isSubmitting}
            disabled={!video}
            onPress={() => void submit()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
      {/* Desde la serie del entreno se llega sin pasar por Entreno > Técnica: aquí también se pide el permiso. */}
      <ProgressMediaConsentSheet
        visible={consent.accepted === false}
        onAccept={() => void consent.accept()}
        onClose={() => router.back()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 14,
  },
  tips: {
    gap: 10,
    marginTop: 14,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
  },
  pickButtons: {
    gap: 10,
    marginTop: 18,
  },
  videoBlock: {
    gap: 8,
    alignItems: 'stretch',
  },
  videoBox: {
    alignSelf: 'center',
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#050b16',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
    backgroundColor: 'rgba(5, 11, 22, 0.55)',
  },
  timeBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(5, 11, 22, 0.6)',
  },
  timeBadgeText: {
    fontSize: 12,
    color: '#fff',
    fontVariant: ['tabular-nums'],
  },
  trimRow: {
    flexDirection: 'row',
    gap: 10,
  },
  trimInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
  },
  trimText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
  },
  link: {
    fontSize: 13,
  },
  fieldGap: {
    gap: 10,
    marginTop: 12,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  focusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
  },
  focusText: {
    fontSize: 13,
  },
  pressed: {
    opacity: 0.8,
  },
});
