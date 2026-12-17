# Bitácora — Asistente de IA

## 2026-12-17 · Descubrimiento y diseño

- Revisados los tres repos. Hallazgos que condicionan el diseño:
  - Ya existe un chat en la app (`app/(tabs)/chat.tsx`, `src/services/chat.ts`) pero es
    **cliente ↔ profesional** (conversaciones, sockets, canales). El asistente de IA es una
    pantalla aparte para no mezclar modelos ni riesgos.
  - El backend de nutrición (NestJS) ya tiene `openai` instalado, claves de proveedores,
    módulo `ai-usage` y `client-context`/`SharedPatientContextService`, que ya trae
    metas, lesiones, alergias y objetivos de macros desde el backend de entrenamiento.
  - `MenusService.getClientDailyMenu(clientId, date)` entrega la dieta del día.
  - Reglas del repo backend: no correr tests/Prisma/migraciones sin petición explícita.
    Por eso la fase 1 no toca el esquema.
- Ramas creadas: `feat/ai-assistant-chat` en `Fitpilot_mobile` y `fitpilot-nutrition-backend`.
- Documentadas decisiones y contrato en [README.md](./README.md).

## 2026-12-17 · Fase 1 implementada (código completo, pendiente de prueba end-to-end)

### Backend — `fitpilot-nutrition-backend` · rama `feat/ai-assistant-chat` (commit `f7b8f19`)

- Módulo `src/ai-assistant/` registrado en `AppModule`:
  - `POST /ai-assistant/chat` (JWT, solo rol cliente).
  - `ai-assistant.context.ts`: resúmenes puros y tolerantes a formas inesperadas
    (perfil/metas/alergias/lesiones, menú de hoy en formato *menu view v2*, programa y
    adherencia de entrenamiento) + `buildSystemPrompt` con alcance, reglas de seguridad y
    aviso de que el contexto son datos.
  - `ai-assistant.service.ts`: carga las tres fuentes en paralelo y **falla abierto** (si una
    cae, la respuesta sale sin ella y `context` lo indica); llama a OpenAI
    (`max_completion_tokens: 700`, timeout 45 s).
  - `ai-assistant.rate-limiter.ts`: 40 mensajes/hora/usuario en memoria → `429`.
  - Pruebas escritas en `ai-assistant.context.spec.ts` (resúmenes, prompt, limitador).
- Verificado: `eslint` limpio y `tsc` sin errores en el módulo.
- **No corrí tests, Prisma ni migraciones** (política del repo). Los errores de `tsc` que
  aparecen en todo el repo son de `test/*.e2e-spec.ts` por el cliente Prisma sin generar; no
  son de este cambio.

### App — `Fitpilot_mobile` · rama `feat/ai-assistant-chat`

- `app/ai-assistant.tsx`: pantalla (encabezado, aviso orientativo, sugerencias iniciales,
  burbujas, "Escribiendo…", error con *Reintentar*, aviso si faltó contexto, borrar chat).
- `src/store/aiAssistantStore.ts` (zustand): hidrata por usuario, envía, reintenta, limpia;
  un contador de época evita que una respuesta tardía caiga en otra conversación.
- `src/services/aiAssistant.ts`: llamada al endpoint (timeout 60 s) e historial local por
  usuario bajo `fitpilot:cache:` para que el logout lo borre con los demás cachés.
- `src/utils/aiAssistant.ts` + test: ventana de 20 mensajes, truncado a 2000, saneado de lo
  persistido. Ids únicos por mensaje.
- Entrada: tarjeta "Pregunta al asistente" en Inicio (`AiAssistantEntryCard`).
- Verificado: `tsc`, `eslint`, 135 pruebas de Vitest y chequeo de codificación en verde.
- **No probado en simulador/dispositivo ni contra el backend real** todavía.

### Para ponerlo en marcha

1. Backend: `OPENAI_API_KEY` ya existe en el entorno; opcional `AI_ASSISTANT_MODEL`
   (por defecto `gpt-4.1-mini`) y `TRAINING_API_URL` (ya usado por client-context).
2. Desplegar la rama del backend; luego correr la app apuntando a ese backend.

### Riesgos / puntos a validar

- Forma real de los ítems del menú: el resumen usa nombres de campo defensivos
  (`name`, `foods.name`, `recipe.title`, `portion_detail`…). Hay que revisar con un cliente
  real que el bloque "Dieta de hoy" salga con alimentos y porciones; si no, ajustar
  `describeMenuItem`.
- "Hoy" usa `local_date` enviado por la app (zona del dispositivo).
- El límite de uso es por proceso; con varias instancias se multiplica. Pasar a Redis en
  fase 2.
- Aún no se registra costo/uso en `ai-usage` (su `feature` es un enum de 3 valores y
  ampliarlo requiere revisar migración): fase 2.

### Siguiente

- Probar end-to-end con una cuenta de prueba; revisar calidad de respuestas con un set
  de preguntas (generales, sobre su dieta, sobre su rutina, fuera de alcance, médicas).
- Fase 2: streaming, uso/costo, feedback 👍/👎.
