import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AuroraButton, AuroraCard, AuroraChip, IconBadge } from '../aurora';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';
import { listMyTechniqueSubmissions } from '../../services/progressMedia';
import { useProgressMediaUploadStore } from '../../store/progressMediaUploadStore';
import type { TechniqueSubmission } from '../../types/progressMedia';
import { SUBMISSION_STATUS_META, formatShortDate } from '../../utils/progressMedia';
import { ProgressMediaConsentSheet } from './ProgressMediaConsentSheet';
import { UploadQueueCard } from './UploadQueueCard';
import { useProgressMediaConsent } from './useProgressMediaConsent';

const NEW_VIDEO_ROUTE = '/progress/technique/new';
const LOAD_ERROR_MESSAGE = 'No pudimos cargar tus videos de técnica. Revisa tu conexión e inténtalo de nuevo.';

const describeSet = (video: TechniqueSubmission) => {
  const snapshot = video.set_snapshot;
  if (!snapshot) {
    return '';
  }
  return [
    snapshot.set_number ? `Serie ${snapshot.set_number}` : null,
    snapshot.weight_kg !== undefined && snapshot.reps !== undefined
      ? `${snapshot.weight_kg} kg × ${snapshot.reps}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
};

type TechniqueVideosPanelProps = {
  /** Bump it to reload the list, e.g. on pull to refresh. */
  reloadKey?: number;
};

/** "Técnica" section of the Entreno tab: the videos sent to the coach and how their review goes. */
export const TechniqueVideosPanel = ({ reloadKey = 0 }: TechniqueVideosPanelProps) => {
  const aurora = useAurora();
  const { accepted, accept } = useProgressMediaConsent();
  const completedVersion = useProgressMediaUploadStore((state) => state.completedVersion);
  const [videos, setVideos] = useState<TechniqueSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConsentVisible, setIsConsentVisible] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const page = await listMyTechniqueSubmissions({ limit: 20 });
      setVideos(page.items);
    } catch (loadError) {
      if (__DEV__) {
        console.warn('[progress-media] technique videos failed to load', loadError);
      }
      setError(LOAD_ERROR_MESSAGE);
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
    if (completedVersion > 0 || reloadKey > 0) {
      void load();
    }
  }, [completedVersion, reloadKey, load]);

  const openNewVideo = () => {
    if (accepted) {
      router.push(NEW_VIDEO_ROUTE);
      return;
    }
    setIsConsentVisible(true);
  };

  return (
    <View style={styles.stack}>
      {error ? (
        <AuroraCard elevated radius={24} padding={16} style={styles.errorCard}>
          <Text style={[auroraType.body, { color: aurora.text }]}>{error}</Text>
          <AuroraButton label="Reintentar" icon="refresh" tone="blue" variant="soft" height={40} onPress={() => void load()} />
        </AuroraCard>
      ) : null}

      <UploadQueueCard type="technique" />

      <AuroraCard elevated radius={26} padding={18} style={styles.card}>
        <View style={styles.cardHead}>
          <IconBadge icon="videocam-outline" tone="blue" size={42} />
          <View style={styles.cardCopy}>
            <Text style={[auroraType.label, { color: aurora.tones.blue.ink }]}>Videos de técnica</Text>
            <Text style={[auroraType.title, { color: aurora.text }]}>Revisión de tu entrenador</Text>
            <Text style={[styles.meta, auroraFont('medium'), { color: aurora.muted }]}>
              Hasta 60 s por video. También puedes enviarlo desde la serie, al registrar tu entreno.
            </Text>
          </View>
        </View>

        {videos.length === 0 && !isLoading && !error ? (
          <Text style={[styles.empty, auroraFont('medium'), { color: aurora.faint }]}>
            Todavía no has enviado videos.
          </Text>
        ) : null}

        {videos.map((video) => {
          const meta = SUBMISSION_STATUS_META[video.status];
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
                  <Image source={{ uri: video.video.thumbnail_url }} style={styles.thumbImage} resizeMode="cover" />
                ) : (
                  <Ionicons name="play" size={18} color={aurora.muted} />
                )}
              </View>
              <View style={styles.cardCopy}>
                <Text numberOfLines={1} style={[styles.videoTitle, auroraFont('bold'), { color: aurora.text }]}>
                  {video.exercise_name}
                </Text>
                <Text numberOfLines={1} style={[styles.meta, auroraFont('medium'), { color: aurora.muted }]}>
                  {[formatShortDate(video.created_at), describeSet(video)].filter(Boolean).join(' · ')}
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
          loading={isLoading && accepted === null}
          onPress={openNewVideo}
        />
      </AuroraCard>

      <ProgressMediaConsentSheet
        visible={isConsentVisible}
        onClose={() => setIsConsentVisible(false)}
        onAccept={() => {
          setIsConsentVisible(false);
          void accept().then(() => router.push(NEW_VIDEO_ROUTE));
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
  thumbImage: {
    ...StyleSheet.absoluteFillObject,
  },
  videoTitle: {
    fontSize: 14.5,
  },
});
