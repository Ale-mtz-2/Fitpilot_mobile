import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCallout,
  AuroraDetailHeader,
  AuroraSectionCard,
  AuroraTextField,
} from '../../src/components/aurora';
import { PoseCamera, type CapturedShot } from '../../src/components/progress-media/PoseCamera';
import { ProgressMediaConsentSheet } from '../../src/components/progress-media/ProgressMediaConsentSheet';
import { useProgressMediaConsent } from '../../src/components/progress-media/useProgressMediaConsent';
import { PoseSilhouette } from '../../src/components/progress-media/PoseSilhouette';
import { createMyMeasurement } from '../../src/services/measurements';
import { getMyCheckinSchedule } from '../../src/services/progressMedia';
import { useConnectivityStore } from '../../src/store/connectivityStore';
import { useMeasurementPreferenceStore } from '../../src/store/measurementPreferenceStore';
import { useProgressMediaUploadStore } from '../../src/store/progressMediaUploadStore';
import { toast } from '../../src/store/toastStore';
import { auroraFont, useAurora } from '../../src/theme/aurora';
import type { ApiError } from '../../src/types';
import type { PhotoPose } from '../../src/types/progressMedia';
import { hapticError, hapticSuccess } from '../../src/utils/haptics';
import { getTodayDateInput } from '../../src/utils/measurements';
import {
  convertMeasurementInputToMetricValue,
  getMeasurementDisplayUnit,
} from '../../src/utils/measurementUnits';
import { POSE_LABELS, POSE_ORDER, daysUntil, parseDecimalInput, roundTo } from '../../src/utils/progressMedia';
import { preparePhotoForUpload } from '../../src/utils/progressMediaFiles';
import { createJobId, type QueuedFile } from '../../src/utils/progressMediaQueue';

type Stage = 'camera' | 'preview' | 'summary';

const WEIGHT_RANGE_KG = { min: 20, max: 400 };
const WAIST_RANGE_CM = { min: 30, max: 300 };

