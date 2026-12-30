package cl.climapp.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import com.google.androidbrowserhelper.trusted.LauncherActivity
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

/** Dibuja el widget con el último resumen guardado (sin red: se puede llamar en cualquier momento). */
object Pintor {
    private val FLECHAS = arrayOf("↑", "↗", "→", "↘", "↓", "↙", "←", "↖")
    private val LUNAS = mapOf(
        "Luna nueva" to ("🌑" to "Luna nueva"), "Luna creciente" to ("🌒" to "Creciente"),
        "Cuarto creciente" to ("🌓" to "Cuarto creciente"), "Gibosa creciente" to ("🌔" to "Creciente"),
        "Luna llena" to ("🌕" to "Luna llena"), "Gibosa menguante" to ("🌖" to "Menguante"),
        "Cuarto menguante" to ("🌗" to "Cuarto menguante"), "Luna menguante" to ("🌘" to "Menguante"),
    )

    fun pintarTodos(ctx: Context) {
        val mgr = AppWidgetManager.getInstance(ctx)
        val ids = mgr.getAppWidgetIds(ComponentName(ctx, ClimaWidget::class.java))
        if (ids.isNotEmpty()) mgr.updateAppWidget(ids, vista(ctx))
    }

    /** Flecha hacia donde va el viento (la dirección informada es desde donde viene). */
    fun flecha(desde: Int?): String =
        if (desde == null) "" else FLECHAS[(((desde + 180) % 360 + 360) % 360 / 45.0).roundToInt() % 8]

    private fun JSONObject.texto(clave: String): String? = if (isNull(clave)) null else optString(clave).takeIf { it.isNotBlank() }
    private fun JSONObject.entero(clave: String): Int? = if (isNull(clave) || !has(clave)) null else optDouble(clave).roundToInt()

    fun vista(ctx: Context): RemoteViews {
        val v = RemoteViews(ctx.packageName, R.layout.widget_clima)
        val datos = Almacen.datos(ctx)
        val sinUbicacion = !Ubicacion.tienePermiso(ctx) && Almacen.posicion(ctx) == null

        if (datos == null) {
            v.setTextViewText(R.id.lugar, when {
                sinUbicacion -> "Toca para activar la ubicación"
                Almacen.mensaje(ctx) != null -> Almacen.mensaje(ctx)
                Almacen.fallo(ctx) -> "Sin conexión"
                else -> ctx.getString(R.string.cargando)
            })
            for (id in intArrayOf(R.id.cielo, R.id.viento, R.id.maxima, R.id.minima, R.id.sensacion, R.id.luna, R.id.actualizado)) {
                v.setTextViewText(id, "")
            }
            v.setTextViewText(R.id.temperatura, "–")
            v.setImageViewBitmap(R.id.icono, null)
        } else {
            v.setTextViewText(R.id.lugar, datos.texto("titulo") ?: "")
            v.setTextViewText(R.id.cielo, datos.texto("cielo") ?: "")
            val viento = datos.texto("viento_texto")
            v.setTextViewText(R.id.viento, if (viento == null) "" else "${flecha(datos.entero("viento_dir"))} $viento".trim())
            v.setTextViewText(R.id.temperatura, datos.texto("temperatura_texto") ?: "–")
            v.setTextViewText(R.id.maxima, datos.entero("maxima")?.let { "$it°" } ?: "–")
            v.setTextViewText(R.id.minima, datos.entero("minima")?.let { "$it°" } ?: "–")
            v.setTextViewText(R.id.sensacion, datos.texto("sensacion_texto") ?: "")
            val luna = datos.optJSONObject("luna")
            val (emoji, nombre) = LUNAS[luna?.optString("fase")] ?: ("" to (luna?.optString("fase") ?: ""))
            v.setTextViewText(R.id.luna, if (luna == null) "" else "$emoji $nombre ${luna.optInt("iluminacion")} %".trim())
            val hora = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(Almacen.recibido(ctx)))
            v.setTextViewText(R.id.actualizado, when {
                Almacen.mensaje(ctx) != null -> "${Almacen.mensaje(ctx)} · ↻ $hora"
                Almacen.fallo(ctx) -> "Sin conexión · ↻ $hora"
                else -> "↻ $hora"
            })
            val icono = Api.iconoGuardado(ctx, datos.texto("icono"))
            if (icono != null) v.setImageViewBitmap(R.id.icono, icono)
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

        // Tocar la hora de actualización renueva al instante.
        val renovar = Intent(ctx, ClimaWidget::class.java).setAction(ClimaWidget.ACCION_RENOVAR)
        v.setOnClickPendingIntent(R.id.actualizado, PendingIntent.getBroadcast(ctx, 1, renovar, flags))
        return v
    }
}
