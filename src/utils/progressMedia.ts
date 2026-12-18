import type {
  DrawingPoint,
  PhotoCheckin,
  PhotoPose,
  ReviewComment,
  ReviewTag,
  TechniqueSubmissionStatus,
} from '../types/progressMedia';

export const POSE_ORDER: PhotoPose[] = ['front', 'side', 'back'];

export const POSE_LABELS: Record<PhotoPose, string> = {
  front: 'Frente',
  side: 'Lado',
  back: 'Espalda',
};

export const SUBMISSION_STATUS_META: Record<
  TechniqueSubmissionStatus,
  { label: string; tone: 'amber' | 'emerald' | 'rose' }
> = {
  pending: { label: 'Por revisar', tone: 'amber' },
  reviewed: { label: 'Revisado', tone: 'emerald' },
  redo_requested: { label: 'Repetir', tone: 'rose' },
};

export const REVIEW_TAG_META: Record<
  ReviewTag,
  { label: string; tone: 'emerald' | 'rose' | 'blue'; icon: 'checkmark-circle' | 'alert-circle' | 'information-circle' }
> = {
  good: { label: 'Bien hecho', tone: 'emerald', icon: 'checkmark-circle' },
  fix: { label: 'Corregir', tone: 'rose', icon: 'alert-circle' },
  info: { label: 'Nota', tone: 'blue', icon: 'information-circle' },
};

/** Focus areas the client can ask the coach to look at. */
export const TECHNIQUE_FOCUS_OPTIONS = [
  'Profundidad',
  'Espalda neutra',
  'Rodillas',
  'Trayectoria de la barra',
  'Tempo',
  'Respiración y bracing',
] as const;

export const MAX_VIDEO_DURATION_MS = 60_000;

/** 9_400 -> "0:09", 75_000 -> "1:15". */
export const formatVideoTimestamp = (ms: number | null | undefined): string => {
  const totalSeconds = Math.max(0, Math.floor((ms ?? 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

/** Angle at the middle point, in whole degrees (0-180). */
export const angleDegrees = (a: DrawingPoint, vertex: DrawingPoint, b: DrawingPoint): number => {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = b.x - vertex.x;
  const v2y = b.y - vertex.y;
  const length = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (length === 0) {
    return 0;
  }
  const cosine = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / length));
  return Math.round((Math.acos(cosine) * 180) / Math.PI);
};

/**
 * Drawing points are normalized (0-1) to the video frame. With the frame letterboxed inside a
 * box, this maps them to the box's pixels.
 */
export const projectPoint = (
  point: DrawingPoint,
  frame: { x: number; y: number; width: number; height: number },
) => ({ x: frame.x + point.x * frame.width, y: frame.y + point.y * frame.height });

/** Where a video of `videoAspect` (w/h) sits inside a box with `contain` fit. */
export const containFrame = (box: { width: number; height: number }, videoAspect: number | null) => {
  if (!videoAspect || box.width <= 0 || box.height <= 0) {
    return { x: 0, y: 0, width: box.width, height: box.height };
  }
  const boxAspect = box.width / box.height;
  if (videoAspect > boxAspect) {
    const height = box.width / videoAspect;
    return { x: 0, y: (box.height - height) / 2, width: box.width, height };
  }
  const width = box.height * videoAspect;
  return { x: (box.width - width) / 2, y: 0, width, height: box.height };
};

/** Comments with a drawing that should show at `currentMs` (within the window). */
export const activeDrawingComments = (
  comments: ReviewComment[],
  currentMs: number,
  windowMs = 1_500,
): ReviewComment[] =>
  comments.filter(
    (comment) =>
      comment.drawing &&
      comment.drawing.shapes.length > 0 &&
      comment.timestamp_ms !== null &&
      currentMs >= comment.timestamp_ms &&
      currentMs <= comment.timestamp_ms + windowMs,
  );

/** Timed comments first in video order, then the general ones by date. */
export const sortReviewComments = (comments: ReviewComment[]): ReviewComment[] =>
  [...comments].sort((a, b) => {
    if (a.timestamp_ms !== null && b.timestamp_ms !== null) {
      return a.timestamp_ms - b.timestamp_ms;
    }
    if (a.timestamp_ms !== null) {
      return -1;
    }
    if (b.timestamp_ms !== null) {
      return 1;
    }
    return a.created_at.localeCompare(b.created_at);
  });

export const getCheckinPhoto = (checkin: PhotoCheckin | null | undefined, pose: PhotoPose) =>
  checkin?.photos.find((photo) => photo.pose === pose)?.media ?? null;

export type CheckinDelta = { value: number; formatted: string } | null;

/** "-2.4" / "+0.6" with one decimal; null when either side is missing. */
export const checkinDelta = (
  before: number | null | undefined,
  after: number | null | undefined,
): CheckinDelta => {
  if (before === null || before === undefined || after === null || after === undefined) {
    return null;
  }
  const value = Math.round((after - before) * 10) / 10;
  const formatted = `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}`;
  return { value, formatted };
};

/** Days from today (local) to `YYYY-MM-DD`; negative when overdue. */
export const daysUntil = (dateKey: string, now = new Date()): number => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const due = new Date(year, (month ?? 1) - 1, day ?? 1);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due.getTime() - today.getTime()) / 86_400_000);
};

