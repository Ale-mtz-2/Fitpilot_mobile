import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { ReviewComment } from '../../types/progressMedia';
import { REVIEW_TAG_META, formatShortDate, formatVideoTimestamp } from '../../utils/progressMedia';

type ReviewCommentListProps = {
  comments: ReviewComment[];
  /** The client's own user id, to tell their comments from the coach's. */
  viewerId: number | null;
  activeCommentId?: number | null;
  onSeek?: (ms: number) => void;
  onDelete?: (comment: ReviewComment) => void;
  emptyText: string;
};

/** Hilo de comentarios del entrenador y del cliente; los que tienen segundo saltan ahí. */
export const ReviewCommentList = ({
  comments,
  viewerId,
  activeCommentId,
  onSeek,
  onDelete,
  emptyText,
}: ReviewCommentListProps) => {
  const aurora = useAurora();

  if (comments.length === 0) {
    return <Text style={[styles.empty, auroraFont('medium'), { color: aurora.faint }]}>{emptyText}</Text>;
  }

  return (
    <View style={styles.list}>
      {comments.map((comment) => {
        const isMine = viewerId !== null && comment.author_id === viewerId;
        const tag = comment.tag ? REVIEW_TAG_META[comment.tag] : null;
        const tone = tag ? aurora.tones[tag.tone] : aurora.tones.slate;
        const isActive = activeCommentId === comment.id;
        const canSeek = comment.timestamp_ms !== null && Boolean(onSeek);
        const author = isMine ? 'Tú' : comment.author?.full_name || 'Tu entrenador';

        return (
          <Pressable
            key={comment.id}
            accessibilityRole={canSeek ? 'button' : undefined}
            accessibilityHint={canSeek ? 'Lleva el video a este momento' : undefined}
            disabled={!canSeek}
            onPress={() => {
              if (comment.timestamp_ms !== null) {
                onSeek?.(comment.timestamp_ms);
              }
            }}
            onLongPress={
              isMine && onDelete
                ? () =>
                    Alert.alert('¿Borrar tu comentario?', comment.body, [
                      { text: 'Cancelar', style: 'cancel' },
                      { text: 'Borrar', style: 'destructive', onPress: () => onDelete(comment) },
                    ])
                : undefined
            }
            style={({ pressed }) => [
              styles.comment,
              {
                backgroundColor: isActive ? tone.soft : aurora.surface2,
                borderColor: isActive ? tone.line : aurora.border,
              },
              pressed && canSeek ? styles.pressed : null,
            ]}
          >
            <View style={[styles.rail, { backgroundColor: isMine ? aurora.borderStrong : tone.tone }]} />
            <View style={styles.body}>
              <View style={styles.meta}>
                {comment.timestamp_ms !== null ? (
                  <View style={[styles.time, { backgroundColor: tone.tone }]}>
                    <Ionicons name="play" size={9} color={aurora.onTone} />
                    <Text style={[styles.timeText, auroraFont('extrabold'), { color: aurora.onTone }]}>
                      {formatVideoTimestamp(comment.timestamp_ms)}
                    </Text>
                  </View>
                ) : null}
                {tag ? (
                  <View style={styles.tag}>
                    <Ionicons name={tag.icon} size={13} color={tone.ink} />
                    <Text style={[styles.tagText, auroraFont('bold'), { color: tone.ink }]}>{tag.label}</Text>
                  </View>
                ) : null}
                {comment.drawing && comment.drawing.shapes.length > 0 ? (
                  <Ionicons name="brush-outline" size={13} color={aurora.faint} accessibilityLabel="Con dibujo" />
                ) : null}
                <Text numberOfLines={1} style={[styles.author, auroraFont('semibold'), { color: aurora.faint }]}>
                  {author} · {formatShortDate(comment.created_at)}
                </Text>
              </View>
              <Text style={[styles.text, auroraFont('medium'), { color: aurora.text }]}>{comment.body}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

type CommentComposerProps = {
  placeholder: string;
  /** When set, the client can pin the comment to this second of the video. */
  currentMs?: number | null;
  tone: string;
  onSend: (body: string, timestampMs: number | null) => Promise<void>;
};

export const CommentComposer = ({ placeholder, currentMs, tone, onSend }: CommentComposerProps) => {
  const aurora = useAurora();
  const [text, setText] = useState('');
  const [pinTime, setPinTime] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const canPin = currentMs !== null && currentMs !== undefined;
  const trimmed = text.trim();

  const send = async () => {
    if (!trimmed || isSending) {
      return;
    }
    setIsSending(true);
    try {
      await onSend(trimmed, canPin && pinTime ? Math.round(currentMs) : null);
      setText('');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View style={[styles.composer, { backgroundColor: aurora.surface, borderColor: aurora.border }]}>
      {canPin ? (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: pinTime }}
          accessibilityLabel={`Ligar al segundo ${formatVideoTimestamp(currentMs)}`}
          onPress={() => setPinTime((value) => !value)}
          style={[
            styles.pin,
            { backgroundColor: pinTime ? tone : aurora.surface2, borderColor: pinTime ? tone : aurora.border },
          ]}
        >
          <Ionicons name="time-outline" size={13} color={pinTime ? aurora.onTone : aurora.muted} />
          <Text style={[styles.pinText, auroraFont('extrabold'), { color: pinTime ? aurora.onTone : aurora.muted }]}>
            {formatVideoTimestamp(currentMs)}
          </Text>
        </Pressable>
      ) : null}
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={aurora.faint}
        multiline
        maxLength={2000}
        style={[styles.input, auroraFont('medium'), { color: aurora.text }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Enviar comentario"
        disabled={!trimmed || isSending}
        onPress={() => void send()}
        style={[styles.send, { backgroundColor: trimmed ? tone : aurora.surface3 }]}
      >
        {isSending ? (
          <ActivityIndicator size="small" color={aurora.onTone} />
        ) : (
          <Ionicons name="arrow-up" size={18} color={trimmed ? aurora.onTone : aurora.faint} />
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  empty: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
  list: {
    gap: 8,
    marginTop: 12,
  },
  comment: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rail: {
    width: 4,
  },
  body: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 6,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  time: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    height: 20,
    borderRadius: 10,
  },
  timeText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  tagText: {
    fontSize: 12,
  },
  author: {
    flexShrink: 1,
    fontSize: 11.5,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  pressed: {
    opacity: 0.8,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  pin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 9,
    borderRadius: 18,
    borderWidth: 1,
  },
  pinText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  input: {
    flex: 1,
    minHeight: 36,
    maxHeight: 120,
    fontSize: 14,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 4,
  },
  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
