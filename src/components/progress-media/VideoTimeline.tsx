import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

export type TimelineMarker = { id: string | number; ms: number; color: string };

type VideoTimelineProps = {
  durationMs: number;
  positionMs: number;
  onSeek: (ms: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
  /** Part of the video the coach should watch; the rest is dimmed. */
  range?: { startMs: number; endMs: number } | null;
  /** Dots for timed comments. */
  markers?: TimelineMarker[];
  trackColor: string;
  fillColor: string;
  rangeColor?: string;
  thumbColor?: string;
  accessibilityLabel?: string;
};

const TOUCH_HEIGHT = 34;
const TRACK_HEIGHT = 6;
const THUMB = 16;
const STEP_MS = 1_000;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Barra de tiempo del video: tocar o arrastrar para buscar, con recorte y marcas. */
export const VideoTimeline = ({
  durationMs,
  positionMs,
  onSeek,
  onScrubStart,
  onScrubEnd,
  range,
  markers = [],
  trackColor,
  fillColor,
  rangeColor,
  thumbColor = '#ffffff',
  accessibilityLabel = 'Posición del video',
}: VideoTimelineProps) => {
  const [width, setWidth] = useState(0);
  const latest = useRef({ width, durationMs, onSeek, onScrubStart, onScrubEnd });
  latest.current = { width, durationMs, onSeek, onScrubStart, onScrubEnd };
  const startX = useRef(0);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const { width: trackWidth, durationMs: total, onSeek: seek, onScrubStart: start } = latest.current;
          startX.current = event.nativeEvent.locationX;
          start?.();
          if (trackWidth > 0 && total > 0) {
            seek(clamp(startX.current / trackWidth, 0, 1) * total);
          }
        },
        onPanResponderMove: (_event, gesture) => {
          const { width: trackWidth, durationMs: total, onSeek: seek } = latest.current;
          if (trackWidth > 0 && total > 0) {
            seek(clamp((startX.current + gesture.dx) / trackWidth, 0, 1) * total);
          }
        },
        onPanResponderRelease: () => latest.current.onScrubEnd?.(),
        onPanResponderTerminate: () => latest.current.onScrubEnd?.(),
      }),
    [],
  );

  const ratio = (ms: number) => (durationMs > 0 ? clamp(ms / durationMs, 0, 1) : 0);
  const progress = ratio(positionMs);

  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: Math.round(durationMs / 1000), now: Math.round(positionMs / 1000) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        const delta = event.nativeEvent.actionName === 'increment' ? STEP_MS : -STEP_MS;
        onSeek(clamp(positionMs + delta, 0, durationMs));
      }}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={styles.touch}
    >
      <View pointerEvents="none" style={[styles.track, { backgroundColor: trackColor }]}>
        {range ? (
          <View
            style={[
              styles.range,
              {
                left: `${ratio(range.startMs) * 100}%`,
                width: `${(ratio(range.endMs) - ratio(range.startMs)) * 100}%`,
                backgroundColor: rangeColor ?? fillColor,
              },
            ]}
          />
        ) : null}
        <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: fillColor }]} />
      </View>
      {markers.map((marker) => (
        <View
          key={marker.id}
          pointerEvents="none"
          style={[
            styles.marker,
            { left: Math.max(0, ratio(marker.ms) * width - 4), backgroundColor: marker.color },
          ]}
        />
      ))}
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          { left: clamp(progress * width - THUMB / 2, -THUMB / 4, Math.max(0, width - (THUMB * 3) / 4)), backgroundColor: thumbColor },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  touch: {
    height: TOUCH_HEIGHT,
    justifyContent: 'center',
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    overflow: 'hidden',
  },
  range: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    opacity: 0.45,
  },
  fill: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
  },
  marker: {
    position: 'absolute',
    top: TOUCH_HEIGHT / 2 - 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  thumb: {
    position: 'absolute',
    top: (TOUCH_HEIGHT - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.35)',
  },
});
