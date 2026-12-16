# Plan de depuración: pantalla congelada al conceder permisos de Health Connect (Android)

> **Estado: completado el 2026-12-15.** Se conserva como registro histórico y plantilla de depuración (reproducción A/B en emulador, trucos de logcat/ciclo de vida y entorno de build). El diagnóstico quedó **refutado tal cual** (H1: no hubo destrucción/recreación de la Activity; la cadena de `onActivityResult` nunca llega al registro de Expo en API 37) y el problema se resolvió con el arreglo del §2 más el vigilante de ciclo de vida. Resultados completos en [`informe-health-connect.md`](informe-health-connect.md).

> Caso origen: el 2026-12-15, en la cuenta de Laura Torres Camarillo (usuario 13 en
> producción), al configurar los permisos de Health Connect en Android la pantalla se quedó
> congelada como si los permisos no se hubieran activado, aunque sí se activaron.
> Ya existe una corrección aplicada sin commitear en este repo (ver §2). Este plan sirve para
> **confirmar o refutar el diagnóstico** reproduciendo el fallo en emulador y validando el
> arreglo, A/B contra la build sin corregir.

---

## 1. Prompt listo para copiar/pegar en el agente de Windows

```text
Trabaja en el repo Fitpilot_mobile de esta PC Windows (WSL 2, distro FitBite-Android).
Lee primero este archivo completo: plan-depuracion-health-connect-android.md

Objetivo: confirmar o refutar con evidencia de emulador + logcat el diagnóstico de la §3
sobre la pantalla congelada al conceder permisos de Health Connect en Android, y validar
la corrección de la §2. Sigue las fases de la §5 en orden y registra la evidencia en el
informe de la §7. No des por bueno el diagnóstico sin ejecutar la reproducción A/B
(sin arreglo vs. con arreglo): si alguna hipótesis rival de la §3 resulta ser la verdadera,
detente y repórtalo con la evidencia, sin inventar un arreglo nuevo.

Restricciones obligatorias:
- NO uses la cuenta real de Laura Torres Camarillo ni la cuenta compartida de revisión
  (app_store_test_account.md) para las pruebas: crea una cuenta desechable desde el flujo
  de registro dentro del emulador, o pide una cuenta de prueba dedicada.
- NO compiles el perfil `production` (consume versionCode remoto aunque el build falle)
  ni publiques OTA/store. Para el emulador usa el perfil `preview` (APK instalable).
- NO modifiques código salvo que una fase lo pida explícitamente (p. ej. instrumentación
  temporal de la build base, que debe quedar en una rama/commit separado y revertirse).
- Al terminar, deja `always_finishing_activities` en 0 y el emulador en estado limpio.
- Si el entorno no cumple la Fase 0, detente en el primer bloqueo real y repórtalo con el
  mensaje exacto; no instales toolchains nuevos sin avisar.
```

---

## 2. Corrección ya aplicada (a validar, no a re-escribir)

Cambios locales sin commitear al momento de redactar este plan:

| Archivo | Cambio |
|---|---|
| `modules/fitpilot-health/android/.../FitpilotHealthModule.kt` | Callback de respaldo que completa la petición pendiente si la Activity fue recreada; lanzamiento del diálogo en `Dispatchers.Main`; liberación de peticiones suspendidas viejas; error tipado si el diálogo no abre; logs `FitpilotHealth`. |
| `src/services/connectedHealth.ts` | Recuperación JS (solo Android): si la promesa nativa no resuelve y la app vuelve a primer plano, re-consulta los permisos al sistema; timeout de 120 s que resuelve con el estado fresco y libera la promesa serializada. |
| `app/profile/connected-health.tsx` | Recarga de permisos/summary al volver a primer plano. |
| `src/services/connectedHealth.test.ts` | 4 tests de la recuperación JS (pasan; `npm test` y `tsc` verdes en la Mac de origen). |

El fix Kotlin **no se ha compilado todavía** (la Mac de origen no tiene JDK): la Fase 4 es su
primera compilación real. Nota: el script de build local **aborta con cambios sin commitear**,
así que el agente deberá commitear el arreglo en una rama de trabajo (p. ej.
`fix/health-connect-permission-freeze`) para poder compilarlo; la build base se compila desde
el commit padre de ese arreglo.

