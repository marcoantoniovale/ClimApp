package cl.climapp.app

import android.content.Context
import org.json.JSONObject

/** Último resumen recibido, última posición conocida y estado de la descarga (preferencias de la app). */
object Almacen {
    private const val ARCHIVO = "widget"

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)

    fun guardarPosicion(ctx: Context, lat: Double, lon: Double) {
        prefs(ctx).edit().putString("lat", lat.toString()).putString("lon", lon.toString()).apply()
    }

    fun posicion(ctx: Context): Pair<Double, Double>? {
        val p = prefs(ctx)
        val lat = p.getString("lat", null)?.toDoubleOrNull() ?: return null
        val lon = p.getString("lon", null)?.toDoubleOrNull() ?: return null
        return lat to lon
    }

    fun guardarDatos(ctx: Context, json: JSONObject) {
        prefs(ctx).edit()
            .putString("datos", json.toString())
            .putLong("recibido", System.currentTimeMillis())
            .remove("mensaje")
            .putBoolean("error", false)
            .apply()
    }

    fun datos(ctx: Context): JSONObject? =
        prefs(ctx).getString("datos", null)?.let { runCatching { JSONObject(it) }.getOrNull() }

    fun recibido(ctx: Context): Long = prefs(ctx).getLong("recibido", 0L)

    /** Inicio del último intento de renovación (para no repetirlo si Android avisa varias veces seguidas). */
    fun marcarIntento(ctx: Context) = prefs(ctx).edit().putLong("intento", System.currentTimeMillis()).apply()

    fun intento(ctx: Context): Long = prefs(ctx).getLong("intento", 0L)

    /** Falla de la última descarga: sin conexión, o un mensaje del servidor (p. ej. fuera de Chile). */
    fun guardarFalla(ctx: Context, mensaje: String?) {
        prefs(ctx).edit().putBoolean("error", true).putString("mensaje", mensaje).apply()
    }

    fun fallo(ctx: Context): Boolean = prefs(ctx).getBoolean("error", false)

    fun mensaje(ctx: Context): String? = prefs(ctx).getString("mensaje", null)
}
