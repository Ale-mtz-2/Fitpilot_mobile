import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  SignedUploadError,
  completeProgressMediaUpload,
  createPhotoCheckin,
  createProgressMediaUpload,
  createTechniqueSubmission,
  removeLocalFile,
  uploadFileToSignedUrl,
} from '../services/progressMedia';
import {
  applyJobError,
  buildCheckinPayload,
  buildTechniquePayload,
  canRunJob,
  isReadyToFinalize,
  nextFileToUpload,
  resetJobForRetry,
  type QueuedFile,
  type UploadJob,
} from '../utils/progressMediaQueue';
import { toast } from './toastStore';

// Subidas pendientes de fotos y videos. Se guardan por usuario en AsyncStorage para que una
// subida cortada (sin red, app cerrada) siga sola al volver a abrir la app o recuperar la red.

const STORAGE_PREFIX = 'fitpilot:progress-media:uploads:';
const STORAGE_VERSION = 1;

type StoredQueue = { version: number; jobs: UploadJob[] };

type ProgressMediaUploadState = {
  ownerId: string | null;
  jobs: UploadJob[];
  /** Fraction of the file being uploaded right now, by job id. Not persisted. */
  fileProgress: Record<string, number>;
  isProcessing: boolean;
  /** Bumped each time a check-in or a video finishes, so lists know to refresh. */
  completedVersion: number;
  hydrate: (ownerId: string | null) => Promise<void>;
  enqueue: (job: UploadJob) => Promise<void>;
  retry: (jobId: string) => Promise<void>;
  discard: (jobId: string) => Promise<void>;
  process: () => Promise<void>;
};

const storageKey = (ownerId: string) => `${STORAGE_PREFIX}${ownerId}`;

const readQueue = async (ownerId: string): Promise<UploadJob[]> => {
  try {
    const raw = await AsyncStorage.getItem(storageKey(ownerId));
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as Partial<StoredQueue>;
    if (parsed.version !== STORAGE_VERSION || !Array.isArray(parsed.jobs)) {
      return [];
    }
    // A job that was running when the app closed simply resumes.
    return parsed.jobs.map((job) => (job.status === 'uploading' ? { ...job, status: 'pending' } : job));
  } catch {
    return [];
  }
};

const writeQueue = async (ownerId: string | null, jobs: UploadJob[]) => {
  if (!ownerId) {
    return;
  }
  try {
    const payload: StoredQueue = { version: STORAGE_VERSION, jobs };
    await AsyncStorage.setItem(storageKey(ownerId), JSON.stringify(payload));
  } catch {
    // Best effort: the queue keeps working in memory.
  }
};

const removeJobFiles = async (job: UploadJob) => {
  await Promise.all(
    job.files.flatMap((file) => [removeLocalFile(file.localUri), removeLocalFile(file.thumbnailUri)]),
  );
};

const statusOf = (error: unknown) =>
  error instanceof SignedUploadError
    ? error.status
    : ((error as { status?: number } | null)?.status ?? null);

