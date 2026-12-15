# Informe de depuración: pantalla congelada al conceder permisos de Health Connect (Android)

Fecha: 2026-12-15 · Plan: `plan-depuracion-health-connect-android.md` (`origin/fix/health-connect-permission-freeze`)
**Veredicto: H1 refutada tal cual en este entorno (Fases 2/3/3c). Fase 4 ejecutada a petición posterior: el §2 solo rescata al conceder, pero denegar queda en spinner hasta el timeout; la corrección adicional del vigilante de ciclo de vida (portada a esta rama) completa ambos casos en segundos en el emulador. Fuera del clon temporal de trabajo no se modificó código de la app salvo esa corrección ya portada.**

---

## 1. Entorno usado

| Elemento | Valor |
|---|---|
| Host / WSL | Windows 11, WSL 2 distro `FitBite-Android` (JDK 17, SDK 36, NDK 27.1.12297006, pnpm nativo) |
| AVD | `Medium_Phone_API_37.0` en host Windows (WHPX): API 37, imagen `google_apis_playstore` x86_64, 1080×2400 @420 |
| Health Connect | `com.google.android.healthconnect.controller` presente (integrado en API 34+) |
| Checkout principal | `codex/security-hardening-2026-10-28` (a6ab88b) **sin el arreglo §2** y con cambios sin commitear ajenos (no tocados) |
| Rama del arreglo | `origin/fix/health-connect-permission-freeze`, commit arreglo `21d4ed4`, padre/base `5b60583` |
| Espacio de build | Clon limpio en ext4 `~/fitpilot-build/hc-debug` (el worktree de Windows no sirve para git de WSL; el árbol principal está sucio y el script aborta) |
| Perfil de build | `preview` local con EAS (sin `production`, sin OTA/store) |
| Cuenta de prueba | Desechable creada por el usuario en el emulador (flujo de registro). No se usó la cuenta de Laura ni la de revisión |

### APKs `preview` generadas (SHA-256)

| Build | Commit | Archivo | SHA-256 |
|---|---|---|---|
| Base (sin arreglo) | `5b60583` | `F:\FitPilot-Builds\android\preview\build-1797360907811.apk` | `92cd435c6e174ccbc90262e1bb39ff52b8a845245fbbc5899a935956c151c650` |
| Arreglo §2 (no instalada) | `21d4ed4` | `F:\FitPilot-Builds\android\preview\build-1797361343493.apk` | `68499cd0c55268839ee4c604d15724148fd4088ecd159b5f744a4197e6f08bc1` |
| Base instrumentada (Fase 3) | `60da0d1` sobre `5b60583` (solo clon WSL) | `F:\FitPilot-Builds\android\preview\build-1797363177104.apk` | `e5ecf44f4dd30cb08f95d37f89737b068587d538f045890c146d470823ffd5b6` |

| Base + registro Expo instrumentado (Fase 3b) | `e20ed1b` (clon WSL) | `build-1797364721122.apk` | `b61ac61d39ecc0e814aee613c6742c435e59d46cfa91746e8bf5a2b8ded49e3c` |
| Base + registro + RN instrumentados (Fase 3c) | `b92833a` (clon WSL) | `build-1797365773008.apk` | `8ff61aa0546547110423b3771ee0b380d666ced56b13f9a283009bafb592d894` |
| Ídem + wrapper Expo instrumentado | `c65a4e3` (clon WSL) | `build-1797366638814.apk` | `8018b842a6981f7cf78c8bfd04964445b41862a8a8f5121541c38ae2e7d28c7e` |
| Ídem + override en `MainActivity` | `13f21ed` (clon WSL) | `build-1797367952564.apk` | `b5493089907b384bfc7cd608b2ecc0e7c596880f8d999f54a0a09360e9b02061` |

Copias en `.artifacts/android/hc-debug/apks/` (`hc-base-5b60583-preview.apk`, `hc-fix-21d4ed4-preview.apk`, `hc-instrumented-base-preview.apk`, `hc-reginstr-preview.apk`, `hc-rninstr-preview.apk`, `hc-wrapperinstr-preview.apk`, `hc-maininstr-preview.apk`).
Nota: el Kotlin del arreglo **sí compiló** (primera compilación real, sin errores); no se instaló por la condición de parada.

---

## 2. Resultados por fase

### Fase 2 — Reproducción base (sin arreglo)

