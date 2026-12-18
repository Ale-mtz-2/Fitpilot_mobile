import type {
  CreateCheckinPayload,
  CreateTechniqueSubmissionPayload,
  PhotoPose,
  ProgressMediaKind,
} from '../types/progressMedia';

// Cola de subidas de fotos y videos. La lógica pura vive aquí para probarla sin React Native;
// el store (src/store/progressMediaUploadStore.ts) la ejecuta y la persiste.

export const MAX_UPLOAD_ATTEMPTS = 6;
const BASE_RETRY_MS = 30_000;
const MAX_RETRY_MS = 30 * 60_000;

export type QueuedFile = {
  /** Pose for a check-in photo, `video` for a technique video. */
  key: string;
  kind: ProgressMediaKind;
  localUri: string;
  thumbnailUri: string | null;
  mimeType: string;
  sizeBytes: number;
  durationMs?: number;
  width?: number;
  height?: number;
  capturedAt?: string;
  /** Id the backend gave the upload; null until it is requested. */
  mediaId: number | null;
  /** The backend confirmed the file (status ready). */
  uploaded: boolean;
};

export type CheckinJobPayload = {
  type: 'checkin';
  weight_kg?: number;
  waist_cm?: number;
  /** Measurement saved along with the photos, when the client typed weight or waist. */
  measurement_id?: number;
  client_note?: string;
  scheduled_for?: string;
};

export type TechniqueJobPayload = {
  type: 'technique';
  submission: Omit<CreateTechniqueSubmissionPayload, 'media_id'>;
};

export type UploadJobStatus = 'pending' | 'uploading' | 'failed' | 'done';

export type UploadJob = {
  id: string;
  createdAt: string;
  /** What the client sees in the list: "Check-in de fotos", "Sentadilla trasera". */
  label: string;
  files: QueuedFile[];
  payload: CheckinJobPayload | TechniqueJobPayload;
  status: UploadJobStatus;
  attempts: number;
  /** Epoch ms before which an automatic retry must wait. */
  nextAttemptAt: number | null;
  error: string | null;
  /** Id of the check-in or technique submission once created. */
  resultId: number | null;
};

export const createJobId = (now = Date.now()) =>
  `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const nextFileToUpload = (job: UploadJob): QueuedFile | null =>
  job.files.find((file) => !file.uploaded) ?? null;

export const isReadyToFinalize = (job: UploadJob) =>
  job.resultId === null && job.files.length > 0 && job.files.every((file) => file.uploaded);

export const jobProgress = (job: UploadJob, currentFileFraction = 0): number => {
  if (job.status === 'done') {
    return 1;
  }
  const total = job.files.length + 1; // +1: crear el check-in o el envío
  const uploaded = job.files.filter((file) => file.uploaded).length;
  return Math.min(0.99, (uploaded + currentFileFraction) / total);
};

export const buildCheckinPayload = (job: UploadJob): CreateCheckinPayload => {
  if (job.payload.type !== 'checkin') {
    throw new Error('El trabajo no es un check-in');
  }
  const items = job.files.map((file) => {
    if (!file.mediaId) {
      throw new Error(`Falta subir la foto de ${file.key}`);
    }
    return { pose: file.key as PhotoPose, media_id: file.mediaId };
  });
  const { weight_kg, waist_cm, measurement_id, client_note, scheduled_for } = job.payload;
  return { items, weight_kg, waist_cm, measurement_id, client_note, scheduled_for };
};

export const buildTechniquePayload = (job: UploadJob): CreateTechniqueSubmissionPayload => {
  if (job.payload.type !== 'technique') {
    throw new Error('El trabajo no es un video de técnica');
  }
  const video = job.files[0];
  if (!video?.mediaId) {
    throw new Error('Falta subir el video');
  }
  return { ...job.payload.submission, media_id: video.mediaId };
};

/** 30 s, 1 min, 2 min... up to 30 min between automatic retries. */
export const retryDelayMs = (attempts: number) =>
  Math.min(MAX_RETRY_MS, BASE_RETRY_MS * 2 ** Math.max(0, attempts - 1));

type ErrorLike = { status?: number | null; code?: string | null; message?: string };

/**
 * A rejection the client can't fix by retrying (bad type, too big, not allowed). Network
 * errors, timeouts, 408, 429 and 5xx are worth retrying.
 */
export const isPermanentUploadError = (error: unknown): boolean => {
  const status = (error as ErrorLike | null)?.status;
  if (typeof status !== 'number') {
    return false;
  }
  if (status === 408 || status === 429) {
    return false;
  }
  return status >= 400 && status < 500;
};

export const canRunJob = (job: UploadJob, now = Date.now()) =>
  (job.status === 'pending' || job.status === 'uploading') &&
  (job.nextAttemptAt === null || job.nextAttemptAt <= now);

/** After an error: schedule a retry, or give up when it can't succeed. */
export const applyJobError = (job: UploadJob, error: unknown, now = Date.now()): UploadJob => {
  const attempts = job.attempts + 1;
  const message =
    error instanceof Error && error.message ? error.message : 'No se pudo subir. Lo intentaremos de nuevo.';
  if (isPermanentUploadError(error) || attempts >= MAX_UPLOAD_ATTEMPTS) {
    return { ...job, attempts, status: 'failed', error: message, nextAttemptAt: null };
  }
  return {
    ...job,
    attempts,
    status: 'pending',
    error: message,
    nextAttemptAt: now + retryDelayMs(attempts),
  };
};

/** Manual retry from the UI: start over the attempts and run now. */
export const resetJobForRetry = (job: UploadJob): UploadJob => ({
  ...job,
  status: 'pending',
  attempts: 0,
  nextAttemptAt: null,
  error: null,
  // A file whose upload was requested but never confirmed gets a fresh signed URL.
  files: job.files.map((file) => (file.uploaded ? file : { ...file, mediaId: null })),
});