export default function PhotoCheckinScreen() {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const preference = useMeasurementPreferenceStore((state) => state.preference);
  const isOffline = useConnectivityStore((state) => state.isOffline);
  const enqueue = useProgressMediaUploadStore((state) => state.enqueue);
  const consent = useProgressMediaConsent();

  const [poses, setPoses] = useState<PhotoPose[]>(POSE_ORDER);
  const [requestMeasurements, setRequestMeasurements] = useState(true);
  const [scheduledFor, setScheduledFor] = useState<string | undefined>(undefined);
  const [stage, setStage] = useState<Stage>('camera');
  const [activePose, setActivePose] = useState<PhotoPose>('front');
  const [shots, setShots] = useState<Partial<Record<PhotoPose, CapturedShot>>>({});
  const [preview, setPreview] = useState<CapturedShot | null>(null);
  const [weightText, setWeightText] = useState('');
  const [waistText, setWaistText] = useState('');
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ weight?: string; waist?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const weightUnit = getMeasurementDisplayUnit('kg', preference) ?? 'kg';
  const waistUnit = getMeasurementDisplayUnit('cm', preference) ?? 'cm';
  const takenPoses = useMemo(() => poses.filter((pose) => shots[pose]), [poses, shots]);

  useEffect(() => {
    let isActive = true;
    getMyCheckinSchedule()
      .then((schedule) => {
        if (!isActive) {
          return;
        }
        const ordered = POSE_ORDER.filter((pose) => schedule.poses.includes(pose));
        if (ordered.length > 0) {
          setPoses(ordered);
          setActivePose((current) => (ordered.includes(current) ? current : ordered[0]));
        }
        setRequestMeasurements(schedule.request_measurements);
        // The photos count for the due date when they are taken around it.
        if (schedule.configured && Math.abs(daysUntil(schedule.next_due_on)) <= 3) {
          setScheduledFor(schedule.next_due_on);
        }
      })
      .catch(() => {
        // Offline or no coach yet: front, side and back with the measurement fields.
      });
    return () => {
      isActive = false;
    };
  }, []);

  const hasProgress = takenPoses.length > 0 || preview !== null;

  const leave = useCallback(() => {
    if (!hasProgress) {
      router.back();
      return;
    }
    Alert.alert('¿Descartar las fotos?', 'Las fotos que tomaste no se guardarán.', [
      { text: 'Seguir', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => router.back() },
    ]);
  }, [hasProgress]);

  const handleCaptured = useCallback((shot: CapturedShot) => {
    setPreview(shot);
    setStage('preview');
  }, []);

  const acceptPreview = useCallback(() => {
    if (!preview) {
      return;
    }
    const nextShots = { ...shots, [activePose]: preview };
    setShots(nextShots);
    setPreview(null);
    const missing = poses.find((pose) => !nextShots[pose]);
    if (missing) {
      setActivePose(missing);
      setStage('camera');
    } else {
      setStage('summary');
    }
  }, [activePose, poses, preview, shots]);

  const retakePose = useCallback((pose: PhotoPose) => {
    setActivePose(pose);
    setPreview(null);
    setStage('camera');
  }, []);

  const readMeasurements = () => {
    const errors: { weight?: string; waist?: string } = {};
    const weightInput = parseDecimalInput(weightText);
    const waistInput = parseDecimalInput(waistText);
    const weightKg =
      weightInput === null ? undefined : roundTo(convertMeasurementInputToMetricValue(weightInput, 'kg', preference), 2);
    const waistCm =
      waistInput === null ? undefined : roundTo(convertMeasurementInputToMetricValue(waistInput, 'cm', preference), 1);

    if (weightText.trim() && weightInput === null) {
      errors.weight = 'Escribe solo números.';
    } else if (weightKg !== undefined && (weightKg < WEIGHT_RANGE_KG.min || weightKg > WEIGHT_RANGE_KG.max)) {
      errors.weight = 'Revisa el peso.';
    }
    if (waistText.trim() && waistInput === null) {
      errors.waist = 'Escribe solo números.';
    } else if (waistCm !== undefined && (waistCm < WAIST_RANGE_CM.min || waistCm > WAIST_RANGE_CM.max)) {
      errors.waist = 'Revisa la cintura.';
    }
    return { errors, weightKg, waistCm };
  };

  const submit = async () => {
    const { errors, weightKg, waistCm } = readMeasurements();
    setFieldErrors(errors);
    if (errors.weight || errors.waist) {
      hapticError();
      return;
    }

    setIsSubmitting(true);
    try {
      const files: QueuedFile[] = [];
      for (const pose of takenPoses) {
        const shot = shots[pose];
        if (shot) {
          files.push(await preparePhotoForUpload(pose, shot));
        }
      }

      // Weight and waist also go to Medidas so the charts pick them up. If that fails, the
      // values still travel with the check-in for the coach.
      let measurementId: number | undefined;
      if ((weightKg !== undefined || waistCm !== undefined) && !isOffline) {
        try {
          const saved = await createMyMeasurement({
            date: getTodayDateInput(),
            ...(weightKg !== undefined ? { weight_kg: weightKg } : {}),
            ...(waistCm !== undefined ? { waist_cm: waistCm } : {}),
          });
          const id = Number(saved.measurement.id);
          measurementId = Number.isInteger(id) && id > 0 ? id : undefined;
        } catch {
          measurementId = undefined;
        }
      }

      const trimmedNote = note.trim();
      await enqueue({
        id: createJobId(),
        createdAt: new Date().toISOString(),
        label: 'Check-in de fotos',
        files,
        payload: {
          type: 'checkin',
          ...(weightKg !== undefined ? { weight_kg: weightKg } : {}),
          ...(waistCm !== undefined ? { waist_cm: waistCm } : {}),
          ...(measurementId ? { measurement_id: measurementId } : {}),
          ...(trimmedNote ? { client_note: trimmedNote } : {}),
          ...(scheduledFor ? { scheduled_for: scheduledFor } : {}),
        },
        status: 'pending',
        attempts: 0,
        nextAttemptAt: null,
        error: null,
        resultId: null,
      });
      hapticSuccess();
      toast.info(
        isOffline ? 'Check-in guardado' : 'Subiendo tu check-in',
        isOffline ? 'Se sube solo cuando vuelvas a tener conexión.' : 'Puedes seguir usando la app.',
      );
      router.back();
    } catch (error) {
      hapticError();
      const apiError = error as ApiError;
      toast.error('No pudimos preparar tus fotos', apiError?.message || undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmSubmit = () => {
    if (isSubmitting || takenPoses.length === 0) {
      return;
    }
    const missing = poses.filter((pose) => !shots[pose]);
    if (missing.length === 0) {
      void submit();
      return;
    }
    const names = missing.map((pose) => POSE_LABELS[pose].toLowerCase()).join(' y ');
    Alert.alert('Falta una foto', `No tomaste la foto de ${names}. ¿Enviar así?`, [
      { text: 'Tomarla', onPress: () => retakePose(missing[0]) },
      { text: 'Enviar así', onPress: () => void submit() },
    ]);
  };

  if (stage === 'camera') {
    return (
      <>
        <StatusBar style="light" />
        <PoseCamera
          pose={activePose}
          poses={poses}
          takenPoses={takenPoses}
          onCaptured={handleCaptured}
          onSelectPose={setActivePose}
          onClose={takenPoses.length > 0 ? () => setStage('summary') : leave}
        />
        <ProgressMediaConsentSheet
          visible={consent.accepted === false}
          onAccept={() => void consent.accept()}
          onClose={() => router.back()}
        />
      </>
    );
  }

  if (stage === 'preview' && preview) {
    const frameHeight = height - insets.top - insets.bottom - 150;
    return (
      <View style={[styles.previewRoot, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <StatusBar style="light" />
        <Text style={[styles.previewTitle, auroraFont('extrabold')]}>{POSE_LABELS[activePose]}</Text>
        <View style={[styles.previewFrame, { height: frameHeight }]}>
          <Image
            source={{ uri: preview.uri }}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            accessibilityLabel={`Foto de ${POSE_LABELS[activePose].toLowerCase()}`}
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
            <PoseSilhouette
              pose={activePose}
              width={(frameHeight * 0.85) / 2}
              height={frameHeight * 0.85}
              color="#ffffff"
              opacity={0.35}
            />
          </View>
        </View>
        <View style={styles.previewActions}>
          <AuroraButton
            label="Repetir"
            icon="refresh"
            variant="outline"
            tone="neutral"
            style={styles.flex}
            onPress={() => {
              setPreview(null);
              setStage('camera');
            }}
          />
          <AuroraButton label="Usar foto" icon="checkmark" tone="violet" style={styles.flex} onPress={acceptPreview} />
        </View>
      </View>
    );
  }

  const tileWidth = (Math.min(width, 520) - 36 - 32 - 20) / 3;
  const tileHeight = tileWidth * 1.5;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
      <StatusBar style={aurora.isDark ? 'light' : 'dark'} />
      <AuroraBackdrop width={width} height={Math.max(560, height * 0.7) + insets.top} palette="body" />
      <AuroraDetailHeader
        eyebrow="Check-in de fotos"
        title="Revisa y envía"
        subtitle="Solo tú y tu entrenador pueden verlas."
        tone="violet"
        onBack={leave}
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <AuroraSectionCard title="Tus fotos" description="Toca una foto para repetirla.">
            <View style={styles.tiles}>
              {poses.map((pose) => {
                const shot = shots[pose];
                return (
                  <Pressable
                    key={pose}
                    accessibilityRole="button"
                    accessibilityLabel={shot ? `Repetir foto de ${POSE_LABELS[pose].toLowerCase()}` : `Tomar foto de ${POSE_LABELS[pose].toLowerCase()}`}
                    onPress={() => retakePose(pose)}
                    style={({ pressed }) => [
                      styles.tile,
                      {
                        width: tileWidth,
                        height: tileHeight,
                        backgroundColor: shot ? aurora.surface3 : violet.soft,
                        borderColor: shot ? aurora.border : violet.line,
                        borderStyle: shot ? 'solid' : 'dashed',
                      },
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    {shot ? (
                      <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    ) : (
                      <PoseSilhouette pose={pose} width={tileHeight * 0.36} height={tileHeight * 0.72} color={violet.line} variant="fill" />
                    )}
                    <View style={[styles.tileLabel, { backgroundColor: shot ? 'rgba(5, 11, 22, 0.55)' : 'transparent' }]}>
                      <Text style={[styles.tileText, auroraFont('bold'), { color: shot ? '#fff' : violet.ink }]}>
                        {shot ? POSE_LABELS[pose] : `+ ${POSE_LABELS[pose]}`}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </AuroraSectionCard>

          {requestMeasurements ? (
            <AuroraSectionCard title="Medidas de hoy" description="Opcional. También se guardan en tus medidas.">
              <View style={styles.fields}>
                <AuroraTextField
                  label="Peso"
                  unit={weightUnit}
                  value={weightText}
                  onChangeText={setWeightText}
                  keyboardType="decimal-pad"
                  placeholder={preference === 'us' ? '172.4' : '78.2'}
                  error={fieldErrors.weight}
                  tone="violet"
                  style={styles.flex}
                />
                <AuroraTextField
                  label="Cintura"
                  unit={waistUnit}
                  value={waistText}
                  onChangeText={setWaistText}
                  keyboardType="decimal-pad"
                  placeholder={preference === 'us' ? '32.5' : '82.5'}
                  error={fieldErrors.waist}
                  tone="violet"
                  style={styles.flex}
                />
              </View>
            </AuroraSectionCard>
          ) : null}

          <AuroraSectionCard title="Nota para tu entrenador">
            <AuroraTextField
              value={note}
              onChangeText={setNote}
              placeholder="¿Cómo te has sentido estas semanas?"
              multiline
              maxLength={1000}
              tone="violet"
            />
          </AuroraSectionCard>

          {isOffline ? (
            <AuroraCallout
              tone="amber"
              icon="cloud-offline-outline"
              title="Sin conexión"
              text="Guardamos tu check-in en el teléfono y se sube solo cuando vuelvas a tener red."
            />
          ) : null}

          <AuroraButton
            label="Enviar check-in"
            icon="paper-plane-outline"
            tone="violet"
            height={54}
            loading={isSubmitting}
            disabled={takenPoses.length === 0}
            count={takenPoses.length}
            onPress={confirmSubmit}
          />
          <View style={styles.footnote}>
            <Ionicons name="lock-closed-outline" size={13} color={aurora.faint} />
            <Text style={[styles.footnoteText, auroraFont('medium'), { color: aurora.faint }]}>
              Las fotos se guardan en un espacio privado y se suben en segundo plano.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 14,
  },
  tiles: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  tile: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 6,
    alignItems: 'center',
  },
  tileText: {
    fontSize: 12,
  },
  fields: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  footnote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  footnoteText: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.8,
  },
  previewRoot: {
    flex: 1,
    backgroundColor: '#050b16',
    paddingHorizontal: 16,
    gap: 14,
  },
  previewTitle: {
    fontSize: 18,
    color: '#fff',
    textAlign: 'center',
  },
  previewFrame: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0b1424',
  },
  previewActions: {
    flexDirection: 'row',
    gap: 12,
  },
});
