# ClimApp para Android

App de ClimApp con el widget **"El tiempo donde estás"**.

- **La app** es la web (https://climapp-chile.vercel.app) a pantalla completa con el motor de Chrome
  (Trusted Web Activity, biblioteca `androidbrowserhelper`). Sin barra de dirección, porque la web publica
  `/.well-known/assetlinks.json` con la huella de la llave de firma.
- **El widget** es nativo (`RemoteViews`, redimensionable). Cada 15 minutos (WorkManager, el mínimo de
  Android) toma la ubicación, llama a `GET /api/widget?lat=&lon=` (posición redondeada a ~1 km) y descarga los
  íconos del cielo de `/api/widget/icono` (el actual y los de las próximas horas). Al tocarlo abre la app en el
  lugar del widget; al tocar el lugar lo renueva al instante. Sin conexión mantiene los últimos datos con la hora
  en que llegaron.
- **Un diseño por tamaño** (`Pintor.Tamano`; en Android 12 o más el sistema elige el que cabe al redimensionar,
  antes se elige con el tamaño que informa el launcher):

  | Diseño | Desde (dp) | Contenido |
  |---|---|---|
  | `widget_clima_chico` | — | Hora, lugar, ícono y temperatura |
  | `widget_clima_compacto` | 240 × 110 | + fecha, máx./mín., sensación, cielo y viento |
  | `widget_clima` (4×2) | 240 × 185 | + próximas 10 horas cada 2 h (con % de lluvia si corresponde) |
  | `widget_clima_grande` (4×3) | 240 × 255 | + viento, humedad, índice UV y luna |

| Archivo | Qué hace |
|---|---|
| `ClimaWidget.kt` | Proveedor del widget: programa la renovación y la cancela al quitar el último widget |
| `ActualizarWorker.kt` | Tarea de WorkManager: ubicación → `/api/widget` → íconos → dibujar |
| `Pintor.kt` | Arma el widget (`RemoteViews`, un diseño por tamaño) con el último resumen guardado |
| `Ubicacion.kt` | Permisos y posición (Fused Location, con respaldo del sistema) |
| `Api.kt`, `Almacen.kt` | Llamadas a ClimApp y datos guardados en el teléfono |
| `ConfigActivity.kt` | Permisos de ubicación ("Permitir todo el tiempo") y botón para agregar el widget |

## Compilar

No hace falta Android Studio: el flujo [android.yml](../../.github/workflows/android.yml) compila en GitHub
Actions (JDK 17, Gradle 8.11.1, AGP 8.7, SDK 35, mínimo Android 8). En `main`, si existen los secretos de
firma, publica una versión en GitHub Releases. Descarga de la última:
https://github.com/marcoantoniovale/ClimApp/releases/latest/download/ClimApp.apk (enlazada en `/android`).

En local, con el SDK de Android instalado: `gradle -p ClimAppWeb/android assembleRelease`.

## Firma

Secretos del repositorio (Settings → Secrets and variables → Actions):

- `ANDROID_KEYSTORE_B64`: la llave `climapp-android.p12` (PKCS12, alias `climapp`) en base64.
- `ANDROID_KEYSTORE_PASSWORD`: su contraseña.

Huella SHA-256 (la misma de `web/public/.well-known/assetlinks.json`):
`06:BF:DA:F4:C7:82:17:7F:74:1E:08:D3:64:D9:26:90:85:01:33:C7:D2:FD:21:09:68:2C:45:2F:49:CA:8C:1D`

**Guarda una copia de la llave fuera de GitHub.** Si se pierde, las actualizaciones no se podrán instalar
sobre la app existente (habría que desinstalarla) y habría que cambiar `assetlinks.json`. Sin los secretos, el
flujo compila con una llave de prueba y no publica.

Para publicar en Google Play (opcional): cuenta de desarrollador (25 USD, pago único), compilar un AAB
(`bundleRelease`) y declarar el uso de la ubicación en segundo plano (Google revisa ese permiso). Con la firma
de apps de Google Play, agregar su huella a `assetlinks.json`.
