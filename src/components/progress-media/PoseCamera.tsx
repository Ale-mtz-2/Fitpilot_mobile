import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { auroraFont } from '../../theme/aurora';
import type { PhotoPose } from '../../types/progressMedia';
import { hapticImpactLight } from '../../utils/haptics';
import {
  POSE_LABELS,
  nextTimerStep,
  type CameraTimerStep,
} from '../../utils/progressMedia';
import { PoseSilhouette } from './PoseSilhouette';

export type CapturedShot = { uri: string; width: number; height: number };

type PoseCameraProps = {
  pose: PhotoPose;
  poses: PhotoPose[];
  takenPoses: PhotoPose[];
  onCaptured: (shot: CapturedShot) => void;
  onSelectPose: (pose: PhotoPose) => void;
  onClose: () => void;
};

const NIGHT = '#050b16';
const GUIDE = 'rgba(255, 255, 255, 0.85)';
const MUTED = 'rgba(226, 232, 240, 0.78)';

const POSE_HINTS: Record<PhotoPose, string> = {
  front: 'De frente, brazos un poco separados del cuerpo',
  side: 'De perfil, brazos relajados al frente',
  back: 'De espaldas, misma postura que de frente',
};

/**
 * Cámara a pantalla completa para una pose del check-in: silueta guía, temporizador de 5 o
 * 10 s para dejar el teléfono apoyado y opción de elegir la foto de la galería.
 */