| Criterio | Corrrida af=1 (health-setup) | Corrida af=0 (control, perfil) |
|---|---|---|
| Pantalla en “Conectando…”/busy >15 s tras conceder | ✅ 13:12:52 tap → 13:13:51 (+29 s) spinner completo; seguía al forzar cierre ~100 s después | ✅ Botones en busy a los +44 s y +59 s tras el *Allow* de datos pasados; “Última lectura” sin actualizar |
| Logcat muestra destrucción/recreación durante el diálogo | ❌ **No**: solo `PAUSED`; sin `STOP`/`DESTROY`/`CREATE`; mismo PID y mismo `ActivityRecord` | ❌ **No**: idéntico patrón (solo pausa + resume) |
| Ninguna línea de finalización de la petición | ✅ (sin tags en la base; ver instrumentada) | ✅ |
| Permisos sí concedidos en el sistema | ✅ Tras reabrir: Perfil → Salud conectada = **16 de 16 activos** | ✅ (los grants persistieron; verificados en Ajustes HC/Allowed access) |

Evento clave en ambas corridas: el framework **sí entregó** el resultado a la Activity
(`wm_on_activity_result_called … ACTIVITY_RESULT`) y aun así la promesa JS nunca completó.

### Fase 3 — Instrumentación (base + solo `Log.d`, rama temporal del clon)

Build instrumentada instalada con `-r` sobre la base (misma firma). Corrida af=1 desde Perfil → “Conectar permisos”:

```text
12-15 19:35:42.070 6163 6285 D FitpilotHealth: HCDBG requestPermissions entry
12-15 19:35:42.071 6163 6285 D FitpilotHealth: HCDBG requestPermissions pre-check granted=0 missing=16
12-15 19:35:42.071 6163 6285 D FitpilotHealth: HCDBG before launchSuspending missing=16
12-15 19:35:57.523 6163 6163 I wm_on_activity_result_called: [247462848,com.fitpilot.mobile.MainActivity,ACTIVITY_RESULT]
12-15 19:35:58.306 6163 6285 D FitpilotHealth: HCDBG permissionStatus granted=16 missing=0
```

- **No existe** la línea `HCDBG after launchSuspending returned` en todo el log: `permissionsLauncher.launch(...)` (variante suspending de Expo) **nunca retornó**, pese a que el `permissionStatus` posterior (llamada independiente) devuelve 16/16.
- La UI quedó en busy (`isRequesting`) a los +20 s (captura `instr-af1-after-pastdata-plus20s.png`).
- Ciclo de vida (buffer `events`): `wm_pause_activity` 19:35:42.088 → `wm_resume_activity`/`wm_on_activity_result_called` 19:35:57.52 → `wm_on_resume_called`. **Sin** `wm_stop_activity`, `wm_destroy_activity` ni nuevo `wm_create_activity`; mismo PID 6163 y mismo record 247462848.

### Fase 4 — Validación del arreglo §2 y corrección del vigilante

Ejecutada a petición del usuario tras la Fase 3c (APKs `21d4ed4` del §2 y `20eb334` = §2 + vigilante de ciclo de vida en el clon; esta última se porta a la rama, ver abajo).

| Caso (af=1, emulador API 37) | §2 solo (`21d4ed4`) | §2 + vigilante (`20eb334`) |
|---|---|---|
| Conceder todo | ✅ Alerta “Permisos actualizados” a los +5 s (vía recuperación JS al volver a primer plano; sin logs de cierre del *deferred* nativo) | ✅ Botones habilitados a los +5 s; `permissionStatus granted=16` |
| Denegar (“Don’t allow”) | ❌ Spinner/busy a los +20 s y +59 s (la recuperación JS no resuelve con 0 concedidos; quedaba el timeout de 120 s) | ✅ Botones habilitados a los +5 s, sin congelamiento |
| Procesos/Activities | Sin muerte de proceso en ningún caso (H4 ya descartada) | Ídem |

Nota de atribución: en las corridas del vigilante no se observó su línea de log (`resume watcher completing…`) ni la de cierre del *callback* (`dialog closed`/`fallback`), pero el resultado observable es el criterio de la Fase 4: ambas rutas (conceder/denegar) completan en segundos. El intento alternativo con *launcher* de AndroidX registrado en tiempo de petición se descartó con evidencia: `IllegalStateException: LifecycleOwner … attempting to register while current state is RESUMED` (y, vía la rama `requestPermissions` del registro, auto-denegación instantánea de HC). La corrección que se porta es solo el vigilante (`ON_PAUSE→ON_RESUME` + gracia de 1,2 s → completa el *deferred*; el `permissionStatus` posterior re-consulta al sistema), manteniendo intactos el *fallback* y la recuperación JS del §2.

