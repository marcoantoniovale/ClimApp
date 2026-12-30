package cl.climapp.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

/** Permisos y posición actual (precisión equilibrada: ~100 m, suficiente y económica en batería). */
object Ubicacion {
    private fun concedido(ctx: Context, permiso: String) =
        ctx.checkSelfPermission(permiso) == PackageManager.PERMISSION_GRANTED

    fun tienePermiso(ctx: Context) =
        concedido(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) || concedido(ctx, Manifest.permission.ACCESS_FINE_LOCATION)

    fun precisa(ctx: Context) = concedido(ctx, Manifest.permission.ACCESS_FINE_LOCATION)

    /** "Permitir todo el tiempo" (Android 10+; antes, el permiso normal ya alcanzaba). */
    fun enSegundoPlano(ctx: Context) =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || concedido(ctx, Manifest.permission.ACCESS_BACKGROUND_LOCATION)

    /** Posición actual o la última conocida; null sin permiso o si el sistema no la entrega. */
    @OptIn(ExperimentalCoroutinesApi::class)
    suspend fun posicion(ctx: Context): Location? {
        if (!tienePermiso(ctx)) return null
        val cliente = LocationServices.getFusedLocationProviderClient(ctx)
        return try {
            val cancelar = CancellationTokenSource()
            withTimeoutOrNull(20_000) {
                cliente.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, cancelar.token).await(cancelar)
            } ?: cliente.lastLocation.await() ?: ultimaDelSistema(ctx) ?: run {
                // Sin red ni Wi-Fi para ubicarse (p. ej. en el campo): una lectura del GPS.
                val gps = CancellationTokenSource()
                withTimeoutOrNull(20_000) { cliente.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, gps.token).await(gps) }
            }
        } catch (e: SecurityException) {
            null
        } catch (e: Exception) {
            ultimaDelSistema(ctx)
        }
    }

    /** Respaldo sin Google Play Services: la posición más reciente que conozca cualquier proveedor. */
    private fun ultimaDelSistema(ctx: Context): Location? = try {
        val lm = ctx.getSystemService(LocationManager::class.java)
        lm.getProviders(true).mapNotNull { lm.getLastKnownLocation(it) }.maxByOrNull { it.time }
    } catch (e: SecurityException) {
        null
    }
}
