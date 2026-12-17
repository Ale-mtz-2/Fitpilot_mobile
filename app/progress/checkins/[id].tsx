import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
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
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCallout,
  AuroraDetailHeader,
  AuroraIconButton,
  AuroraSectionCard,
  AuroraSegmented,
} from '../../../src/components/aurora';
import { LoadingSpinner } from '../../../src/components/common';
import { CommentComposer, ReviewCommentList } from '../../../src/components/progress-media/ReviewComments';
import {
  commentPhotoCheckin,
  deletePhotoCheckin,
  deleteReviewComment,
  getPhotoCheckin,
} from '../../../src/services/progressMedia';
import { useAuthStore } from '../../../src/store/authStore';
import { useMeasurementPreferenceStore } from '../../../src/store/measurementPreferenceStore';
import { toast } from '../../../src/store/toastStore';
import { auroraFont, auroraType, useAurora } from '../../../src/theme/aurora';
import type { ApiError } from '../../../src/types';
import type { PhotoCheckinDetail, PhotoPose, ReviewComment } from '../../../src/types/progressMedia';
import { hapticError } from '../../../src/utils/haptics';
import { convertMeasurementUnitValue } from '../../../src/utils/measurementUnits';
import { POSE_LABELS, POSE_ORDER, formatShortDate, getCheckinPhoto, sortReviewComments } from '../../../src/utils/progressMedia';

