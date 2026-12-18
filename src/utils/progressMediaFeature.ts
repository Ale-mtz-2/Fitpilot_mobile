// Fotos de progreso y videos de técnica quedan ocultos hasta que su API esté en producción.
// Se activan con EXPO_PUBLIC_PROGRESS_MEDIA_ENABLED=true en el perfil de EAS o en .env.
// Expo inserta el valor al compilar, por eso se lee con el nombre completo.
export const PROGRESS_MEDIA_ENABLED = process.env.EXPO_PUBLIC_PROGRESS_MEDIA_ENABLED === 'true';
