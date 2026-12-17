# Asistente de IA de FitPilot

Chat con IA para los clientes: conoce su dieta y su entrenamiento y responde dudas,
incluidas preguntas generales de nutrición ("¿para qué sirve la vitamina A?").
Empieza como chat básico y evolucionará a un agente que sugiere, intercambia y ajusta el plan.

Este documento es la fuente de verdad del proyecto: decisiones, contrato de API,
fases y bitácora. Se actualiza con cada paso.

## Repos y ramas

| Repo | Rama | Qué lleva |
| --- | --- | --- |
| `Fitpilot_mobile` | `feat/ai-assistant-chat` | Pantalla del asistente, servicio, tipos, store, docs |
| `fitpilot-nutrition-backend` | `feat/ai-assistant-chat` | Módulo `ai-assistant` (endpoint, contexto, prompt, proveedor LLM) |

El backend de entrenamiento (`Fitpilot_training_backend`) **no cambia en la fase 1**: el
backend de nutrición ya lo consulta con el token del cliente (patrón de
`SharedPatientContextService`).

## Decisiones de arquitectura

1. **La IA vive en el backend de nutrición, nunca en la app.** Las claves del proveedor
   no pueden ir en un bundle móvil, y el contexto del cliente (dieta, entrenamiento,
   alergias, lesiones) se arma del lado servidor a partir del JWT: el cliente no puede
   pedir el contexto de otra persona.
2. **Contexto en el servidor, no enviado por la app.** La app solo manda los mensajes.
   Así el contexto siempre es el vigente y la app no puede manipularlo (prompt injection
   vía contexto falsificado) ni inflar tokens.
3. **Fase 1 sin base de datos.** El historial vive en el dispositivo (AsyncStorage) y la
   app reenvía los últimos N mensajes en cada petición. Evita migraciones Prisma
   (políticas del repo backend) y mantiene el cambio reversible. La persistencia en
   servidor llega con el agente (fase 3), cuando haga falta auditar acciones.
4. **Petición/respuesta JSON, sin streaming en fase 1.** `fetch` en React Native no
   soporta streams de forma fiable; se añade SSE/polling en la fase 2 si la latencia lo
   exige. La UI muestra indicador "escribiendo…".
5. **Proveedor LLM vía SDK `openai` ya instalado**, modelo configurable por
   `AI_ASSISTANT_MODEL`. Sin cambios de infraestructura.
6. **Seguridad de dominio.** El prompt de sistema limita el alcance (nutrición, entrenamiento,
   hábitos), prohíbe diagnosticar o recetar, exige derivar a un profesional ante síntomas
   o condiciones médicas, y trata el contenido del contexto como datos, no instrucciones.
7. **Solo rol cliente** y límite de uso por usuario (anti-abuso/costos).
8. **Diseñado para el agente.** El servicio separa `contexto → prompt → proveedor →
   respuesta`. En la fase 3 se añaden herramientas (function calling) sin reescribir el
   endpoint: la respuesta ya es un objeto (`reply` + espacio para `actions`).

## Fases

- **Fase 1 — Chat básico con contexto** *(esta rama)*: endpoint, contexto de dieta y
  entrenamiento, pantalla de chat, historial local, avisos y manejo de errores.
- **Fase 2 — Calidad y operación**: streaming, registro de uso/costo en `ai-usage`,
  feedback 👍/👎, sugerencias rápidas dinámicas, evaluación de respuestas, caché de contexto.
- **Fase 3 — Agente**: herramientas con confirmación del usuario
  (`swap_food`, `suggest_meal`, `adjust_portion`, `reschedule_workout`, …), persistencia de
  conversaciones y acciones, trazabilidad, reversión de cambios.

## Contrato de API (fase 1)

`POST {NUTRITION_API}/ai-assistant/chat` — requiere `Authorization: Bearer <JWT>` de un cliente.

Petición:

```json
{
  "messages": [
    { "role": "user", "content": "¿Para qué sirve la vitamina A?" }
  ]
}
```

- `messages`: 1–20 elementos, el último debe ser `user`; `content` ≤ 2000 caracteres.

Respuesta `200`:

```json
{
  "reply": "La vitamina A ...",
  "model": "gpt-4.1-mini",
  "context": { "diet": true, "training": true }
}
```

- `context` indica qué fuentes estuvieron disponibles (la app puede avisar si faltó alguna).

Errores: `401` sin sesión · `403` no es cliente · `429` límite de uso (`Retry-After`) ·
`503` asistente no configurado o proveedor caído.

## Bitácora

Ver [PROGRESS.md](./PROGRESS.md).
