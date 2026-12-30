package cl.climapp.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import kotlin.math.roundToLong

/** El servidor respondió con un error legible (p. ej. "La posición está fuera de Chile"). */
class ErrorApi(mensaje: String) : Exception(mensaje)

/** Llamadas a ClimApp: /api/widget (resumen de "Ahora") y /api/widget/icono (PNG del cielo). */
object Api {
    const val SITIO = "https://climapp-chile.vercel.app"
    private const val AGENTE = "ClimApp-Android/${BuildConfig.VERSION_NAME}"

    /** Coordenada redondeada a 0,01° (~1 km): la posición exacta no sale del teléfono. */
    fun redondear(v: Double): String = ((v * 100).roundToLong() / 100.0).toString()

    private fun abrir(url: String): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 20_000
            setRequestProperty("User-Agent", AGENTE)
        }

    fun widget(lat: Double, lon: Double): JSONObject {
        val url = "$SITIO/api/widget?lat=${URLEncoder.encode(redondear(lat), "UTF-8")}&lon=${URLEncoder.encode(redondear(lon), "UTF-8")}"
        val con = abrir(url)
        try {
            val codigo = con.responseCode
            val texto = (if (codigo in 200..299) con.inputStream else con.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            val json = runCatching { JSONObject(texto) }.getOrNull()
            if (codigo !in 200..299) throw ErrorApi(json?.optString("error")?.takeIf { it.isNotBlank() } ?: "Error $codigo")
            return json ?: throw ErrorApi("Respuesta no válida")
        } finally {
            con.disconnect()
        }
    }

    /** Tamaño (px) del ícono principal y de los de la franja de horas. */
    const val ICONO_PX = 144
    const val ICONO_HORA_PX = 72

    private fun conTamano(url: String, px: Int) = "$url${if (url.contains('?')) "&" else "?"}s=$px"
    private fun archivoIcono(ctx: Context, url: String) =
        File(ctx.cacheDir, "icono-${MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }}.png")

    /** PNG del estado del cielo, guardado en la caché (cada combinación de cielo se descarga una vez). */
    fun icono(ctx: Context, url: String?, px: Int = ICONO_PX): Bitmap? {
        if (url.isNullOrBlank()) return null
        val conTamano = conTamano(url, px)
        val archivo = archivoIcono(ctx, conTamano)
        if (!archivo.exists()) {
            val con = abrir(conTamano)
            try {
                if (con.responseCode != 200) return null
                val temporal = File(archivo.path.removeSuffix(".png") + ".tmp")
                con.inputStream.use { entrada -> temporal.outputStream().use { entrada.copyTo(it) } }
                temporal.renameTo(archivo)
            } finally {
                con.disconnect()
            }
        }
        return BitmapFactory.decodeFile(archivo.path)
    }

    /** Ícono ya descargado (para volver a dibujar el widget sin red). */
    fun iconoGuardado(ctx: Context, url: String?, px: Int = ICONO_PX): Bitmap? {
        if (url.isNullOrBlank()) return null
        val archivo = archivoIcono(ctx, conTamano(url, px))
        return if (archivo.exists()) BitmapFactory.decodeFile(archivo.path) else null
    }
}