---

## 3. Extractos de logcat relevantes (timestamps del dispositivo)

Base af=1 (health-setup), `logs/log-base-af1.txt` + `logs/events-base-af1.txt`:

```text
12-15 19:12:52.928 I ActivityTaskManager: START u0 {act=android.content.pm.action.REQUEST_PERMISSIONS … GrantPermissionsActivity} … (rr=159950363)
12-15 19:12:53.438 I ActivityTaskManager: START u0 {act=android.health.connect.action.REQUEST_HEALTH_PERMISSIONS … PermissionsActivity}
12-15 19:12:52.951 W unknown:BridgelessReact: ReactHost{0}.onHostPause(activity)
12-15 19:13:25.151 I wm_resume_activity: [0,159950363,7,com.fitpilot.mobile/.MainActivity]
12-15 19:13:25.154 I wm_on_activity_result_called: [159950363,com.fitpilot.mobile.MainActivity,ACTIVITY_RESULT]
12-15 19:13:25.156 I wm_on_resume_called: […RESUME_ACTIVITY…]
```

Base af=0 (control), `logs/events-base-af0.txt`: pausa 19:18:51.599 → resume/result 19:19:32.518, mismo PID/record, sin stop/destroy.

En ninguna corrida hay `am_proc_start`/`am_proc_died` del proceso de FitPilot durante el diálogo (H4 descartada).

---

## 4. Veredicto por hipótesis (§3/§6)

| Hipótesis | Veredicto | Evidencia |
|---|---|---|
| **H1** (destrucción/recreación de la Activity huérfana el resultado vía `ON_DESTROY`) | **Refutada tal cual en este entorno** | Sin `STOP`/`DESTROY`/`CREATE` en af=1 ni af=0 (las actividades del sistema son translúcidas/bottom-sheet: la de FitPilot queda solo pausada); el resultado llegó a `onActivityResult` y aun así congeló. |
| **H2** (promesa resuelve pero re-consulta vacía) | Refutada | No hay tarjeta de bloqueo en segundos; la re-consulta devuelve 16/16 y la pantalla de perfil lee datos tras reabrir. |
| **H3** (el contrato/diálogo no devuelve resultado en esta versión) | **Predicción confirmada, mecanismo distinto**: congela también sin forzar recreación (af=0), pero el proveedor **sí** devuelve (grants persisten, resultado entregado al framework). El fallo está en el camino *suspending* del registro de Expo (`launchSuspending` nunca retorna), no en el proveedor. Según §6, toca investigar ese camino antes de publicar confiando solo en H1. |
| **H4** (muerte de proceso) | Refutada | Mismo PID toda la corrida; sin `am_proc_died`. |
| **H5** (solo percepción sin recarga) | Refutada | Spinner/busy real y prolongado; permisos 16/16 tras reabrir. |

Mecanismo acotado (sin instrumentar expo-modules-core): con la Activity solo pausada, el *dispatch* del registro de Expo no reanuda la corrutina suspendida (coherente con un consumo por la vía *fallback/pendingResults* que exige `ON_START`, que nunca llega porque no hay `STOP`). El arreglo §2 ataca precisamente este síntoma por dos vías (callback *fallback* en Kotlin + recuperación JS al volver a primer plano), pero **no se validó** por la condición de parada.

---

## 5. Problemas de entorno y cambios dejados

Entorno (documentados para poder repetir la Fase 4 si se decide):

- El checkout principal **no** tenía el arreglo ni el plan; se obtuvo de `origin/fix/health-connect-permission-freeze` tras `git fetch --all`.
- `emulator` no existe en el SDK de WSL (sin `/dev/kvm`); se usaron AVD del host Windows. El `adb` de WSL no ve el emulador del host: todo el dispositivo se manejó con `adb.exe` de Windows.
- Builds EAS locales: `expo-doctor` abortaba → se usó el *skip* oficial `EAS_BUILD_DISABLE_EXPO_DOCTOR_STEP=1`; mismatch de fingerprint local/interno → se convirtió el `throw` en *warning* **solo en la caché npx del plugin** (`~/.npm/_npx/36e7…/expoUpdates.js`, fuera del repo).
- Las builds en segundo plano del harness morían a mitad de Gradle (`Build cancelled`/`Broken pipe` en el daemon): se lanzaron **desacopladas** con `Start-Process` (logs en `.artifacts/android/hc-debug/logs/`). RAM: emulador apagado durante builds y `org.gradle.workers.max=4` en `~/.gradle/gradle.properties`.
- `pm clear` del controlador HC **no** revoca grants; la revocación se hizo por GUI (Ajustes HC → FitPilot → *Allow all* off → *Remove all*), conservando la sesión.