export const PoseCamera = ({ pose, poses, takenPoses, onCaptured, onSelectPose, onClose }: PoseCameraProps) => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>('back');
  const [timer, setTimer] = useState<CameraTimerStep>(5);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isTaking, setIsTaking] = useState(false);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopCountdown = useCallback(() => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(null);
  }, []);

  useEffect(() => stopCountdown, [stopCountdown]);
  useEffect(() => {
    stopCountdown();
  }, [pose, stopCountdown]);

  const takePicture = useCallback(async () => {
    if (!cameraRef.current || isTaking) {
      return;
    }
    setIsTaking(true);
    try {
      const picture = await cameraRef.current.takePictureAsync({ quality: 0.92, exif: false });
      if (picture?.uri) {
        onCaptured({ uri: picture.uri, width: picture.width, height: picture.height });
      }
    } catch {
      // The preview stays open; the client can try again.
    } finally {
      setIsTaking(false);
    }
  }, [isTaking, onCaptured]);

  const handleShutter = useCallback(() => {
    if (countdown !== null) {
      stopCountdown();
      return;
    }
    if (!isReady) {
      return;
    }
    if (timer === 0) {
      void takePicture();
      return;
    }
    let remaining: number = timer;
    setCountdown(remaining);
    hapticImpactLight();
    countdownRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        stopCountdown();
        void takePicture();
        return;
      }
      hapticImpactLight();
      setCountdown(remaining);
    }, 1000);
  }, [countdown, isReady, stopCountdown, takePicture, timer]);

  const pickFromLibrary = useCallback(async () => {
    stopCountdown();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
      exif: false,
    });
    const asset = result.canceled ? null : result.assets?.[0];
    if (asset?.uri) {
      onCaptured({ uri: asset.uri, width: asset.width, height: asset.height });
    }
  }, [onCaptured, stopCountdown]);

  const guideHeight = Math.min(height * 0.62, 560);
  const guideWidth = guideHeight / 2;

  const header = (
    <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar cámara"
        onPress={onClose}
        hitSlop={8}
        style={({ pressed }) => [styles.roundButton, pressed ? styles.pressed : null]}
      >
        <Ionicons name="close" size={22} color="#fff" />
      </Pressable>
      <View style={styles.steps}>
        {poses.map((item, index) => {
          const isActive = item === pose;
          const isTaken = takenPoses.includes(item);
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`${POSE_LABELS[item]}${isTaken ? ', tomada' : ''}`}
              onPress={() => onSelectPose(item)}
              style={[styles.step, isActive ? styles.stepActive : null]}
            >
              {isTaken && !isActive ? (
                <Ionicons name="checkmark-circle" size={14} color="#34d399" />
              ) : (
                <Text style={[styles.stepIndex, auroraFont('extrabold'), isActive ? styles.stepIndexActive : null]}>
                  {index + 1}
                </Text>
              )}
              <Text style={[styles.stepText, auroraFont('bold'), isActive ? styles.stepTextActive : null]}>
                {POSE_LABELS[item]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={timer === 0 ? 'Temporizador apagado' : `Temporizador de ${timer} segundos`}
        onPress={() => setTimer((current) => nextTimerStep(current))}
        hitSlop={8}
        style={({ pressed }) => [styles.timerButton, timer > 0 ? styles.timerOn : null, pressed ? styles.pressed : null]}
      >
        <Ionicons name="timer-outline" size={17} color={timer > 0 ? NIGHT : '#fff'} />
        <Text style={[styles.timerText, auroraFont('extrabold'), { color: timer > 0 ? NIGHT : '#fff' }]}>
          {timer === 0 ? 'No' : `${timer}s`}
        </Text>
      </Pressable>
    </View>
  );

  if (!permission) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.root}>
        {header}
        <View style={[styles.center, styles.permission]}>
          <Ionicons name="camera-outline" size={40} color={GUIDE} />
          <Text style={[styles.permissionTitle, auroraFont('extrabold')]}>Activa la cámara</Text>
          <Text style={[styles.permissionText, auroraFont('medium')]}>
            La usamos solo para tus fotos de progreso. También puedes elegirlas de tu galería.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (permission.canAskAgain) {
                void requestPermission();
              } else {
                void Linking.openSettings();
              }
            }}
            style={({ pressed }) => [styles.permissionButton, pressed ? styles.pressed : null]}
          >
            <Text style={[styles.permissionButtonText, auroraFont('extrabold')]}>
              {permission.canAskAgain ? 'Permitir cámara' : 'Abrir ajustes'}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => void pickFromLibrary()} hitSlop={8}>
            <Text style={[styles.permissionLink, auroraFont('bold')]}>Elegir de la galería</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        mode="picture"
        onCameraReady={() => setIsReady(true)}
        animateShutter
      />

      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        <PoseSilhouette pose={pose} width={guideWidth} height={guideHeight} color={GUIDE} />
        {countdown !== null ? (
          <View style={styles.countdown}>
            <Text style={[styles.countdownText, auroraFont('extrabold')]}>{countdown}</Text>
          </View>
        ) : null}
      </View>

      {header}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
        <Text style={[styles.hint, auroraFont('semibold')]} numberOfLines={2}>
          {POSE_HINTS[pose]}. Misma luz y lugar que la vez pasada.
        </Text>
        <View style={[styles.controls, { width: Math.min(width, 420) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Elegir de la galería"
            onPress={() => void pickFromLibrary()}
            style={({ pressed }) => [styles.sideButton, pressed ? styles.pressed : null]}
          >
            <Ionicons name="images-outline" size={22} color="#fff" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              countdown !== null ? 'Cancelar temporizador' : `Tomar foto de ${POSE_LABELS[pose].toLowerCase()}`
            }
            disabled={!isReady || isTaking}
            onPress={handleShutter}
            style={({ pressed }) => [styles.shutter, pressed ? styles.shutterPressed : null]}
          >
            <View style={[styles.shutterInner, countdown !== null ? styles.shutterCounting : null]}>
              {isTaking ? <ActivityIndicator color={NIGHT} /> : null}
              {countdown !== null ? <Ionicons name="stop" size={22} color="#fff" /> : null}
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cambiar de cámara"
            onPress={() => {
              stopCountdown();
              setIsReady(false);
              setFacing((current) => (current === 'back' ? 'front' : 'back'));
            }}
            style={({ pressed }) => [styles.sideButton, pressed ? styles.pressed : null]}
          >
            <Ionicons name="camera-reverse-outline" size={24} color="#fff" />
          </Pressable>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: NIGHT,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: 'rgba(5, 11, 22, 0.45)',
  },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  steps: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 16,
  },
  stepActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  stepIndex: {
    fontSize: 11,
    color: MUTED,
  },
  stepIndexActive: {
    color: '#fff',
  },
  stepText: {
    fontSize: 13,
    color: MUTED,
  },
  stepTextActive: {
    color: '#fff',
  },
  timerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  timerOn: {
    backgroundColor: '#fbbf24',
  },
  timerText: {
    fontSize: 12,
  },
  countdown: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 66,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5, 11, 22, 0.55)',
  },
  countdownText: {
    fontSize: 68,
    color: '#fff',
    fontVariant: ['tabular-nums'],
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: 16,
    paddingTop: 14,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(5, 11, 22, 0.45)',
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    color: '#fff',
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  sideButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterPressed: {
    transform: [{ scale: 0.95 }],
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCounting: {
    backgroundColor: '#e11d48',
  },
  pressed: {
    opacity: 0.75,
  },
  permission: {
    flex: 1,
    gap: 12,
    paddingHorizontal: 36,
  },
  permissionTitle: {
    fontSize: 20,
    color: '#fff',
    textAlign: 'center',
  },
  permissionText: {
    fontSize: 14,
    lineHeight: 21,
    color: MUTED,
    textAlign: 'center',
  },
  permissionButton: {
    marginTop: 8,
    height: 50,
    paddingHorizontal: 28,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  permissionButtonText: {
    fontSize: 15,
    color: NIGHT,
  },
  permissionLink: {
    marginTop: 6,
    fontSize: 14,
    color: '#93c5fd',
  },
});
