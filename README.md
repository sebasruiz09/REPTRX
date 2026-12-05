# REPTRX

Track. Progress. Evolve.

PWA Angular 21 con componentes standalone, TypeScript, interfaz en español y diseño adaptable al iPhone. Proyecto inicializado a partir de `AGENTS (1).md` (no había un archivo `reptrx.md` en la carpeta).

## Desarrollo con pnpm

Requiere Node 24 y pnpm 12.21.0, fijado en `package.json`. El proyecto usa exclusivamente `pnpm-lock.yaml`.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm start
corepack pnpm dev
corepack pnpm test --watch=false
corepack pnpm build
```

Abrir http://localhost:4200. Si tu comando `pnpm` funciona directamente, puedes omitir `corepack`. En el entorno inicial, el shim de Volta no funcionaba; por eso se usa Corepack. Los scripts de instalación permitidos están declarados explícitamente en `pnpm-workspace.yaml`.

`start` inicia solo Angular. `dev` inicia Angular y el puente local de ChatGPT juntos; usa una sola opción a la vez para evitar ocupar dos veces el puerto 4200.

## Estructura

```text
src/app/core/          Modelos, validación, fusión por ID, datos demo y almacenamiento
src/app/features/     Dashboard, medidas, entrenamientos e importación
src/app/shared/        Gráfico SVG responsive
public/               Manifest, iconos propios y example.json
scripts/              Generación reproducible de iconos en Windows
```

## Funcionalidades

- Dos perfiles DEMO ficticios, separados entre sí y de los datos personales.
- Resumen de peso, mediciones y sesiones; historial y récord de carga por ejercicio.
- Mapa corporal frontal/posterior con zonas seleccionables por toque, Enter y espacio. Selector alternativo de todas las medidas y del peso.
- Gráficas construidas a partir del perfil activo; no se interpolan valores faltantes.
- Importación JSON con versión, validación, vista previa de registros, confirmación explícita y deduplicación por ID.
- Correcciones mediante el mismo ID, conservando la versión anterior. Historial de medidas corregidas visible en su pantalla.
- Exportación y restauración de JSON incluyendo versiones anteriores.
- Puente MCP local con bandeja persistente para recibir sesiones y medidas enviadas explícitamente desde ChatGPT. Requiere vincular un túnel privado antes de usarlo desde una conversación real.
- Persistencia local. Sin Supabase, credenciales ni integración automática con conversaciones de ChatGPT.

## Contrato JSON versión 1

Ver `public/example.json` o cargar el ejemplo ficticio desde Importar. El objeto contiene:

- `version`: exactamente `1`.
- `profiles`: uno o dos objetos `{ id, display_name }`. Mantén los IDs y nombres existentes al importar nuevos registros.
- `measurements`: lista de `{ id, profile_id, measured_at, ...medidas, notes? }`.
- `workouts`: lista de `{ id, profile_id, performed_at, title, notes?, sets }`.
- `revisions`: opcional, generado al exportar; conserva registros anteriores y fecha de reemplazo.

Fechas de registros: `AAAA-MM-DD`, válidas en calendario. Cada medida requiere al menos un valor numérico positivo: `weight_kg`, `shoulders_cm`, `chest_cm`, `flexed_arm_cm`, `forearm_cm`, `waist_cm`, `glutes_cm`, `thigh_cm` o `calf_cm`. Omite campos desconocidos; no uses `null` ni texto como `"75 kg"`.

Cada serie contiene `exercise_name`, `set_order` (entero positivo único dentro de la sesión), `weight_kg` (número mayor o igual a cero), `reps` (entero positivo), `rir` opcional (0–10), `rest_seconds` opcional (descanso posterior a la serie, entre 0 y 3600 segundos) y `notes` opcional. Los IDs de registros son únicos dentro de su tipo y no pueden transferirse entre perfiles. Una corrección reemplaza el registro completo: incluye todos los campos que desees conservar. Las listas vacías son válidas; un archivo no elimina registros ausentes.

El parser limita el archivo a 2 MB y cada colección a 10.000 registros. Los errores bloquean la importación completa. La vista previa informa nuevos, correcciones y duplicados. Los gráficos ordenan por fecha y usan solo valores presentes.

## PWA y offline

La compilación de producción genera `ngsw.json` y `ngsw-worker.js`. El service worker precarga el shell, las pantallas y los iconos; los registros personales se leen desde `localStorage`. El modo de desarrollo no activa el service worker.

Para probar en producción local:

```sh
corepack pnpm exec ng serve --configuration production --host 127.0.0.1
```

En un despliegue HTTPS, abre la app en Safari, usa Compartir → Añadir a pantalla de inicio y vuelve a abrirla desde su icono. Espera a que se registre el service worker antes de probar el modo avión. La instalación y el ciclo offline necesitan verificación manual en un iPhone real; los tests de componentes no sustituyen esta prueba.

Los registros solo existen en ese navegador. Exporta respaldos antes de borrar datos del sitio. No se implementa sincronización entre dispositivos ni autenticación. El selector de perfiles separa visualmente registros, pero no es un control de acceso.

Configuración basada en la [documentación oficial de Angular PWA](https://v21.angular.dev/ecosystem/service-workers/getting-started).

## Despliegue en Cloudflare Pages

Genera el sitio estático con `corepack pnpm build`. Publica el contenido de `dist/reptrx/browser` en Cloudflare Pages, mediante carga directa o un repositorio con estos ajustes:

- Comando de build: `corepack pnpm install --frozen-lockfile && corepack pnpm build`.
- Directorio de salida: `dist/reptrx/browser`.
- Node: 24.

No se incluye `404.html`, para permitir el [fallback de SPA de Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/). Verifica que `/measurements`, `/workouts` y `/account` carguen también al abrirlas directamente. No se ha publicado ningún sitio ni configurado ninguna cuenta externa.

## Verificación

Los tests cubren JSON inválido, fechas, tipos numéricos, IDs, aislamiento de perfiles, idempotencia, correcciones, respaldo/restauración, fallo de almacenamiento, selección por teclado y confirmación antes de guardar. Para regenerar los iconos propios: `powershell -NoProfile -File scripts/create-icons.ps1`.

## Conexión privada con ChatGPT

Esta primera implementación es local: el computador debe seguir encendido. No se leen conversaciones automáticamente y no se añade acceso a otro usuario. El plugin envía datos cuando lo invocas. La bandeja requiere confirmación en la app antes de guardar en el historial.

Arquitectura:

```text
Conversación ChatGPT → Secure MCP Tunnel → server/mcp.mjs (stdio)
                                             ↓
                                    .reptrx/inbox.sqlite
                                             ↓
