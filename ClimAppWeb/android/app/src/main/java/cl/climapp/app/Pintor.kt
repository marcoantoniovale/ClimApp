package cl.climapp.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import com.google.androidbrowserhelper.trusted.LauncherActivity
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Dibuja el widget con el último resumen guardado (sin red: se puede llamar en cualquier momento).
 * Hay un diseño por tamaño; en Android 12 o más el sistema elige el que cabe al cambiar el tamaño.
 */
object Pintor {
    /** Diseños de menor a mayor, con el tamaño mínimo (dp) desde el que se usa cada uno. */
    enum class Tamano(val layout: Int, val ancho: Float, val alto: Float) {
        CHICO(R.layout.widget_clima_chico, 0f, 0f),
        COMPACTO(R.layout.widget_clima_compacto, 240f, 110f),
        MEDIANO(R.layout.widget_clima, 240f, 185f),
        GRANDE(R.layout.widget_clima_grande, 240f, 255f),
    }

    private val FLECHAS = arrayOf("↑", "↗", "→", "↘", "↓", "↙", "←", "↖")
    private val LUNAS = mapOf(
        "Luna nueva" to "🌑", "Luna creciente" to "🌒", "Cuarto creciente" to "🌓", "Gibosa creciente" to "🌔",
        "Luna llena" to "🌕", "Gibosa menguante" to "🌖", "Cuarto menguante" to "🌗", "Luna menguante" to "🌘",
    )
    private val HORAS = arrayOf(
        intArrayOf(R.id.h1, R.id.h1_hora, R.id.h1_icono, R.id.h1_temp, R.id.h1_lluvia),
        intArrayOf(R.id.h2, R.id.h2_hora, R.id.h2_icono, R.id.h2_temp, R.id.h2_lluvia),
        intArrayOf(R.id.h3, R.id.h3_hora, R.id.h3_icono, R.id.h3_temp, R.id.h3_lluvia),
        intArrayOf(R.id.h4, R.id.h4_hora, R.id.h4_icono, R.id.h4_temp, R.id.h4_lluvia),
        intArrayOf(R.id.h5, R.id.h5_hora, R.id.h5_icono, R.id.h5_temp, R.id.h5_lluvia),
    )

    fun pintarTodos(ctx: Context) {
        val mgr = AppWidgetManager.getInstance(ctx)
        for (id in mgr.getAppWidgetIds(ComponentName(ctx, ClimaWidget::class.java))) pintar(ctx, mgr, id)
    }

    fun pintar(ctx: Context, mgr: AppWidgetManager, id: Int) {
        mgr.updateAppWidget(id, vista(ctx, mgr.getAppWidgetOptions(id)))
    }

    /** Flecha hacia donde va el viento (la dirección informada es desde donde viene). */
    fun flecha(desde: Int?): String =
        if (desde == null) "" else FLECHAS[(((desde + 180) % 360 + 360) % 360 / 45.0).roundToInt() % 8]

    /** Descarga los íconos que usa el widget: el actual y los de la franja de horas. */
    fun descargarIconos(ctx: Context, datos: JSONObject) {
        Api.icono(ctx, datos.texto("icono"))
        val horas = datos.optJSONArray("horas") ?: return
        (0 until horas.length()).mapNotNull { horas.optJSONObject(it)?.texto("icono") }.distinct()
            .forEach { Api.icono(ctx, it, Api.ICONO_HORA_PX) }
    }

    /**
     * Íconos ya descargados, leídos una sola vez por dibujo: los diseños de cada tamaño comparten los mismos
     * Bitmap y el widget no se acerca al límite de memoria de Android.
     */
    private class Iconos(private val ctx: Context) {
        private val leidos = HashMap<String, android.graphics.Bitmap?>()
        fun de(url: String?, px: Int = Api.ICONO_PX) =
            if (url == null) null else leidos.getOrPut("$px $url") { Api.iconoGuardado(ctx, url, px) }
    }

