import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  PanResponder,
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
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCallout,
  AuroraDetailHeader,
  AuroraSectionCard,
  AuroraSegmented,
} from '../../src/components/aurora';
import { LoadingSpinner } from '../../src/components/common';
import { listMyPhotoCheckins } from '../../src/services/progressMedia';
import { useMeasurementPreferenceStore } from '../../src/store/measurementPreferenceStore';
import { auroraFont, auroraType, useAurora } from '../../src/theme/aurora';
import type { ApiError } from '../../src/types';
import type { PhotoCheckin, PhotoPose } from '../../src/types/progressMedia';
import { convertMeasurementUnitValue } from '../../src/utils/measurementUnits';
import { POSE_LABELS, POSE_ORDER, checkinDelta, formatShortDate, getCheckinPhoto } from '../../src/utils/progressMedia';

type Mode = 'slider' | 'side';
type Slot = 'before' | 'after';

const MODE_OPTIONS = [
  { key: 'slider' as const, label: 'Deslizar' },
  { key: 'side' as const, label: 'Lado a lado' },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type BeforeAfterSliderProps = {
  beforeUri: string | null;
  afterUri: string | null;
  width: number;
  height: number;
  beforeLabel: string;
  afterLabel: string;
};

/** Dos fotos encimadas; la línea se arrastra para destapar la de "después". */
const BeforeAfterSlider = ({ beforeUri, afterUri, width, height, beforeLabel, afterLabel }: BeforeAfterSliderProps) => {
  const [split, setSplit] = useState(0.5);
  const startSplit = useRef(0.5);
  const latest = useRef({ split, width });
  latest.current = { split, width };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const { width: boxWidth } = latest.current;
          const next = boxWidth > 0 ? clamp(event.nativeEvent.locationX / boxWidth, 0.02, 0.98) : 0.5;
          startSplit.current = next;
          setSplit(next);
        },
        onPanResponderMove: (_event, gesture) => {
          const { width: boxWidth } = latest.current;
          if (boxWidth > 0) {
            setSplit(clamp(startSplit.current + gesture.dx / boxWidth, 0.02, 0.98));
          }
        },
      }),
    [],
  );

  const dividerX = split * width;

  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Comparar antes y después"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(split * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        setSplit((current) => clamp(current + (event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1), 0.02, 0.98))
      }
      style={[styles.slider, { width, height }]}
    >
      {afterUri ? <Image source={{ uri: afterUri }} style={[styles.sliderImage, { width, height }]} resizeMode="cover" /> : null}
      <View style={[styles.beforeClip, { width: dividerX, height }]}>
        {beforeUri ? (
          <Image source={{ uri: beforeUri }} style={[styles.sliderImage, { width, height }]} resizeMode="cover" />
        ) : null}
      </View>
      <View pointerEvents="none" style={[styles.divider, { left: dividerX - 1, height }]} />
      <View pointerEvents="none" style={[styles.handle, { left: dividerX - 20, top: height / 2 - 20 }]}>
        <Ionicons name="code-outline" size={18} color="#0b1220" />
      </View>
      <View pointerEvents="none" style={[styles.photoLabel, styles.photoLabelLeft]}>
        <Text style={[styles.photoLabelText, auroraFont('extrabold')]}>{beforeLabel}</Text>
      </View>
      <View pointerEvents="none" style={[styles.photoLabel, styles.photoLabelRight]}>
        <Text style={[styles.photoLabelText, auroraFont('extrabold')]}>{afterLabel}</Text>
      </View>
    </View>
  );
};

