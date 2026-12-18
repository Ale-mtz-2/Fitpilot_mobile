import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import type { ReviewComment } from '../../types/progressMedia';
import { angleDegrees, containFrame, projectPoint } from '../../utils/progressMedia';

type DrawingOverlayProps = {
  comments: ReviewComment[];
  box: { width: number; height: number };
  videoAspect: number | null;
  /** Colour by tag when the shape brings none. */
  colorForComment: (comment: ReviewComment) => string;
};

/**
 * Líneas y ángulos que dibujó el entrenador, encima del video. Los puntos vienen
 * normalizados (0-1) al cuadro del video, así que se proyectan al área real con `contain`.
 */
export const DrawingOverlay = ({ comments, box, videoAspect, colorForComment }: DrawingOverlayProps) => {
  if (comments.length === 0 || box.width <= 0 || box.height <= 0) {
    return null;
  }
  const frame = containFrame(box, videoAspect);

  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={box.width} height={box.height}>
      {comments.map((comment) =>
        (comment.drawing?.shapes ?? []).map((shape, index) => {
          const color = shape.color ?? colorForComment(comment);
          const points = shape.points.map((point) => projectPoint(point, frame));
          const key = `${comment.id}-${index}`;

          if (shape.type === 'angle' && points.length >= 3) {
            const [a, vertex, b] = points;
            // Measured on the projected points, so a non-square video keeps its real angle.
            const degrees = angleDegrees(a, vertex, b);
            const label = `${degrees}°`;
            const labelWidth = 12 + label.length * 8;
            return (
              <G key={key}>
                <Polyline
                  points={`${a.x},${a.y} ${vertex.x},${vertex.y} ${b.x},${b.y}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Circle cx={vertex.x} cy={vertex.y} r={5} fill={color} stroke="#ffffff" strokeWidth={1.5} />
                <Rect
                  x={vertex.x + 10}
                  y={vertex.y - 24}
                  width={labelWidth}
                  height={20}
                  rx={10}
                  fill="rgba(5, 11, 22, 0.75)"
                />
                <SvgText
                  x={vertex.x + 10 + labelWidth / 2}
                  y={vertex.y - 10}
                  fill="#ffffff"
                  fontSize={12}
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {label}
                </SvgText>
              </G>
            );
          }

          if (points.length >= 2) {
            const [start, end] = points;
            return (
              <G key={key}>
                <Line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={color}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
                <Circle cx={start.x} cy={start.y} r={4} fill={color} />
                <Circle cx={end.x} cy={end.y} r={4} fill={color} />
              </G>
            );
          }
          return null;
        }),
      )}
    </Svg>
  );
};