    /** Diseño según el tamaño (dp) del widget; en vertical, Android informa el ancho mínimo y el alto máximo. */
    fun tamanoPara(ancho: Float, alto: Float): Tamano =
        Tamano.entries.last { ancho >= it.ancho && alto >= it.alto }

    fun vista(ctx: Context, opciones: Bundle?): RemoteViews {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val iconos = Iconos(ctx)
            return RemoteViews(Tamano.entries.associate { SizeF(it.ancho, it.alto) to dibujar(ctx, it, iconos) })
        }
        val vertical = ctx.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
        val ancho = opciones?.getInt(if (vertical) AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH) ?: 0
        val alto = opciones?.getInt(if (vertical) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT) ?: 0
        val tamano = if (ancho == 0 || alto == 0) Tamano.MEDIANO else tamanoPara(ancho.toFloat(), alto.toFloat())
        return dibujar(ctx, tamano, Iconos(ctx))
    }

    private fun JSONObject.texto(clave: String): String? = if (isNull(clave)) null else optString(clave).takeIf { it.isNotBlank() }
    private fun JSONObject.entero(clave: String): Int? = if (isNull(clave) || !has(clave)) null else optDouble(clave).roundToInt()

    private fun dibujar(ctx: Context, tamano: Tamano, iconos: Iconos): RemoteViews {
        val v = RemoteViews(ctx.packageName, tamano.layout)
        val conDetalle = tamano != Tamano.CHICO
        val conHoras = tamano == Tamano.MEDIANO || tamano == Tamano.GRANDE
        val datos = Almacen.datos(ctx)
        val sinUbicacion = !Ubicacion.tienePermiso(ctx) && Almacen.posicion(ctx) == null
        val recibido = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(Almacen.recibido(ctx)))
        val estado = when {
            Almacen.mensaje(ctx) != null -> "${Almacen.mensaje(ctx)} · ↻ $recibido"
            Almacen.fallo(ctx) -> "Sin conexión · ↻ $recibido"
            else -> null
        }

        if (datos == null) {
            v.setTextViewText(R.id.lugar, when {
                sinUbicacion -> "Toca para activar la ubicación"
                Almacen.mensaje(ctx) != null -> Almacen.mensaje(ctx)
                Almacen.fallo(ctx) -> "Sin conexión"
                else -> ctx.getString(R.string.cargando)
            })
            v.setTextViewText(R.id.temperatura, "–")
            v.setImageViewBitmap(R.id.icono, null)
            if (conDetalle) {
                for (id in intArrayOf(R.id.detalle, R.id.sensacion)) v.setTextViewText(id, "")
                v.setTextViewText(R.id.maxima, "–")
                v.setTextViewText(R.id.minima, "–")
            }
            if (conHoras) v.setViewVisibility(R.id.horas, View.INVISIBLE)
            if (tamano == Tamano.GRANDE) {
                for (id in intArrayOf(R.id.chip_viento, R.id.chip_humedad, R.id.chip_uv, R.id.chip_luna)) v.setTextViewText(id, "–")
            }
        } else {
            v.setTextViewText(R.id.lugar, datos.texto("titulo") ?: "")
            v.setTextViewText(R.id.temperatura, datos.texto("temperatura_texto") ?: "–")
            iconos.de(datos.texto("icono"))?.let { v.setImageViewBitmap(R.id.icono, it) }
            val cielo = datos.texto("cielo") ?: ""
            val flechaViento = flecha(datos.entero("viento_dir"))
            if (conDetalle) {
                v.setTextViewText(R.id.maxima, datos.entero("maxima")?.let { "$it°" } ?: "–")
                v.setTextViewText(R.id.minima, datos.entero("minima")?.let { "$it°" } ?: "–")
                v.setTextViewText(R.id.sensacion, datos.entero("sensacion")?.let { " · Sens. $it°" } ?: "")
                val viento = datos.entero("viento")?.let { "$flechaViento $it ${if (datos.texto("viento_texto")?.endsWith("nudos") == true) "kn" else "km/h"}".trim() }
                v.setTextViewText(R.id.detalle, estado ?: when (tamano) {
                    Tamano.GRANDE -> "$cielo · ↻ $recibido"
                    else -> listOfNotNull(cielo.takeIf { it.isNotEmpty() }, viento).joinToString(" · ")
                })
            }
            if (conHoras) pintarHoras(v, datos, iconos)
            if (tamano == Tamano.GRANDE) {
                val vel = datos.entero("viento")
                val raf = datos.entero("rafaga")
                v.setTextViewText(R.id.chip_viento, if (vel == null) "–" else "$flechaViento $vel${if (raf != null && raf > vel) "–$raf" else ""}".trim())
                v.setTextViewText(R.id.chip_humedad, datos.entero("humedad")?.let { "$it %" } ?: "–")
                // "UV 9 muy alto": el número va como valor y la categoría en el título de la casilla.
                val uv = datos.entero("indice_uv")
                val categoria = datos.texto("indice_uv_texto")?.removePrefix("UV ")?.substringAfter(" ", "")?.takeIf { uv != null && it.isNotBlank() }
                v.setTextViewText(R.id.chip_uv_titulo, if (categoria == null) "Índice UV" else "UV $categoria")
                v.setTextViewText(R.id.chip_uv, uv?.toString() ?: "–")
                val luna = datos.optJSONObject("luna")
                v.setTextViewText(R.id.chip_luna, if (luna == null) "–" else "${LUNAS[luna.optString("fase")] ?: ""} ${luna.optInt("iluminacion")} %".trim())
            }
        }
        v.setViewVisibility(R.id.flecha, if (sinUbicacion) View.GONE else View.VISIBLE)

        // Tocar el widget abre ClimApp en el lugar del widget (o la configuración si falta la ubicación).
        val abrir = if (sinUbicacion) {
            Intent(ctx, ConfigActivity::class.java)
        } else {
            Intent(ctx, LauncherActivity::class.java).apply {
                action = Intent.ACTION_VIEW
                data = Uri.parse(datos?.texto("url") ?: "${Api.SITIO}/")
            }
        }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        v.setOnClickPendingIntent(R.id.raiz, PendingIntent.getActivity(ctx, 0, abrir, flags))

        // Tocar el lugar renueva al instante.
        if (!sinUbicacion) {
            val renovar = Intent(ctx, ClimaWidget::class.java).setAction(ClimaWidget.ACCION_RENOVAR)
            v.setOnClickPendingIntent(R.id.fila_lugar, PendingIntent.getBroadcast(ctx, 1, renovar, flags))
        }
        return v
    }

    /** Franja de próximas horas (cada 2 h). Las columnas sin dato quedan ocultas. */
    private fun pintarHoras(v: RemoteViews, datos: JSONObject, iconos: Iconos) {
        val horas = datos.optJSONArray("horas")
        v.setViewVisibility(R.id.horas, if (horas == null || horas.length() == 0) View.INVISIBLE else View.VISIBLE)
        for ((i, ids) in HORAS.withIndex()) {
            val h = horas?.optJSONObject(i)
            if (h == null) {
                v.setViewVisibility(ids[0], View.INVISIBLE)
                continue
            }
            v.setViewVisibility(ids[0], View.VISIBLE)
            v.setTextViewText(ids[1], h.texto("hora") ?: "")
            v.setImageViewBitmap(ids[2], iconos.de(h.texto("icono"), Api.ICONO_HORA_PX))
            v.setTextViewText(ids[3], h.texto("temperatura_texto") ?: "–")
            val prob = h.entero("prob_lluvia")
            if (h.optBoolean("lluvia") && prob != null && prob > 0) {
                v.setTextViewText(ids[4], "$prob%")
                v.setViewVisibility(ids[4], View.VISIBLE)
            } else {
                v.setViewVisibility(ids[4], View.GONE)
            }
        }
    }
}
