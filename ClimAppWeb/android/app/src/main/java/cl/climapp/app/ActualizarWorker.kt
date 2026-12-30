package cl.climapp.app

import android.content.Context
import android.util.Log
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * Renueva el widget: toma la posición (o la última conocida), pide el resumen a ClimApp, descarga el
 * ícono y vuelve a dibujar todos los widgets. Si falla, quedan los últimos datos con la hora en que llegaron.
 */
class ActualizarWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val ctx = applicationContext
        Almacen.marcarIntento(ctx)
        val actual = Ubicacion.posicion(ctx)
        actual?.let { Almacen.guardarPosicion(ctx, it.latitude, it.longitude) }
        val pos = Almacen.posicion(ctx)
        Log.i(TAG, "renovando: posición ${if (actual != null) "actual" else if (pos != null) "guardada" else "ninguna"}")
        if (pos != null) {
            try {
                val json = Api.widget(pos.first, pos.second)
                Api.icono(ctx, json.optString("icono"))
                Almacen.guardarDatos(ctx, json)
                Log.i(TAG, "ok: ${json.optString("titulo")} ${json.optString("temperatura_texto")}")
            } catch (e: ErrorApi) {
                Log.w(TAG, "el servidor respondió: ${e.message}")
                Almacen.guardarFalla(ctx, e.message)
            } catch (e: IOException) {
                Log.w(TAG, "sin conexión: $e")
                Almacen.guardarFalla(ctx, null)
            } catch (e: Exception) {
                Log.e(TAG, "falla inesperada", e)
                Almacen.guardarFalla(ctx, null)
            }
        }
        Pintor.pintarTodos(ctx)
        return Result.success()
    }

    companion object {
        const val TAG = "ClimAppWidget"
        private const val PERIODICO = "clima-cada-15-min"
        private const val INMEDIATO = "clima-ahora"
        private val conRed = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        /** Cada 15 minutos (el mínimo de Android para tareas periódicas; en reposo puede atrasarse). */
        fun programar(ctx: Context) {
            val tarea = PeriodicWorkRequestBuilder<ActualizarWorker>(15, TimeUnit.MINUTES).setConstraints(conRed).build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODICO, ExistingPeriodicWorkPolicy.KEEP, tarea)
        }

        fun ahora(ctx: Context) {
            val tarea = OneTimeWorkRequestBuilder<ActualizarWorker>().setConstraints(conRed).build()
            WorkManager.getInstance(ctx).enqueueUniqueWork(INMEDIATO, ExistingWorkPolicy.REPLACE, tarea)
        }

        fun cancelar(ctx: Context) {
            WorkManager.getInstance(ctx).cancelUniqueWork(PERIODICO)
            WorkManager.getInstance(ctx).cancelUniqueWork(INMEDIATO)
        }
    }
}