export default function PhotoCheckinDetailScreen() {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string }>();
  const checkinId = Number(params.id);
  const viewerIdRaw = useAuthStore((state) => state.user?.id ?? null);
  const viewerId = viewerIdRaw !== null && Number.isFinite(Number(viewerIdRaw)) ? Number(viewerIdRaw) : null;
  const preference = useMeasurementPreferenceStore((state) => state.preference);

  const [detail, setDetail] = useState<PhotoCheckinDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pose, setPose] = useState<PhotoPose>('front');
  const [isZoomed, setIsZoomed] = useState(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (!Number.isInteger(checkinId) || checkinId <= 0) {
        setError('No encontramos este check-in.');
        setIsLoading(false);
        return;
      }
      if (mode === 'refresh') {
        setIsRefreshing(true);
      }
      try {
        const data = await getPhotoCheckin(checkinId);
        setDetail(data);
        setError(null);
        setPose((current) =>
          data.photos.some((photo) => photo.pose === current) ? current : (data.photos[0]?.pose ?? 'front'),
        );
      } catch (loadError) {
        const apiError = loadError as ApiError;
        setError(apiError?.status === 404 ? 'Este check-in ya no existe.' : apiError?.message || 'No pudimos cargarlo.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [checkinId],
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  const comments = useMemo(() => sortReviewComments(detail?.comments ?? []), [detail?.comments]);
  const poseOptions = useMemo(
    () =>
      POSE_ORDER.filter((item) => detail?.photos.some((photo) => photo.pose === item)).map((item) => ({
        key: item,
        label: POSE_LABELS[item],
      })),
    [detail?.photos],
  );

  const sendComment = useCallback(
    async (body: string) => {
      try {
        const created = await commentPhotoCheckin(checkinId, { body });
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
    [checkinId],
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
    Alert.alert('¿Borrar este check-in?', 'Se borran las fotos para ti y para tu entrenador.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePhotoCheckin(checkinId);
            toast.success('Check-in borrado');
            router.back();
          } catch (deleteError) {
            toast.error('No pudimos borrarlo', (deleteError as ApiError)?.message || undefined);
          }
        },
      },
    ]);
  };

  if (isLoading) {
    return <LoadingSpinner fullScreen text="Cargando fotos..." />;
  }

  const backdropHeight = Math.max(560, height * 0.7) + insets.top;

  if (!detail) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
        <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
        <AuroraDetailHeader eyebrow="Check-in de fotos" title="Check-in" tone="violet" onBack={() => router.back()} />
        <View style={styles.content}>
          <AuroraCallout tone="rose" icon="alert-circle-outline" title="No se pudo abrir" text={error ?? 'Intenta de nuevo.'} />
          <AuroraButton label="Reintentar" icon="refresh" tone="violet" variant="soft" onPress={() => void load('initial')} />
        </View>
      </SafeAreaView>
    );
  }

  const photo = getCheckinPhoto(detail, pose);
  const photoWidth = Math.min(width, 560) - 36;
  const photoHeight = Math.min(photoWidth * 1.33, height * 0.56);
  const weight =
    detail.weight_kg !== null ? convertMeasurementUnitValue(detail.weight_kg, 'kg', preference) : null;
  const waist = detail.waist_cm !== null ? convertMeasurementUnitValue(detail.waist_cm, 'cm', preference) : null;
  const isOwner = viewerId !== null && detail.client_id === viewerId;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: aurora.ground }]} edges={['top']}>
      <AuroraBackdrop width={width} height={backdropHeight} palette="body" />
      <AuroraDetailHeader
        eyebrow="Check-in de fotos"
        title={formatShortDate(detail.completed_at) || 'Check-in'}
        subtitle={`${detail.photos.length} ${detail.photos.length === 1 ? 'foto' : 'fotos'} · Solo tú y tu entrenador`}
        tone="violet"
        onBack={() => router.back()}
        accessory={
          isOwner ? (
            <AuroraIconButton variant="glass" icon="trash-outline" accessibilityLabel="Borrar check-in" onPress={confirmDelete} />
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
            <RefreshControl refreshing={isRefreshing} onRefresh={() => void load('refresh')} tintColor={violet.tone} />
          }
        >
          {poseOptions.length > 1 ? (
            <AuroraSegmented options={poseOptions} value={pose} onChange={setPose} accessibilityLabel="Pose" />
          ) : null}

          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={`Foto de ${POSE_LABELS[pose].toLowerCase()}, toca para ampliar`}
            onPress={() => setIsZoomed(true)}
            disabled={!photo?.url}
            style={[styles.photo, { width: photoWidth, height: photoHeight, backgroundColor: aurora.surface3 }]}
          >
            {photo?.url ? (
              <Image source={{ uri: photo.url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <Ionicons name="image-outline" size={36} color={aurora.faint} />
            )}
            <View style={styles.zoomBadge} pointerEvents="none">
              <Ionicons name="expand-outline" size={15} color="#fff" />
            </View>
          </Pressable>

          {weight || waist ? (
            <View style={styles.metrics}>
              {weight ? (
                <View style={[styles.metric, { backgroundColor: aurora.surface, borderColor: aurora.border }]}>
                  <Text style={[auroraType.label, { color: aurora.faint }]}>Peso</Text>
                  <Text style={[styles.metricValue, auroraFont('extrabold'), { color: aurora.text }]}>
                    {Math.round(weight.value * 10) / 10}
                    <Text style={[styles.metricUnit, auroraFont('bold'), { color: aurora.faint }]}> {weight.unit}</Text>
                  </Text>
                </View>
              ) : null}
              {waist ? (
                <View style={[styles.metric, { backgroundColor: aurora.surface, borderColor: aurora.border }]}>
                  <Text style={[auroraType.label, { color: aurora.faint }]}>Cintura</Text>
                  <Text style={[styles.metricValue, auroraFont('extrabold'), { color: aurora.text }]}>
                    {Math.round(waist.value * 10) / 10}
                    <Text style={[styles.metricUnit, auroraFont('bold'), { color: aurora.faint }]}> {waist.unit}</Text>
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {detail.client_note ? (
            <AuroraSectionCard title="Tu nota">
              <Text style={[styles.note, auroraFont('medium'), { color: aurora.muted }]}>“{detail.client_note}”</Text>
            </AuroraSectionCard>
          ) : null}

          <AuroraSectionCard title="Comentarios">
            <ReviewCommentList
              comments={comments}
              viewerId={viewerId}
              onDelete={(comment) => void removeComment(comment)}
              emptyText="Tu entrenador aún no comenta este check-in."
            />
          </AuroraSectionCard>

          <AuroraButton
            label="Comparar con otro check-in"
            icon="git-compare-outline"
            tone="emerald"
            variant="soft"
            onPress={() => router.push({ pathname: '/progress/compare', params: { after: String(detail.id) } })}
          />
        </ScrollView>
        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <CommentComposer placeholder="Escribe a tu entrenador…" tone={violet.tone} onSend={(body) => sendComment(body)} />
        </View>
      </KeyboardAvoidingView>

      <Modal visible={isZoomed && Boolean(photo?.url)} transparent animationType="fade" onRequestClose={() => setIsZoomed(false)}>
        <View style={styles.zoom}>
          {photo?.url ? <Image source={{ uri: photo.url }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            onPress={() => setIsZoomed(false)}
            style={[styles.zoomClose, { top: insets.top + 12 }]}
          >
            <Ionicons name="close" size={22} color="#fff" />
          </Pressable>
        </View>
      </Modal>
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
  photo: {
    alignSelf: 'center',
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5, 11, 22, 0.55)',
  },
  metrics: {
    flexDirection: 'row',
    gap: 10,
  },
  metric: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  metricValue: {
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  metricUnit: {
    fontSize: 13,
  },
  note: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  composerWrap: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  zoom: {
    flex: 1,
    backgroundColor: '#000',
  },
  zoomClose: {
    position: 'absolute',
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
});
