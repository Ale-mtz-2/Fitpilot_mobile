import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AuroraButton, AuroraCard, AuroraChip, IconBadge } from '../aurora';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';
import {
  getMyCheckinSchedule,
  listMyPhotoCheckins,
  listMyTechniqueSubmissions,
} from '../../services/progressMedia';
import { useProgressMediaUploadStore } from '../../store/progressMediaUploadStore';
import type {
  CheckinSchedule,
  PhotoCheckin,
  PhotoPose,
  TechniqueSubmission,
} from '../../types/progressMedia';
import {
  POSE_LABELS,
  POSE_ORDER,
  SUBMISSION_STATUS_META,
  checkinDelta,
  daysUntil,
  describeDue,
  formatShortDate,
  getCheckinPhoto,
} from '../../utils/progressMedia';
import { PoseSilhouette } from './PoseSilhouette';
import { ProgressMediaConsentSheet } from './ProgressMediaConsentSheet';
import { UploadQueueCard } from './UploadQueueCard';
import { useProgressMediaConsent } from './useProgressMediaConsent';

type PendingAction = 'checkin' | 'video' | null;

const describeFrequency = (schedule: CheckinSchedule | null) => {
  if (!schedule) {
    return 'Frente, lado y espalda';
  }
  const every =
    schedule.frequency_days % 7 === 0
      ? schedule.frequency_days === 7
        ? 'Cada semana'
        : `Cada ${schedule.frequency_days / 7} semanas`
      : `Cada ${schedule.frequency_days} días`;
  const poses = schedule.poses.map((pose) => POSE_LABELS[pose].toLowerCase()).join(', ');
  return `${every} · ${poses}`;
};

