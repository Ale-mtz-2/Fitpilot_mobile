import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuroraButton, AuroraCard, IconBadge } from '../aurora';
import { auroraFont, useAurora } from '../../theme/aurora';
import { useProgressMediaUploadStore } from '../../store/progressMediaUploadStore';
import { jobProgress, type UploadJob } from '../../utils/progressMediaQueue';

type UploadQueueCardProps = {
  /** Only this kind of upload: check-ins in Medidas, technique videos in Entreno. */
  type?: UploadJob['payload']['type'];
};

/** Pending check-ins and videos on this phone: progress, and retry or discard when stuck. */
export const UploadQueueCard = ({ type }: UploadQueueCardProps) => {
  const aurora = useAurora();
  const allJobs = useProgressMediaUploadStore((state) => state.jobs);
  const fileProgress = useProgressMediaUploadStore((state) => state.fileProgress);
  const retry = useProgressMediaUploadStore((state) => state.retry);
  const discard = useProgressMediaUploadStore((state) => state.discard);
  const jobs = type ? allJobs.filter((job) => job.payload.type === type) : allJobs;

  if (jobs.length === 0) {
    return null;
  }

  return (
    <AuroraCard elevated radius={24} padding={16} style={styles.card}>
      <Text style={[styles.title, auroraFont('extrabold'), { color: aurora.text }]}>
        {jobs.length === 1 ? 'Enviando 1 elemento' : `Enviando ${jobs.length} elementos`}
      </Text>
      {jobs.map((job) => {
        const failed = job.status === 'failed';
        const waiting = job.status === 'pending' && job.nextAttemptAt !== null;
        const progress = jobProgress(job, fileProgress[job.id] ?? 0);
        const tone = failed ? 'rose' : 'violet';
        return (
          <View key={job.id} style={styles.row}>
            <IconBadge
              icon={job.payload.type === 'checkin' ? 'images-outline' : 'videocam-outline'}
              tone={tone}
              size={38}
            />
            <View style={styles.copy}>
              <Text numberOfLines={1} style={[styles.label, auroraFont('bold'), { color: aurora.text }]}>
                {job.label}
              </Text>
              <Text numberOfLines={2} style={[styles.status, auroraFont('medium'), { color: aurora.muted }]}>
                {failed
                  ? job.error ?? 'No se pudo enviar.'
                  : waiting
                    ? 'Sin conexión estable. Lo reintentamos solo.'
                    : `Subiendo… ${Math.round(progress * 100)}%`}
              </Text>
              {!failed ? (
                <View style={[styles.track, { backgroundColor: aurora.surface3 }]}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${Math.round(progress * 100)}%`, backgroundColor: aurora.tones.violet.tone },
                    ]}
                  />
                </View>
              ) : (
                <View style={styles.actions}>
                  <AuroraButton
                    label="Reintentar"
                    icon="refresh"
                    tone="violet"
                    variant="soft"
                    height={36}
                    onPress={() => void retry(job.id)}
                  />
                  <AuroraButton
                    label="Descartar"
                    tone="rose"
                    variant="ghost"
                    height={36}
                    onPress={() => void discard(job.id)}
                  />
                </View>
              )}
            </View>
          </View>
        );
      })}
    </AuroraCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 12,
  },
  title: {
    fontSize: 15,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  label: {
    fontSize: 14,
  },
  status: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 4,
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
});
