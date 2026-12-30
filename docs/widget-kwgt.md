# Widget de ClimApp en Android con KWGT

Widget para la pantalla de inicio que muestra el tiempo **donde estás** con los mismos cálculos de "Ahora"
(temperatura estimada con las mediciones cercanas, lluvia medida, máx./mín. de hoy), se renueva **cada
15 minutos** y **abre ClimApp al tocarlo**.

Una web instalada (PWA) no puede poner widgets en Android; por eso el widget se arma con
[KWGT](https://play.google.com/store/apps/details?id=org.kustom.widget) (Kustom Widget Maker), que lee
el endpoint `/api/widget` de ClimApp. Para guardar diseños propios hace falta **KWGT Pro** (pago único).

> Los nombres de los menús de KWGT pueden variar algo según la versión.

## 1. El endpoint

```
https://climapp-chile.vercel.app/api/widget?lat=-32.79&lon=-71.51
https://climapp-chile.vercel.app/api/widget?en=/lugar/quintero/loncura     ← lugar fijo
```

Ábrelo en el navegador del celular para ver la respuesta. Campos útiles:

| Campo | Ejemplo | Uso |
|---|---|---|
| `titulo` | `Loncura · Quintero` | lugar (localidad · comuna) |
| `temperatura_texto` | `16,6°` | temperatura actual (1 decimal) |
| `max_min_texto` | `24° / 14°` | máx. / mín. de hoy |
| `maxima`, `minima` | `24`, `14` | por separado (para colores distintos) |
| `sensacion_texto` | `Sensación de 18°` | |
| `cielo` | `Despejado` | texto del estado del cielo |
| `icono` | URL de un PNG | ícono del cielo (de día o de noche) |
| `viento_texto` | `O 3 - 4 km/h` | dirección, viento y ráfagas (en puertos, nudos) |
| `viento_dir` | `276` | grados, para girar una flecha |
| `humedad`, `indice_uv_texto`, `prob_lluvia` | `85`, `UV 0 bajo`, `0` | |
| `luna_texto` | `Cuarto menguante 56 %` | fase e iluminación |
| `url` | `https://climapp-chile.vercel.app/lugar/quintero/loncura` | página que se abre al tocar |
| `hora` | `2026-12-30T01:37-03:00` | instante de la estimación |

**Privacidad:** la posición se redondea a ~1 km (en el widget y otra vez en el servidor) y no se guarda.

## 2. Preparar KWGT

1. Instala KWGT (y KWGT Pro) desde Google Play.
2. **Ubicación:** en KWGT → Ajustes → *Ubicación*, permite la ubicación **todo el tiempo** (Android lo pide
   para leerla con la app cerrada) y elige actualizar cada **15 minutos**.
3. **Batería (Samsung):** Ajustes del teléfono → Aplicaciones → KWGT → Batería → **Sin restricciones**.
   Si no, Android puede dormir el widget y dejar de renovarlo.
4. Mantén pulsada la pantalla de inicio → *Widgets* → KWGT → elige el tamaño **4×2** y tócalo para editarlo.

## 3. Variable global con la dirección

En el editor, pestaña **Globales** → **+** → tipo *Texto*, nombre `url`, y como valor (fórmula):

```
https://climapp-chile.vercel.app/api/widget?lat=$mu(round, li(lat), 2)$&lon=$mu(round, li(lon), 2)$&t=$df(yyMMddHH)$$mu(floor, df(m) / 15)$
```

- `li(lat)` / `li(lon)`: tu ubicación actual, redondeada a 2 decimales (~1 km).
- `t=…`: cambia cada 15 minutos. Al cambiar la dirección, KWGT vuelve a descargar los datos: así el widget
  se renueva **cada 15 minutos** aunque no te muevas (y al instante si cambias de lugar).

Para un lugar fijo, en vez de la ubicación usa `…/api/widget?en=/lugar/quintero/loncura&t=…`.

## 4. Elementos (como el widget de la captura)

Cada texto es un módulo *Texto* cuyo contenido es una fórmula. Columna izquierda:

| Elemento | Fórmula |
|---|---|
| Hora (grande) | `$df(HH:mm)$` |
| Lugar | `$wg(gv(url), json, .titulo)$` |
| Fecha | `$df("d 'de' MMMM 'de' yyyy")$` |
| Cielo | `$wg(gv(url), json, .cielo)$` |
| Viento | `$wg(gv(url), json, .viento_texto)$` |
| Luna | `$wg(gv(url), json, .luna_texto)$` |

Columna derecha:

| Elemento | Fórmula |
|---|---|
| Ícono | módulo *Imagen* → *Bitmap* → fórmula `$wg(gv(url), json, .icono)$` |
| Temperatura (grande) | `$wg(gv(url), json, .temperatura_texto)$` |
| Máxima (naranja `#F97316`) | `$wg(gv(url), json, .maxima)$°` |
| Mínima (turquesa `#0EA5E9`) | `$wg(gv(url), json, .minima)$°` |
| Sensación | `$wg(gv(url), json, .sensacion_texto)$` |

Flecha del viento (opcional): un módulo *Forma* o el carácter `↑` con **Rotación** = fórmula
`$wg(gv(url), json, .viento_dir) + 180$` (el viento se informa desde donde viene; la flecha apunta hacia
donde va).

Colores sugeridos (los de ClimApp): texto blanco, secundarios `#94A3B8`, fondo `#0F172A` con 70 % de
opacidad o transparente sobre el fondo de pantalla.

## 5. Abrir ClimApp al tocar

Selecciona el grupo raíz del widget → pestaña **Toque** → **+** → acción *Abrir enlace* → fórmula:

```
$wg(gv(url), json, .url)$
```

Si ClimApp está instalada como app ("Agregar a la pantalla de inicio" desde Chrome), Android abre la app
directamente en el lugar del widget; si no, se abre en Chrome.

## 6. Si algo no se ve

- **Textos vacíos:** abre la dirección del paso 1 en el navegador. Si responde `{"error": …}`, revisa que la
  ubicación esté activa (fuera de Chile responde "La posición está fuera de Chile").
- **No se renueva:** revisa el paso 2 (ubicación todo el tiempo y batería sin restricciones). En reposo
  Android puede atrasar la renovación unos minutos.
- **Sin ícono:** algunas versiones de KWGT descargan imágenes solo con Wi-Fi; revisa Ajustes → *Descargas*.
