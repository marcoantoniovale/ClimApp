package cl.climapp.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Bundle

/**
 * Widget "El tiempo donde estás". Android no lo renueva solo (updatePeriodMillis = 0): lo hace WorkManager
 * cada 15 minutos (ActualizarWorker).
 */
class ClimaWidget : AppWidgetProvider() {
    override fun onEnabled(context: Context) {
        ActualizarWorker.programar(context)
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        manager.updateAppWidget(ids, Pintor.vista(context))
        ActualizarWorker.programar(context)
        // WorkManager también provoca onUpdate al activar sus componentes: no renovar si los datos son recientes
        // o si hubo un intento hace poco.
        val ahora = System.currentTimeMillis()
        if (ahora - Almacen.recibido(context) > RECIENTE_MS && ahora - Almacen.intento(context) > INTENTO_MS) {
            ActualizarWorker.ahora(context)
        }
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, opciones: Bundle) {
        manager.updateAppWidget(id, Pintor.vista(context))
    }

    override fun onDisabled(context: Context) {
        ActualizarWorker.cancelar(context)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACCION_RENOVAR) ActualizarWorker.ahora(context)
    }

    companion object {
        const val ACCION_RENOVAR = "cl.climapp.app.RENOVAR"
        private const val RECIENTE_MS = 5 * 60_000L
        private const val INTENTO_MS = 60_000L
    }
}
