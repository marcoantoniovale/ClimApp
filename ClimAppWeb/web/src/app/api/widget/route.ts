import type { NextRequest } from "next/server";

import { json, notFound, serverError } from "@/lib/api";
import { getLugar, getPronostico, isValidSlug, slugPuerto } from "@/lib/data";
import type { Geometria } from "@/lib/geo";
import { decodificar, type MapaPayload } from "@/lib/mapa";
import { getPorUbicacion } from "@/lib/redis";
import { rutaDe, type Destino } from "@/lib/ubicacion";
import { destinoDeRuta, enChile, lugarEnPosicion, redondear2, resumenWidget } from "@/lib/widget";

/** El widget se renueva cada 15 min: la CDN guarda 5 min cada posición (~1 km) o lugar. */
const CACHE_WIDGET = "public, s-maxage=300, stale-while-revalidate=600";

const malPedido = (error: string) => json({ error }, "no-store", 400);

/**
 * GET /api/widget?lat=-32.78&lon=-71.52 (o ?en=/lugar/quintero/loncura) — resumen de "Ahora" para el widget
 * de la pantalla de inicio: lugar, temperatura estimada, cielo e ícono, viento, humedad, UV, máx./mín. de hoy
 * y fase de la luna, con la página del lugar para abrir ClimApp al tocarlo.
 *
 * La posición se redondea a ~1 km antes de usarla y no se guarda ni se registra.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const sitio = request.nextUrl.origin;
  try {
    let destino: Destino | null;
    const en = q.get("en");
    if (en) {
      destino = destinoDeRuta(en);
      if (!destino) return malPedido("Parámetro en no válido (ej.: /comuna/quintero)");
    } else {
      const lat = Number(q.get("lat"));
      const lon = Number(q.get("lon"));
      if (!q.get("lat") || !q.get("lon") || !Number.isFinite(lat) || !Number.isFinite(lon)) {
        return malPedido("Faltan lat y lon (o en)");
      }
      if (!enChile(lat, lon)) return notFound("La posición está fuera de Chile");
      const [mapa] = await getPorUbicacion<[MapaPayload]>(["mapa"], { revalidate: 300 });
      if (!mapa) return notFound("Datos no disponibles todavía");
      const cargarGeo = async (slug: string): Promise<Geometria> => {
        const res = await fetch(new URL(`/geo/${slug}.json`, sitio), { cache: "force-cache", next: { revalidate: 86_400 } });
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      };
      destino = await lugarEnPosicion(decodificar(mapa), redondear2(lat), redondear2(lon), cargarGeo);
      if (!destino) return notFound("La posición está fuera de Chile");
    }

    if (!isValidSlug(destino.slug) || (destino.comuna && !isValidSlug(destino.comuna.slug))) return notFound("Lugar no válido");
    const p = destino.puerto ? await getPronostico(slugPuerto(destino.slug), { revalidate: 60 })
      : destino.comuna ? await getLugar(destino.comuna.slug, destino.slug, { revalidate: 60 })
      : await getPronostico(destino.slug, { revalidate: 60 });
    if (!p) return notFound(`No hay pronóstico para "${destino.slug}"`);
    const resumen = resumenWidget(p, Date.now(), { sitio, rutaPagina: rutaDe(destino) });
    return resumen ? json(resumen, CACHE_WIDGET) : notFound("Sin pronóstico vigente");
  } catch (error) {
    return serverError(error);
  }
}
