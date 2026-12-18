import { describe, expect, it } from 'vitest';
import {
  MAX_UPLOAD_ATTEMPTS,
  applyJobError,
  buildCheckinPayload,
  buildTechniquePayload,
  canRunJob,
  isPermanentUploadError,
  isReadyToFinalize,
  jobProgress,
  nextFileToUpload,
  resetJobForRetry,
  retryDelayMs,
  type QueuedFile,
  type UploadJob,
} from './progressMediaQueue';

const photo = (key: string, overrides: Partial<QueuedFile> = {}): QueuedFile => ({
  key,
  kind: 'photo',
  localUri: `file:///docs/progress-media/${key}.jpg`,
  thumbnailUri: null,
  mimeType: 'image/jpeg',
  sizeBytes: 800_000,
  mediaId: null,
  uploaded: false,
  ...overrides,
});

const checkinJob = (files: QueuedFile[], overrides: Partial<UploadJob> = {}): UploadJob => ({
  id: 'job-1',
  createdAt: '2026-12-17T10:00:00.000Z',
  label: 'Check-in de fotos',
  files,
  payload: { type: 'checkin', weight_kg: 78.4, client_note: 'Semana 6' },
  status: 'pending',
  attempts: 0,
  nextAttemptAt: null,
  error: null,
  resultId: null,
  ...overrides,
});

describe('progress media upload queue', () => {
  it('uploads files in order and finalizes when all are confirmed', () => {
    const job = checkinJob([
      photo('front', { mediaId: 1, uploaded: true }),
      photo('side'),
      photo('back'),
    ]);
    expect(nextFileToUpload(job)?.key).toBe('side');
    expect(isReadyToFinalize(job)).toBe(false);

    const done = checkinJob([
      photo('front', { mediaId: 1, uploaded: true }),
      photo('side', { mediaId: 2, uploaded: true }),
    ]);
    expect(nextFileToUpload(done)).toBeNull();
    expect(isReadyToFinalize(done)).toBe(true);
    expect(isReadyToFinalize({ ...done, resultId: 9 })).toBe(false);
  });

  it('builds the check-in payload with each pose and its media id', () => {
    const job = checkinJob([
      photo('front', { mediaId: 11, uploaded: true }),
      photo('back', { mediaId: 12, uploaded: true }),
    ]);
    expect(buildCheckinPayload(job)).toEqual({
      items: [
        { pose: 'front', media_id: 11 },
        { pose: 'back', media_id: 12 },
      ],
      weight_kg: 78.4,
      client_note: 'Semana 6',
    });
  });

  it('builds the technique payload from the uploaded video', () => {
    const job: UploadJob = {
      ...checkinJob([
        { ...photo('video'), kind: 'video', mimeType: 'video/mp4', mediaId: 40, uploaded: true },
      ]),
      payload: {
        type: 'technique',
        submission: { exercise_name: 'Sentadilla trasera', exercise_id: 7, focus_areas: ['Profundidad'] },
      },
    };
    expect(buildTechniquePayload(job)).toEqual({
      exercise_name: 'Sentadilla trasera',
      exercise_id: 7,
      focus_areas: ['Profundidad'],
      media_id: 40,
    });
  });

  it('reports progress per file and never 100% before the end', () => {
    const job = checkinJob([photo('front', { uploaded: true, mediaId: 1 }), photo('side'), photo('back')]);
    expect(jobProgress(job)).toBeCloseTo(1 / 4);
    expect(jobProgress(job, 0.5)).toBeCloseTo(1.5 / 4);
    expect(jobProgress({ ...job, status: 'done' })).toBe(1);
  });

  it('backs off retries up to 30 minutes', () => {
    expect(retryDelayMs(1)).toBe(30_000);
    expect(retryDelayMs(2)).toBe(60_000);
    expect(retryDelayMs(3)).toBe(120_000);
    expect(retryDelayMs(20)).toBe(30 * 60_000);
  });

  it('retries network and server errors but not validation errors', () => {
    expect(isPermanentUploadError({ code: 'NETWORK_ERROR' })).toBe(false);
    expect(isPermanentUploadError({ status: 503 })).toBe(false);
    expect(isPermanentUploadError({ status: 429 })).toBe(false);
    expect(isPermanentUploadError({ status: 400 })).toBe(true);
    expect(isPermanentUploadError({ status: 403 })).toBe(true);
  });

  it('schedules a retry after a network error and fails after a 400', () => {
    const now = 1_000_000;
    const job = checkinJob([photo('front')]);
    const network = Object.assign(new Error('Sin conexión'), { code: 'OFFLINE' });

    const retried = applyJobError(job, network, now);
    expect(retried).toMatchObject({ status: 'pending', attempts: 1, nextAttemptAt: now + 30_000 });
    expect(canRunJob(retried, now)).toBe(false);
    expect(canRunJob(retried, now + 30_000)).toBe(true);

    const rejected = applyJobError(job, Object.assign(new Error('Formato'), { status: 400 }), now);
    expect(rejected).toMatchObject({ status: 'failed', nextAttemptAt: null, error: 'Formato' });
    expect(canRunJob(rejected, now)).toBe(false);
  });

  it('gives up after the maximum attempts', () => {
    const job = checkinJob([photo('front')], { attempts: MAX_UPLOAD_ATTEMPTS - 1 });
    expect(applyJobError(job, new Error('timeout')).status).toBe('failed');
  });

  it('asks for a fresh upload of unconfirmed files on manual retry', () => {
    const job = checkinJob(
      [photo('front', { mediaId: 1, uploaded: true }), photo('side', { mediaId: 2 })],
      { status: 'failed', attempts: 6, error: 'x' },
    );
    const reset = resetJobForRetry(job);
    expect(reset).toMatchObject({ status: 'pending', attempts: 0, error: null });
    expect(reset.files.map((file) => file.mediaId)).toEqual([1, null]);
  });
});
