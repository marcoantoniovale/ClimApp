package cl.climapp.app

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.TextView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Se abre al agregar el widget (y al tocarlo si falta la ubicación): pide la ubicación y luego "permitir todo
 * el tiempo", que Android exige para leerla con la app cerrada. Sin ese segundo permiso el widget usa la
 * última posición conocida (la de la última vez que se abrió esta pantalla).
 */
class ConfigActivity : Activity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        widgetId = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, resultado())
        setContentView(R.layout.activity_config)

        findViewById<Button>(R.id.permiso).setOnClickListener {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), 1)
        }
        findViewById<Button>(R.id.fondo).setOnClickListener {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 2)
            }
        }
        // Abierta desde el atajo del ícono (sin widget): ofrece agregarlo a la pantalla de inicio.
        val gestor = getSystemService(AppWidgetManager::class.java)
        val agregar = findViewById<Button>(R.id.agregar)
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID && gestor.isRequestPinAppWidgetSupported) {
            agregar.visibility = View.VISIBLE
            agregar.setOnClickListener {
                ActualizarWorker.programar(this)
                val listo = PendingIntent.getBroadcast(this, 2,
                    Intent(this, ClimaWidget::class.java).setAction(ClimaWidget.ACCION_RENOVAR), PendingIntent.FLAG_IMMUTABLE)
                gestor.requestPinAppWidget(ComponentName(this, ClimaWidget::class.java), null, listo)
            }
        }
        findViewById<Button>(R.id.listo).setOnClickListener {
            ActualizarWorker.programar(this)
            ActualizarWorker.ahora(this)
            Pintor.pintarTodos(this)
            setResult(RESULT_OK, resultado())
            finish()
        }
    }

    override fun onResume() {
        super.onResume()
        mostrarEstado()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        mostrarEstado()
    }

    override fun onDestroy() {
        alcance.cancel()
        super.onDestroy()
    }

    private fun resultado() = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)

    private fun mostrarEstado() {
        val permiso = Ubicacion.tienePermiso(this)
        val fondo = Ubicacion.enSegundoPlano(this)
        findViewById<TextView>(R.id.estado).text = buildString {
            append(if (permiso) "✔ Ubicación permitida" + (if (Ubicacion.precisa(this@ConfigActivity)) " (precisa)" else " (aproximada)")
                   else "✖ Ubicación no permitida")
            append("\n")
            append(when {
                !permiso -> "✖ Sin ubicación el widget no puede mostrar el tiempo donde estás."
                fondo -> "✔ Permitida todo el tiempo: el widget se actualiza solo."
                else -> "✖ Solo con la app abierta: el widget usará la última ubicación conocida. " +
                    "En el siguiente paso elige \"Permitir todo el tiempo\"."
            })
        }
        findViewById<Button>(R.id.permiso).visibility = if (permiso) View.GONE else View.VISIBLE
        findViewById<Button>(R.id.fondo).visibility = if (permiso && !fondo) View.VISIBLE else View.GONE
        if (permiso) {
            // Guarda la posición actual (con la pantalla abierta siempre se puede leer).
            alcance.launch {
                Ubicacion.posicion(this@ConfigActivity)?.let { Almacen.guardarPosicion(this@ConfigActivity, it.latitude, it.longitude) }
            }
        }
    }
}
