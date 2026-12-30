# CLAUDE.md — ClimApp

Contexto del proyecto, bitácora de cambios y pendientes. **Este archivo debe actualizarse en cada sesión de trabajo**: registrar qué se modificó (sección *Bitácora de cambios*) y qué queda por hacer (sección *Pendientes*).

---

## 1. Descripción del proyecto

**ClimApp — Plataforma Climática Inteligente para Chile (Ensemble AI Weather Platform).**

Plataforma web que recolecta, procesa y cruza datos meteorológicos de:
- **Modelos globales**: GFS, ECMWF, ICON (vía Open-Meteo, NOAA/GFS, ECMWF Open Data).
- **Red oficial de la Armada de Chile** (Directemar / Servimet): estaciones costeras, boyas, avisos de marejadas, boletines marinos.

Con esos datos genera un **pronóstico unificado** mediante un algoritmo de consenso (ensemble) con corrección de sesgo según la geografía chilena, y usa un **LLM** para redactar boletines climáticos y marítimo-costeros en español.

Fuente de requisitos: [ReqClimApp.docx](ReqClimApp.docx) (SRS v2.0, 18-ago-2026).

> La monetización está **fuera de alcance** hasta que la plataforma esté desplegada y con tráfico. El foco actual es factibilidad técnica, calidad del pronóstico y costo operacional mínimo.

## 2. Arquitectura objetivo

Servicios livianos / serverless, desacoplados en capas:

1. **Fuentes** — APIs de modelos globales + red Armada de Chile.
2. **Ingesta (ETL)** — normalización, GeoJSON, conversión de unidades, almacenamiento en BD/caché.
3. **Motor de IA** — ensemble ponderado por zona geográfica + LLM para boletines.
4. **API REST**.
5. **Frontend** — Next.js + Tailwind: visualización, mapas interactivos, resúmenes en lenguaje natural.

### Stack propuesto (prioriza free tiers)

| Capa | Tecnología |
|---|---|
| Frontend / hosting | Next.js en Vercel o Netlify |
| Backend / ETL | Node.js o Python (FastAPI) en Render o Cloudflare Workers |
| Base de datos | Supabase (PostgreSQL) |
| Caché / cron | Upstash Redis |
| LLM | Gemini Flash o GPT-4o-mini (definir) |

Costo objetivo MVP: ~1,5–10 USD/mes.

## 3. Requisitos clave

**Funcionales**
- **RF01** Ingesta multifuente: APIs de modelos globales (RF01.1) + scraping/API Armada de Chile (RF01.2).
- **RF02** Estandarización: unidades (°C, hPa, mm, km/h o nudos, oleaje) (RF02.1); indexación espacial por comuna, microclima y sector costero (RF02.2).
- **RF03** Ensemble: corrección de sesgo vs. observaciones reales (RF03.1); re-evaluación continua de pesos (RF03.2).
- **RF04** Boletín en lenguaje natural vía LLM.
- **RF05** Frontend: búsqueda por comuna/ciudad/puerto (RF05.1); panel a 7 días con temperatura, precipitación, viento, humedad y alertas marítimas (RF05.2); vista de "Fiabilidad del Pronóstico" (dispersión entre fuentes) (RF05.3); mapa de capas de viento, lluvia y variables costeras (RF05.4).

**No funcionales**
- **RNF01** API < 300 ms para datos en caché.
- **RNF02** 99,5 % uptime del frontend.
- **RNF03** Escalar ante picos (eventos meteorológicos / marejadas) vía serverless o CDN.
- **RNF04** Minimizar transferencias de BD; invocar el LLM solo desde tareas programadas (cron), nunca por request de usuario.

## 4. Hoja de ruta

| Fase | Semanas | Alcance |
|---|---|---|
| 1 — MVP & ingesta Armada | 1–4 | BD + ETL, ingesta Open-Meteo + Armada, UI básica de pronóstico |
| 2 — Algoritmo & IA | 5–8 | Ensemble ponderado, integración LLM (boletín), validación con datos Armada |
| 3 — Consolidación & negocio | 9–12 | Mapas interactivos, ajuste de rendimiento / pruebas de carga, definición de monetización |

## 5. Convenciones de trabajo

- Idioma de documentación y comunicación: **español**.
- **Todo el código fuente va dentro de [ClimAppWeb/](ClimAppWeb/)** (`etl/`, `db/`, `web/`). La documentación del proyecto queda en [docs/](docs/) y este archivo en la raíz.
- Control de versiones con git. El trabajo se hace en **ramas**, no directamente en `main`.
- Herramientas locales: Python 3.12 en `%LOCALAPPDATA%\Programs\Python\Python312\` (venv en `ClimAppWeb/etl/.venv`), Node.js 24 LTS en `C:\Program Files\nodejs\`. Pueden no estar en el PATH de la terminal: usar rutas completas.
- Ejecutar Python con `PYTHONIOENCODING=utf-8` (la consola de Windows rompe las tildes).
- VS Code (`.vscode/settings.json`, local, no versionado): inyecta `ClimAppWeb/.env` en las terminales (`python.terminal.useEnvFile`, `python.envFile`), usa el venv del ETL como intérprete y habilita pytest. Los scripts igual leen `ClimAppWeb/.env` por su cuenta.
- Al terminar cada sesión o cambio relevante:
  1. Agregar una entrada en **Bitácora de cambios** (fecha, rama, qué se hizo).
  2. Actualizar **Pendientes** (marcar lo completado, agregar lo nuevo).
  3. Hacer commit en la rama de trabajo.

## 6. Estado actual

- Stack **aprobado** (2026-10-01): ETL en Python, API como Route Handlers de Next.js en Vercel leyendo Redis, cron en GitHub Actions, monorepo en `ClimAppWeb/`.
- Fase 1, **semana 1 completa**: spikes ([docs/spikes-semana1.md](docs/spikes-semana1.md)), catálogo geográfico, esquema de BD v1 aplicado en Supabase con el catálogo cargado (346 comunas, 100 estaciones).
- **Semana 2**: ETL funcionando contra Supabase (pronóstico de 346 comunas × 3 modelos, archivo en 48 estaciones, retención). Cron horario en GitHub Actions ([.github/workflows/ingesta.yml](.github/workflows/ingesta.yml)) activo desde `main`. **Las observaciones de la Armada no se recolectan automáticamente**: su API bloquea las IP de nube (pendiente).
- **Semana 3 completa**: avisos de la Armada, comunas costeras (106), oleaje, precálculo de JSON por comuna publicado en Upstash Redis y API en Next.js 16 (`ClimAppWeb/web`), p95 140 ms.
- **Producción: https://climapp-chile.vercel.app** (Vercel, equipo `mlam`, proyecto `clim-app`, Root Directory `ClimAppWeb/web`, región `gru1`). Cada fusión a `main` se publica sola; los PR tienen dirección de prueba privada (protección de despliegues activa). **Interfaz de la Fase 1 publicada** (PR #5).
- Redis: Upstash `bold-garfish-225379` (São Paulo). Credenciales en `ClimAppWeb/.env` (ETL) y `ClimAppWeb/web/.env.local` (API), no versionados; en GitHub como secretos.
- Ramas: `main` es la rama estable; el trabajo nuevo sale de `main` en ramas `feature/…` o `docs/…` y entra por pull request.
- El flujo de GitHub Actions vive en `.github/` en la raíz (requisito de GitHub), aunque ejecuta código de `ClimAppWeb/`.
- Base de datos: Supabase, proyecto `drtgaltvmwbqffbsjaiw`, región São Paulo, PostgreSQL 17. Conexión por Session pooler en `ClimAppWeb/.env` (no versionado).
- Repositorio: https://github.com/marcoantoniovale/ClimApp (público desde el 2026-10-06). `gh` instalado en `C:\Program Files\GitHub CLI\`.
- Diseño de la Fase 1: [docs/fase1-mapeo-requisitos.md](docs/fase1-mapeo-requisitos.md).
- Referencia visual del frontend: [Template/](Template/) (aportada por el usuario) con ajustes en [docs/frontend-template-analisis.md](docs/frontend-template-analisis.md). Paleta: fondo `#0F172A`, turquesa `#0EA5E9`, naranja `#F97316`.

---

## 7. Bitácora de cambios

### 2026-10-01 — rama `docs/claude-md-contexto`
- Inicializado repositorio git (`main` con el SRS como commit inicial).
- Creado `CLAUDE.md` con contexto del proyecto (resumen del SRS v2.0), arquitectura, requisitos, hoja de ruta, convenciones, bitácora y pendientes.
- Agregado `.gitignore` base.
- Intento de crear repositorio remoto: no realizado por falta de `gh` y credenciales; queda en Pendientes con los pasos.

### 2026-10-01 — rama `docs/fase1-mapeo-requisitos`
- Creado [docs/fase1-mapeo-requisitos.md](docs/fase1-mapeo-requisitos.md): qué requisitos entran en la Fase 1, riesgos y vacíos del SRS, arquitectura propuesta, esquema de BD, unidades canónicas, conectores, API, frontend, plan de 4 semanas y decisiones por aprobar.
- Hallazgos clave: la Fase 1 debe archivar pronósticos y observaciones desde el día 1 para que exista el ensemble de la Fase 2; el volumen de pronósticos excede la capa gratuita de Supabase si se archiva todo; la fuente Armada probablemente requiera scraping (sin API confirmada).

### 2026-10-01 — rama `feature/semana1-bases`
- Stack aprobado por el usuario. Código fuente en `ClimAppWeb/` (instrucción del usuario).
- Instalados Python 3.12.10 y Node.js 24.19.0 con winget.
- Spikes en [docs/spikes-semana1.md](docs/spikes-semana1.md): Open-Meteo confirmado; **observaciones Armada disponibles como API JSON** (`serviciosonline.directemar.cl/meteomapa/api/meteo`); avisos solo como imagen/PDF escaneado; boyas son del SHOA. Muestras reales en `ClimAppWeb/etl/tests/fixtures/`.
- Estructura `ClimAppWeb/{etl,db,web}` y proyecto Python `climapp-etl` (`pyproject.toml`, venv local).
- Catálogo: [build_catalog.py](ClimAppWeb/etl/scripts/build_catalog.py) genera `comunas.csv` (346 comunas, CUT oficial, coordenadas Wikidata/Open-Meteo) y `estaciones_armada.csv` (100 estaciones). Fuentes guardadas en `etl/data/sources/` para regenerar sin red. Correcciones manuales: comuna Antártica y la EMA Paso Timbales.
- Esquema de BD v1: [db/migrations/0001_init.sql](ClimAppWeb/db/migrations/0001_init.sql). Semilla generada por [export_seed.py](ClimAppWeb/etl/scripts/export_seed.py) en `db/seeds/0001_catalogo.sql`. Sintaxis validada con el parser de PostgreSQL (pglast); falta probarla en una base real.
- Pruebas de integridad del catálogo: 9/9 OK (`pytest`).
- Actualizado [docs/fase1-mapeo-requisitos.md](docs/fase1-mapeo-requisitos.md) con los resultados de los spikes.

### 2026-10-01 — rama `docs/frontend-template`
- Revisada la carpeta `Template/` aportada por el usuario (propuesta de frontend Gemini, logo e ícono SVG, script de PNG). Se incorpora al repositorio sin cambios como referencia.
- Creado [docs/frontend-template-analisis.md](docs/frontend-template-analisis.md): qué se adopta (paleta, logo, componentes, PWA, mobile-first) y 13 ajustes (ubicación en `ClimAppWeb/web`, rutas por ubicación, Server Components, variables faltantes, Tailwind v4, íconos maskable, SVG como fuente única, etc.).
- Nuevas variables para el ETL: estado del cielo, sensación térmica, índice UV. Agregadas como columnas a `forecast_current` en [0001_init.sql](ClimAppWeb/db/migrations/0001_init.sql) (migración aún no aplicada en ninguna base).

