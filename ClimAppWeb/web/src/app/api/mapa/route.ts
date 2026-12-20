import { CACHE, json, notFound, serverError } from "@/lib/api";
import type { MapaPayload } from "@/lib/mapa";
import { getPorUbicacion } from "@/lib/redis";

/**
 * GET /api/mapa — puntos de la pestaña "Mapa" (comunas, puertos y localidades con la temperatura de las
 * próximas horas y el resumen de hoy). El ETL los publica cada hora en el respaldo de GitHub (clave `mapa`).
 */
export async function GET() {
  try {
    const [mapa] = await getPorUbicacion<[MapaPayload]>(["mapa"], { revalidate: 300 });
    return mapa ? json(mapa, CACHE.corto) : notFound("Mapa no disponible todavía");
  } catch (error) {
    return serverError(error);
  }
}