Angular /chatgpt ← proxy local ← server/http.mjs (127.0.0.1:8787)
       ↓ revisar y confirmar
Historial local del navegador
```

`server/mcp.mjs` expone `list_profiles`, `recent_submissions`, `submit_workout` y `submit_measurement`. Los perfiles solo se vinculan desde la app, no mediante el modelo. Los reenvíos idénticos conservan su ID y versión. Una corrección cambia la versión y conserva el envío previo en SQLite. La app confirma la versión exacta que revisaste, por lo que una actualización concurrente sigue pendiente. Un fallo al confirmar después de guardar permite reintentar sin duplicar.

### Preparar REPTRX

1. Ejecuta `corepack pnpm dev` y abre http://127.0.0.1:4200/chatgpt.
2. Crea tu perfil personal si aún no existe y pulsa **Activar recepción local**. Solo se comparten IDs y nombres de perfiles; los datos DEMO se excluyen.
3. Mantén la app y el puente encendidos. La bandeja se consulta cada 15 segundos mientras está abierta. **Pausar recepción** bloquea nuevas llamadas MCP sin borrar lo pendiente.

### Vincular el túnel privado

La ruta de configuración y sus permisos se documentan en [Secure MCP Tunnel de OpenAI](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels). Necesitas un `tunnel_id`, un runtime API key con permisos de uso y el túnel asociado al contexto de ChatGPT donde lo usarás. La existencia de la opción MCP por sí sola no garantiza acceso a túneles.

En Windows x64, instala el cliente oficial dentro de `.reptrx/tools`:

```powershell
powershell -NoProfile -File scripts/install-tunnel.ps1
```

El instalador consulta la última versión oficial y verifica SHA-256 antes de extraerla. No crea túneles, no abre puertos externos ni modifica tu cuenta.

Busca `tunnel-client.exe` dentro de esa carpeta y sigue su ayuda actual: `tunnel-client help quickstart`. Configura un perfil stdio con el comando absoluto `node C:/Development/REPTRX/server/mcp.mjs` (ajusta la ruta si mueves el proyecto). No uses `pnpm mcp` como comando stdio del túnel, para evitar mensajes del gestor de paquetes en el canal del protocolo.

```powershell
tunnel-client init --sample sample_mcp_stdio_local --profile reptrx --tunnel-id TU_TUNNEL_ID --mcp-command "node C:/Development/REPTRX/server/mcp.mjs"
tunnel-client doctor --profile reptrx --explain
tunnel-client run --profile reptrx
```

El cliente necesita `CONTROL_PLANE_API_KEY` en su entorno. Introduce el secreto únicamente en tu terminal local mediante entrada segura, nunca en el chat ni en archivos del repositorio. En ChatGPT web, añade un servidor MCP personalizado, selecciona **Tunnel**, elige el mismo túnel y termina la vinculación privada. El servidor stdio confía en los permisos del túnel; no está preparado para exposición pública ni para compartirlo con otras cuentas.

Si ya se configuró `.reptrx/profiles/reptrx.yaml`, ejecuta `powershell -NoProfile -File scripts/connect-chatgpt.ps1`. El asistente pide la clave mediante entrada oculta, comprueba la configuración y mantiene el túnel en primer plano. No guarda la clave en disco; restaura el entorno al salir. Deja esa terminal abierta mientras uses la conexión. La URL de salud local se escribe en `.reptrx/tunnel-health.url` para comprobar `/readyz`.

En la conversación, selecciona **REPTRX** con `@` y pide primero que consulte tus perfiles. Después envía una sesión realmente realizada, con fecha, ejercicio, series, peso y repeticiones. RIR y notas son opcionales. El resultado `pending` significa recibido para revisión, no importado. La conexión completa solo se considera verificada cuando una llamada desde tu ChatGPT tiene éxito y ves el registro correspondiente en la bandeja.

### Límites y pruebas del puente

- La API HTTP solo escucha en loopback, verifica Host/Origin y exige un encabezado propio. No la publiques mediante un túnel HTTP. El túnel debe apuntar al proceso MCP stdio.
- `.reptrx/` se excluye de Git: contiene base de datos, historial y herramientas locales. SQLite usa WAL y transacciones para permitir procesos MCP/API simultáneos.
- Este modo no conecta la PWA publicada en Cloudflare ni el navegador de otro dispositivo con el computador. Eso necesita un backend remoto autenticado; no está implementado.
- La indicación «último uso MCP» registra cualquier cliente MCP, no identifica por sí sola a ChatGPT ni certifica una conexión activa.
- Prueba del protocolo real, persistencia, duplicados, revisiones concurrentes y protección de API: `corepack pnpm test:bridge`. Usa bases temporales y datos ficticios, sin vincularse a tu cuenta.