---

## 3. Diagnóstico a confirmar o refutar

### Hipótesis principal (H1)

`requestPermissions()` en Kotlin espera el activity result del diálogo de Health Connect con
el launcher suspendido de Expo, registrado **sin callback de respaldo** (default NOOP). Si
Android destruye/recrea la Activity con el diálogo abierto, el registro de Expo desregistra
el callback principal en `ON_DESTROY`; al volver, el resultado queda huérfano en
`pendingResults` y la corrutina suspendida **nunca se reanuda**. Resultado: la promesa JS no
se resuelve jamás → en `health-setup.tsx` la pantalla completa de “Conectando…” sin salida, y
en `connectedHealth.ts` la promesa en vuelo nunca se limpia (`.finally` nunca corre), lo que
además envenena los reintentos en la misma sesión.

Secundario: el lanzamiento ocurría desde el hilo de la cola de módulos, no desde el hilo
principal como exige el registro (`@MainThread`).

### Hipótesis rivales a descartar con evidencia

| # | Hipótesis | Predicción observable | Cómo se descarta |
|---|---|---|---|
| H2 | La promesa sí resuelve, pero la re-consulta de permisos devuelve vacío (`getGrantedPermissions()` falla y cae a `emptySet()`). | La pantalla sale de “Conectando…” en segundos y muestra la tarjeta de permiso bloqueado; no hay congelamiento. | Si con “No mantener actividades” activado la pantalla **permanece** en “Conectando…” >15 s tras conceder, H2 queda descartada como causa del congelamiento. |
| H3 | El contrato/diálogo de Health Connect no devuelve resultado en esta versión de Android (bug del proveedor). | Congelamiento **aunque no se destruya** ninguna Activity (ajuste desactivado). | Si sin forzar recreación el flujo funciona, H3 se cae. |
| H4 | Muerte del proceso (no solo de la Activity) con el diálogo abierto —el analizador de Expo registraría un resultado huérfano distinto—. | En logcat: `ActivityManager: Process … has died` / `am_proc_died` y reinicio del contexto RN. | Revisar el logcat capturado; si el proceso muere, la capa JS tampoco rescata (JS muere con él) y al reabrir la app el estado se re-consulta: es un escenario distinto a H1 y debe reportarse aparte. |
| H5 | Solo es percepción: permisos concedidos por Ajustes de Health Connect no se reflejan porque la pantalla de perfil no recarga. | El spinner no aparece; solo filas “sin conceder” viejas. | Distinguir la pantalla afectada: en `health-setup` hay spinner de pantalla completa (H1/H2/H3); en perfil sin recarga sería H5. |

### Evidencia ya obtenida del servidor (2026-12-15, vía MCP SSH perfil `dev`)

- Laura (id 13) tiene **ambos** dispositivos: HealthKit sincroniza hoy (iPhone) y Health Connect
  sincronizó por última vez el 2026-12-12 03:22Z con `android_sdk: 37`, `missing_permissions: []`
  y los 16 permisos en su conexión.
- **Hoy (2026-12-15) no existe ningún sync run de `health_connect`**: el intento en Android
  nunca llegó al `POST /connected-health/sync`. Consistente con H1/H2 (la promesa no completó
  o completó vacía antes del sync), e incompatible con “los permisos no se concedieron”.
- El mismo dispositivo SDK 37 sincronizó bien antes → no es una falla determinista de versión;
  encaja con una pérdida intermitente del resultado (H1).

Lo que falta: evidencia del dispositivo (logcat) que ate el congelamiento a la
destrucción/recreación de la Activity. Eso es exactamente la reproducción A/B de la §5.

---

## 4. Entorno en esta PC (referencia, ver `ANDROID_LOCAL_BUILD.md`)

- WSL 2, distro `FitBite-Android`; repo en `/mnt/f/ale_o/Repos/Fit_Pilot_1.0/Fitpilot_mobile`.
- Toolchain fijado por `scripts/fitpilot-android-build.sh`: JDK 17, Android SDK 36,
  Build Tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, `pnpm` nativo de Linux.