Cambios dejados (nada en el árbol principal salvo este informe y `.artifacts/` ignorado):

- Clon WSL `~/fitpilot-build/hc-debug` en rama local `hc-instrumentation-base` @ `60da0d1` (instrumentación temporal; **no** pusheada ni mezclada con el arreglo).
- Scripts de build en `/tmp/fitpilot-android-build-hc.sh` y `/tmp/hc-build-run.sh` (copias fuera del repo); `launch-hc-build.ps1` y `hc-tap.ps1` en `.artifacts/android/hc-debug/`.
- APKs base/fix/instrumentada en `F:\FitPilot-Builds\android\preview\` (y copia en `.artifacts/android/hc-debug/apks/`).
- Emulador: quedó con la app instrumentada instalada y los permisos revocados (0/16) a la espera de decisión; `always_finishing_activities` devuelto a **0**. Logs y capturas en `.artifacts/android/hc-debug/logs|screens/`.

**Decisión (2026-12-15, usuario): parar aquí y abrir investigación específica de Expo, sin ejecutar la Fase 4.** La validación del arreglo §2 queda pendiente de esa investigación; el APK `21d4ed4` compilado queda disponible en `F:\FitPilot-Builds\android\preview\build-1797361343493.apk` por si se decide retomarla. A petición posterior del usuario se pusheó este informe a la rama y se ejecutó la Fase 3b de arriba (instrumentación de `dispatchResult`); la Fase 4 sigue sin ejecutarse.

### Fase 3b — Instrumentación del registro de Expo (`dispatchResult`)

Build base + logs del módulo (`60da0d1`) + **parche pnpm temporal a expo-modules-core** (`patches/expo-modules-core.patch`, rama `hc-instrumentation-registry` @ `e20ed1b` en el clon WSL; **no** mezclado con el arreglo), APK `b61ac61d39ecc0e814aee613c6742c435e59d46cfa91746e8bf5a2b8ded49e3c`. Corrida af=1 desde Perfil → “Conectar permisos” (logs en `.artifacts/android/hc-debug/logs/log-reginstr-af1.txt`):

```text
12-15 20:04:29.732 FitpilotHealth: HCDBG requestPermissions pre-check granted=0 missing=16
12-15 20:04:29.733 ActivityResultRegistry: HCDBGReg launch key=AppContext_rq#4 inputSize=16
12-15 20:04:46.497 ActivityResultRegistry: HCDBGReg manager onHostResume activity=MainActivity state=STARTED
12-15 20:04:47.198 FitpilotHealth: HCDBG syncRange entry
12-15 20:04:49.511 FitpilotHealth: HCDBG syncRange exit summaries=30
```

- **Nunca** se loguean `manager onActivityResult`, `dispatchResult` ni ningún flujo (`FLOW1/2/3`) de `doDispatch`: el resultado **no entra** al registro de Expo, aunque el framework sí llamó a `MainActivity.onActivityResult` (`wm_on_activity_result_called` 20:04:46.497) y la vía de lifecycle sí funciona (`onHostResume` del manager a los 46.497). Sin `HCDBGReg register` en la ventana (ocurre al arrancar, antes de limpiar el log) ni `ON_START`/`ON_DESTROY` del observer; el ciclo de vida (`events-reginstr-af1.txt`) es pausa→resume sin stop/destroy/create, mismo PID/record.
- La UI sigue en busy a los +20 s (captura `reginstr-af1-after-pastdata-plus20s.png`): el `launchSuspending` de la base nunca retorna porque su callback jamás se invoca. Los grants sí persisten (verificado en Ajustes HC).
- Cadena RN→Expo revisada estáticamente (ReactNative 0.81.5 / expo-modules-core 3.0.30): `ReactActivity.onActivityResult → ReactActivityDelegate → ReactDelegate.onActivityResult` (en bridgeless exige `reactHost != null`; si no, cae a la rama legacy `reactNativeHost?.hasInstance()`) `→ ReactHostImpl.onActivityResult` (exige `currentReactContext != null`, si no *soft exception* — no observada en el log) `→ ReactContext.onActivityResult` (bucle de `ActivityEventListener`, donde Expo registra su `ReactLifecycleDelegate` junto al de lifecycle) `→ ActivityResultsManager` (aquí se corta: su log nunca aparece, mientras que `onHostResume` por la vía de lifecycle sí). **Siguiente paso de la investigación:** instrumentar `ReactDelegate.onActivityResult` (valores de `reactHost`/`reactNativeHost.hasInstance()`/`shouldForwardToReactInstance`) y `ReactHostImpl.onActivityResult` (`currentReactContext == null`) en otra build temporal para cerrar el sub-punto exacto; todo apunta a un *forwarding* perdido en modo bridgeless, no al registro en sí.

### Fase 3c — Delegates de RN/Expo y `MainActivity` propio

Dos builds temporales más sobre la misma base instrumentada (clon WSL, ramas `hc-instrumentation-rndelegate` @ `b92833a` y `hc-instrumentation-wrapper`/`hc-instrumentation-mainactivity` @ `c65a4e3`/`13f21ed`):

1. **Parche pnpm a `react-native@0.81.5`** (logs en `ReactDelegate.kt`, `ReactHostImpl.kt`, `ReactInstanceManager.java`): la instalación `--frozen-lockfile` aislada sí lo aplica, pero **no llega al APK** (0 ocurrencias en DEX): `react-android` se consume como AAR precompilado de Maven, no desde las fuentes de `node_modules`. Los parches a `expo` y `expo-modules-core` sí llegan (esas librerías se compilan de fuente en la app; verificados en DEX: `HCDBGWrapper` ×5, `HCDBGReg` ×11).
2. **Parche a `expo` (`ReactActivityDelegateWrapper.onActivityResult`)**: el override **nunca se ejecuta** (sin línea de entrada).
3. **Override propio en `MainActivity`** (código de la app, verificado en DEX ×2): tampoco se ejecuta, pese al evento del framework `wm_on_activity_result_called` (20:56:19.758) y a que la vía de lifecycle sí funciona (`manager onHostResume` en el mismo milisegundo). La UI permanece en busy a los +20 s (captura `maininstr-af1-after-pastdata-plus20s.png`).

**Conclusión de la Fase 3c:** en API 37 la entrega del resultado **no recorre la cadena clásica de overrides de `onActivityResult`** (ni el de la app, ni el wrapper de Expo, ni `ReactDelegate`/`ReactHostImpl` de RN): el registro *suspending* de Expo nunca recibe el resultado y la corrutina queda suspendida para siempre, con independencia de que la Activity se destruya o no. El punto exacto de interposición (previsiblemente el *dispatch* por callbacks del sistema/AndroidX en API 34+) queda como siguiente paso; acotar el alcance por versión (¿API 34–36 vs 37?) y validar si la recuperación JS del arreglo §2 rescata la UI pese a este fallo son las dos comprobaciones naturales siguientes.

### Línea de investigación de Expo (hallazgos estáticos, expo-modules-core 3.0.30)

- `AppContextActivityResultRegistry.dispatchResult()`: con *main callback* presente y *launch* en vuelo debe invocar el callback y reanudar la corrutina (flujo 1); si no, guarda en `pendingResults` (flujo 3), que solo se entrega en `ON_START` — **nunca llega si la Activity solo se pausa** (sin `STOP`), como en nuestras corridas. Determinar qué flujo se tomó es el primer paso: instrumentar `dispatchResult`/`onActivityResult` (requestCode→key, `mainCallback==null`, `launchedKeys`, flujo tomado) en una build de depuración.
- `registerActivityContracts()` solo corre en `postOnCreate` y en `onHostResume` si `hostWasDestroyed` (`AppContext.kt:272`, `ModuleRegistry.kt:82,124`): en un *pause/resume* normal **no** hay re-registro que borre el *main callback*. Descartar/verificar igualmente contando llamadas a `register()`.
- El propio comentario en `DefaultAppContextActivityResultCaller` reconoce: *“For the time being fallbackCallback is not working…”* — la vía *fallback* (NOOP en la base) es la que el arreglo §2 parchea en Kotlin.
- Secuencia de activities observada: `GrantPermissionsActivity` (permissioncontroller) en 19:12:52.926 y a continuación `PermissionsActivity` de Health Connect en 19:12:53.437; revisar si algún resultado intermedio consume el *requestCode* o desvía el *dispatch*.
