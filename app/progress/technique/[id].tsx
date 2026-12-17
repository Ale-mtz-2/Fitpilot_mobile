import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCallout,
  AuroraChip,
  AuroraDetailHeader,
  AuroraIconButton,
  AuroraSectionCard,
} from '../../../src/components/aurora';
import { LoadingSpinner } from '../../../src/components/common';
import { DrawingOverlay } from '../../../src/components/progress-media/DrawingOverlay';
import { CommentComposer, ReviewCommentList } from '../../../src/components/progress-media/ReviewComments';
import { VideoTimeline } from '../../../src/components/progress-media/VideoTimeline';
import { usePlayerClock } from '../../../src/components/progress-media/usePlayerClock';
import {
  commentTechniqueSubmission,
  deleteReviewComment,
  deleteTechniqueSubmission,
  getTechniqueSubmission,
} from '../../../src/services/progressMedia';
import { useAuthStore } from '../../../src/store/authStore';
import { useMeasurementPreferenceStore } from '../../../src/store/measurementPreferenceStore';
import { toast } from '../../../src/store/toastStore';
import { auroraFont, useAurora } from '../../../src/theme/aurora';
import type { ApiError } from '../../../src/types';
import type { ReviewComment, TechniqueSubmissionDetail } from '../../../src/types/progressMedia';
import { hapticError, hapticImpactLight } from '../../../src/utils/haptics';
import { convertMeasurementUnitValue } from '../../../src/utils/measurementUnits';
import {
  REVIEW_TAG_META,
  SUBMISSION_STATUS_META,
  activeDrawingComments,
  formatShortDate,
  formatVideoTimestamp,
  sortReviewComments,
} from '../../../src/utils/progressMedia';

/** The comment whose second is the latest one already played (within 3 s). */
const findActiveComment = (comments: ReviewComment[], currentMs: number) => {
  let active: ReviewComment | null = null;
  for (const comment of comments) {
    if (comment.timestamp_ms !== null && comment.timestamp_ms <= currentMs && currentMs - comment.timestamp_ms <= 3_000) {
      active = comment;
    }
  }
  return active;
};

