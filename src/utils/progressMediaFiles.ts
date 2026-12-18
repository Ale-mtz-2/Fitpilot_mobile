import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { getLocalFileSize, persistLocalFile } from '../services/progressMedia';
import type { QueuedFile } from './progressMediaQueue';

// Prepara en el teléfono lo que se sube: fotos a 1600 px como máximo y miniaturas JPEG, para
// que el servidor no tenga que procesar imágenes ni videos.

const PHOTO_MAX_SIDE = 1600;
const THUMB_MAX_SIDE = 480;

const resizeToJpeg = async (
  uri: string,
  width: number | null | undefined,
  height: number | null | undefined,
  maxSide: number,
  compress: number,
) => {
  const context = ImageManipulator.manipulate(uri);
  const longest = Math.max(width ?? 0, height ?? 0);
  if (!longest || longest > maxSide) {
    // Unknown size: bound the width, which is the long side of most full-body shots' frame.
    if ((width ?? 0) >= (height ?? 0) && longest) {
      context.resize({ width: maxSide });
    } else {
      context.resize({ height: maxSide });
    }
  }
  const image = await context.renderAsync();
  return image.saveAsync({ compress, format: SaveFormat.JPEG });
};

const uniqueName = (prefix: string, extension: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${extension}`;

export const preparePhotoForUpload = async (
  key: string,
  source: { uri: string; width?: number | null; height?: number | null },
): Promise<QueuedFile> => {
  const main = await resizeToJpeg(source.uri, source.width, source.height, PHOTO_MAX_SIDE, 0.82);
  const thumb = await resizeToJpeg(main.uri, main.width, main.height, THUMB_MAX_SIDE, 0.7);
  const localUri = await persistLocalFile(main.uri, uniqueName(`photo-${key}`, 'jpg'));
  const thumbnailUri = await persistLocalFile(thumb.uri, uniqueName(`photo-${key}-thumb`, 'jpg'));
  const sizeBytes = (await getLocalFileSize(localUri)) ?? 0;

  return {
    key,
    kind: 'photo',
    localUri,
    thumbnailUri,
    mimeType: 'image/jpeg',
    sizeBytes,
    width: main.width,
    height: main.height,
    capturedAt: new Date().toISOString(),
    mediaId: null,
    uploaded: false,
  };
};

const VIDEO_MIME_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
};

export const videoMimeType = (uri: string, reported?: string | null): string | null => {
  if (reported === 'video/mp4' || reported === 'video/quicktime') {
    return reported;
  }
  const extension = uri.split('?')[0]?.split('.').pop()?.toLowerCase() ?? '';
  return VIDEO_MIME_BY_EXTENSION[extension] ?? null;
};

export const prepareVideoForUpload = async (source: {
  uri: string;
  mimeType: string;
  durationMs: number;
  width?: number | null;
  height?: number | null;
  thumbnailAtMs?: number;
}): Promise<QueuedFile> => {
  let thumbnailUri: string | null = null;
  try {
    const frame = await VideoThumbnails.getThumbnailAsync(source.uri, {
      time: Math.max(0, Math.round(source.thumbnailAtMs ?? 0)),
      quality: 0.8,
    });
    const thumb = await resizeToJpeg(frame.uri, frame.width, frame.height, THUMB_MAX_SIDE, 0.7);
    thumbnailUri = await persistLocalFile(thumb.uri, uniqueName('video-thumb', 'jpg'));
  } catch {
    // Without a thumbnail the coach still sees the video.
    thumbnailUri = null;
  }

  const extension = source.mimeType === 'video/quicktime' ? 'mov' : 'mp4';
  const localUri = await persistLocalFile(source.uri, uniqueName('video', extension));
  const sizeBytes = (await getLocalFileSize(localUri)) ?? 0;

  return {
    key: 'video',
    kind: 'video',
    localUri,
    thumbnailUri,
    mimeType: source.mimeType,
    sizeBytes,
    durationMs: Math.round(source.durationMs),
    width: source.width ?? undefined,
    height: source.height ?? undefined,
    capturedAt: new Date().toISOString(),
    mediaId: null,
    uploaded: false,
  };
};