/** "Fotos" section of the Medidas tab: photo check-in, before/after and technique videos. */
export const ProgressMediaPanel = () => {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  const { accepted, accept } = useProgressMediaConsent();
  const completedVersion = useProgressMediaUploadStore((state) => state.completedVersion);
  const [schedule, setSchedule] = useState<CheckinSchedule | null>(null);
  const [checkins, setCheckins] = useState<PhotoCheckin[]>([]);
  const [videos, setVideos] = useState<TechniqueSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [nextSchedule, checkinPage, videoPage] = await Promise.all([
        getMyCheckinSchedule(),
        listMyPhotoCheckins(1, 20),
        listMyTechniqueSubmissions({ limit: 10 }),
      ]);
      setSchedule(nextSchedule);
      setCheckins(checkinPage.items);
      setVideos(videoPage.items);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No pudimos cargar tus fotos y videos.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    if (completedVersion > 0) {
      void load();
    }
  }, [completedVersion, load]);

  const openAction = (action: Exclude<PendingAction, null>) => {
    if (accepted) {
      router.push(action === 'checkin' ? '/progress/checkin' : '/progress/technique/new');
      return;
    }
    setPendingAction(action);
  };

  const latest = checkins[0] ?? null;
  const first = checkins.length > 1 ? checkins[checkins.length - 1] : null;
  const dueDays = schedule ? daysUntil(schedule.next_due_on) : null;
  const weightDelta = first && latest ? checkinDelta(first.weight_kg, latest.weight_kg) : null;
  const poses: PhotoPose[] = schedule?.poses.length ? schedule.poses : POSE_ORDER;

  return (
    <View style={styles.stack}>
      {error ? (
        <AuroraCard elevated radius={24} padding={16} style={styles.errorCard}>
          <Text style={[auroraType.body, { color: aurora.text }]}>{error}</Text>
          <AuroraButton label="Reintentar" icon="refresh" tone="violet" variant="soft" height={40} onPress={() => void load()} />
        </AuroraCard>
      ) : null}

      <UploadQueueCard />

      {/* Check-in de fotos */}
      <AuroraCard elevated radius={26} padding={18} style={styles.card}>
        <View style={styles.cardHead}>
          <IconBadge icon="camera-outline" tone="violet" size={42} />
          <View style={styles.cardCopy}>
            <Text style={[auroraType.label, { color: violet.ink }]}>Check-in de fotos</Text>
            <Text style={[auroraType.title, { color: aurora.text }]}>
              {latest ? `Último: ${formatShortDate(latest.completed_at)}` : 'Tu primer check-in'}
            </Text>
            <Text style={[styles.meta, auroraFont('medium'), { color: aurora.muted }]}>
              {describeFrequency(schedule)}
            </Text>
          </View>
          {schedule && schedule.is_active ? (
            <AuroraChip
              label={describeDue(schedule.next_due_on)}
              tone={dueDays !== null && dueDays <= 0 ? 'amber' : 'violet'}
              icon="time-outline"
            />
          ) : null}
        </View>

        <View style={styles.poseRow}>
          {poses.map((pose) => {
            const media = getCheckinPhoto(latest, pose);
            const uri = media?.thumbnail_url ?? media?.url ?? null;
            return (
              <Pressable
                key={pose}
                accessibilityRole={latest ? 'button' : undefined}
                accessibilityLabel={latest ? `Ver foto de ${POSE_LABELS[pose].toLowerCase()}` : undefined}
                disabled={!latest}
                onPress={() => latest && router.push(`/progress/checkins/${latest.id}`)}
                style={[styles.poseSlot, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}
              >
                {uri ? (
                  <Image source={{ uri }} style={styles.poseImage} resizeMode="cover" />
                ) : (
                  <PoseSilhouette pose={pose} width={44} height={88} color={violet.line} variant="fill" />
                )}
                <Text style={[styles.poseLabel, auroraFont('bold'), { color: uri ? '#ffffff' : aurora.muted }]}>
                  {POSE_LABELS[pose]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <AuroraButton
          label={latest ? 'Tomar fotos de hoy' : 'Tomar mis primeras fotos'}
          icon="camera"
          tone="violet"
          height={50}
          loading={isLoading && accepted === null}
          onPress={() => openAction('checkin')}
        />
      </AuroraCard>

      {/* Antes y después */}
      {first && latest ? (
        <AuroraCard elevated radius={26} padding={18} style={styles.card}>
          <View style={styles.cardHead}>
            <IconBadge icon="git-compare-outline" tone="emerald" size={42} />
            <View style={styles.cardCopy}>
              <Text style={[auroraType.label, { color: aurora.tones.emerald.ink }]}>Antes y después</Text>
              <Text style={[auroraType.title, { color: aurora.text }]}>
                {formatShortDate(first.completed_at)} → {formatShortDate(latest.completed_at)}
              </Text>
              <Text style={[styles.meta, auroraFont('medium'), { color: aurora.muted }]}>
                {checkins.length} check-ins
                {weightDelta ? ` · ${weightDelta.formatted} kg` : ''}
              </Text>
            </View>
          </View>
          <View style={styles.compareRow}>
            {[first, latest].map((checkin, index) => {
              const media = getCheckinPhoto(checkin, 'front') ?? checkin.photos[0]?.media ?? null;
              const uri = media?.thumbnail_url ?? media?.url ?? null;
              return (
                <View key={checkin.id} style={[styles.compareSlot, { backgroundColor: aurora.surface2 }]}>
                  {uri ? <Image source={{ uri }} style={styles.poseImage} resizeMode="cover" /> : null}
                  <Text style={[styles.poseLabel, auroraFont('bold'), { color: '#ffffff' }]}>
                    {index === 0 ? 'Antes' : 'Ahora'}
                  </Text>
                </View>
              );
            })}
          </View>
          <AuroraButton
            label="Comparar"
            icon="swap-horizontal"
            tone="emerald"
            variant="soft"
            height={46}
            onPress={() => router.push('/progress/compare')}
          />
        </AuroraCard>
      ) : null}

      {/* Videos de técnica */}
      <AuroraCard elevated radius={26} padding={18} style={styles.card}>
        <View style={styles.cardHead}>
          <IconBadge icon="videocam-outline" tone="blue" size={42} />
          <View style={styles.cardCopy}>
            <Text style={[auroraType.label, { color: aurora.tones.blue.ink }]}>Videos de técnica</Text>
            <Text style={[auroraType.title, { color: aurora.text }]}>Revisión de tu entrenador</Text>
            <Text style={[styles.meta, auroraFont('medium'), { color: aurora.muted }]}>
              Hasta 60 s por video. También puedes grabar desde la serie en tu entreno.
            </Text>
          </View>
        </View>

        {videos.length === 0 && !isLoading ? (
          <Text style={[styles.empty, auroraFont('medium'), { color: aurora.faint }]}>
            Todavía no has enviado videos.
          </Text>
        ) : null}

        {videos.map((video) => {
          const meta = SUBMISSION_STATUS_META[video.status];
          const snapshot = video.set_snapshot;
          const setLine = snapshot
            ? [
                snapshot.set_number ? `Serie ${snapshot.set_number}` : null,
                snapshot.weight_kg !== undefined && snapshot.reps !== undefined
                  ? `${snapshot.weight_kg} kg × ${snapshot.reps}`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : '';
          return (
            <Pressable
              key={video.id}
              accessibilityRole="button"
              accessibilityLabel={`${video.exercise_name}, ${meta.label}`}
              onPress={() => router.push(`/progress/technique/${video.id}`)}
              style={({ pressed }) => [styles.videoRow, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.videoThumb, { backgroundColor: aurora.surface3 }]}>
                {video.video.thumbnail_url ? (
                  <Image source={{ uri: video.video.thumbnail_url }} style={styles.poseImage} resizeMode="cover" />
                ) : (
                  <Ionicons name="play" size={18} color={aurora.muted} />
                )}
              </View>
              <View style={styles.cardCopy}>
                <Text numberOfLines={1} style={[styles.videoTitle, auroraFont('bold'), { color: aurora.text }]}>
                  {video.exercise_name}
                </Text>
                <Text numberOfLines={1} style={[styles.meta, auroraFont('medium'), { color: aurora.muted }]}>
                  {[formatShortDate(video.created_at), setLine].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <AuroraChip label={meta.label} tone={meta.tone} />
            </Pressable>
          );
        })}

        <AuroraButton
          label="Enviar video"
          icon="videocam"
          tone="blue"
          variant="soft"
          height={46}
          onPress={() => openAction('video')}
        />
      </AuroraCard>

      <ProgressMediaConsentSheet
        visible={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onAccept={() => {
          const action = pendingAction;
          setPendingAction(null);
          void accept().then(() => {
            if (action) {
              router.push(action === 'checkin' ? '/progress/checkin' : '/progress/technique/new');
            }
          });
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  card: {
    gap: 14,
  },
  errorCard: {
    gap: 10,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  cardCopy: {
    flex: 1,
    gap: 2,
  },
  meta: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  poseRow: {
    flexDirection: 'row',
    gap: 8,
  },
  poseSlot: {
    flex: 1,
    aspectRatio: 3 / 4,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  poseImage: {
    ...StyleSheet.absoluteFillObject,
  },
  poseLabel: {
    position: 'absolute',
    left: 8,
    bottom: 6,
    fontSize: 11,
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowRadius: 4,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 8,
  },
  compareSlot: {
    flex: 1,
    aspectRatio: 3 / 4,
    borderRadius: 16,
    overflow: 'hidden',
  },
  empty: {
    fontSize: 13,
  },
  videoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  videoThumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoTitle: {
    fontSize: 14.5,
  },
});