export const describeDue = (dateKey: string, now = new Date()): string => {
  const days = daysUntil(dateKey, now);
  if (days < -1) {
    return `Vencido hace ${Math.abs(days)} días`;
  }
  if (days === -1) {
    return 'Venció ayer';
  }
  if (days === 0) {
    return 'Toca hoy';
  }
  if (days === 1) {
    return 'Toca mañana';
  }
  return `En ${days} días`;
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "17 dic" (or "17 dic 2025" in another year). */
export const formatShortDate = (iso: string | null | undefined, now = new Date()): string => {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const base = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`;
};

/** "78,4" or "78.4" -> 78.4; empty or invalid -> null. */
export const parseDecimalInput = (text: string): number | null => {
  const normalized = text.trim().replace(',', '.');
  if (!normalized) {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
};

export const roundTo = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

/** Self-timer steps the camera cycles through, in seconds. */
export const CAMERA_TIMER_STEPS = [0, 5, 10] as const;
export type CameraTimerStep = (typeof CAMERA_TIMER_STEPS)[number];

export const nextTimerStep = (current: CameraTimerStep): CameraTimerStep => {
  const index = CAMERA_TIMER_STEPS.indexOf(current);
  return CAMERA_TIMER_STEPS[(index + 1) % CAMERA_TIMER_STEPS.length];
};

type TechniqueSetSegment = {
  id: string;
  reps_completed: number | null;
  weight_kg?: number | null;
  effort_value?: number | null;
};

/**
 * Params for /progress/technique/new from a logged set, so the video arrives to the coach with
 * the exercise and what the client lifted. Training ids are numbers in the API but strings in
 * the app; everything travels as text in the route.
 */
export const buildTechniqueRouteParams = (input: {
  exerciseId: string | null | undefined;
  exerciseName: string;
  workoutLogId: string | null | undefined;
  effortType: 'RIR' | 'RPE' | 'percentage' | null | undefined;
  setNumber: number;
  segments: TechniqueSetSegment[] | null | undefined;
}): Record<string, string> => {
  const params: Record<string, string> = { exercise_name: input.exerciseName, set_number: String(input.setNumber) };
  const asId = (value: string | null | undefined) => {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? String(parsed) : null;
  };
  const exerciseId = asId(input.exerciseId);
  if (exerciseId) {
    params.exercise_id = exerciseId;
  }
  const workoutLogId = asId(input.workoutLogId);
  if (workoutLogId) {
    params.workout_log_id = workoutLogId;
  }
  // The first segment is the working set; drop sets add lighter segments after it.
  const segment = input.segments?.[0];
  if (segment) {
    const setLogId = asId(segment.id);
    if (setLogId) {
      params.exercise_set_log_id = setLogId;
    }
    if (segment.reps_completed !== null && segment.reps_completed !== undefined) {
      params.reps = String(segment.reps_completed);
    }
    if (segment.weight_kg !== null && segment.weight_kg !== undefined) {
      params.weight_kg = String(segment.weight_kg);
    }
    if (segment.effort_value !== null && segment.effort_value !== undefined) {
      if (input.effortType === 'RIR') {
        params.rir = String(segment.effort_value);
      } else if (input.effortType === 'RPE') {
        params.rpe = String(segment.effort_value);
      }
    }
  }
  return params;
};