- Validación: `wsl -d FitBite-Android -- bash -lc "fitpilot-android-build --check"`
- Build de prueba instalable (APK): perfil `preview` →
  `wsl -d FitBite-Android -- bash -lc "fitpilot-android-build preview"`
  (artefacto en `F:\FitPilot-Builds\android\preview\`, con SHA-256 impreso).
- Package: `com.fitpilot.mobile`. Ojo: `preview` apunta a las APIs de producción
  (`nutrition-api.fitpilot.fit`), por eso la cuenta debe ser desechable.
- Emulador: preferir AVD en el host Windows (Android Studio, aceleración WHPX) o en WSL si
  hay virtualización anidada disponible (`/dev/kvm`). Imagen **Google Play** (no AOSP puro),
  API 34+ (Health Connect integrado; la API exacta no es crítica porque la ruta de Expo
  afectada es la misma en API 34–36).

---

## 5. Plan de ejecución

### Fase 0 — Entorno (bloqueante)

```powershell
wsl -d FitBite-Android -- bash -lc "fitpilot-android-build --check"
wsl -d FitBite-Android -- bash -lc "emulator -list-avds; adb devices"
```

- Crear/arrancar un AVD API 34+ Google Play; verificar `adb devices` lo lista como `device`.
- Verificar que Health Connect existe en el emulador: `adb shell pm list packages | grep healthdata`
  (en API 34+ es del sistema; si falta, instalarlo desde Play Store del emulador).
- Si el emulador corre en el host Windows y `adb` de WSL no lo ve, resolver el puente
  (puerto 5555 / `adb connect`) antes de seguir. **Si no hay emulador funcional, detenerse aquí
  y reportar.**

### Fase 1 — Verificar que el checkout tiene el arreglo

```bash
grep -rn "requestNativePermissionsWithRecovery" src/services/connectedHealth.ts
grep -rn "pendingPermissionRequest" modules/fitpilot-health/android/ app/profile/connected-health.tsx
```

- Si las marcas no están, el checkout de Windows no tiene el arreglo: **detenerse** y pedir
  sincronización (push/pull de la rama) en vez de depurar código viejo.
- Confirmar `git status` limpio o commitear el arreglo en la rama de trabajo indicada en §2
  (el script de build lo exige). Anotar hash del commit del arreglo y de su padre (base).

### Fase 2 — Reproducción A/B: build base (sin arreglo)

1. Compilar `preview` desde el commit padre (sin el arreglo) e instalar:
   `adb install -r <apk-preview>`
2. Arrancar captura de logcat a archivo (terminal separada o en segundo plano):
   ```bash
   adb logcat -c
   adb logcat -s FitpilotHealth:D ReactNativeJS:V ActivityManager:I AndroidRuntime:E *:S > log-base.txt
   ```
   (En la build base no habrá tags `FitpilotHealth`: se buscan eventos del ciclo de vida.)
3. Forzar la condición de H1:
   ```bash
   adb shell settings put global always_finishing_activities 1   # "No mantener actividades"
   ```
4. En el emulador: registrar una cuenta desechable hasta llegar a la pantalla
   “Activa salud conectada” (o ir a Perfil → Salud conectada), tocar **Conectar**,
   conceder permisos en el diálogo del sistema y volver a la app.
5. Criterio de reproducción (anotar hora y adjuntar extracto de log):
   - [ ] La pantalla permanece en “Conectando…” **>15 s** después de conceder y volver.
   - [ ] El logcat muestra destrucción/recreación (p. ej. actividad finalizada / proceso
         recreado) **durante** el diálogo abierto, y ninguna línea de finalización de la
         petición de permisos.
   - [ ] Los permisos **sí** están concedidos en el sistema: forzar cierre, reabrir la app y
         entrar a Perfil → Salud conectada → la lista muestra los permisos activos
         (esto separa H1 de “el usuario no concedió nada”).
6. Repetir la misma prueba con `always_finishing_activities 0`:
   - [ ] Debe funcionar normal (descarta H3) o congelarse igual (señalar H3/H4 y parar).

### Fase 3 — Instrumentación mínima solo si la Fase 2 no distingue H1 de H2/H4

Si la evidencia es ambigua, añadir **solo en una rama temporal** logs `Log.d` en
`requestHealthConnectPermissions()` (entrada, lanzamiento, reanudación tras `launch`,
conteo de `permissionStatus`) sobre la base, recompilar `preview`, repetir la Fase 2 y
conservar los logs como evidencia. Esa instrumentación no se mezcla con el arreglo.

### Fase 4 — Validación del arreglo

1. Compilar `preview` desde el commit del arreglo (esta es además su **primera compilación
   Kotlin real**: si falla, reportar el error de `kotlinc`/Gradle exacto y detenerse).
2. Instalar con `adb install -r` sobre la misma instalación (conserva sesión).
3. Repetir la Fase 2 completa (con `always_finishing_activities 1`) **3 veces**:
   - [ ] La UI avanza en ≤ unos segundos tras volver del diálogo, sin congelamiento.
   - [ ] El logcat muestra el rescate: `health permissions dialog closed` (ruta normal),
         `health permissions fallback result` (ruta con recreación) o avance por la
         recuperación JS ~1,5 s tras volver a primer plano con
         `permissionStatus granted=16 …` detrás.
   - [ ] El sync llega al backend: el estado “Última lectura” de la pantalla se actualiza
         (si el agente tiene acceso al MCP SSH, puede confirmar el sync run del usuario de
         prueba; nunca consultar/modificar datos de Laura).
4. Regresiones obligatorias (ajuste de recreación en 0 salvo donde se indique):
   - [ ] Flujo normal conceder-todo (sin forzar recreación).
   - [ ] **Denegar** los permisos en el diálogo → debe mostrarse el bloqueo accionable, no un spinner.
   - [ ] Conceder solo un subconjunto → aviso de permisos parciales (perfil) sin congelar.
   - [ ] Concederlos desde la app de Health Connect (botón “Abrir Health Connect”) y volver →
         la pantalla de perfil los muestra activos (cubre H5).
5. Limpieza: `adb shell settings put global always_finishing_activities 0`, cerrar captura
   de logcat, desinstalar la app del emulador si se creó cuenta desechable en él.

### Fase 5 — Cierre

Completar la tabla de la §6 y redactar el informe de la §7. No publicar nada.

---

## 6. Matriz de decisión (qué concluye cada resultado)

| Resultado en emulador | Conclusión |
|---|---|
| Base + recreación forzada congela; logcat muestra recreación con el diálogo abierto; base sin forzar funciona; arreglo rescata en los 3 intentos | **H1 confirmada.** El diagnóstico era correcto; proceder a publicar (OTA por la capa JS + build nativa en la siguiente release). |
| Base congela incluso sin forzar recreación | H3 (proveedor/contrato en esta API) pasa a ser la causa probable; el arreglo JS puede mitigar, pero hay que abrir investigación del contrato de permisos en esa API antes de publicar. |
| Base no congela ni forzando recreación | H1 no reproduce en emulador: puede depender del OEM/memoria del dispositivo real. No declarar falso el diagnóstico; pedir logcat de un físico (idealmente el modelo de Laura) con la build instrumentada de la Fase 3. |
| La UI sale del spinner y muestra “sin permisos” pese a haber concedido (en ambas builds) | H2: falla la re-consulta `getGrantedPermissions()` en ese entorno; investigar esa llamada (bind/token) antes que el ciclo de vida. |
| `am_proc_died` en el log durante el diálogo | H4: muerte de proceso; la defensa válida es la re-consulta al reabrir (ya cubierta en frío al montar pantallas), pero el rescate en caliente no aplica: reportarlo como variante distinta. |

---

## 7. Entregable esperado del agente

Un informe breve (`informe-health-connect.md` en la raíz del repo o donde se indique) con:

1. Entorno usado: AVD (API, imagen, aceleración), hashes de commit base y arreglo, SHA-256 de
   ambos APK `preview`.
2. Tabla de la Fase 2 y Fase 4 con ✅/❌ por criterio y hora de cada corrida.
3. Extractos de logcat relevantes (líneas completas, con timestamps) de: reproducción base,
   control sin recreación, y rescate con arreglo.
4. Veredicto por hipótesis (H1–H5) según la matriz de la §6.
5. Problemas de entorno encontrados (si los hubo) y cualquier cambio dejado en el árbol
   (ramas/commits creados), para que un humano decida la publicación.