### 2026-10-01 — rama `feature/supabase-setup`
- Aplicador de migraciones [migrate.py](ClimAppWeb/etl/scripts/migrate.py): aplica `db/migrations/*.sql` pendientes (registro en `schema_migrations`) y con `--seed` las semillas idempotentes. Lee `DATABASE_URL` del entorno o de `ClimAppWeb/.env` (ignorado por git; plantilla en `.env.example`).
- Quitados `begin;`/`commit;` de los SQL: las transacciones las maneja el aplicador.
- [0002_rls.sql](ClimAppWeb/db/migrations/0002_rls.sql): RLS activado sin políticas en todas las tablas, para que la API REST pública de Supabase no exponga datos.
- Dependencia `psycopg[binary]` agregada al ETL.
- Conexión: usar el **Session pooler** de Supabase (IPv4); la conexión directa es solo IPv6.
- Instalado GitHub CLI 2.102.0; sesión `marcoantoniovale` (permisos `repo`, `workflow`). Creado el repositorio privado [marcoantoniovale/ClimApp](https://github.com/marcoantoniovale/ClimApp) y subidas todas las ramas. Revisado el historial antes de subir: sin secretos.
- Supabase conectado: `migrate.py --seed` aplicó 0001_init y 0002_rls y cargó el catálogo (346 comunas, 16 regiones, 100 estaciones, todas con comuna). Verificado: RLS activo en 10/10 tablas (incluida `schema_migrations`), re-ejecución idempotente, base de 11 MB.

### 2026-10-01 — rama `feature/semana2-ingesta`
- Verificaciones previas: los 3 modelos entregan las 11 variables salvo `uv_index` (solo GFS). Armada: viento de capitanías en nudos, horas en hora de Chile, campo `time` de las EMA erróneo (ver [docs/spikes-semana1.md](docs/spikes-semana1.md)).
- Paquete `climapp_etl`: `db.py` (conexión, `ingestion_runs`), `units.py`, `http.py` (reintentos), `open_meteo.py` (lotes de 50, cuota 500/min), `armada.py`, `jobs.py`, CLI `python -m climapp_etl {auto,observaciones,pronostico,archivo,mantencion}`. `migrate.py` usa la conexión del paquete. Dependencia nueva: `tzdata`.
- Prueba real en Supabase: `forecast_current` 174.384 filas (346 × 3 × 168) en 2 min 13 s; `forecast_archive` 3.456 filas (48 estaciones × 3 modelos × 24 horas); observaciones 40 estaciones vigentes de 45. Sin nulos salvo UV en ECMWF/ICON.
- Corregido: el archivo pedía 3 días y solo cubría 52 h; ahora 4 días.
- [0003_retencion.sql](ClimAppWeb/db/migrations/0003_retencion.sql) y job `mantencion`: retención provisional (ver Pendientes). Base actual: 39 MB.
- [.github/workflows/ingesta.yml](.github/workflows/ingesta.yml): `auto` cada hora (minuto 17); decide qué corre según la última corrida exitosa. Secreto `DATABASE_URL` cargado en el repositorio.
- Pruebas: 28/28 OK.
- **API de observaciones de la Armada bloqueada desde la nube**: `serviciosonline.directemar.cl` no acepta conexiones desde GitHub Actions (Azure, EE.UU.) ni desde Supabase (AWS São Paulo, probado con `pg_net` y luego desinstalado). `meteoarmada.directemar.cl` y Open-Meteo sí responden. El cron corre `auto --sin-observaciones`; agregada opción `--log` (para `pythonw`).
- Decisiones del usuario: retención aprobada; fusionar a `main` por pull request; recolección de observaciones queda pendiente.

### 2026-10-01 — rama `feature/semana3-avisos-api`
- **Comunas costeras**: [build_coast.py](ClimAppWeb/etl/scripts/build_coast.py) mide la distancia de cada polígono comunal (chilemapas) a la costa de Natural Earth; costera si ≤ 1,5 km → 106 comunas, 28/28 casos de control correctos. La API marina de Open-Meteo no servía para esto (Quilpué cae en la misma celda que Valparaíso). Descargas en `etl/data/cache/` (no versionado).
- **Avisos** ([avisos.py](ClimAppWeb/etl/src/climapp_etl/avisos.py)): lee las tarjetas de la portada de meteoarmada (zona, tipo, fecha en hora de Chile, enlace) y el PDF/imagen del detalle. Asigna comunas: tramo "A a B" por latitud entre ambos extremos; lugar único → comuna costera más cercana; región → sus comunas costeras. Nomenclátor `LANDMARKS` + nombres de comunas. Las 12 zonas vigentes se resuelven. Cierra los avisos que desaparecen de la portada (`vigente_hasta`).
- **Migración 0004**: tabla `forecast_marine` (oleaje sale de `forecast_current`) y `location_snapshots`.
- **Oleaje**: `fetch_marine` en el conector Open-Meteo; 13.608 filas para 106 costeras.
- **Precálculo** ([snapshot.py](ClimAppWeb/etl/src/climapp_etl/snapshot.py)): JSON por comuna (~16 KB) con 48 h y 7 días (promedio de modelos + rango, día en hora de Chile, estado del cielo de consenso), oleaje y última observación cercana. Pronóstico pedido con `past_days=1` para que "hoy" esté completo.
- **Redis** ([redis.py](ClimAppWeb/etl/src/climapp_etl/redis.py)): publicación por la API REST de Upstash; claves `climapp:v1:{loc:<slug>, avisos, indice, meta}`. Sin credenciales no publica (queda en `location_snapshots`).
- `auto` ahora: pronóstico (6 h), archivo (12 h), avisos (cada hora), precálculo (tras cada pronóstico), mantención (24 h).
- Robustez: `get_json` reintenta respuestas vacías/no JSON (Open-Meteo devolvió un 200 vacío).
- **Web** (`ClimAppWeb/web`): Next.js 16.3.8 + Tailwind v4 creado con create-next-app. API de solo lectura sobre Redis con `Cache-Control: s-maxage` (ver [web/README.md](ClimAppWeb/web/README.md)). Compila y pasa lint. Next.js 16 incluye `AGENTS.md`: leer `node_modules/next/dist/docs/` antes de escribir código.
- Pruebas ETL: 41/41. Base: 66 MB.
- Upstash conectado (credenciales del usuario): 349 claves publicadas (346 comunas + avisos, índice, meta; JSON de ~16 KB). Secretos `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` en GitHub; corrida de `avisos` desde Actions publicó en Redis.
- `ClimAppWeb/web/vercel.json`: funciones en la región `gru1` (São Paulo), junto a Upstash y Supabase.

### 2026-10-01 — rama `feature/semana4-frontend`
- Leídas las guías de Next.js 16 en `node_modules/next/dist/docs/` (Route Handlers, caché sin Cache Components, ISR, `generateStaticParams`, metadata, viewport, manifest, íconos), como exige `web/AGENTS.md`.
- Páginas: `/` (buscador, avisos vigentes, ciudades), `/comuna/[slug]` (ISR: se genera en la primera visita y se renueva cada 10 min), `/avisos`, 404 y error. Lectura de Redis con `force-cache` + `revalidate` en páginas; la API sigue sin caché de servidor.
- Componentes (`web/src/components/`): `Search` (combobox accesible, sin tildes, alias SUBDERE), `WeatherIcon` (estilo del logo, códigos WMO), `CurrentWeather`, `HourlyForecast` (48 h, curva de temperatura y barras de prob. de lluvia en bandas separadas, detalle de la hora seleccionada con mouse/toque/teclado), `ClimateMetrics`, `WeeklyForecast` (barras mín.–máx. en escala común y rango entre modelos = fiabilidad), `MarineForecast`, `WarningList`, `Header`, `BottomNav`, `Footer` (atribución CC BY 4.0).
- Colores de gráficos validados con el validador de la guía de visualización: `#EA580C` (temperatura) y `#0284C7` (lluvia/oleaje) pasan banda de luminosidad, daltonismo y contraste sobre `#1E293B`; los de marca (`#F97316`, `#0EA5E9`) quedan para acentos.
- PWA: `app/manifest.ts`; íconos generados desde el SVG con `npm run icons` (`scripts/generate-icons.mjs`, `sharp`): 192/512, maskable a sangre completa y `apple-icon.png`.
- Correcciones tras revisar capturas (Chrome headless): horas pasadas se descartan al mostrar (el JSON se regenera cada 6 h); regiones con tildes y "Región de …"; conectores en minúscula en zonas de aviso; sin barras de lluvia bajo 5 %; contraste de botones (sky-700).
- Lint y build sin errores. Vercel compiló la vista previa del PR y luego producción sin errores.

### 2026-10-01 — Vercel (PR #3 y rama `docs/vercel-produccion`)
- Proyecto importado por el usuario; la dirección asignada exigía inicio de sesión (protección de despliegues) y `clim-app.vercel.app` no estaba disponible → dominio de producción `climapp-chile.vercel.app`.
- API en producción: todos los endpoints OK desde Chile, CDN y funciones en `gru1`. 100 comunas al azar, tiempo de servidor sin TLS: sin caché p50 91 ms / **p95 117 ms**; con caché de CDN p50 70 ms / **p95 93 ms**. Primera llamada tras un despliegue ~1 s (arranque en frío).
- API probada en local (`next start`): todos los endpoints OK, 404 para slugs inexistentes o inválidos; 200 peticiones a comunas al azar sin CDN: p50 72 ms, **p95 140 ms**, máx. 228 ms.

### 2026-10-01 — rama `feature/geolocalizacion`
- **"Usar mi ubicación"** en el buscador (botón dentro del campo). Privacidad: la posición no sale del dispositivo; el navegador descarga solo los polígonos de hasta 6 comunas cercanas y verifica en cuál cae el punto. Si no cae en ninguno (p. ej. en el mar), usa la cabecera más cercana; a más de 80 km de toda cabecera avisa que está fuera de Chile. Mensajes para permiso denegado, tiempo agotado y ubicación no disponible.
- Por qué polígonos: con solo la cabecera más cercana, el Costanera Center (Providencia) caía en Vitacura. Con polígonos, 13/13 casos correctos.
- ETL: el índice `climapp:v1:indice` incluye `lat`/`lon` de la cabecera (publicado; 48 KB). Nuevo [export_geo.py](ClimAppWeb/etl/scripts/export_geo.py): polígonos simplificados (~55 m; más gruesos si pasan de 60 KB, solo archipiélagos del sur) en `web/public/geo/<slug>.json` (345 archivos, 3,0 MB; Antártica no tiene polígono).
- Web: [geo.ts](ClimAppWeb/web/src/lib/geo.ts) (distancia, punto en polígono con huecos, `comunaEnPosicion`). Pruebas con `node --test` (`npm test`, 9/9) usando el catálogo y los polígonos del repo; `tests/` excluido del `tsconfig`.
- **Firma en el pie**: "Creador: Grupo MSinS" con logo pequeño (24 px). A pedido del usuario se modernizó el logo: [msins-mark.svg](ClimAppWeb/web/public/brand/msins-mark.svg) es una versión compacta (solo los lentes, sin texto, que a ese tamaño era ilegible y dependía de fuentes no disponibles). El original sigue en `Template/MSinS.svg`.

### 2026-10-01 — rama `feature/actualizacion-por-corrida`
- Diagnóstico (usuario veía datos de más de 1 h): **el cron de GitHub Actions no ejecutó ninguna corrida programada** desde que llegó a `main` (20:32 UTC); solo hubo corridas por push o manuales. Además, la corrida ICON 18Z ya estaba disponible y no se había descargado.
- **Actualización por corrida**: `open_meteo.latest_runs()` lee `https://api.open-meteo.com/data/<modelo>/static/meta.json` (inicio y disponibilidad de la última corrida). `auto` revisa cada hora y descarga **solo los modelos con corrida nueva** (o con más de 9 h sin renovar); respaldo por tiempo (6 h) si los metadatos fallan. Tabla `model_runs` (migración 0005). Oleaje como máximo cada 3 h.
- Cuota: ~380 llamadas por modelo (antes ~1.150 por los tres juntos); con ~12 corridas al día ≈ 4.600 llamadas/día.
- La web muestra la hora de corrida de cada modelo; "actualizado" = descarga más reciente.
- Prueba real: primera pasada descargó los 3 modelos (incluida ICON 18Z); segunda pasada: "sin corridas nuevas". Pruebas ETL 44/44.
- **Disparador confiable (no aplicado)**: se propuso que Supabase (`pg_cron` + `pg_net`) dispare el flujo de GitHub cada hora con un token fine-grained guardado en el Vault. El sistema de permisos bloqueó crear esa automatización; queda como decisión del usuario.

### 2026-10-01 — rama `feature/disparador-supabase`
- Usuario eligió la opción A y la autorizó. [0006_disparador.sql](ClimAppWeb/db/migrations/0006_disparador.sql): `pg_cron` + `pg_net`; función `ops.disparar_ingesta()` (esquema `ops`, no expuesto por la API REST; `anon` sin permisos) que lee el token del Vault y llama a `POST /repos/marcoantoniovale/ClimApp/actions/workflows/ingesta.yml/dispatches` (`ref=main`, `comando=auto`). Tarea `climapp-ingesta`, `5 * * * *`. Sin token, solo registra una advertencia.
- Activado: el usuario guardó el token en el Vault; `ops.disparar_ingesta()` → GitHub respondió 204 y la corrida `workflow_dispatch` en `main` terminó bien.
- Verificar en Supabase: `select * from cron.job_run_details order by start_time desc limit 5;` y `select status_code, content from net._http_response order by created desc limit 5;` (204 = OK).

### 2026-10-01 — rama `docs/rutaclimapp`
- Propuesta de **RutaClimApp** (pronóstico en ruta cada 15 min para viajeros y transportistas) en [docs/rutaclimapp-propuesta.md](docs/rutaclimapp-propuesta.md): requisito RF06, flujo, arquitectura, contrato de API, etapas (R1 MVP ~2,5–3 semanas), riesgos y decisiones.
- Verificado: Open-Meteo entrega `minutely_15` en Chile (interpolado de modelos horarios) con visibilidad, y horario con isoterma 0 °C y nieve (prueba en Los Libertadores). openrouteservice gratuito: 2.000 rutas/día, 40/min, perfil camión (`driving-hgv`).
- Recomendación: ruteo con openrouteservice; clima desde un **corredor precalculado** (~350 puntos en rutas principales, ~1.700 llamadas/día), sin llamadas a Open-Meteo por consulta de usuario (RNF04).

### 2026-10-01 — rama `docs/precision`
- Reclamo del usuario: Quintero 20 °C en ClimApp vs 16,1 °C en la estación DMC 320056. Evaluación en [docs/precision-evaluacion.md](docs/precision-evaluacion.md).
- Causa principal: Open-Meteo usa por defecto una celda de **tierra** (~15 km tierra adentro en Quintero). Con `cell_selection=nearest` el error del promedio baja de 2,4 a 1,7 °C allí. En 13 estaciones DMC: costa 1,19 → 1,08 °C, interior sin cambio (~0,95 °C). ECMWF IFS 0,25° es el peor en la costa (+3 °C).
- Fuentes DMC encontradas: visor de estaciones automáticas (datos públicos; JSON con registro), `condicionactual.js` (METAR de ~30 aeropuertos) y `pronostico.js` (**pronóstico oficial de 103 localidades, 5 días**, mín/máx y texto por período).

### 2026-10-01 — rama `feature/icon-ubicacion-dias`
- **Cambio de foco (decisión del usuario):** se mantienen los avisos de la Armada; se agregarán alertas de pasos fronterizos; **pronóstico con un único modelo: ICON**. Inicio = el tiempo de la ubicación del usuario; pronóstico hora a hora con selector de día (hoy + 5). Estructura de página inspirada en Meteored, con diseño propio.
- **Por qué ICON** (13 estaciones DMC, 2 días): error medio 0,97 °C (best_match 1,12; ECMWF 1,12; GFS 1,66); publica cada corrida a las 3,5 h (ECMWF 8,2 h). Para ICON la celda por defecto (`land`) es mejor en la costa (0,92 vs 1,01 °C con `nearest`): sin cambio de celda. ICON no entrega UV ni visibilidad → vienen de GFS como complemento.
- ETL: `MODEL_VARIABLES` por modelo (ICON: 14 variables, incluidas punto de rocío, nubosidad, nieve e isoterma 0 °C; GFS: UV y visibilidad), una petición por modelo; migración 0007 (columnas nuevas, ECMWF eliminado). JSON v2: 6 días, horas hasta el fin del sexto día (~124), `fuente`, `cercanas` (6 comunas más cercanas). Prueba real: 132.864 filas en 89 s; Quintero a las 20:00 = 16,1 °C (la estación DMC marcó 16,1 °C a las 19:30). JSON promedio ~49 KB (antes ~16 KB).
- Web: inicio `Inicio` (ubicación automática si ya hay permiso; si no, última comuna guardada en el dispositivo o botón "Ver el tiempo donde estoy"); vista común `Pronostico` (bloque Ahora, avisos, tarjetas de días, hora a hora desplegable con detalle, salida/puesta del sol calculada en el navegador, oleaje, comunas cercanas, fuente del modelo). `lib/ubicacion.ts` compartido con el buscador; `lib/sol.ts` con pruebas (±2 min vs Open-Meteo). Eliminados `CurrentWeather`, `HourlyForecast`, `WeeklyForecast`, `ClimateMetrics`.
- Pruebas: ETL 47/47, web 13/13; lint y build sin errores.

### 2026-10-01 — rama `feature/pasos-fronterizos`
- **Pasos fronterizos**: catálogo [pasos.csv](ClimAppWeb/etl/data/catalog/pasos.csv) con 37 pasos (nombre, región, coordenadas, altura y archivo/variable DMC; nombres de variables DMC irregulares, por eso el mapeo explícito). Futaleufú: la página DMC lo rotula "Río Encuentro" pero coordenadas y variable son de Futaleufú. Monte Aymond: coordenadas y altura aproximadas.
- Migración 0008: `locations.tipo` admite `paso` y columna `altura_m`. Los pasos se pronostican con ICON pasando `elevation` (altura real) a Open-Meteo, en peticiones separadas de las comunas.
- Alertas propias (`snapshot.alertas_paso`): nieve (≥1 cm aviso, ≥10 cm alerta), ventisca (nieve + ráfagas ≥50), viento (60/80 km/h; en altiplano ≥3.500 m: 75/95), frío extremo (≤ −10 °C), precipitación con isoterma bajo el paso. Umbrales iniciales, a calibrar.
- Pronóstico oficial DMC ([dmc_pasos.py](ClimAppWeb/etl/src/climapp_etl/dmc_pasos.py)): 5 días por paso, isoterma, situación y emisión; job `pasos_dmc` cada 3 h → Redis `pasos_dmc`. Los archivos DMC traen nombre e IP del redactor en la primera línea: no se leen ni se guardan (quitados de las muestras de prueba).
- Redis: `pasos` (resumen y alertas de los 37 pasos); el índice del buscador sigue solo con comunas (la ubicación GPS nunca devuelve un paso).
- Web: `/pasos` (por región, de norte a sur, alertas y texto DMC del día) y `/paso/[slug]` (alertas, pronóstico oficial DMC, hora a hora ICON); "Pasos" en la navegación y resumen en el inicio. Estado abierto/cerrado: enlace a la Unidad de Pasos Fronterizos (no publica datos estructurados).
- Prueba real: 37/37 pasos con pronóstico DMC; ICON y DMC coinciden en la tendencia de Los Libertadores (isoterma ~2.500–2.900 m, nieve desde el fin de semana). Pruebas ETL 56/56, web 13/13.
- Pie: "Creador: Marco" (pedido del usuario; antes "Grupo MSinS").

### 2026-10-01 — rama `feature/7dias-correccion`
- **7 días** (hoy + 6) en el JSON y en la web; las tarjetas de días ocupan todo el ancho (7 columnas iguales).
- **Mediciones DMC** ([dmc_obs.py](ClimAppWeb/etl/src/climapp_etl/dmc_obs.py)): mapa nacional `menuTematicoEmas` (148 EMA en una página: coordenadas, hora, temperatura, humedad, viento grados/nudos, presión) cada hora → `stations` (id `dmc-<código>`, red `dmc`) y `observations`. Carga inicial de 48 h con el visor por estación (`dmc_historial`). Bug encontrado y corregido: el visor rotula las series con fecha UTC después de las 21:00 de Chile → fechas por orden de serie (prueba incluida). Migración 0009 (red `dmc`, tabla `station_bias`).
- **Algoritmo ClimApp v1** ([correccion.py](ClimAppWeb/etl/src/climapp_etl/correccion.py), detalle en [docs/precision-evaluacion.md §6](docs/precision-evaluacion.md)): sesgo de ICON por estación y franja del día, atenuado según datos; aplicado a temperatura y sensación de comunas con estaciones de la misma zona a ≤ 25 km. Job `correccion` cada 3 h; el precálculo se rehace si hay corrección nueva. Validación cruzada inicial: 1,20 → 1,17 °C; 209/346 comunas corregidas.
- El bloque "Ahora" muestra la medición DMC cercana (p. ej. "Medido en Quintero, Climatológica a las 21:15").
- Texto de fuente (pedido del usuario): "Modelo ICON (DWD) · obtenida … · actualizado …. Índice UV y visibilidad: GFS. Pronóstico con corrección con mediciones (algoritmo ClimApp)." (se escribió "algoritmo" sin tilde). Sin estaciones cercanas: "Sin estaciones de medición cercanas: pronóstico sin corrección."
- Pie: logo + "Marco (sin S)" (literal pedido por el usuario).
- Pruebas: ETL 64/64, web 13/13.

### 2026-10-01 — rama `chore/actualizacion-minuto-59`
- Pedido del usuario: la actualización se dispara al **minuto 59 de cada hora** (21:59, 22:59…). Migración [0010](ClimAppWeb/db/migrations/0010_disparador_minuto_59.sql) reprograma `climapp-ingesta` a `59 * * * *` (aplicada y verificada en `cron.job`); el cron de respaldo de GitHub también pasa al minuto 59 (si ambos corren, el segundo no descarga nada). Chile tiene desfase entero con UTC, así que el minuto coincide en hora local.
- La corrida tarda ~30 s–2 min; la web toma los datos nuevos en ≤ 10 min (caché ISR/CDN).

### 2026-10-01 — renovación instantánea (PR #18) y tamaño de la base
- **Renovación instantánea**: al terminar una ingesta que publica (precálculo, avisos o pasos), el ETL deja una clave de un solo uso en Redis (`climapp:v1:revalidar`, 5 min) y llama a `POST /api/revalidate`; la web la valida y ejecuta `revalidateTag("climapp", { expire: 0 })` + `revalidatePath("/", "layout")`. Verificado en producción: clave falsa 401, sin cuerpo 400, página `REVALIDATED` ~2 s después del aviso. Caché CDN de la API: 10 → 1 min. Comando manual: `python -m climapp_etl revalidar`.
- **Tamaño de la base** (Supabase Free, 500 MB): 67 MB hoy (13 %). Con 123 estaciones DMC activas y 184 estaciones en el archivo: observaciones +0,63 MB/día, archivo +2,32 MB/día → 330 MB a 90 días (66 %), ~505 MB al año (101 %) con la retención actual (archivo 90 d, observaciones 365 d).

### 2026-10-01 — rama `feature/temperatura-decimal`
- Pedido del usuario: la **temperatura actual** (número grande y medición de la estación cercana) se muestra con **1 decimal** y coma decimal (`grados1`, p. ej. "14,8°"). Máximas, mínimas y horas siguen sin decimales. Prueba en `web/tests/format.test.mts`.

### 2026-10-01 — rama `chore/retencion-180-pie`
- Retención de `observations`: 365 → 180 días (job `mantencion`). Proyección estable ~387 MB (77 %).
- Pie de página: "Pronóstico del modelo ICON (Servicio Meteorológico Alemán, DWD), procesado por el algoritmo ClimApp con mediciones de la Dirección Meteorológica de Chile; índice UV y visibilidad del modelo GFS. …" (se agregó la DMC como fuente de las mediciones).

### 2026-10-01 — rama `feature/buscador-pasos`
- Pedido del usuario: **buscador de pasos fronterizos** en `/pasos` ([ListaPasos.tsx](ClimAppWeb/web/src/components/pasos/ListaPasos.tsx)): filtra por nombre o región sin importar tildes, opción "Solo pasos con alertas" y contador de resultados.

### 2026-10-01 — rama `feature/temperatura-actual-continua`
- Pedido del usuario: la temperatura actual debe seguir la curva del pronóstico, no quedar fija en el valor de la hora. [lib/ahora.ts](ClimAppWeb/web/src/lib/ahora.ts) (algoritmo ClimApp, en el navegador, cada minuto): interpolación lineal del pronóstico horario corregido + ajuste desde la última medición cercana (≤ 3 h) que se desvanece con τ = 3 h. Reloj con `useSyncExternalStore` (en el servidor muestra el valor horario; sin desajuste de hidratación).
- `desdeAhora` conserva hasta 3 `horasPrevias` (no se muestran) para comparar la medición con la curva en su instante.
- Verificado: Quintero 22:15 → 14,5° "desde la última medición" (medido 14,8° a las 21:15; curva 14,8° a las 22:00 y 14,4° a las 23:00). Pruebas web 18/18.

### 2026-10-01 — rama `chore/quitar-nota-fuente`
- Pedido del usuario: se quitó la nota bajo el pronóstico ("Modelo ICON (DWD) · obtenida … · actualizado …. Índice UV y visibilidad: GFS. Pronóstico con corrección…") por redundante con el pie de página. Los datos `fuente`, `corridas` y `correccion` siguen en el JSON.

### 2026-10-01 — rama `feature/ubicacion-guardada`
- Inicio más rápido: muestra al instante la última comuna guardada en el dispositivo (localStorage `climapp:ubicacion`, con `origen` gps/busqueda) sin pedir el GPS. Solo si no hay nada guardado se ubica automáticamente al abrir.
- La comuna elegida en el buscador también se guarda; queda como inicio hasta que se cambie (buscador o botón "Mi ubicación"). Se eliminó `permisoConcedido` (ya no se ubica en cada visita).

### 2026-10-01 — evaluación: búsqueda por localidades (sin cambios de código)
- Pedido del usuario: buscar "Loncura" → Quintero, "Horcón" → Puchuncaví (solo búsqueda, sin datos nuevos). OSM tiene 27.858 lugares con nombre en Chile; asignados a comuna con los polígonos de `public/geo` (27.710; 148 en el mar/frontera). Loncura (suburb) → Quintero, Ritoque → Quintero, Horcón (neighbourhood) → Puchuncaví, Maitencillo/Ventanas (town) → Puchuncaví.
- Tamaño del índice: pueblos 1.093 (9 KB gzip); + sectores 2.620 (21 KB); + caseríos 16.951 (114 KB); + barrios 25.534 (176 KB). Base de datos: ~4–6 MB (≈1 %), o nada si se publica como archivo estático. Problemas: nombres repetidos (~1.500–2.300), Horcón es "barrio" en OSM, licencia ODbL (atribución y misma licencia para el índice). Alternativa oficial: entidades pobladas del Censo 2017 (INE).

### 2026-10-01 — rama `feature/ancla-mediciones`
- Reclamo del usuario: Santiago 18,5° en ClimApp vs 16,6° de la DMC a las 22:30. Causas: (1) la medición solo se asociaba a la comuna donde está la estación (Quinta Normal no es la comuna de Santiago) → Santiago sin medición; (2) el JSON solo se regenera con pronóstico/corrección nuevos, no con cada medición; (3) ICON va 1–2 °C sobre Quinta Normal en la tarde/noche y la corrección por franjas aún tiene pocos datos.
- Medido en 134 estaciones DMC (30 h): el error de ICON persiste (factor 0,95 a 1 h, 0,86 a 3 h, 0,73 a 6 h ≈ τ 20 h). Error a 1 h: 1,84 °C sin medición, 0,83 con τ = 3 h, ~0,7 con τ = 20 h.
- ETL: `correccion.medicion_cercana` (estación más cercana de la misma zona, ≤ 15 km) usada en los JSON; nueva clave Redis `mediciones` ({slug: medición, km}) publicada en cada `dmc_obs` (cada hora) y `dmc_obs` renueva la web. 159 comunas con medición cercana (Santiago → Quinta Normal, 1,6 km).
- Web: `getPronostico` usa la medición más nueva (JSON o `mediciones`); `lib/ahora.ts` τ 3 → 20 h, medición válida hasta 6 h; `ajustarHoras` aplica el mismo ajuste al hora a hora; "Medido en … (a X km)". Pruebas: ETL 68, web 20.

### 2026-10-01 — rama `feature/algoritmo-v2`
- Pedido del usuario: el algoritmo ClimApp es la base de la plataforma; aplicar de una vez el plan de mejoras. Detalle y resultados en [docs/precision-evaluacion.md §7](docs/precision-evaluacion.md).
- Diagnóstico previo: la DMC publica en `estaciones.js` qué estación usa para la temperatura actual de cada sector (Santiago Centro → Quinta Normal, Oriente → Tobalaba, Poniente → Pudahuel), pero no los límites ni las comunas de cada sector.
- **SINCA** como segunda red de mediciones ([sinca.py](ClimAppWeb/etl/src/climapp_etl/sinca.py), [build_sinca.py](ClimAppWeb/etl/scripts/build_sinca.py), catálogo `estaciones_sinca.csv`): 61 estaciones con temperatura (9 en la RM). Hora verificada: inicio de la hora en UTC−4 fijo. Job `sinca_obs` cada hora.
- Migración [0011](ClimAppWeb/db/migrations/0011_algoritmo_v2.sql): red `sinca`, `stations.altura_m`, `locations.elevacion_m`, `station_residuals` (error hora a hora con control de calidad, retención 45 días) y `algoritmo_validacion`.
- [correccion.py](ClimAppWeb/etl/src/climapp_etl/correccion.py) v2: control de calidad (rango, error, salto, pegado, vecinas), sesgo con olvido exponencial (vida media 7 días), interpolación por cuadrantes NE/NO/SE/SO con altura y retorno a ICON con la distancia, ajuste automático de τ, validación dejando cada estación fuera.
- Jobs: `residuos` (cada hora: registro + publica la clave `algoritmo` con la anomalía por comuna) y `correccion` v2 (sesgo desde el registro cada 3 h; validación diaria). Estaciones ubicadas por polígono comunal ([geo.py](ClimAppWeb/etl/src/climapp_etl/geo.py)); alturas con la API de elevación de Open-Meteo. La clave `mediciones` deja de publicarse.
- Web: `getPronostico` agrega `ancla` (anomalía, hora, τ, estaciones); [lib/ahora.ts](ClimAppWeb/web/src/lib/ahora.ts) aplica el ajuste a la temperatura actual, al hora a hora y a máximas y mínimas; API de pronóstico con caché de 60 s; crédito a SINCA en el pie.
- Primera validación (196 estaciones, ~10 mil horas): ICON 1,28 °C → sin estación 1,08 °C y con estación 0,57 °C (1 h después de la medición). τ ajustado = 4 h. Ajuste del momento en 303/346 comunas (antes 159) y sesgo en 304 (antes 209).
- INIA evaluada: 210 estaciones propias; sin servicio de datos público identificado (pendiente).
- Corrección a un diagnóstico anterior: según sus coordenadas, la estación "Quinta Normal" está en la comuna de Estación Central y Torquemada en Concón (estaban bien); los errores reales eran Pudahuel (en Quilicura) y Rodelillo (en Viña del Mar).
- Pruebas: ETL 84, web 20.
- Ajuste posterior (rama `fix/residuo-lectura-reciente`): si llega una lectura más reciente dentro de una hora ya registrada, reemplaza a la anterior (el ancla usaba hasta ~1 h de atraso). Verificado en producción: SINCA responde desde GitHub Actions (61 estaciones, 0 errores).

### 2026-10-02 — rama `feature/vercel-analytics`
- Pedido del usuario: contar visitas. **Vercel Web Analytics** (habilitado por el usuario en el panel): paquete `@vercel/analytics` y `<Analytics />` en [layout.tsx](ClimAppWeb/web/src/app/layout.tsx). Sin cookies; datos en Vercel → proyecto `clim-app` → Analytics.
- Evaluación de publicidad (sin cambios de código): requiere uso comercial → plan comercial de Open-Meteo y Vercel Pro; recomendado partir con patrocinios directos (tarjeta rotulada "Publicidad" bajo el pronóstico y en pasos), sin cookies.

### 2026-10-02 — rama `fix/pasos-volver`
- Reclamo del usuario: al volver desde un paso, `/pasos` perdía el filtro y la posición. [ListaPasos.tsx](ClimAppWeb/web/src/components/pasos/ListaPasos.tsx) guarda filtro y último paso abierto en `sessionStorage` (`climapp:pasos:lista`); al volver recupera el filtro y centra el paso abierto (una vez). Probado en Chrome sin interfaz (CDP) con `next start`: filtro "Los", paso Dos Lagunas → vuelve con el mismo filtro y en la misma posición.

### 2026-10-02 — rama `feature/mezcla-icon-ecmwf`
- Pedido del usuario: ajustar el pronóstico a Yr (ECMWF IFS 9 km). Medido en 197 estaciones: ECMWF solo es algo peor que ICON (1,23 vs 1,15 °C con algoritmo); la **mezcla 50/50** es la mejor (1,10). Decisión del usuario: mezcla. Detalle en [docs/precision-evaluacion.md §8](docs/precision-evaluacion.md).
- ETL: modelo `ecmwf` (`ecmwf_ifs`, temperatura y sensación) con descarga por corrida; el precálculo promedia por hora; `correccion.MODELOS_BASE` (el sesgo se resta a ambos); el registro del error usa la mezcla (`python -m climapp_etl residuos_reconstruir` recalculó 5 días). Validación: 1,24 → sin estación 1,04, con estación 0,56 °C.
- Comparación con Yr: [metno.py](ClimAppWeb/etl/src/climapp_etl/metno.py) (MET Norway Locationforecast, User-Agent con la URL del sitio); el job de archivo guarda ICON, ECMWF y Yr en las estaciones (migración 0012, modelo `yr`).
- Corregido: la lluvia diaria contaba GFS como 0 mm y mostraba la mitad.
- Pie: "Pronóstico de los modelos ICON … y ECMWF IFS …". Base: 68 MB. Pruebas ETL 87.

### 2026-10-03 — rama `docs/localidades`
- Pedido del usuario: localidades y barrios con pronóstico propio (microclimas; Loncura se parece más a Ventanas que a Quintero) e historial más pequeño. Propuesta en [docs/localidades-propuesta.md](docs/localidades-propuesta.md).
- Hallazgos: en Quintero/Puchuncaví el algoritmo usa una sola estación; la red CQP del MMA (SINCA) tiene 13 estaciones nuevas con temperatura en la zona (Loncura MMA, Super Sitio Ventanas, etc.). En la tarde Loncura se parece más a Ventanas que a Quintero; Valle Alegre (interior, 4,9 km) difiere 1,4 °C. **El archivo de pronósticos crece ~6 MB/día desde que se sumaron ECMWF y Yr: con la retención actual la base llegaría a ~790 MB en 2 meses.**
### 2026-10-03 — rama `feature/l0-historial` (localidades, etapa L0)
- Aprobado por el usuario: L0 + L1, todo Chile, L2 con cuota gratuita, atribución OSM. Pidió limpieza cada vez que se cumple el plazo de cada historial y seguir evaluando cuánto historial guardar según la capacidad.
- **Retención** ([jobs.py](ClimAppWeb/etl/src/climapp_etl/jobs.py) `RETENTION`): archivo de pronósticos 30 días (1 vez al día, cada 6 h, 0–48 h), observaciones 60, registro del error 35, `ingestion_runs` 30, validación 365. **Limpieza cada hora** (job `mantencion`), que además informa el tamaño de cada tabla en `ingestion_runs` (para decidir el historial según la capacidad). Proyección estable ~175 MB.
- **SINCA en la base** (migración 0013, `stations.serie`): job `sinca_catalogo` semanal descubre estaciones con temperatura vigente y desactiva las que dejan de publicar; el CSV queda como semilla. 61 → 74 estaciones (13 de la red CQP en Quintero, Puchuncaví y Concón, incluida Loncura MMA). Carga de 5 días y registro del error recalculado: 210 estaciones.
- Pruebas ETL 88.

### 2026-10-03 — rama `feature/localidades` (etapas L1 y L2)
- **3.584 localidades y barrios** de OSM en todo Chile ([build_localidades.py](ClimAppWeb/etl/scripts/build_localidades.py), `localidades.csv`, `localidades_extra.csv` con Valle Alegre). Fuente OSM guardada en `data/sources/osm_lugares.tsv` (Overpass dio 504; se usó la descarga del 2026-10-01).
- ETL: [localidades.py](ClimAppWeb/etl/src/climapp_etl/localidades.py); jobs `localidades` (cada hora, clave `lugares:<comuna>`) y `localidades_perfil` (diario, L2). Migración 0014: `station_forecast` (pronóstico de estaciones guardado: ~10.000 → ~1.800 llamadas/día a Open-Meteo) y `localidad_perfil`. GFS 2 veces al día. En cada cuadrante gana la estación de mayor peso (distancia y altura).
- Probado y descartado: ponderar costa/interior por distancia al mar (Natural Earth): validación 1,040 vs 1,026 °C.
- Web: [lib/lugar.ts](ClimAppWeb/web/src/lib/lugar.ts), `/lugar/[comuna]/[slug]`, `/api/lugar/...`, buscador con localidades (carga diferida de `localidades.json`, 75 KB comprimido; también se carga al escribir), GPS a la localidad más cercana, enlaces entre localidades, atribución OSM en el pie. Probado en Chrome sin interfaz: búsqueda (Loncura, Horcón, Valle Alegre, Maitencillo · Puchuncaví), Enter → `/lugar/puchuncavi/horcon`, inicio con lugar guardado y GPS simulado en Loncura.
- Agoté la cuota horaria de Open-Meteo en pruebas locales (límite por IP; producción no afectada).
- Pruebas: ETL 93, web 23.
- Ajuste (rama `feature/localidades-montana`): en OSM, Farellones, Baños Morales, El Volcán y otros lugares de montaña son caseríos (hamlet, excluidos). Se agregaron 15 a mano en `localidades_extra.csv` (3.599 localidades). El generador reutiliza las alturas ya calculadas (solo pide las nuevas).

### 2026-10-05 — rama `fix/lluvia-hora-consenso`
- Reclamo del usuario: en Loncura, Yr marca lluvia a las 15 h y Meteored a las 17 h; ClimApp, a las 22 h.
- Causa 1 (sistemática): Open-Meteo rotula la lluvia, su probabilidad, la nieve y el código del cielo con la hora en que **termina** el período; Yr y Meteored, con la hora en que **empieza**. ClimApp mostraba toda la lluvia una hora tarde (y la de 23 a 24 h caía en el día siguiente). `snapshot.a_hora_de_inicio` la corre una hora antes.
- Causa 2: la lluvia salía solo de ICON, el más tardío ese día (inicio por modelo: ECMWF 17 h aislado, Météo-France 19, GFS 20, ICON 22, JMA 22, GEM 23, UKMO 00). Ahora ECMWF también aporta lluvia, probabilidad y código del cielo, y se promedian con ICON (cielo: el más severo). Sin costo de cuota (≤ 10 variables).
- Resultado en Quintero: llovizna a las 16 h y lluvia desde las 21 h (antes 22 h), en línea con Yr.
- Pruebas ETL 95. Sin validación contra lluvia medida todavía (pendiente).

### 2026-10-06 — rama `fix/dias-medianoche`
- Bug reportado por el usuario (2 días seguidos): entre las 00:00 y las 01:00 el pronóstico por hora decía "Sin datos para este día". Causa: el JSON se genera con la fecha del momento (antes de medianoche) y la web solo descartaba las horas pasadas, no los días: el día anterior quedaba primero y seleccionado, sin horas.
- Web: `desdeAhora` (movido a [lib/vigencia.ts](ClimAppWeb/web/src/lib/vigencia.ts), sin dependencias, con prueba) quita también los días terminados; `Pronostico` lo vuelve a aplicar en el navegador con la hora real (la página puede venir de caché generada antes de medianoche).
- ETL: el precálculo se rehace cuando cambia el día aunque no haya corrida nueva (entre 00:00 y 00:59 se ven 6 días hasta la ingesta de las 00:59).
- Verificado en Chrome con el reloj adelantado a las 00:46: producción mostraba "Lun 5" (día anterior) seleccionado; la versión corregida parte en "Hoy" con la hora 00:00. Pruebas web 24, ETL 95.

### 2026-10-06 — rama `ccr-4fc20060-hdky4r` (lluvia medida en "Ahora")
- Reclamo del usuario: en Loncura todas las apps decían que llovía y ClimApp, "Nublado". Diagnóstico: el pronóstico sí traía lluvia (57,9 mm para el 6-oct), pero la hora en curso (23–24 h) daba 0 mm en ICON y en ECMWF (corridas de las 15:00), y el cielo de "Ahora" era solo modelo. La estación DMC de Quintero midió 5,4 mm ese día (2,6 mm en 3 h).
- Fuentes revisadas (desde GitHub Actions; este entorno no tiene red): SINCA no mide lluvia en la zona (solo TEMP, RHUM, WDIR, WSPD, GLOB); el campo de lluvia del mapa nacional de la DMC siempre trae "."; los METAR (`condicionactual.js`) traen lluvia solo en ~30 aeropuertos. **Fuente elegida: visor de precipitación por estación de la DMC** (`visorEmaPrecipitacion/<código>`): tabla de 1/3/6/12/24/36 h renovada cada ~15 min y pluviógrafo minuto a minuto. 149 estaciones, 110 con pluviómetro, 0 errores, 34 s (6 en paralelo).
- ETL: `dmc_obs.parse_precipitacion` (con muestras reales recortadas en `tests/fixtures/dmc/precipitacion_*.html`); job `dmc_lluvia` cada hora en `auto` (tras `dmc_obs`): guarda `observations.precipitacion_1h` (fila al fin del período, sin temperatura) y publica la clave Redis `lluvia`; renueva la web. Comando manual: `python -m climapp_etl dmc_lluvia`.
- Web: [lib/lluvia.ts](ClimAppWeb/web/src/lib/lluvia.ts) (estación más cercana ≤ 15 km; vigente ≤ 2 h). En "Ahora", si llovió en la última hora el cielo pasa a lluvia por intensidad (< 0,5 mm débil, < 4 mm moderada, ≥ 4 mm fuerte) con "(medida)", la tarjeta Lluvia muestra los mm medidos y una línea cita la estación ("Lluvia medida en Quintero, Climatológica (a 1,4 km): 0,1 mm entre las 22:15 y las 23:15 · 2,6 mm en 3 h"). Si no llovió en la última hora pero sí en 3 h, se informa sin cambiar el cielo. Comunas y localidades.
- Verificado con la web contra un Redis simulado (capturas en Chrome sin interfaz) en los dos casos. Pruebas: ETL 98, web 30; lint, tipos y build sin errores.

### 2026-10-06 — rama `ccr-4fc20060-hdky4r` (costo de GitHub Actions y mediciones cada 15 min)
- Pregunta del usuario: costo de actualizar más seguido. Medido en 100 corridas (tiempo de ejecución de cada job, no de cola): ~3,9 min facturados por corrida → **~3.500 min/mes**, sobre los 2.000 gratuitos de un repositorio privado (revisar github.com/settings/billing). Típica: 3 min; con descarga de modelos 5–6; `localidades_perfil` (diario) ~9 min.
- **Optimización (opción 2)**: SINCA se llevaba 75–87 s por corrida porque una consulta se colgaba hasta el plazo de 60 s (mediana real 1,2 s). Plazo de 8 s y 3 intentos en `sinca.fetch_temperaturas` → **16–20 s**, 0 errores, mismas lecturas (3.269). Lluvia DMC con 12 hilos y plazo de 20 s: 35 → 15 s. Más hilos o pedir menos días en SINCA no cambiaba nada (medido).
- **Repositorio público (opción 1)**: auditado todo el historial (99 commits, todas las ramas): sin contraseñas, tokens ni `.env` (solo las plantillas vacías), sin datos de los redactores DMC; la IP 172.16.0.188 de una muestra de la Armada es privada. El cambio de visibilidad lo debe hacer el usuario (el sistema de permisos lo bloqueó para el agente).
- **Mediciones cada 15 min**: comando `mediciones` (lluvia DMC solo a Redis + renovar la web; la base guarda una lectura por hora en `auto`) y flujo [mediciones.yml](.github/workflows/mediciones.yml) a los minutos 14, 29 y 44. **Solo corre si la variable del repositorio `MEDICIONES_15MIN` = `si`** (activarla con el repo público; en privado serían ~2.200 min/mes más). Temperaturas DMC/SINCA son horarias en la fuente: no ganan con 15 min.

### 2026-10-06 — rama `ccr-4fc20060-hdky4r` (disparador de las mediciones)
- PR #38 fusionado; repositorio público; variable `MEDICIONES_15MIN` creada por el usuario. Producción verificada: corrida manual de "Mediciones" (29 s, 108 estaciones con lluvia, 46 lloviendo) y la página de Loncura mostró "Lluvia medida en Quintero, Climatológica".
- **El "schedule" de GitHub no disparó ninguna medición** (03:14, 03:29, 03:44 UTC). En este repositorio casi no dispara: la ingesta horaria se lanzó por "schedule" solo 10 veces en 2 días (cada 4–6 h, hasta 40 min tarde).
- [0015_disparador_mediciones.sql](ClimAppWeb/db/migrations/0015_disparador_mediciones.sql): `ops.disparar_mediciones()` + tarea `climapp-mediciones` (`14,29,44 * * * *`), mismo token del Vault que la ingesta. `mediciones.yml` ahora respeta `MEDICIONES_15MIN` también cuando lo dispara Supabase (antes todo `workflow_dispatch` corría); a mano, entrada "forzar". SQL validado con pglast.

### 2026-10-06 — rama `ccr-4fc20060-hdky4r` (lluvia por mediana de modelos y neblina)
- Reclamo del usuario: la temperatura está bien, pero la lluvia hora a hora alterna entre horas con y sin lluvia y la neblina no es fiable. **Primera evaluación contra mediciones** ([docs/precision-evaluacion.md §10](docs/precision-evaluacion.md)): pluviógrafos de 111 estaciones DMC (48 h, 5.548 horas) y METAR de 14 aeropuertos (15 días, 4.885 horas) contra 7 modelos de Open-Meteo (corridas previas, plazos 0–24 y 24–48 h). Datos recolectados desde GitHub Actions con un flujo temporal (ya eliminado).
- Hallazgos: el esquema anterior pronosticaba el doble de horas de lluvia (sesgo 2,0–2,4, 60 % de falsas alarmas); la probabilidad está mal calibrada (90–100 % → llovió 65 %); los códigos 45/48 de los modelos acertaron 10 % de las horas con niebla/neblina (CSI 0,08).
- **Lluvia**: mediana de ICON, ECMWF, GFS, UKMO y JMA; la hora llueve si es ≥ 0,2 mm, con suavizado de 3 h en dos pasos; intensidad por mm (`snapshot.cielo_por_hora`). CSI 0,36 → 0,47 (pluviógrafos) y 0,36 → 0,43 (METAR); falsas alarmas 62 % → 38–45 %; la mitad de cambios llueve/no llueve. Lluvia diaria: mediana de los totales de cada modelo.
- **Neblina**: humedad media ICON + ECMWF ≥ 93 % sin lluvia → código 45, rotulado "Neblina" en la web (antes "Niebla"); los códigos 45/48 de los modelos se descartan. CSI 0,08 → 0,18 (detecta 33 % de las horas). ECMWF ahora entrega humedad.
- ETL: GFS agrega lluvia; UKMO y JMA (solo lluvia, una petición conjunta cada 6 h, ~1.500 llamadas/día a Open-Meteo) se descargan solo con la migración [0016](ClimAppWeb/db/migrations/0016_modelos_lluvia.sql) aplicada (`jobs.modelos_activos`); sin ella la mediana usa ICON, ECMWF y GFS (CSI 0,47 / 0,39). Pruebas ETL 103, web 30.
- Fusionado (PR #40) y aplicado en producción (descarga de pronóstico + precálculo manual): en Loncura la lluvia del evento quedó continua (sin horas sueltas). Ajuste (PR siguiente): el resumen diario mostraba "Neblina" en casi todos los días secos (máximo de los códigos) → `cielo_del_dia`: la neblina solo manda con ≥ 8 h. Pruebas ETL 104.

### 2026-10-06 — rama `ccr-4fc20060-hdky4r` (probabilidad de lluvia recalibrada)
- Pedido del usuario: recalibrar la probabilidad de lluvia. Con 10.433 horas (pluviógrafos DMC + METAR) la media ICON + ECMWF sobreestimaba (50–70 % → llovió 33 %). **Logística** sobre logit(media ICON + ECMWF) y la fracción de modelos con ≥ 0,1 mm (`snapshot.probabilidad_calibrada`, coeficientes para 5 y 3 modelos): BSS +0,23 → +0,37/+0,43 en validación cruzada entre conjuntos; 50–70 % → llovió 59 %. Probabilidad del día: 1 − (Π(1 − p_hora))^0,5 (`probabilidad_del_dia`). Detalle en [docs/precision-evaluacion.md §10](docs/precision-evaluacion.md). Pruebas ETL 106.

### 2026-10-06 — rama `ccr-4fc20060-hdky4r` ("Ahora" coherente con la estación seca)
- Reclamo del usuario (captura de Loncura, 06:23): ícono y texto "Lluvia" (pronóstico de la hora: 0,5 mm, 58 %) mientras la línea de abajo decía "Sin lluvia en la última hora en Quintero, Climatológica (a 1,4 km) hasta las 05:45". La medición solo podía poner lluvia, nunca quitarla.
- [lib/lluvia.ts](ClimAppWeb/web/src/lib/lluvia.ts): `estadoLluvia` agrega `seco` (sin lluvia en la última hora en una estación a ≤ 5 km y con medición de ≤ 75 min; la lluvia es local, por eso el radio es menor que los 15 km para confirmar lluvia) y `cieloAhora`: si llueve en la estación → lluvia "(medida)"; si está seca y el pronóstico decía llovizna/lluvia/chubascos → nublado o parcial según la nubosidad, "(sin lluvia medida)"; nieve y tormenta no se tocan. La tarjeta Lluvia muestra "0,5 mm pronost." y los mm con coma decimal (antes "0.5 mm"); "· 0 mm en 3 h" ya no se muestra. Verificado con Redis simulado (captura). Pruebas web 32.

### 2026-10-06 — rama `chore/migraciones-0015-0016` (pendientes de la sesión del celular)
- Aprobado por el usuario: aplicar 0015 y 0016. **Aplicadas desde el PC**: tarea `climapp-mediciones` (minutos 14, 29 y 44) activa; GitHub respondió 204 a un disparo manual y la tarea disparó sola la medición de las 11:29 (ambas corridas OK). Antes, el "schedule" de GitHub había corrido "Mediciones" una sola vez en 7 h.
- UKMO y JMA descargados (`forecast_current`: 5 modelos × 73.536 filas); la lluvia de Quintero ya usa ICON, ECMWF, GFS, UKMO y JMA. Base: 126 MB (`forecast_current` 71 MB); proyección estable ~200 MB (40 %).
- **Cuota de Open-Meteo**: con UKMO/JMA (~1.500/día) el uso estimado llegaba a ~10.500/día (límite gratuito 10.000). `localidades_perfil` ahora pide ICON y ECMWF en la misma consulta (~2.370 → ~1.180 llamadas/día) → total estimado ~9.300/día.
- GitHub Actions: el repositorio es público → minutos gratuitos; se cierra el pendiente de facturación.

### 2026-10-06 — rama `feature/vigilancia-rango-lluvia` (pendientes, sección 3)
- **Rango de inicio de la lluvia (RF05.3)**: `snapshot.proxima_lluvia` (48 h): primer tramo de lluvia de consenso (`inicio`/`fin`) y hora en que la empieza cada modelo (`desde`/`hasta`, `modelos_con_lluvia` de `modelos`). Web: [lib/proximaLluvia.ts](ClimAppWeb/web/src/lib/proximaLluvia.ts) arma el texto con la hora real ("Lluvia probable desde las 15:00 · los modelos la empiezan entre las 14:00 y las 21:00 (5 de 5 modelos)", "Lluvia hasta cerca de las 02:00 de mañana", "Posible lluvia … (solo 2 de 5 modelos)"); se muestra en "Ahora" salvo que la estación cercana mida lluvia. Verificado en Chrome (Loncura lloviendo, Puerto Montt, Punta Arenas sin lluvia).
- **Vigilancia de fallas**: `/api/health` revisa cada dato con su plazo (pronóstico 8 h, ajuste del momento 3 h, lluvia medida 2 h, avisos 3 h) y responde 503 con los atrasados. Flujo [vigilancia.yml](.github/workflows/vigilancia.yml) cada hora: si la salud no es 200, la corrida falla y GitHub avisa por correo. Disparo desde Supabase: migración [0017](ClimAppWeb/db/migrations/0017_disparador_vigilancia.sql) (minuto 37).
- Pruebas: ETL 107, web 35.

### 2026-10-06 — rama `feature/puertos`
- Migración 0017 (vigilancia) aplicada y verificada: tarea `climapp-vigilancia` (minuto 37); primera corrida OK.
- **Puertos** (pedido del usuario, sección 3 de pendientes): **44 puertos** curados a mano en [puertos_fuente.csv](ClimAppWeb/etl/data/catalog/puertos_fuente.csv) (capitanías y estaciones de la Armada con nombre real + Antofagasta, Castro, Punta Arenas, Porvenir y Puerto Williams); [build_puertos.py](ClimAppWeb/etl/scripts/build_puertos.py) asigna la comuna por polígono (Lirquén → Penco, Chacao → Ancud, Puerto Edén → Natales) y genera `puertos.csv` y `web/public/puertos.json`. Semilla: `locations` tipo `puerto` (slug `puerto-<x>`), migración [0018](ClimAppWeb/db/migrations/0018_puertos.sql) (`comuna_id`).
- ETL: pronóstico propio en el punto del puerto solo con ICON y ECMWF (`MODELOS_PUERTO`, por cuota); oleaje propio; **oleaje de todos cada 6 h en vez de 3 h** (el modelo de oleaje se renueva cada 6–12 h; compensa la cuota de los puertos); corrección del algoritmo, medición cercana y ajuste del momento también en puertos; oleaje hora a hora (48 h) en el JSON del puerto; clave `puertos` (resumen para `/puertos`, de norte a sur por región, islas al final).
- Web: `/puerto/<x>` (viento en **nudos** en toda la vista con `VientoEnNudos`, tabla "El mar hora a hora", avisos de la comuna), `/puertos` (por región: viento, olas, ráfagas y olas máximas de hoy, avisos), "Puertos" en la navegación, puertos en el buscador ("Puerto de Quintero"), enlace al puerto desde su comuna. Lluvia del hora a hora con coma decimal. Revisado con capturas (celular).
- Pruebas: ETL 108, web 35.

### 2026-10-06 — rama `docs/inia` (evaluación de INIA, sin cambios de código)
- Pedido del usuario: evaluar la red agrometeorológica de INIA. **Sus servidores de datos están caídos** (agrometeorologia.cl, agromet.inia.cl y tizon.inia.cl, en 200.54.96.5–6, rechazan la conexión desde este PC y desde GitHub Actions en EE. UU.; www.inia.cl responde): no es un bloqueo a ClimApp.
- Con la lista de estaciones descargada el 2026-10-01: 481 estaciones (210 INIA y 271 de otras redes: DMC 112, Servimet 42, CEAZA 34, Arauco 30, MMA-DMC 18, etc.). Sin contar las DMC, hay estaciones en **207 comunas, 119 de ellas hoy sin estación DMC/SINCA propia** (sobre todo rurales del centro y sur: Alhué, Arauco, Bulnes, Calbuco, Cañete, Carahue, Castro, Chonchi, Curacautín, Frutillar, Futrono, Gorbea…).
- No se encontraron condiciones de uso ni un servicio de datos público (datos.gob.cl: 0 resultados); el portal muestra los datos por variable y descarga por formulario. Varias redes son de terceros (Arauco, Agrichile, APECO): usarlas requiere permiso.

### 2026-10-06 — rama `feature/lluvia-24h`
- Pedido del usuario: lluvia caída en las últimas 24 h. El dato ya venía en la clave `lluvia` (visor de precipitación DMC: 1/3/6/12/24/36 h, cada 15 min; 108 estaciones con dato de 24 h, 69 con lluvia el 6-oct). Web ([lib/lluvia.ts](ClimAppWeb/web/src/lib/lluvia.ts), "Ahora"): la tarjeta Lluvia agrega "24 h: X mm" de la estación cercana (≤ 15 km) y la línea de la estación suma "· X mm en 24 h"; también se informa si llovió en 24 h aunque no en las últimas 3 h. Verificado con captura de Loncura (Quintero Climatológica: 37,3 mm en 24 h). Pruebas web 36.

### 2026-10-07 — rama `chore/estimacion-5min`
- Pedido del usuario: la estimación de "Ahora" se actualiza **cada 5 minutos** (antes cada minuto). [lib/ahora.ts](ClimAppWeb/web/src/lib/ahora.ts): `PASO_MS` = 5 min; el reloj de la página (temperatura estimada, horas vigentes, lluvia medida, próxima lluvia) avanza en tramos de 5 min. Texto: "… · se actualiza cada 5 minutos".

### 2026-10-08 — rama `feature/ahora-desplegable`
- Pedido del usuario: los textos bajo las tarjetas de "Ahora" (lluvia medida, temperatura medida y nota de la estimación) quedan en una fila **plegable** ("Mediciones en <estación>", cerrada por defecto, `<details>`). La línea de próxima lluvia queda visible fuera del pliegue (es aviso de pronóstico).
- Pedido del usuario: la **lluvia acumulada en 24 h** solo se muestra si llueve en la estación o si queda lluvia pronosticada en lo que resta del día (`lluviaRestoDelDia` en [lib/lluvia.ts](ClimAppWeb/web/src/lib/lluvia.ts): cielo de lluvia/tormenta o ≥ 0,2 mm en alguna hora restante de hoy). Verificado con capturas de Loncura (cerrado, abierto y sin el acumulado). Pruebas web 37.

### 2026-10-09 — rama `ccr-4fc20060-hdky4r` (créditos en el pie)
- Pedido del usuario: en el pie, junto a "Marco (sin S)", créditos a JotaPé → "Marco (sin S) · Créditos: JotaPé" ([Footer.tsx](ClimAppWeb/web/src/components/Footer.tsx)).
- Pedido del usuario (mismo día): se quitó el texto de créditos a JotaPé; el pie vuelve a decir solo "Marco (sin S)".

### 2026-10-26 — rama `feature/recalibracion-octubre`
- Pregunta del usuario sobre los correos "Ingesta: All jobs have failed": casi todas las fallas del 13 y 14-oct fueron SINCA sin responder (una del 11-oct, la DMC); el resto de la ingesta corrió y la web siguió al día. Decisión del usuario: **mantener** el correo ante cualquier fuente caída.
- Pedido del usuario: recalibrar el algoritmo con los datos acumulados. Evaluación fuera de muestra con 4 semanas (104 mil horas de error en 213 estaciones, archivo a 0–48 h, lluvia DMC de 127 estaciones y corridas previas de los 5 modelos de lluvia). Detalle en [docs/precision-evaluacion.md §11](docs/precision-evaluacion.md).
- **Sesgo de temperatura por hora local con las horas vecinas (±2 h)** en vez de 4 franjas de 6 h, K 12 → 6 ([correccion.py](ClimAppWeb/etl/src/climapp_etl/correccion.py), `N_FRANJAS`, `VENTANA_HORAS`): error con corrección 1,043 → 1,005 °C; ajuste del momento 1 h después 0,629 → 0,589 °C. Migración [0019](ClimAppWeb/db/migrations/0019_sesgo_por_hora.sql) (`station_bias.franja` 0–23). Localidades: `franjas` con 24 horas; [lugar.ts](ClimAppWeb/web/src/lib/lugar.ts) acepta ambos formatos.
- **Lluvia**: umbral de la mediana 0,2 → 0,5 mm (`LLUVIA_MM`; CSI 0,32 → 0,36, horas de lluvia pronosticadas 2,2 → 1,2 veces las medidas, falsas alarmas 65 → 51 %); débil bajo 1 mm (`DEBIL_MM`). **Probabilidad** recalibrada con 52.790 horas (agrega la mediana de mm): 50–60 % → llovió 55 % (antes 39 %).
- Sin cambios (probado sin mejora): vida media del sesgo, MOS, parámetros de la interpolación espacial, sesgo por zona, mezcla 60/40. **Yr no entra a la mezcla** (peor que ICON y ECMWF a 0–48 h).
- Pruebas: ETL 108, web 38.
- Aplicado en producción (autorizado por el usuario): migración 0019, PR #53 fusionado; `correccion`, `residuos`, `precalculo` y `localidades` ejecutados con el código nuevo (`station_bias`: 213 estaciones × 24 horas; Quintero con 24 horas de corrección); web renovada y `/api/health` OK.

### 2026-10-29 — rama `fix/upstash-limite`
- Reclamo del usuario (captura): el inicio decía "No se pudo cargar el listado de comunas" y el buscador no mostraba localidades. Causa: **Upstash rechaza todo** ("This database has reached current Fixed plan limits"): `/api/locations`, `/api/health` y la API de pronóstico respondían 502; las páginas en caché seguían funcionando. Consumo: cada precálculo escribía ~24 MB (427 JSON) y corrió 374 veces en 30 días (~10 GB/mes), más un SET por clave (~250 mil escrituras de localidades al mes).
- ETL ([redis.py](ClimAppWeb/etl/src/climapp_etl/redis.py)): valores de ≥ 2 KB comprimidos (`gz:` + gzip en base64) y escritura con MSET en lotes de ≤ 700 KB: precálculo 24 MB → 3,7 MB y 427 → 6 comandos. Web ([lib/redis.ts](ClimAppWeb/web/src/lib/redis.ts)): `decodificar` lee ambos formatos.
- Respaldo estático del índice: `web/public/comunas.json` ([export_indice.py](ClimAppWeb/etl/scripts/export_indice.py), 346 comunas, 42 KB); `cargarIndice` lo usa si `/api/locations` falla (buscador y "Mi ubicación" siguen funcionando sin Redis).
- Pruebas: ETL 110, web 39; tipos, lint y build sin errores.
- **Pendiente del usuario**: restablecer Upstash (pasar la base a Pay as you go con tope de gasto en la consola de Upstash, o esperar el reinicio mensual del plan gratuito); luego ejecutar `precalculo`, `localidades`, `residuos` y `dmc_lluvia` para republicar.

### 2026-10-29 — rama `feature/respaldo-datos`
- Decisión del usuario: seguir con el plan gratuito de Upstash; la web debe mostrar los datos igual. Con Upstash bloqueado, las páginas de comunas, localidades y puertos daban 500 al vencer la caché.
- **Respaldo en GitHub**: con `CLIMAPP_RESPALDO_DIR`, `redis.publish` escribe además cada clave como JSON (`loc:quintero` → `loc/quintero.json`) **antes** de intentar Redis. Los flujos `ingesta` y `mediciones` suben ese directorio (paso `if: always()`) a la **etiqueta `datos`** con [publicar_respaldo.sh](ClimAppWeb/etl/scripts/publicar_respaldo.sh): commit sin padre (no acumula historial), árbol anterior + archivos nuevos, `--force-with-lease` con reintentos. Etiqueta y no rama: Vercel no despliega y `git fetch` no la descarga.
- Web ([lib/redis.ts](ClimAppWeb/web/src/lib/redis.ts)): si Upstash falla o no está configurado, `getJson` lee las mismas claves de `raw.githubusercontent.com/marcoantoniovale/ClimApp/datos/…` con la misma caché (`CLIMAPP_RESPALDO_URL` para cambiarlo). `/api/revalidate` no usa el respaldo.
- Prueba: una corrida `auto` desde la rama subió 770 archivos (427 `loc`, 335 `lugares`, algoritmo, lluvia, avisos, pasos, puertos, índice). `next start` local con Upstash bloqueado: comunas, localidades (Loncura, Horcón), puertos, pasos, avisos y API en 200.
- `ingesta.yml`: más comandos manuales (`dmc_lluvia`, `residuos`, `localidades`). Pruebas: ETL 112, web 40.

### 2026-10-29 — rama `feature/cuota-upstash`
- Pedido del usuario: con la cuota agotada la app debe seguir con los pronósticos registrados, y evaluar si bajar la frecuencia de actualización evita pasar la cuota. Plan gratuito de Upstash: **500 mil comandos y 10 GB de transferencia al mes**.
- **Escrituras del ETL** (`ingestion_runs`, 28 días, escalado a 30): antes ~11 GB y ~440 mil comandos al mes (precálculo 401 corridas × 23 MB y un SET por clave; localidades 763 × 2,2 MB y 335 SET) → **ambos límites agotados solo con escrituras**. Con la compresión y MSET (PR #55): **~2,2 GB y ~9 mil comandos al mes** (precálculo 3,6 MB y 6 comandos; localidades 0,74 MB y 2 comandos). Bajar la frecuencia ahorraría poco: localidades cada 3 h en vez de cada hora ahorraría ~0,4 GB.
- **Lecturas de la web**: lo que queda en duda (depende de las visitas y de los robots). Antes, cada página sin caché leía 6 claves (~32 KB, incluido `algoritmo` completo). Ahora [data.ts](ClimAppWeb/web/src/lib/data.ts) lee solo `loc` + `lugares` por página (2 comandos, ~11 KB) y las claves comunes (`avisos`, `algoritmo`, `lluvia`, `puertos`; `pasos`, `pasos_dmc`) en una petición idéntica en todo el sitio, que Next.js guarda una vez. Margen estimado: ~7.700 páginas sin caché al día antes de agotar los comandos.
- **Cuota agotada**: `redis.publish` reconoce la respuesta de Upstash ("reached current Fixed plan limits", 403) → no falla (el dato ya está en el respaldo), deja de intentar Redis en ese proceso y `auto` informa "SIN CUOTA"; ya no llegan correos de falla por esto. `auto` registra los comandos y MB enviados a Upstash en cada corrida. `/api/health` informa `fuente` (`redis` o `respaldo`); con respaldo y datos al día responde 200, y `vigilancia.yml` lo muestra como advertencia.
- Pruebas: ETL 113, web 40; tipos, lint y build sin errores. Probado con `next start` y Upstash bloqueado.

### 2026-10-29 — rama `feature/lectura-github`
- Pedido del usuario: la estimación de "Ahora" se actualiza **cada 15 minutos** (antes 5; `PASO_MS` en [lib/ahora.ts](ClimAppWeb/web/src/lib/ahora.ts) y texto "se actualiza cada 15 minutos").
- Pedido del usuario: leer de GitHub y dejar en Upstash solo lo global. **Las claves por ubicación (`loc:*`, `lugares:*`, ~95 % de los bytes) ya no se escriben en Upstash** (`redis.SOLO_RESPALDO`, con `CLIMAPP_RESPALDO_DIR` activo); solo van al respaldo. En Upstash quedan las globales (avisos, algoritmo, lluvia, puertos, pasos, pasos_dmc, índice, meta, revalidar y la nueva `respaldo`).
- Tras subir el respaldo, `ingesta.yml` ejecuta `python -m climapp_etl respaldo_publicado` (`CLIMAPP_RESPALDO_SHA`): guarda en Redis `respaldo = {sha, generado}` y renueva la web. `auto` ya no renueva antes de la subida cuando hay respaldo. `publicar_respaldo.sh` entrega el commit en `GITHUB_OUTPUT`.
- Web: `getPorUbicacion` ([lib/redis.ts](ClimAppWeb/web/src/lib/redis.ts)) lee `loc`/`lugares` de `raw.githubusercontent.com/<repo>/<commit>/…` (URL inmutable, un día en caché), con jsDelivr en el mismo commit si falla; sin la clave `respaldo` (Upstash caído), desde la etiqueta `datos`.
- Consumo estimado de Upstash: escrituras ~2,2 GB → ~0,1 GB al mes; lecturas por página sin caché 2 → 0 comandos (solo las globales, compartidas en todo el sitio). Costo: una página sin caché tarda ~0,3–0,8 s en vez de ~0,1 s (las páginas y la API sirven la versión en caché mientras se regenera).
- Probado con `next start` y un Upstash simulado: Upstash solo recibe las claves globales y `respaldo`; comuna, localidad, puerto y API en 200. Pruebas: ETL 114, web 41.

### 2026-11-28 — rama `ccr-4fc20060-hdky4r` (errores de ingesta: SINCA)
- Reclamo del usuario: muchos errores de ingesta. Revisadas 1.400 corridas (6-oct a 28-nov) y 22 registros: **ninguna corrida exitosa desde el 2026-10-15 14:59 UTC** (~1.150 en rojo), siempre por el **SINCA**: `sinca_obs` ("SINCA no respondió") desde el 15-oct y `sinca_catalogo` (`HTTP 403 Forbidden` en `listadomapa2k19`) desde el ~18-oct. El catálogo es semanal, pero al no terminar bien se reintentaba cada hora. El resto de la ingesta funcionaba. Se pierden las 74 estaciones SINCA del algoritmo (127 estaciones en `residuos`, antes ~210; sobre todo Santiago y la red CQP de Quintero/Puchuncaví/Concón).
- Otras causas, aisladas: Upstash sin cuota (28–29 oct, ~20 corridas), Open-Meteo 503 (1), DMC sin respuesta (1); sin corridas del 2 al 6 de noviembre (causa no confirmada). Sin errores 429 de Open-Meteo.
- [jobs.py](ClimAppWeb/etl/src/climapp_etl/jobs.py): `NO_FATALES` (`sinca_catalogo`, `sinca_obs`): su falla queda como advertencia (`::warning` en el resumen de la corrida de GitHub y error en `ingestion_runs`) y no deja la corrida en rojo; las demás fallas sí. `REINTENTO_TRAS_FALLA`: tras una falla, `sinca_catalogo` espera 24 h (`espera_tras_falla`, `db.last_attempt`). Simulado sin base: 403 del SINCA → corrida OK; falla de `dmc_obs` → corrida en rojo. Pruebas ETL 117.
- Verificado en producción (corrida manual tras fusionar el PR #59): **primera corrida en verde desde el 15-oct**; `sinca_catalogo` se omitió (falló a las 05:05) y `sinca_obs` quedó como advertencia. El respaldo sube ~770 archivos cuando corre el precálculo y ~339 cuando no (sin pronóstico nuevo): no es una falla.
- No se probó leer el SINCA con otro User-Agent: sería esquivar un bloqueo del sitio (el sistema de permisos lo impidió).

### 2026-11-28 — rama `ccr-4fc20060-hdky4r` (algoritmo: validación, lluvia, resumen del día; temas claro/oscuro)
- Pedido del usuario: validación fuera de muestra, revisar la lluvia con noviembre, coherencia de la probabilidad del día con el hora a hora y mejores íconos del día. Detalle en [docs/precision-evaluacion.md §12](docs/precision-evaluacion.md).
- **Validación diaria fuera de muestra** (`correccion.validar_fuera_de_muestra`, `jobs._validar`): cada uno de los últimos 7 días se corrige con el sesgo aprendido hasta el día anterior. Con datos reales: ICON 1,20 → con estación 0,93 °C (antes, dentro de muestra, 0,87) → 1 h después 0,55 °C.
- **Lluvia** con 142.879 horas de pluviógrafos DMC (3-oct a 27-nov) y los 5 modelos ([evaluar_lluvia.py](ClimAppWeb/etl/scripts/evaluar_lluvia.py) + [evaluacion_lluvia/](ClimAppWeb/etl/scripts/evaluacion_lluvia/)): umbral 0,5 mm se mantiene; **probabilidad horaria recalibrada** (sobrestimaba: 50–60 % → llovió 40 %; BSS fuera de muestra +0,19 → +0,25 en noviembre).
- **Probabilidad del día**: la fórmula está bien calibrada y se mantiene, pero las horas que se ven como 0 % ya no suman (antes 21 horas de 1 % daban 10 % en el día; llovía ~1 %) y el día nunca es menor que su hora más probable. **Hoy** se resume con las horas que quedan ([lib/dia.ts](ClimAppWeb/web/src/lib/dia.ts)) y el detalle del día explica el % ("de que llueva en algún momento · la hora más probable es…").
- **Ícono del día** (`snapshot.cielo_del_dia`): ya no es el peor momento; lluvia (≥ 6 h o ≥ 5 mm) o chubascos (a ratos) con la intensidad del total; ≥ 40 % sin horas de lluvia → chubascos débiles; día seco por la nubosidad de 8 a 20 h. Tormenta y nieve por hora solo con precipitación (76 de 98 horas de "tormenta" no la tenían). Íconos nuevos ([WeatherIcon.tsx](ClimAppWeb/web/src/components/WeatherIcon.tsx)): sol con rayos, mayormente despejado, chubascos con sol/luna, gotas según intensidad, llovizna con puntos.
- Pedido del usuario: **modo claro y oscuro** ([globals.css](ClimAppWeb/web/src/app/globals.css), [TemaBoton.tsx](ClimAppWeb/web/src/components/TemaBoton.tsx)): botón sol/luna en la cabecera; por defecto sigue el sistema; la elección queda guardada en el dispositivo (`climapp:tema`) y un script en `<head>` la aplica antes de pintar. Claro en la misma escala (fondos slate-100/blanco, escala slate invertida, acentos un tono más oscuros); oscuro un poco más oscuro (`#0a1020`).
- **Botón de ubicación duplicado** en el inicio (buscador + "Mi ubicación"): el buscador acepta `conUbicacion={false}`.
- Corrección: el pendiente "sin corridas del 2 al 6 de noviembre" era un error de lectura (sí hubo corridas).
- Prueba total: ETL 120, web 45; tipos, lint y build; precálculo en seco con datos reales (GitHub Actions, transacción deshecha) y web local con esos JSON en modo claro y oscuro (Quintero, Loncura, Punta Arenas, inicio).

### 2026-11-28 — rama `ccr-4fc20060-hdky4r` (neblina según su densidad)
- Pedido del usuario: ícono de la neblina según su densidad. Evaluado con 52 mil METAR de 21 aeropuertos (archivo de Iowa State, agosto a noviembre; [evaluar_neblina.py](ClimAppWeb/etl/scripts/evaluar_neblina.py)). Detalle en [docs/precision-evaluacion.md §13](docs/precision-evaluacion.md).
- La humedad indica también la densidad, y el viento en calma la aumenta. **Índice** = humedad media ICON + ECMWF ± 1,5 por viento (< 5 km/h suma, ≥ 10 km/h resta); neblina desde 96 (antes humedad ≥ 93: 3,2 veces más horas que las observadas; CSI 0,150 → 0,182). **Niveles**: 96–98 "Neblina débil" (hubo neblina 16 %), 98–99,5 "Neblina" (24 %), ≥ 99,5 "Niebla densa" (39 %; < 1 km 25 %).
- ETL (`snapshot.indice_neblina`, `nivel_neblina`, `neblina_del_dia`): campo `neblina` (1–3) en horas y días. Web: texto e ícono por nivel en "Ahora", hora a hora y días ([WeatherIcon.tsx](ClimAppWeb/web/src/components/WeatherIcon.tsx)); la tarjeta de hoy recalcula el nivel con las horas que quedan.
- Pruebas: ETL 121, web 46; tipos, lint y build.

### 2026-11-30 — rama `ccr-4fc20060-hdky4r` (humedad e índice UV en "Ahora")
- Pedido del usuario: humedad e índice UV en la tarjeta del clima actual, con la información uniforme. [Ahora.tsx](ClimAppWeb/web/src/components/pronostico/Ahora.tsx): seis casillas iguales (`Casilla`: título, valor y una línea de detalle), 3 columnas en el celular y 6 en pantallas anchas: **Sensación** (más fría / más cálida / igual a la real; sale de bajo la temperatura), **Viento** (flecha y velocidad; dirección y ráfagas), **Lluvia** (probabilidad; mm y, si corresponde, lo caído en 24 h), **Humedad** (punto de rocío), **Índice UV** (categoría y máximo de hoy; los puertos no tienen UV: "sin dato") y **Hoy** (máx. / mín.).
- Revisado con capturas (celular y escritorio, claro y oscuro: Santiago, Loncura, puerto de Quintero). Pruebas web 46; tipos, lint y build.

### 2026-12-17 — rama `feature/comparacion-yr-meteored`
- Pedido del usuario: comparar los pronósticos con Yr y Meteored y aplicar los ajustes necesarios. Detalle en [docs/precision-evaluacion.md §14](docs/precision-evaluacion.md). Las diferencias con otras aplicaciones indican dónde mirar; los ajustes se deciden con mediciones.
- **Resultado** (30 días, estaciones DMC, 0–48 h): temperatura ClimApp 0,97 °C, Yr 1,44; viento 5,04 vs 6,74 km/h. Acercarse a Yr empeoraría. **Meteored prohíbe la extracción masiva y usar sus datos para perfeccionar modelos**: lectura única de 8 páginas, sin guardar datos ni calibrar con ellos.
- **Nubosidad e ícono** (mostraba demasiado "nublado"): ICON contaba enteros los cirros (+17 puntos vs METAR). Ahora nubes bajas y medias de ICON + ECMWF, calibradas (`snapshot.nubosidad_calibrada`); en horas secas el ícono sale de la nubosidad: clase correcta 59–61 → 69 %.
- **Viento**: mezcla ICON + ECMWF (5,23 → 5,04 km/h); ráfagas de ICON.
- **Sesgo de temperatura** a la hora más cercana de la lectura (`correccion.hora_cercana`; antes quedaba ~40 min corrido), ventana ±1 h y K 3: 0,987 → 0,973 °C.
- **Séptimo día completo** (`FORECAST_DAYS` 8; le faltaban 3 horas). Sin costo de cuota (ICON 14 variables, ECMWF 10; punto de rocío calculado).
- Scripts nuevos: [evaluar_archivo.py](ClimAppWeb/etl/scripts/evaluar_archivo.py) (modelos, Yr y ClimApp contra las estaciones) y [evaluar_nubosidad.py](ClimAppWeb/etl/scripts/evaluar_nubosidad.py) (METAR).
- Pruebas: ETL 125, web 46; corrida en seco con datos en vivo en 8 ciudades. Sin migraciones.
- Aplicado en producción (autorizado por el usuario): PR #65 fusionado; `pronostico`, `correccion` y `precalculo` ejecutados en Actions; 427 ubicaciones publicadas, séptimo día con 24 horas, `/api/health` OK.

### 2026-12-17 — rama `fix/avisos-zonas`
- **56 de los 102 avisos de la Armada desde fines de septiembre quedaban sin asignar a comunas en todo o en parte** (p. ej. "Taltal a Punta Boyeruca", vigente, por viento): aparecían en `/avisos`, pero no en las páginas de sus comunas. Quedaban como `parcial` en `ingestion_runs`, sin alerta.
- [avisos.py](ClimAppWeb/etl/src/climapp_etl/avisos.py): entiende "Región de/del …" (la región, no la comuna homónima), "latitud 60 gds sur", "sector", "aguas interiores" y lugares nuevos (Boyeruca, Guamblin, Guafo, Golfo Trinidad, Faro Corona, acceso oceánico del Chacao, Puluqui, islas Desertores, Paso Tamar, Quintay, zonas antárticas; coordenadas de OpenStreetMap). Los tramos incluyen la comuna de cada extremo aunque su cabecera quede fuera (Faro Corona → Ancud). Las regiones y los tramos no incluyen la Antártica ni las islas oceánicas. Solo se asignan comunas, no puertos (la web usa la comuna del puerto).
- Verificado con las 57 zonas históricas: quedan 2 sin resolver (títulos sin zona) y ninguna zona que ya se entendía pierde comunas. Pruebas ETL 129.

### 2026-12-20 — rama `ccr-4fc20060-hdky4r` (mapa)
- Pedido del usuario: mapa con los lugares cercanos, su pronóstico de hoy y la última temperatura, según el zoom y centrado en la ubicación elegida o actual; al tocar un lugar se actualiza la información. Maqueta aprobada por el usuario.
- ETL ([mapa.py](ClimAppWeb/etl/src/climapp_etl/mapa.py), `jobs._publicar_mapa` dentro del job `localidades`, cada hora): clave `mapa` solo en el respaldo de GitHub (`SOLO_RESPALDO`, no en Upstash): 3.989 puntos (346 comunas, 44 puertos, 3.599 localidades) con la temperatura de la hora actual y las 6 siguientes (localidades = comuna + su desfase, como `lugar.ts`), cielo, neblina, resumen de hoy y anomalía del momento; ~660 KB (~160 KB comprimido). Los JSON de comunas y puertos se leen de `location_snapshots` extrayendo en SQL solo las horas y el día necesarios.
- Web: `/mapa` ([MapaVista.tsx](ClimAppWeb/web/src/components/mapa/MapaVista.tsx), [MapaLeaflet.tsx](ClimAppWeb/web/src/components/mapa/MapaLeaflet.tsx), [FichaLugar.tsx](ClimAppWeb/web/src/components/mapa/FichaLugar.tsx)) con Leaflet; `/api/mapa`; [lib/mapa.ts](ClimAppWeb/web/src/lib/mapa.ts): temperatura del marcador con la misma fórmula que "Ahora" (`estimacionActual`), comunas siempre, puertos desde zoom 10 y localidades desde zoom 11, marcadores que se tapan se ocultan (prioridad: elegido, comunas, puertos, localidades). Al tocar un marcador, la ficha "Ahora" del lugar se carga abajo y la dirección cambia (`/mapa?en=<ruta>`). Botón de mi ubicación (punto azul; sin pedir permiso al abrir). Pestañas "Pronóstico | Mapa" en todas las vistas de pronóstico y "Mapa" en la navegación.
- Mapa base: **OpenStreetMap** (sin clave; política de uso liviano con atribución); en el tema oscuro, filtro CSS sobre los mosaicos. **CARTO pide clave** (mosaicos "API KEY REQUIRED"), se descartó.
- Casilla de viento de "Ahora": unidad más pequeña y sin cortes ("↗ 10 km/h").
- Pruebas: ETL 132, web 52 (`tsconfig`: `allowImportingTsExtensions` para probar `lib/mapa.ts`); precálculo en seco con datos reales (GitHub Actions, transacción deshecha) y web local con capturas en claro y oscuro (zoom cercano y regional, selección de un marcador).

### 2026-12-30 — rama `ccr-4fc20060-hdky4r` (widget de Android)
- Pedido del usuario: widget de pantalla de inicio como el del tiempo de su Samsung, que abra la app al tocarlo y se renueve cada 15 min con la ubicación actual. Una PWA no puede poner widgets en Android (Chrome no lo soporta); se eligió la opción 1 (KWGT) y dejar lista la base para una app propia (opción 2: TWA + widget nativo).
- Web: `GET /api/widget?lat=&lon=` (o `?en=/lugar/c/x`) ([route.ts](ClimAppWeb/web/src/app/api/widget/route.ts), [lib/widget.ts](ClimAppWeb/web/src/lib/widget.ts)): lugar como "Usar mi ubicación" (polígono comunal + localidad ≤ 3 km, con los puntos de la clave `mapa`), temperatura estimada, cielo con lluvia medida, viento (nudos en puertos), humedad, UV, máx./mín. de hoy y fase lunar (Meeus; 56,5 % igual que PyEphem), con textos listos y la URL de la página. Posición redondeada a ~1 km y sin registrar; CDN 5 min. `GET /api/widget/icono` dibuja WeatherIcon en PNG (`next/og`; las rutas no pueden importar `react-dom/server`, por eso [svg.ts](ClimAppWeb/web/src/app/api/widget/icono/svg.ts)).
- Guía paso a paso: [docs/widget-kwgt.md](docs/widget-kwgt.md) (variable global con la ubicación y un parámetro que cambia cada 15 min para forzar la descarga, fórmulas de cada elemento, toque → abrir enlace).
- Probado con `next start` y el respaldo real: Loncura (0,15 s), Providencia → Pedro de Valdivia Norte, puerto de Quintero, fuera de Chile 404, parámetros inválidos 400; íconos PNG revisados. Pruebas web 60.

### 2026-12-30 — rama `ccr-4fc20060-hdky4r` (app de Android con widget)
- Pedido del usuario: app de Android propia con su widget. [ClimAppWeb/android/](ClimAppWeb/android/README.md) (Kotlin, `cl.climapp.app`, mínimo Android 8): la app es la web en una Trusted Web Activity (`androidbrowserhelper`; `web/public/.well-known/assetlinks.json` con la huella de la llave) y el widget "El tiempo donde estás" es nativo (`RemoteViews` 4×2: hora, lugar, fecha, cielo, viento, ícono, temperatura, máx./mín., sensación, luna). WorkManager cada 15 min: ubicación (Fused, con respaldo del sistema y GPS) → `/api/widget` (posición redondeada a ~1 km) → ícono PNG. Tocar abre la app en el lugar; "↻ hora" renueva. `ConfigActivity`: permisos ("Permitir todo el tiempo") y botón para agregar el widget (también como atajo del ícono).
- Compilación en GitHub Actions ([android.yml](.github/workflows/android.yml); aquí no hay SDK de Android): en `main`, con los secretos `ANDROID_KEYSTORE_B64` y `ANDROID_KEYSTORE_PASSWORD`, publica `android-v1.0.<corrida>` en Releases; sin ellos firma con una llave de prueba y no publica. Llave PKCS12 generada en la sesión y entregada al usuario (no está en el repositorio; los secretos los crea el usuario: la API de secretos no es accesible desde aquí).
- Web: página `/android` (descarga de `releases/latest/download/ClimApp.apk`, instalación, privacidad) y enlace en el pie.
- Probado en un emulador Android 14 (flujo temporal, ya eliminado): permisos, diálogo para agregar el widget, widget en la pantalla de inicio con datos ("Loncura · Quintero 16,1°", 24° / 14°, cuarto menguante 56 %) renovándose con la ubicación, y la app abriendo Loncura. Ubicación: Fused equilibrada → última conocida → sistema → una lectura del GPS.

### 2026-12-30 — rama `docs/android-publicada` (primera versión de la app)
- Secretos `ANDROID_KEYSTORE_B64` y `ANDROID_KEYSTORE_PASSWORD` creados desde el PC con `gh secret set` (a pedido del usuario), con la llave de la sesión del celular. Verificado antes: la contraseña abre la llave y su huella SHA-256 (`06:BF:DA:F4:…:8C:1D`) es la de `assetlinks.json`.
- Flujo "Android" en `main`: publicada **`android-v1.0.6`** (`ClimApp.apk`, 507 KB), firmada con esa llave (verificado en el registro de `apksigner`); la descarga de `releases/latest/download/ClimApp.apk` responde 200.

### 2026-12-30 — ramas `feature/widget-horas` (PR #71) y `feature/widget-app` (diseño del widget)
- Reclamo del usuario: el widget dejaba mucho espacio sin usar (todo apilado arriba, letras fijas). Propuesta en imagen aprobada por el usuario.
- Web (PR #71, en producción): `/api/widget` agrega `horas`: 5 horas cada 2 h desde la hora siguiente, con el ajuste de "Ahora" (`ajustarHoras`), ícono de día o de noche según la salida y puesta del sol, probabilidad de lluvia y `lluvia` (≥ 30 % o mm, como el hora a hora). Pruebas web 61.
- Android: un diseño por tamaño (`Pintor.Tamano`, `RemoteViews` con mapa de tamaños en Android 12+): chico (hora, lugar, temperatura), compacto, 4×2 (hora y temperatura grandes, lugar con cielo y viento, franja de próximas horas abajo; el espacio libre se reparte) y 4×3 (+ viento, humedad, UV y luna). Tocar el lugar renueva. Íconos de las horas a 72 px y cada ícono leído una vez por dibujo (los diseños comparten los Bitmap).
- Probado en un emulador Android 14 (flujo temporal, ya eliminado): 4×2 con datos de Loncura y la franja 17:00–01:00 (sol y luna), y agrandado a 4×3 con la fila de datos. El launcher del emulador a veces no responde recién encendido (no es la app).

---

## 8. Pendientes

### Decisiones por tomar
Propuestas en [docs/fase1-mapeo-requisitos.md §6](docs/fase1-mapeo-requisitos.md).
- [x] Backend: ETL en Python; API como Route Handlers de Next.js leyendo Redis. (Aprobado 2026-10-01)
- [x] Cron: GitHub Actions programado (depende del repo remoto). (Aprobado 2026-10-01)
- [x] Estructura: monorepo en `ClimAppWeb/` (`web/`, `etl/`, `db/`); docs en `docs/`. (Aprobado 2026-10-01)
- [ ] Proveedor LLM: Gemini Flash vs. GPT-4o-mini (u otro). No bloquea la Fase 1.
- [x] Retención (aprobada 2026-10-01): archivo de pronósticos 90 días, observaciones 1 año (JSON original 14 días), corridas 90 días → ~210 MB estables. En `RETENTION` de [jobs.py](ClimAppWeb/etl/src/climapp_etl/jobs.py). 12 meses de archivo no cabía en 500 MB.
- [ ] **Recolección de observaciones de la Armada** (decidir): la API solo responde desde Chile. Opciones: (a) tarea programada de Windows en el PC del usuario (`pythonw -m climapp_etl observaciones --log …`), gratis pero con huecos si el PC está apagado; (b) VM gratuita de Oracle Cloud en la región Santiago (requiere cuenta; no garantizado que no esté bloqueada); (c) ambas. Sin esto, `forecast_archive` se llena pero no hay observaciones contra qué compararlo (bloquea la Fase 2).
- [ ] Pronóstico provisional de la Fase 1 = promedio simple de GFS/ECMWF/ICON.
- [ ] ¿Incluir la vista de dispersión entre modelos (RF05.3) en la Fase 1?
- [x] Repositorio remoto: https://github.com/marcoantoniovale/ClimApp (privado). (2026-10-01)
- [x] Política de ramas: trabajo en ramas desde `main` y fusión por pull request. (Aprobado 2026-10-01)
- [ ] Vincular el repo al proyecto de claude.ai "ClimApp" (https://claude.ai/project/01a0f79e-6e15-723a-a00e-5c252c791837) desde *Agregar contenido → GitHub* (usuario; resincronizar tras cada push).

- [x] **Disparador de la ingesta** activo (2026-10-01): token guardado por el usuario en el Vault; prueba manual → GitHub 204 y corrida `workflow_dispatch` exitosa. Desde 2026-10-01 corre al **minuto 59 de cada hora** (migración 0010; p. ej. 21:59); el cron de GitHub, de respaldo, también al 59.
- [ ] **Renovar el token fine-grained `climapp-supabase-cron`** antes de su vencimiento (fecha elegida por el usuario al crearlo); luego `select vault.update_secret(...)` o borrar y volver a crear `github_actions_token`.

- [ ] **RutaClimApp** — **en pausa por decisión del usuario (2026-10-01)**; retomar desde la propuesta (ver [§8 de la propuesta](docs/rutaclimapp-propuesta.md)): aprobación y prioridad frente a la Fase 2; cuenta y API key de openrouteservice; perfil camión en MVP; mapa en R1 o R2; horizonte.

- [x] Precisión: P1 descartado para ICON (la celda por defecto es mejor); P2 y P3 v1 implementados (algoritmo ClimApp). Pendiente: términos de uso de la DMC.

- [x] Alertas de pasos fronterizos (2026-10-01). Pendiente: estado abierto/cerrado estructurado y calibrar umbrales. Detalle original: pronóstico oficial DMC por paso (archivos `datos_pasos_fronterizos_*.js`; ignorar el encabezado con nombre e IP del autor) + alertas propias con ICON en cada paso (nieve, rachas, isoterma bajo la cota del paso). Estado abierto/cerrado: el sitio de la UPF solo publica noticias → enlace al sitio oficial e investigar.
- [ ] Probar en un teléfono real el inicio por ubicación (permiso, ubicación automática, última comuna guardada).
- [ ] Tamaño del JSON v2 (~49 KB × 346 por cada publicación): revisar consumo de ancho de banda de Upstash (plan gratuito) y, si hace falta, compactar (claves cortas, quitar `rango`).
- [x] Ingerir observaciones DMC (2026-10-01).
- [ ] Recalibrar el algoritmo ClimApp con 2–3 semanas de datos; pasar a `forecast_archive` (pronósticos reales) y considerar altura estación–comuna.
- [x] Algoritmo ClimApp v2 (2026-10-01): altura, varias estaciones por cuadrante, τ automático, control de calidad, validación diaria.
- [ ] Algoritmo ClimApp (recalibrado el 2026-10-26, §11): revisar en ~1 mes la validación diaria (`select fecha, metricas from algoritmo_validacion order by fecha desc`) y recalibrar con 2–3 semanas (el sesgo inicial es dentro de muestra); probar el sesgo con `forecast_archive` a 24–72 h.
- [ ] **SINCA bloqueado desde GitHub Actions** (403 desde el ~2026-10-18; ver bitácora 2026-11-28): pedir acceso al MMA/SINCA (servicio público no comercial, con atribución) o leerlo desde otro lugar (Supabase `pg_net` o un equipo en Chile, como lo pendiente de la Armada). Mientras tanto la ingesta lo trata como fuente complementaria.
- [ ] **INIA** (evaluada 2026-10-06, ver bitácora): servidores caídos ese día; aportaría estaciones a 119 comunas sin estación propia. Siguiente paso: **solicitud formal a INIA** (acceso a datos/API para un servicio público no comercial, con atribución) y volver a revisar el portal cuando esté en línea.
- [x] SINCA: catálogo renovado cada semana por el job `sinca_catalogo` (2026-10-03).
- [x] Migraciones 0015 y 0016 aplicadas (2026-10-06): mediciones cada 15 min disparadas desde Supabase; UKMO y JMA en la mediana de lluvia.
- [x] Uso de GitHub Actions: el repositorio es público (2026-10-06), los minutos son gratuitos.
- [x] **Búsqueda por localidades** (implementada 2026-10-03 con L1; evaluada 2026-10-01, ver bitácora): índice estático de localidades OSM → comuna (nivel caseríos + barrios de comunas no urbanas, ~114–176 KB gzip, carga diferida al escribir), mostrar "Loncura · pronóstico de Quintero", desambiguar nombres repetidos, atribución ODbL. Validar contra entidades pobladas INE 2017.

- [x] Retención de observaciones: 180 días (2026-10-01) → **60 días** (2026-10-03, L0). Con el archivo de pronósticos 2 veces al día por 90 días, la base se estabiliza en ~387 MB (77 % de 500 MB).
- [ ] Opcional: archivo de pronósticos 1 vez al día → ~283 MB (57 %), si hace falta más margen.

- [ ] **Publicidad** (evaluada 2026-10-02): decidir paso a uso comercial (plan comercial de Open-Meteo, Vercel Pro, términos DMC/SINCA); luego componente de patrocinios con interruptor.
- [x] Comparar Yr vs mezcla vs ICON (2026-10-26, §11): Yr no entra a la mezcla. Opcional: dejar de archivar Yr (~1/3 del archivo) o mantenerlo como referencia.
- [ ] Revisar periódicamente el tamaño por tabla (detalle del job `mantencion` en `ingestion_runs`) y ajustar `RETENTION` según la capacidad (pedido del usuario).
- [x] **Localidades** L0, L1 y L2 implementadas (2026-10-03). Pendiente: L3 (memoria del sesgo más corta, según la validación) y que el usuario compare Loncura/Ventanas en terreno.
- [ ] Localidades: evaluar incluir caseríos (hamlet, 14.578) con gran diferencia de altura con su cabecera (≥ 400 m); requiere la altura de cada uno (~14.600 llamadas a la API de elevación, repartidas en varios días).
- [ ] Localidades: renovar el catálogo de OSM cada algunos meses (`python scripts/build_localidades.py`; Overpass puede responder 504) y ampliar `localidades_extra.csv` con lugares que pidan los usuarios.
- [ ] Vigilar la cuota diaria de Open-Meteo (~9.300–9.600 de 10.000 estimadas desde el 2026-10-06, con UKMO/JMA y los puertos; el oleaje pasó a cada 6 h): si aparecen errores 429 en `ingestion_runs`, espaciar `localidades_perfil` o el archivo.
- [x] **Validar la lluvia** (2026-10-26, §11; umbral 0,5 mm y probabilidad recalibrada). Original: la lluvia medida DMC ya se guarda (`observations.precipitacion_1h`, job `dmc_lluvia`, 110 estaciones; SINCA no mide lluvia en Quintero/Puchuncaví/Concón). Falta medir inicio y montos de ICON, ECMWF, la mezcla y Yr (ya archivado en `forecast_archive`).
- [ ] Lluvia medida en "Ahora": tras fusionar a `main`, revisar en `ingestion_runs` el job `dmc_lluvia` (tiempo, estaciones sin pluviómetro) y verificar la página de una comuna con lluvia. Opcional: agregar `dmc_lluvia` a las opciones de `workflow_dispatch` de `ingesta.yml`.
- [x] Rango de inicio de la lluvia entre modelos (2026-10-06): línea de próxima lluvia en "Ahora".
- [ ] Lluvia y neblina (§10–§12; recalibrada el 2026-11-28): repetir en verano (lluvias del altiplano, dic–mar) e invierno con `etl/scripts/evaluar_lluvia.py` + `evaluacion_lluvia/` (README); revisar `PROB_CALIBRACION`, `LLUVIA_MM` (0,5 mm), `PROB_HORA_MIN`, `CHUBASCOS_PROB` y `NEBLINA_HR` (93 %). La neblina no es evaluable sin METAR guardados. Vigilar errores 429 de Open-Meteo con UKMO/JMA.
- [ ] Revisar la validación fuera de muestra (`algoritmo_validacion`, desde el 2026-11-28) antes de la próxima recalibración de temperatura.
- [x] **Ícono de neblina según su densidad** (2026-11-28, §13). Pendiente: revisar en invierno (temporada de niebla costera) con `evaluar_neblina.py`.
- [x] PR #65 (nubosidad, viento y hora del sesgo) aplicado y verificado en producción (2026-12-17).
- [x] PR #66 (zonas de avisos) aplicado y verificado en producción (2026-12-17): "Taltal a Punta Boyeruca" en 31 comunas, 0 zonas sin resolver.
- [ ] Avisos: `/api/health` no detecta zonas sin resolver (quedan como `parcial` en `ingestion_runs`); evaluar que `vigilancia.yml` avise cuando un aviso vigente no tenga comunas.
- [ ] Tamaño de la base: 244 → 274 MB al guardar 8 días de pronóstico (`forecast_current` 87 → 117 MB, parte es espacio por reutilizar tras varias descargas seguidas); volver a medir en unos días (límite 500 MB).
- [ ] Cuota diaria de Open-Meteo: rechazos 429 el 2026-11-22 y el 2026-12-14; si se repiten, espaciar `localidades_perfil`.
- [ ] La validación diaria aprende y mide con el mismo rótulo de hora: para comparar cambios del sesgo usar `scripts/evaluar_archivo.py`.
- [ ] Opcional: Vercel Speed Insights (velocidad real en celulares).
- [ ] **Mapa**: tras fusionar, ejecutar `localidades` en Actions y verificar `/api/mapa` y `/mapa` en producción (celular). Los mosaicos de OpenStreetMap son para uso liviano: si crecen las visitas, pasar a un proveedor con cuota gratuita (p. ej. Stadia Maps con autorización por dominio o MapTiler con clave) — requiere cuenta del usuario.
- [ ] Mapa: evaluar capas de viento y lluvia (RF05.4) sobre el mismo mapa.
- [x] App de Android: secretos de firma creados y primera versión publicada (`android-v1.0.6`, 2026-12-30). La llave (`climapp-android.p12` + `clave.txt`) está en Descargas del PC: guardarla en un lugar seguro fuera de GitHub (sin ella no se pueden publicar actualizaciones que se instalen sobre la versión actual).
- [ ] **App de Android**: probar en el Samsung (permiso "todo el tiempo", batería sin restricciones, renovación cada 15 min, que la app abra sin barra de dirección). Opcional: Google Play (25 USD, AAB y declaración de ubicación en segundo plano).
- [ ] Widget: revisar en el Samsung qué diseño elige en 4×2 (umbral 185 dp para la franja de horas; si queda el compacto, bajar el umbral en `Pintor.Tamano`) y cómo se ve con lluvia (% bajo cada hora).
- [ ] Widget con KWGT ([docs/widget-kwgt.md](docs/widget-kwgt.md)): alternativa sin instalar la app.
- [ ] **Upstash** (2026-10-29): el usuario sigue en el plan gratuito; mientras esté bloqueado la web lee el respaldo de GitHub (etiqueta `datos`). Tras el reinicio mensual, revisar en la consola de Upstash el uso diario (comandos y transferencia); esperado ~300 comandos y ~75 MB al día de escrituras más las lecturas de la web. Desde el 2026-10-29 los pronósticos por ubicación se leen de GitHub; si aun así se acerca al límite, subir el `revalidate` de las páginas (hoy 10 min).
- [ ] Tras el reinicio de Upstash: verificar que `respaldo_publicado` escribe la clave `respaldo` y que la web lee `loc` desde el commit (no desde la etiqueta).
- [ ] Respaldo `datos`: revisar de vez en cuando el tamaño del repositorio (los commits sin padre dejan objetos sueltos hasta que GitHub los limpia).

### Investigación
- [x] Datos de la Armada: observaciones por API JSON; avisos imagen/PDF. Ver [docs/spikes-semana1.md](docs/spikes-semana1.md).
- [x] Boyas: son del SHOA → fuera de la Fase 1.
- [x] Open-Meteo: límites, modelos, API marina, licencia (no comercial, CC BY 4.0).
- [ ] Confirmar condiciones de capas gratuitas: Vercel Hobby (uso no comercial, cron), Supabase Free (500 MB, pausa por inactividad), Upstash, GitHub Actions.
- [x] Armada: viento de capitanías en **nudos** (razón 1,87 vs. Open-Meteo); `fecha` en hora de Chile; en EMA usar `timeLocal` (`time` viene mal en la fuente). (2026-10-01)
- [ ] Armada: endpoint `/top` y pronósticos por zona (insumo del boletín, Fase 2).
- [ ] Open-Meteo: revisar comunas costeras cuyo punto de grilla cae en el mar.
- [ ] Avisos: en Magallanes/Aysén los tramos por latitud incluyen comunas del otro lado (p. ej. "Faro San Pedro a Faro Evangelistas" incluye San Gregorio). Mejorar con filtro por longitud o polígonos de zona.
- [ ] Avisos: ampliar `LANDMARKS` en [avisos.py](ClimAppWeb/etl/src/climapp_etl/avisos.py) cuando una corrida de `armada_avisos` informe zonas sin resolver.

### Fase 1 (MVP) — detalle y plan semanal en [docs/fase1-mapeo-requisitos.md §5](docs/fase1-mapeo-requisitos.md)
- [x] Semana 1: spikes, estructura del monorepo, catálogo geográfico, esquema de BD v1 aplicado en Supabase, repositorio remoto. (2026-10-01)
- [ ] Seguridad: cambiar la contraseña de la base de datos de Supabase y rotar el token de Upstash (ambos se compartieron en el chat); actualizar `ClimAppWeb/.env`, `web/.env.local` y los secretos de GitHub.
- [x] Comunas costeras marcadas (106) con geometría; zonas de avisos → comunas con nomenclátor. (2026-10-01)
- [x] Puertos como ubicaciones propias (2026-10-06): 44 puertos con viento en nudos y oleaje hora a hora. Pendiente opcional: caletas de pescadores y sectores costeros.
- [x] Semana 2 (código): conector Open-Meteo (11 variables, 3 modelos), unidades canónicas con pruebas, `forecast_current` / `forecast_archive`, conector de observaciones Armada (adelantado de la semana 3), `ingestion_runs`, retención, flujo de GitHub Actions. (2026-10-01)
- [ ] Semana 2 (cierre): verificar 3 días seguidos de corridas automáticas del cron (criterio de cierre; revisar `ingestion_runs` o la pestaña Actions). Fusionado a `main` el 2026-10-01.
- [x] Oleaje (API marina de Open-Meteo) para las 106 comunas costeras en `forecast_marine`. (2026-10-01)
- [x] Semana 3 (código): avisos Armada, precálculo (`location_snapshots`), publicación en Redis, API (`/api/forecast/:slug`, `/api/warnings[/:slug]`, `/api/locations`, `/api/health`). (2026-10-01)
- [x] Semana 3 (cierre): Upstash conectado, secretos en GitHub, API probada (p95 140 ms < 300 ms). (2026-10-01)
- [ ] Antes de publicar en Vercel (semana 4): usar el **token de solo lectura** de Upstash en la web (hoy `web/.env.local` usa el token completo, provisorio).
- [x] Vercel: proyecto importado, dominio público `climapp-chile.vercel.app` (`clim-app.vercel.app` estaba ocupado), API verificada en producción. (2026-10-01)
- [ ] Confirmar que la variable `UPSTASH_REDIS_REST_READONLY_TOKEN` de Vercel tiene el token de **solo lectura**.
- [x] Semana 4 (interfaz): buscador, página por comuna (actual, 48 h, métricas, 7 días, oleaje, avisos), página de avisos, PWA, atribución. (2026-10-01)
- [x] Semana 4: fusionada (PR #5) y verificada en producción: todas las páginas 200, comuna inexistente 404, páginas de comuna servidas desde caché de CDN tras la primera visita (~1,4 s la primera vez por ISR). (2026-10-01)
- [x] Alertas de fallas de ingesta (2026-10-06): flujo `vigilancia.yml` cada hora (Supabase, minuto 37) contra `/api/health` por componente; falla → correo de GitHub. Verificar que llegan los correos (Settings → Notifications → Actions).
- [x] Atribución CC BY 4.0 y ajustes de la plantilla aplicados sobre `Template/` con los 13 ajustes de [docs/frontend-template-analisis.md](docs/frontend-template-analisis.md) (Server Components, Tailwind v4, íconos PWA desde SVG con `sharp`, sin `radar/` hasta Fase 3).
