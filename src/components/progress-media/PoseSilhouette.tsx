import React from 'react';
import Svg, { Path } from 'react-native-svg';
import type { PhotoPose } from '../../types/progressMedia';

// Siluetas guía para alinear el cuerpo en el mismo encuadre en cada check-in. Coordenadas en
// una caja de 100 × 200.
const PATHS: Record<PhotoPose, string> = {
  front:
    'M50 8c7 0 12 6 12 13s-5 13-12 13-12-6-12-13 5-13 12-13zM34 40h32c6 0 10 4 11 10l6 46c1 4-2 6-5 6-3 0-5-2-5-5l-5-38v52l4 70c0 5-3 8-7 8s-7-3-7-8l-4-62h-8l-4 62c0 5-3 8-7 8s-7-3-7-8l4-70V59l-5 38c0 3-2 5-5 5-3 0-6-2-5-6l6-46c1-6 5-10 11-10z',
  side:
    'M52 8c7 0 11 6 11 13s-4 13-11 13-12-6-12-13 5-13 12-13zM44 40h14c6 0 9 4 9 10v44c0 3-2 5-4 5l-2 4v44l2 38c0 5-3 8-7 8s-7-3-7-8l-2-40-2 40c0 5-3 8-7 8s-6-3-6-8l1-38v-44l-1-4c-3-1-4-3-4-6V50c0-6 4-10 10-10z',
  back:
    'M50 8c7 0 12 6 12 13s-5 13-12 13-12-6-12-13 5-13 12-13zM34 40h32c6 0 10 4 11 10l6 46c1 4-2 6-5 6-3 0-5-2-5-5l-5-38v52l4 70c0 5-3 8-7 8s-7-3-7-8l-4-62h-8l-4 62c0 5-3 8-7 8s-7-3-7-8l4-70V59l-5 38c0 3-2 5-5 5-3 0-6-2-5-6l6-46c1-6 5-10 11-10zM50 44v52',
};

type PoseSilhouetteProps = {
  pose: PhotoPose;
  width: number;
  height: number;
  color: string;
  /** Outline for the camera guide; filled for an empty photo slot. */
  variant?: 'outline' | 'fill';
  opacity?: number;
};

export const PoseSilhouette = ({
  pose,
  width,
  height,
  color,
  variant = 'outline',
  opacity = 1,
}: PoseSilhouetteProps) => (
  <Svg width={width} height={height} viewBox="0 0 100 200" opacity={opacity} pointerEvents="none">
    <Path
      d={PATHS[pose]}
      fill={variant === 'fill' ? color : 'none'}
      stroke={color}
      strokeWidth={variant === 'outline' ? 1.6 : 0}
      strokeDasharray={variant === 'outline' ? '4 3' : undefined}
      strokeLinejoin="round"
    />
  </Svg>
);