export default function TechniqueReviewScreen() {
  const aurora = useAurora();
  const blue = aurora.tones.blue;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string }>();
  const submissionId = Number(params.id);
  const viewerIdRaw = useAuthStore((state) => state.user?.id ?? null);
  const viewerId = viewerIdRaw !== null && Number.isFinite(Number(viewerIdRaw)) ? Number(viewerIdRaw) : null;
  const preference = useMeasurementPreferenceStore((state) => state.preference);

  const [detail, setDetail] = useState<TechniqueSubmissionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const hasSeekedToTrim = useRef(false);
  const refreshedForError = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (!Number.isInteger(submissionId) || submissionId <= 0) {
        setError('No encontramos este video.');
        setIsLoading(false);
        return;
      }
      if (mode === 'refresh') {
        setIsRefreshing(true);
      }
      try {
        const data = await getTechniqueSubmission(submissionId);
        setDetail(data);
        setError(null);
      } catch (loadError) {
        const apiError = loadError as ApiError;
        if (mode !== 'silent') {
          setError(apiError?.status === 404 ? 'Este video ya no existe.' : apiError?.message || 'No pudimos cargar el video.');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [submissionId],
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  const videoUrl = detail?.video.url ?? null;
  const player = useVideoPlayer(videoUrl, (instance) => {
    instance.loop = true;
  });
  const clock = usePlayerClock(player);
  const durationMs = clock.durationMs || detail?.video.duration_ms || 0;
  const videoAspect =
    clock.aspect ?? (detail?.video.width && detail.video.height ? detail.video.width / detail.video.height : null);

  // Signed URLs last 15 minutes: if playback fails, fetch a fresh one once.
  useEffect(() => {
    if (clock.hasError && !refreshedForError.current) {
      refreshedForError.current = true;
      void load('silent');
    }
  }, [clock.hasError, load]);

  useEffect(() => {
    if (!detail || hasSeekedToTrim.current || clock.durationMs <= 0) {
      return;
    }
    hasSeekedToTrim.current = true;
    if (detail.trim_start_ms) {
      clock.seekTo(detail.trim_start_ms);
    }
  }, [clock, detail]);

  const comments = useMemo(() => sortReviewComments(detail?.comments ?? []), [detail?.comments]);
  const drawings = useMemo(() => activeDrawingComments(comments, clock.currentMs), [clock.currentMs, comments]);
  const activeComment = useMemo(() => findActiveComment(comments, clock.currentMs), [clock.currentMs, comments]);
  const markers = useMemo(
    () =>
      comments
        .filter((comment) => comment.timestamp_ms !== null)
        .map((comment) => ({
          id: comment.id,
          ms: comment.timestamp_ms as number,
          color: comment.tag ? aurora.tones[REVIEW_TAG_META[comment.tag].tone].tone : aurora.tones.slate.tone,
        })),
    [aurora.tones, comments],
  );

  const colorForComment = useCallback(
    (comment: ReviewComment) => (comment.tag ? aurora.tones[REVIEW_TAG_META[comment.tag].tone].tone : '#fbbf24'),
    [aurora.tones],
  );

  const seekToComment = useCallback(
    (ms: number) => {
      player.pause();
      clock.seekTo(ms);
      hapticImpactLight();
    },
    [clock, player],
  );

  const sendComment = useCallback(
    async (body: string, timestampMs: number | null) => {
      try {
        const created = await commentTechniqueSubmission(submissionId, {
          body,
          ...(timestampMs !== null ? { timestamp_ms: timestampMs } : {}),
        });
        setDetail((current) =>
          current
            ? { ...current, comments: [...current.comments, created], comment_count: current.comment_count + 1 }
            : current,
        );
      } catch (sendError) {
        hapticError();
        toast.error('No se envió tu comentario', (sendError as ApiError)?.message || undefined);
        throw sendError;
      }
    },
    [submissionId],
  );

  const removeComment = useCallback(async (comment: ReviewComment) => {
    try {
      await deleteReviewComment(comment.id);
      setDetail((current) =>
        current
          ? {
              ...current,
              comments: current.comments.filter((item) => item.id !== comment.id),
              comment_count: Math.max(0, current.comment_count - 1),
            }
          : current,
      );
    } catch (deleteError) {
      toast.error('No pudimos borrar el comentario', (deleteError as ApiError)?.message || undefined);
    }
  }, []);

  const confirmDelete = () => {
    Alert.alert('¿Borrar este video?', 'Se borra también para tu entrenador, con sus comentarios.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            player.pause();
            await deleteTechniqueSubmission(submissionId);
            toast.success('Video borrado');
            router.back();
          } catch (deleteError) {
            toast.error('No pudimos borrar el video', (deleteError as ApiError)?.message || undefined);
          }
        },
      },
    ]);
  };

  const recordAgain = () => {
    if (!detail) {
      return;
    }
    player.pause();
    router.push({
      pathname: '/progress/technique/new',
      params: {
        exercise_name: detail.exercise_name,
        ...(detail.exercise_id ? { exercise_id: String(detail.exercise_id) } : {}),
      },
    });
  };

  if (isLoading) {
    return <LoadingSpinner fullScreen text="Cargando video..." />;
  }

  const backdropHeight = Math.max(560, height * 0.7) + insets.top;

  if (!detail) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
        <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
        <AuroraDetailHeader eyebrow="Video de técnica" title="Revisión" tone="blue" onBack={() => router.back()} />
        <View style={styles.content}>
          <AuroraCallout tone="rose" icon="alert-circle-outline" title="No se pudo abrir" text={error ?? 'Intenta de nuevo.'} />
          <AuroraButton label="Reintentar" icon="refresh" tone="blue" variant="soft" onPress={() => void load('initial')} />
        </View>
      </SafeAreaView>
    );
  }

  const status = SUBMISSION_STATUS_META[detail.status];
  const isOwner = viewerId !== null && detail.client_id === viewerId;
  const snapshot = detail.set_snapshot;
  const snapshotParts: string[] = [];
  if (snapshot?.set_number) {
    snapshotParts.push(`Serie ${snapshot.set_number}`);
  }
  if (snapshot?.reps !== undefined) {
    snapshotParts.push(`${snapshot.reps} reps`);
  }
  if (snapshot?.weight_kg) {
    const weight = convertMeasurementUnitValue(snapshot.weight_kg, 'kg', preference);
    snapshotParts.push(`${Math.round(weight.value * 10) / 10} ${weight.unit ?? 'kg'}`);
  }
  if (snapshot?.rir !== undefined) {
    snapshotParts.push(`RIR ${snapshot.rir}`);
  } else if (snapshot?.rpe !== undefined) {
    snapshotParts.push(`RPE ${snapshot.rpe}`);
  }

  const videoBoxWidth = Math.min(width, 560) - 36;
  const videoBoxHeight = Math.min(videoBoxWidth * 1.25, height * 0.52);
  const hasTrim = detail.trim_start_ms !== null || detail.trim_end_ms !== null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
      <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
      <AuroraDetailHeader
        eyebrow={`Video de técnica · ${formatShortDate(detail.created_at)}`}
        title={detail.exercise_name}
        subtitle={snapshotParts.length > 0 ? snapshotParts.join(' · ') : null}
        tone="blue"
        titleSize={23}
        onBack={() => {
          player.pause();
          router.back();
        }}
        accessory={
          isOwner ? (
            <AuroraIconButton variant="glass" icon="trash-outline" accessibilityLabel="Borrar video" onPress={confirmDelete} />
          ) : null
        }
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => void load('refresh')} tintColor={blue.tone} />
          }
        >
          <View style={styles.statusRow}>
            <AuroraChip label={status.label} tone={status.tone} />
            {detail.comment_count > 0 ? (
              <AuroraChip
                label={`${detail.comment_count} ${detail.comment_count === 1 ? 'comentario' : 'comentarios'}`}
                tone="slate"
                icon="chatbubble-ellipses-outline"
              />
            ) : null}
          </View>

          {detail.status !== 'pending' && detail.review_summary ? (
            <AuroraCallout
              tone={detail.status === 'reviewed' ? 'emerald' : 'rose'}
              icon={detail.status === 'reviewed' ? 'checkmark-circle-outline' : 'refresh-circle-outline'}
              title={detail.status === 'reviewed' ? 'Resumen de tu entrenador' : 'Tu entrenador pide repetirlo'}
              text={detail.review_summary}
            />
          ) : null}
          {detail.status === 'pending' ? (
            <AuroraCallout
              tone="amber"
              icon="hourglass-outline"
              text="Tu entrenador aún no lo revisa. Te avisamos cuando deje sus comentarios."
            />
          ) : null}
          {detail.status === 'redo_requested' && isOwner ? (
            <AuroraButton label="Grabar de nuevo" icon="videocam" tone="rose" onPress={recordAgain} />
          ) : null}

          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={clock.isPlaying ? 'Pausar' : 'Reproducir'}
              onPress={() => (clock.isPlaying ? player.pause() : player.play())}
              onLayout={(event) =>
                setBox({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })
              }
              style={[styles.videoBox, { width: videoBoxWidth, height: videoBoxHeight }]}
            >
              {detail.video.thumbnail_url && clock.durationMs <= 0 ? (
                <Image source={{ uri: detail.video.thumbnail_url }} style={StyleSheet.absoluteFill} resizeMode="contain" />
              ) : null}
              {videoUrl ? (
                <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
              ) : null}
              <DrawingOverlay comments={drawings} box={box} videoAspect={videoAspect} colorForComment={colorForComment} />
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
              range={
                hasTrim
                  ? { startMs: detail.trim_start_ms ?? 0, endMs: detail.trim_end_ms ?? durationMs }
                  : null
              }
              markers={markers}
              trackColor={aurora.surface3}
              fillColor={blue.tone}
              rangeColor={aurora.tones.amber.tone}
              thumbColor={blue.tone}
            />
            {activeComment ? (
              <View style={[styles.liveComment, { backgroundColor: aurora.surface, borderColor: aurora.border }]}>
                <Text style={[styles.liveCommentText, auroraFont('semibold'), { color: aurora.text }]} numberOfLines={3}>
                  {activeComment.body}
                </Text>
              </View>
            ) : null}
          </View>

          <AuroraSectionCard
            title="Comentarios"
            description={comments.some((comment) => comment.timestamp_ms !== null) ? 'Toca uno para ir a ese segundo.' : null}
          >
            <ReviewCommentList
              comments={comments}
              viewerId={viewerId}
              activeCommentId={activeComment?.id ?? null}
              onSeek={seekToComment}
              onDelete={(comment) => void removeComment(comment)}
              emptyText="Aún no hay comentarios. Puedes dejarle una pregunta a tu entrenador."
            />
          </AuroraSectionCard>

          {detail.focus_areas.length > 0 || detail.client_note ? (
            <AuroraSectionCard title="Lo que enviaste">
              {detail.focus_areas.length > 0 ? (
                <View style={styles.chips}>
                  {detail.focus_areas.map((area) => (
                    <AuroraChip key={area} label={area} tone="blue" />
                  ))}
                </View>
              ) : null}
              {detail.client_note ? (
                <Text style={[styles.note, auroraFont('medium'), { color: aurora.muted }]}>“{detail.client_note}”</Text>
              ) : null}
            </AuroraSectionCard>
          ) : null}

          {detail.previous.length > 0 ? (
            <AuroraSectionCard title="Intentos anteriores">
              <View style={styles.previous}>
                {detail.previous.map((item) => {
                  const meta = SUBMISSION_STATUS_META[item.status];
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => {
                        player.pause();
                        router.push(`/progress/technique/${item.id}`);
                      }}
                      style={({ pressed }) => [
                        styles.previousRow,
                        { backgroundColor: aurora.surface2, borderColor: aurora.border },
                        pressed ? styles.pressed : null,
                      ]}
                    >
                      {item.video.thumbnail_url ? (
                        <Image source={{ uri: item.video.thumbnail_url }} style={styles.previousThumb} />
                      ) : (
                        <View style={[styles.previousThumb, { backgroundColor: aurora.surface3 }]} />
                      )}
                      <Text style={[styles.previousDate, auroraFont('bold'), { color: aurora.text }]}>
                        {formatShortDate(item.created_at)}
                      </Text>
                      <AuroraChip label={meta.label} tone={meta.tone} />
                      <Ionicons name="chevron-forward" size={16} color={aurora.faint} />
                    </Pressable>
                  );
                })}
              </View>
            </AuroraSectionCard>
          ) : null}
        </ScrollView>
        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <CommentComposer
            placeholder="Escribe a tu entrenador…"
            currentMs={durationMs > 0 ? clock.currentMs : null}
            tone={blue.tone}
            onSend={sendComment}
          />
        </View>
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
  content: {
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 14,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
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
  liveComment: {
    marginTop: 4,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  liveCommentText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  note: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  previous: {
    gap: 8,
    marginTop: 12,
  },
  previousRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  previousThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  previousDate: {
    flex: 1,
    fontSize: 14,
  },
  pressed: {
    opacity: 0.8,
  },
  composerWrap: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
});
