import * as FileSystem from 'expo-file-system/legacy';
import { nutritionClient } from './api';
import type {
  CheckinSchedule,
  CreateCheckinPayload,
  CreateReviewCommentPayload,
  CreateTechniqueSubmissionPayload,
  CreateUploadPayload,
  PaginatedList,
  PhotoCheckin,
  PhotoCheckinDetail,
  ProgressMedia,
  ReviewComment,
  SignedUpload,
  TechniqueSubmission,
  TechniqueSubmissionDetail,
  TechniqueSubmissionStatus,
  UploadIntent,
} from '../types/progressMedia';

const BASE = '/progress-media';

// --- Uploads -----------------------------------------------------------------

export const createProgressMediaUpload = (payload: CreateUploadPayload) =>
  nutritionClient.post<UploadIntent>(`${BASE}/uploads`, payload);

export const completeProgressMediaUpload = (mediaId: number) =>
  nutritionClient.post<ProgressMedia>(`${BASE}/uploads/${mediaId}/complete`);

export const deleteProgressMedia = (mediaId: number) =>
  nutritionClient.delete<{ id: number; deleted: boolean }>(`${BASE}/media/${mediaId}`);

export class SignedUploadError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'SignedUploadError';
  }
}

/**
 * PUT of a local file straight to R2 with the presigned URL. Uses a native upload task, so
 * the bytes never go through JS memory and iOS keeps uploading in the background.
 * The signed URL is never logged.
 */
export const uploadFileToSignedUrl = async (
  localUri: string,
  upload: SignedUpload,
  onProgress?: (fraction: number) => void,
): Promise<void> => {
  const task = FileSystem.createUploadTask(
    upload.url,
    localUri,
    {
      httpMethod: 'PUT',
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: upload.headers,
      sessionType: FileSystem.FileSystemSessionType.BACKGROUND,
    },
    (event) => {
      if (onProgress && event.totalBytesExpectedToSend > 0) {
        onProgress(Math.min(1, event.totalBytesSent / event.totalBytesExpectedToSend));
      }
    },
  );

  let result: FileSystem.FileSystemUploadResult | null | undefined;
  try {
    result = await task.uploadAsync();
  } catch (error) {
    throw new SignedUploadError(
      error instanceof Error ? error.message : 'No se pudo subir el archivo',
      null,
    );
  }
  if (!result) {
    throw new SignedUploadError('La subida se canceló', null);
  }
  if (result.status < 200 || result.status >= 300) {
    throw new SignedUploadError(`El almacenamiento respondió ${result.status}`, result.status);
  }
};

// --- Local files ---------------------------------------------------------------

const QUEUE_DIR = `${FileSystem.documentDirectory ?? ''}progress-media/`;

/**
 * Copies a picked or captured file to the app's documents folder, so a pending upload
 * survives the OS clearing the cache before the queue gets to it.
 */
export const persistLocalFile = async (uri: string, name: string): Promise<string> => {
  if (!FileSystem.documentDirectory) {
    return uri;
  }
  await FileSystem.makeDirectoryAsync(QUEUE_DIR, { intermediates: true }).catch(() => undefined);
  const target = `${QUEUE_DIR}${name}`;
  await FileSystem.copyAsync({ from: uri, to: target });
  return target;
};

export const removeLocalFile = async (uri: string | null | undefined): Promise<void> => {
  if (!uri || !uri.startsWith(QUEUE_DIR)) {
    return;
  }
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
};

export const getLocalFileSize = async (uri: string): Promise<number | null> => {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && typeof info.size === 'number' ? info.size : null;
  } catch {
    return null;
  }
};

// --- Photo check-ins -------------------------------------------------------------

export const createPhotoCheckin = (payload: CreateCheckinPayload) =>
  nutritionClient.post<PhotoCheckin>(`${BASE}/checkins`, payload);

export const listMyPhotoCheckins = (page = 1, limit = 20) =>
  nutritionClient.get<PaginatedList<PhotoCheckin>>(`${BASE}/checkins/me`, {
    params: { page, limit },
  });

export const getPhotoCheckin = (checkinId: number) =>
  nutritionClient.get<PhotoCheckinDetail>(`${BASE}/checkins/${checkinId}`);

export const deletePhotoCheckin = (checkinId: number) =>
  nutritionClient.delete<{ id: number; deleted: boolean }>(`${BASE}/checkins/${checkinId}`);

export const commentPhotoCheckin = (checkinId: number, payload: CreateReviewCommentPayload) =>
  nutritionClient.post<ReviewComment>(`${BASE}/checkins/${checkinId}/comments`, payload);

export const getMyCheckinSchedule = () =>
  nutritionClient.get<CheckinSchedule>(`${BASE}/checkin-schedule/me`);

// --- Technique videos ------------------------------------------------------------

export const createTechniqueSubmission = (payload: CreateTechniqueSubmissionPayload) =>
  nutritionClient.post<TechniqueSubmission>(`${BASE}/technique-submissions`, payload);

export const listMyTechniqueSubmissions = (
  params: {
    page?: number;
    limit?: number;
    status?: TechniqueSubmissionStatus;
    exercise_id?: number;
  } = {},
) =>
  nutritionClient.get<PaginatedList<TechniqueSubmission>>(`${BASE}/technique-submissions/me`, {
    params,
  });

export const getTechniqueSubmission = (submissionId: number) =>
  nutritionClient.get<TechniqueSubmissionDetail>(`${BASE}/technique-submissions/${submissionId}`);

export const deleteTechniqueSubmission = (submissionId: number) =>
  nutritionClient.delete<{ id: number; deleted: boolean }>(
    `${BASE}/technique-submissions/${submissionId}`,
  );

export const commentTechniqueSubmission = (
  submissionId: number,
  payload: CreateReviewCommentPayload,
) =>
  nutritionClient.post<ReviewComment>(
    `${BASE}/technique-submissions/${submissionId}/comments`,
    payload,
  );

export const deleteReviewComment = (commentId: number) =>
  nutritionClient.delete<{ id: number; deleted: boolean }>(`${BASE}/comments/${commentId}`);
