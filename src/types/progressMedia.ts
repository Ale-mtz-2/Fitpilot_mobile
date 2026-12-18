// Fotos de progreso y videos de técnica. Mismas formas que /progress-media del backend de
// nutrición; las URLs de archivos son firmadas y caducan (url_expires_at).

export type ProgressMediaKind = 'photo' | 'video';
export type ProgressMediaStatus = 'pending_upload' | 'ready' | 'failed' | 'deleted';
export type PhotoPose = 'front' | 'side' | 'back';
export type TechniqueSubmissionStatus = 'pending' | 'reviewed' | 'redo_requested';
export type ReviewTag = 'good' | 'fix' | 'info';
export type DrawingShapeType = 'line' | 'angle';

export interface ProgressMedia {
  id: number;
  client_id: number;
  kind: ProgressMediaKind;
  status: ProgressMediaStatus;
  mime_type: string;
  size_bytes: number;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
  captured_at: string | null;
  uploaded_at: string | null;
  created_at: string;
  url: string | null;
  thumbnail_url: string | null;
  url_expires_at: string | null;
}

export interface SignedUpload {
  method: 'PUT';
  url: string;
  headers: Record<string, string>;
  max_bytes: number;
  expires_at: string;
}

export interface UploadIntent {
  media: ProgressMedia;
  upload: SignedUpload;
  thumbnail_upload: SignedUpload | null;
}

export interface CreateUploadPayload {
  kind: ProgressMediaKind;
  mime_type: string;
  size_bytes: number;
  duration_ms?: number;
  width?: number;
  height?: number;
  captured_at?: string;
  with_thumbnail?: boolean;
}

export interface PersonSummary {
  id: number;
  name: string;
  lastname: string | null;
  full_name: string;
  profile_picture: string | null;
}

export interface DrawingPoint {
  x: number;
  y: number;
}

export interface DrawingShape {
  type: DrawingShapeType;
  points: DrawingPoint[];
  color?: string;
}

export interface ReviewDrawing {
  shapes: DrawingShape[];
}

export interface ReviewComment {
  id: number;
  submission_id: number | null;
  checkin_id: number | null;
  author_id: number;
  author: PersonSummary | null;
  timestamp_ms: number | null;
  tag: ReviewTag | null;
  body: string;
  drawing: ReviewDrawing | null;
  created_at: string;
  updated_at: string;
}

export interface CheckinPhoto {
  pose: PhotoPose;
  media: ProgressMedia;
}

export interface PhotoCheckin {
  id: number;
  client_id: number;
  scheduled_for: string | null;
  completed_at: string;
  weight_kg: number | null;
  waist_cm: number | null;
  measurement_id: number | null;
  client_note: string | null;
  comment_count: number;
  photos: CheckinPhoto[];
  created_at: string;
}

export interface PhotoCheckinDetail extends PhotoCheckin {
  comments: ReviewComment[];
}

export interface PaginatedList<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateCheckinPayload {
  items: { pose: PhotoPose; media_id: number }[];
  weight_kg?: number;
  waist_cm?: number;
  measurement_id?: number;
  client_note?: string;
  scheduled_for?: string;
}

export interface CheckinSchedule {
  configured: boolean;
  professional_id: number | null;
  frequency_days: number;
  poses: PhotoPose[];
  weekday: number | null;
  remind_hour: number;
  time_zone: string;
  request_measurements: boolean;
  is_active: boolean;
  updated_at: string | null;
  last_completed_at: string | null;
  next_due_on: string;
}

export interface SetSnapshot {
  set_number?: number;
  reps?: number;
  weight_kg?: number;
  rpe?: number;
  rir?: number;
}

export interface TechniqueSubmission {
  id: number;
  client_id: number;
  client: PersonSummary | null;
  professional_id: number;
  exercise_id: number | null;
  exercise_name: string;
  workout_log_id: number | null;
  exercise_set_log_id: number | null;
  set_snapshot: SetSnapshot | null;
  focus_areas: string[];
  client_note: string | null;
  trim_start_ms: number | null;
  trim_end_ms: number | null;
  status: TechniqueSubmissionStatus;
  review_summary: string | null;
  reviewed_at: string | null;
  comment_count: number;
  created_at: string;
  video: ProgressMedia;
}

export interface TechniqueSubmissionDetail extends TechniqueSubmission {
  viewer_role: 'client' | 'professional';
  can_review: boolean;
  comments: ReviewComment[];
  previous: TechniqueSubmission[];
}

export interface CreateTechniqueSubmissionPayload {
  media_id: number;
  professional_id?: number;
  exercise_id?: number;
  exercise_name: string;
  workout_log_id?: number;
  exercise_set_log_id?: number;
  set_snapshot?: SetSnapshot;
  focus_areas?: string[];
  client_note?: string;
  trim_start_ms?: number;
  trim_end_ms?: number;
}

export interface CreateReviewCommentPayload {
  body: string;
  timestamp_ms?: number;
  tag?: ReviewTag;
  drawing?: ReviewDrawing;
}