export default function CompareProgressPhotosScreen() {
  const aurora = useAurora();
  const emerald = aurora.tones.emerald;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ before?: string; after?: string }>();
  const preference = useMeasurementPreferenceStore((state) => state.preference);

  const [checkins, setCheckins] = useState<PhotoCheckin[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [beforeId, setBeforeId] = useState<number | null>(null);
  const [afterId, setAfterId] = useState<number | null>(null);
  const [pose, setPose] = useState<PhotoPose>('front');
  const [mode, setMode] = useState<Mode>('slider');
  const [slot, setSlot] = useState<Slot>('before');

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const page = await listMyPhotoCheckins(1, 50);
      // Newest first from the API; the strip reads left to right in time.
      const ordered = [...page.items].sort((a, b) => a.completed_at.localeCompare(b.completed_at));
      setCheckins(ordered);
      setError(null);
      const requestedAfter = Number(params.after);
      const requestedBefore = Number(params.before);
      const after = ordered.find((item) => item.id === requestedAfter) ?? ordered[ordered.length - 1] ?? null;
      const before =
        ordered.find((item) => item.id === requestedBefore) ??
        (after && ordered[0]?.id !== after.id ? ordered[0] : (ordered[ordered.length - 2] ?? null)) ??
        null;
      setAfterId(after?.id ?? null);
      setBeforeId(before && before.id !== after?.id ? before.id : null);
    } catch (loadError) {
      setError((loadError as ApiError)?.message || 'No pudimos cargar tus check-ins.');
    } finally {
      setIsLoading(false);
    }
  }, [params.after, params.before]);

  useEffect(() => {
    void load();
  }, [load]);

  const before = checkins.find((item) => item.id === beforeId) ?? null;
  const after = checkins.find((item) => item.id === afterId) ?? null;

  const poseOptions = useMemo(() => {
    const available = POSE_ORDER.filter(
      (item) => (!before || getCheckinPhoto(before, item)) && (!after || getCheckinPhoto(after, item)),
    );
    return (available.length > 0 ? available : POSE_ORDER).map((item) => ({ key: item, label: POSE_LABELS[item] }));
  }, [after, before]);

  useEffect(() => {
    if (!poseOptions.some((option) => option.key === pose)) {
      setPose(poseOptions[0]?.key ?? 'front');
    }
  }, [pose, poseOptions]);

  const selectCheckin = (checkin: PhotoCheckin) => {
    if (slot === 'before') {
      if (checkin.id === afterId) {
        setAfterId(beforeId);
      }
      setBeforeId(checkin.id);
      setSlot('after');
    } else {
      if (checkin.id === beforeId) {
        setBeforeId(afterId);
      }
      setAfterId(checkin.id);
    }
  };

  if (isLoading) {
    return <LoadingSpinner fullScreen text="Cargando tus fotos..." />;
  }

  const backdropHeight = Math.max(560, height * 0.7) + insets.top;
  const photoWidth = Math.min(width, 560) - 36;
  const photoHeight = Math.min(photoWidth * 1.33, height * 0.55);
  const beforePhoto = getCheckinPhoto(before, pose);
  const afterPhoto = getCheckinPhoto(after, pose);
  const days =
    before && after
      ? Math.round((new Date(after.completed_at).getTime() - new Date(before.completed_at).getTime()) / 86_400_000)
      : null;

  const deltas = [
    { key: 'weight', label: 'Peso', unit: 'kg', before: before?.weight_kg, after: after?.weight_kg },
    { key: 'waist', label: 'Cintura', unit: 'cm', before: before?.waist_cm, after: after?.waist_cm },
  ]
    .map((row) => {
      const toDisplay = (value: number | null | undefined) =>
        value === null || value === undefined ? value : convertMeasurementUnitValue(value, row.unit, preference).value;
      const delta = checkinDelta(toDisplay(row.before), toDisplay(row.after));
      return delta ? { ...row, delta, displayUnit: convertMeasurementUnitValue(1, row.unit, preference).unit } : null;
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const thumbSize = 64;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
      <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
      <AuroraDetailHeader
        eyebrow="Fotos de progreso"
        title="Antes y después"
        subtitle={days !== null && days > 0 ? `${days} días entre las dos fotos` : 'Elige dos check-ins para comparar'}
        tone="emerald"
        onBack={() => router.back()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {error ? (
          <>
            <AuroraCallout tone="rose" icon="alert-circle-outline" title="No se pudo cargar" text={error} />
            <AuroraButton label="Reintentar" icon="refresh" tone="emerald" variant="soft" onPress={() => void load()} />
          </>
        ) : checkins.length < 2 ? (
          <AuroraCallout
            tone="violet"
            icon="camera-outline"
            title="Necesitas dos check-ins"
            text="Cuando tengas tu segundo check-in de fotos, aquí verás el antes y después."
          />
        ) : (
          <>
            <View style={styles.controls}>
              <AuroraSegmented options={poseOptions} value={pose} onChange={setPose} accessibilityLabel="Pose" />
              <AuroraSegmented options={MODE_OPTIONS} value={mode} onChange={setMode} accessibilityLabel="Vista" />
            </View>

            {mode === 'slider' ? (
              <BeforeAfterSlider
                beforeUri={beforePhoto?.url ?? null}
                afterUri={afterPhoto?.url ?? null}
                width={photoWidth}
                height={photoHeight}
                beforeLabel={`Antes · ${formatShortDate(before?.completed_at)}`}
                afterLabel={`Ahora · ${formatShortDate(after?.completed_at)}`}
              />
            ) : (
              <View style={styles.sideBySide}>
                {[
                  { key: 'before', label: `Antes · ${formatShortDate(before?.completed_at)}`, uri: beforePhoto?.url },
                  { key: 'after', label: `Ahora · ${formatShortDate(after?.completed_at)}`, uri: afterPhoto?.url },
                ].map((item) => (
                  <View
                    key={item.key}
                    style={[
                      styles.sideItem,
                      { width: (photoWidth - 10) / 2, height: photoHeight * 0.75, backgroundColor: aurora.surface3 },
                    ]}
                  >
                    {item.uri ? <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
                    <View pointerEvents="none" style={[styles.photoLabel, styles.photoLabelLeft]}>
                      <Text style={[styles.photoLabelText, auroraFont('extrabold')]}>{item.label}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {deltas.length > 0 ? (
              <View style={styles.deltas}>
                {deltas.map((row) => (
                  <View key={row.key} style={[styles.delta, { backgroundColor: aurora.surface, borderColor: aurora.border }]}>
                    <Text style={[auroraType.label, { color: aurora.faint }]}>{row.label}</Text>
                    <Text
                      style={[
                        styles.deltaValue,
                        auroraFont('extrabold'),
                        { color: row.delta.value === 0 ? aurora.muted : aurora.text },
                      ]}
                    >
                      {row.delta.formatted}
                      <Text style={[styles.deltaUnit, auroraFont('bold'), { color: aurora.faint }]}> {row.displayUnit}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <AuroraSectionCard
              title="Tus check-ins"
              description={slot === 'before' ? 'Toca uno para usarlo como «antes».' : 'Toca uno para usarlo como «ahora».'}
              accessory={
                <AuroraSegmented
                  options={[
                    { key: 'before' as const, label: 'Antes' },
                    { key: 'after' as const, label: 'Ahora' },
                  ]}
                  value={slot}
                  onChange={setSlot}
                  accessibilityLabel="Qué foto cambiar"
                />
              }
            >
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                {checkins.map((checkin) => {
                  const thumb = getCheckinPhoto(checkin, pose) ?? checkin.photos[0]?.media ?? null;
                  const role = checkin.id === beforeId ? 'Antes' : checkin.id === afterId ? 'Ahora' : null;
                  return (
                    <Pressable
                      key={checkin.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: role !== null }}
                      accessibilityLabel={`Check-in del ${formatShortDate(checkin.completed_at)}${role ? `, ${role.toLowerCase()}` : ''}`}
                      onPress={() => selectCheckin(checkin)}
                      style={({ pressed }) => [styles.stripItem, pressed ? styles.pressed : null]}
                    >
                      <View
                        style={[
                          styles.stripThumb,
                          {
                            width: thumbSize,
                            height: thumbSize * 1.3,
                            borderColor: role ? emerald.tone : aurora.border,
                            borderWidth: role ? 2 : 1,
                            backgroundColor: aurora.surface3,
                          },
                        ]}
                      >
                        {thumb?.thumbnail_url || thumb?.url ? (
                          <Image source={{ uri: (thumb.thumbnail_url ?? thumb.url) as string }} style={StyleSheet.absoluteFill} />
                        ) : null}
                        {role ? (
                          <View style={[styles.stripRole, { backgroundColor: emerald.tone }]}>
                            <Text style={[styles.stripRoleText, auroraFont('extrabold'), { color: aurora.onTone }]}>{role}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.stripDate, auroraFont('bold'), { color: aurora.muted }]}>
                        {formatShortDate(checkin.completed_at)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </AuroraSectionCard>
          </>
        )}
      </ScrollView>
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
  controls: {
    gap: 10,
  },
  slider: {
    alignSelf: 'center',
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0b1424',
  },
  sliderImage: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  beforeClip: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
  divider: {
    position: 'absolute',
    top: 0,
    width: 2,
    backgroundColor: '#ffffff',
  },
  handle: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.35)',
  },
  photoLabel: {
    position: 'absolute',
    top: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(5, 11, 22, 0.6)',
  },
  photoLabelLeft: {
    left: 10,
  },
  photoLabelRight: {
    right: 10,
  },
  photoLabelText: {
    fontSize: 11.5,
    color: '#ffffff',
  },
  sideBySide: {
    flexDirection: 'row',
    gap: 10,
    alignSelf: 'center',
  },
  sideItem: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  deltas: {
    flexDirection: 'row',
    gap: 10,
  },
  delta: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  deltaValue: {
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  deltaUnit: {
    fontSize: 13,
  },
  strip: {
    gap: 10,
    paddingTop: 12,
    paddingRight: 4,
  },
  stripItem: {
    alignItems: 'center',
    gap: 6,
  },
  stripThumb: {
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  stripRole: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  stripRoleText: {
    fontSize: 10,
  },
  stripDate: {
    fontSize: 11.5,
  },
  pressed: {
    opacity: 0.8,
  },
});
