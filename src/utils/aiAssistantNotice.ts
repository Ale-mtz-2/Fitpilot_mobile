/**
 * The AI notice of a conversation with the copilot. The short one opens the
 * conversation and scrolls away with it; the full one comes back with a tap
 * on the IA tag of the header. Once the client shares the conversation with
 * their professional, neither says that the team does not see it.
 */
export const describeAiAssistantNotice = (shared: boolean) => ({
  short: shared
    ? 'Respuestas con IA, orientativas. Compartiste este chat con tu profesional y nada cambia en tu plan hasta que lo confirmas.'
    : 'Respuestas con IA, orientativas. Tu equipo no ve este chat y nada cambia en tu plan hasta que lo confirmas.',
  full: [
    'Las respuestas las escribe una IA con lo que sabe de tu dieta y tu entrenamiento. Son orientativas y no sustituyen a tu profesional de salud.',
    shared
      ? 'Compartiste esta conversación con tu profesional: puede leer los mensajes nuevos.'
      : 'Tu equipo no ve este chat, salvo que decidas compartirlo.',
    'El asistente solo propone cambios: nada cambia en tu plan hasta que lo confirmas.',
  ].join('\n\n'),
});