export const useProgressMediaUploadStore = create<ProgressMediaUploadState>((set, get) => {
  const saveJob = async (job: UploadJob) => {
    const jobs = get().jobs.map((item) => (item.id === job.id ? job : item));
    set({ jobs });
    await writeQueue(get().ownerId, jobs);
  };

  const setFileProgress = (jobId: string, fraction: number) =>
    set((state) => ({ fileProgress: { ...state.fileProgress, [jobId]: fraction } }));

  /** Requests, PUTs and confirms one file. Returns the job with that file confirmed. */
  const uploadFile = async (initial: UploadJob, file: QueuedFile): Promise<UploadJob> => {
    let job = initial;
    const update = async (patch: Partial<QueuedFile>) => {
      job = {
        ...job,
        files: job.files.map((item) => (item.key === file.key ? { ...item, ...patch } : item)),
      };
      await saveJob(job);
    };

    let mediaId = file.mediaId;
    let uploadedThisRun = false;

    if (mediaId === null) {
      const intent = await createProgressMediaUpload({
        kind: file.kind,
        mime_type: file.mimeType,
        size_bytes: file.sizeBytes,
        duration_ms: file.durationMs,
        width: file.width,
        height: file.height,
        captured_at: file.capturedAt,
        with_thumbnail: Boolean(file.thumbnailUri),
      });
      mediaId = intent.media.id;
      await update({ mediaId });

      setFileProgress(job.id, 0);
      await uploadFileToSignedUrl(file.localUri, intent.upload, (fraction) =>
        setFileProgress(job.id, fraction),
      );
      if (intent.thumbnail_upload && file.thumbnailUri) {
        // The thumbnail is optional; the backend drops it if it is missing.
        await uploadFileToSignedUrl(file.thumbnailUri, intent.thumbnail_upload).catch(() => undefined);
      }
      uploadedThisRun = true;
    }

    try {
      await completeProgressMediaUpload(mediaId);
    } catch (error) {
      const status = statusOf(error);
      // Resumed after the app closed mid-upload: the bytes may never have reached R2.
      // Ask for a new upload on the next attempt instead of failing for good.
      if (!uploadedThisRun && (status === 400 || status === 409)) {
        await update({ mediaId: null });
        throw Object.assign(new Error('La subida se interrumpió; la repetimos.'), { status: 503 });
      }
      throw error;
    }

    await update({ uploaded: true });
    setFileProgress(job.id, 0);
    return job;
  };

  const finalize = async (job: UploadJob): Promise<UploadJob> => {
    const result =
      job.payload.type === 'checkin'
        ? await createPhotoCheckin(buildCheckinPayload(job))
        : await createTechniqueSubmission(buildTechniquePayload(job));
    return { ...job, resultId: result.id, status: 'done', error: null, nextAttemptAt: null };
  };

  const runJob = async (initial: UploadJob) => {
    let job: UploadJob = { ...initial, status: 'uploading' };
    await saveJob(job);

    try {
      let file = nextFileToUpload(job);
      while (file) {
        job = await uploadFile(job, file);
        file = nextFileToUpload(job);
      }
      if (isReadyToFinalize(job)) {
        job = await finalize(job);
      }
    } catch (error) {
      job = applyJobError(job, error);
      await saveJob(job);
      if (job.status === 'failed') {
        toast.error('No se pudo enviar', job.error ?? undefined);
      }
      return;
    }

    // Done: drop the job and its local copies.
    const jobs = get().jobs.filter((item) => item.id !== job.id);
    set((state) => ({ jobs, completedVersion: state.completedVersion + 1 }));
    await writeQueue(get().ownerId, jobs);
    await removeJobFiles(job);
    toast.success(
      job.payload.type === 'checkin' ? 'Check-in enviado' : 'Video enviado',
      job.payload.type === 'checkin'
        ? 'Tu profesional ya puede ver tus fotos.'
        : 'Te avisaremos cuando tu entrenador lo revise.',
    );
  };

  return {
    ownerId: null,
    jobs: [],
    fileProgress: {},
    isProcessing: false,
    completedVersion: 0,

    hydrate: async (ownerId) => {
      if (get().ownerId === ownerId) {
        return;
      }
      set({ ownerId, jobs: [], fileProgress: {} });
      if (!ownerId) {
        return;
      }
      const jobs = await readQueue(ownerId);
      if (get().ownerId === ownerId) {
        set({ jobs });
      }
    },

    enqueue: async (job) => {
      const jobs = [...get().jobs, job];
      set({ jobs });
      await writeQueue(get().ownerId, jobs);
      void get().process();
    },

    retry: async (jobId) => {
      const job = get().jobs.find((item) => item.id === jobId);
      if (!job) {
        return;
      }
      await saveJob(resetJobForRetry(job));
      void get().process();
    },

    discard: async (jobId) => {
      const job = get().jobs.find((item) => item.id === jobId);
      if (!job || job.status === 'uploading') {
        return;
      }
      const jobs = get().jobs.filter((item) => item.id !== jobId);
      set({ jobs });
      await writeQueue(get().ownerId, jobs);
      await removeJobFiles(job);
    },

    process: async () => {
      if (get().isProcessing || !get().ownerId) {
        return;
      }
      set({ isProcessing: true });
      try {
        let next = get().jobs.find((job) => canRunJob(job));
        while (next) {
          const ownerAtStart = get().ownerId;
          await runJob(next);
          if (get().ownerId !== ownerAtStart) {
            break;
          }
          const doneId = next.id;
          next = get().jobs.find((job) => job.id !== doneId && canRunJob(job));
        }
      } finally {
        set({ isProcessing: false });
      }
    },
  };
});

/** Epoch ms of the next automatic retry, or null when nothing is waiting. */
export const getNextRetryAt = (jobs: UploadJob[]): number | null => {
  const times = jobs
    .filter((job) => job.status === 'pending' && job.nextAttemptAt !== null)
    .map((job) => job.nextAttemptAt as number);
  return times.length > 0 ? Math.min(...times) : null;
};
