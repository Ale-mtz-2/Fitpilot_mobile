import React from 'react';
import { Stack } from 'expo-router';
import { ProtectedRoute } from '../../src/components/common';

// Fotos de progreso y videos de técnica. Las rutas coinciden con los deepLinks que manda el
// backend en las notificaciones (/progress/checkins/:id, /progress/technique/:id).
export default function ProtectedProgressLayout() {
  return (
    <ProtectedRoute>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="checkin" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="checkins/[id]" />
        <Stack.Screen name="compare" />
        <Stack.Screen name="technique/new" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="technique/[id]" />
      </Stack>
    </ProtectedRoute>
  );
}
