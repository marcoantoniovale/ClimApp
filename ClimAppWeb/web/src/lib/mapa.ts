// Pestaña "Mapa": puntos de la clave `mapa` (ETL, etl/src/climapp_etl/mapa.py, cada hora) y su temperatura
// actual con la misma fórmula que "Ahora" (lib/ahora.ts), para que el marcador y la ficha coincidan.
// Sin dependencias de React ni de Leaflet, para probarlo con node --test.

import { estimacionActual } from "./ahora.ts";
import type { Destino } from "./ubicacion.ts";

type Fila = [string, string, "c" | "p" | "l", number, number, string, (number | null)[], (number | null)[],
  (number | null)[] | 0, [number | null, number | null, number | null, number | null, number | null] | 0,
  [number, string] | 0];

export type MapaPayload = { generado: string; tau_h: number; horas: string[]; puntos: Fila[] };

export type PuntoMapa = {
  slug: string;
  nombre: string;
  tipo: "comuna" | "puerto" | "localidad";
  lat: number;
  lon: number;
  comuna: string;                       // slug de la comuna (localidades y puertos)
  temperaturas: (number | null)[];      // en las horas del payload
  cielos: (number | null)[];
  neblinas: (number | null)[] | null;
  hoy: { cielo: number | null; max: number | null; min: number | null; prob: number | null; neblina: number | null } | null;
  ancla: { anomalia: number; hora: string } | null;
};

const TIPOS = { c: "comuna", p: "puerto", l: "localidad" } as const;

export function decodificar(m: MapaPayload): PuntoMapa[] {
  return m.puntos.map(([slug, nombre, tipo, lat, lon, comuna, t, c, nb, d, a]) => ({
    slug, nombre, tipo: TIPOS[tipo], lat, lon, comuna, temperaturas: t, cielos: c, neblinas: nb || null,
    hoy: d ? { cielo: d[0], max: d[1], min: d[2], prob: d[3], neblina: d[4] } : null,
    ancla: a ? { anomalia: a[0], hora: a[1] } : null,
  }));
}

/** Temperatura actual (°C, 1 decimal) en el instante t: curva interpolada + anomalía desvanecida con τ. */
export function temperaturaActual(p: PuntoMapa, horas: string[], tau: number, t: number): number | null {
  const curva = horas.map((hora, i) => ({ hora, temperatura: p.temperaturas[i] ?? null }));
  const ancla = p.ancla ? { ...p.ancla, tau_h: tau } : null;
  return estimacionActual(curva, ancla, t)?.temperatura ?? null;
}

/** Cielo (y densidad de la neblina) de la hora en curso. */
export function cieloActual(p: PuntoMapa, horas: string[], t: number): { codigo: number | null; neblina: number | null } {
  let i = 0;
  for (let k = 0; k < horas.length; k++) if (Date.parse(horas[k]) <= t) i = k;
  const codigo = p.cielos[i] ?? p.hoy?.cielo ?? null;
  return { codigo, neblina: codigo === 45 ? (p.neblinas?.[i] ?? null) : null };
}

/** Zoom desde el que aparece cada tipo (lejos solo comunas; cerca también puertos y localidades). */
export const ZOOM_MINIMO = { comuna: 0, puerto: 10, localidad: 11 } as const;

export function visibleEnZoom(p: PuntoMapa, zoom: number): boolean {
  return zoom >= ZOOM_MINIMO[p.tipo];
}

/** Orden para repartir el espacio: lo elegido primero, luego comunas, puertos y localidades. */
export function prioridad(p: PuntoMapa, seleccionado: string | null): number {
  if (clave(p) === seleccionado) return 0;
  return p.tipo === "comuna" ? 1 : p.tipo === "puerto" ? 2 : 3;
}

/**
 * Quita los marcadores que se tapan: recorre por prioridad y descarta los que caen a menos de `ancho` × `alto`
 * píxeles de uno ya puesto. `posicion` convierte un punto en coordenadas de pantalla.
 */
export function sinSuperponer<T>(puntos: T[], posicion: (p: T) => { x: number; y: number }, ancho = 84, alto = 50): T[] {
  const puestos: { x: number; y: number }[] = [];
  const out: T[] = [];
  for (const p of puntos) {
    const q = posicion(p);
    if (puestos.some((o) => Math.abs(o.x - q.x) < ancho && Math.abs(o.y - q.y) < alto)) continue;
    puestos.push(q);
    out.push(p);
  }
  return out;
}

/** Identificador único del punto (las localidades pueden repetir nombre en otra comuna). */
export const clave = (p: Pick<PuntoMapa, "tipo" | "slug" | "comuna">) =>
  p.tipo === "localidad" ? `${p.comuna}/${p.slug}` : p.slug;

/** Destino (lib/ubicacion.ts) de un punto: para cargar su pronóstico y su página. */
export function destinoDe(p: PuntoMapa, nombresComunas: Map<string, string>): Destino {
  if (p.tipo === "puerto") {
    const slug = p.slug.replace(/^puerto-/, "");
    return { slug, nombre: p.nombre.startsWith("Puerto") ? p.nombre : `Puerto de ${p.nombre}`, puerto: true };
  }
  if (p.tipo === "localidad") return { slug: p.slug, nombre: p.nombre, comuna: { slug: p.comuna, nombre: nombresComunas.get(p.comuna) ?? p.comuna } };
  return { slug: p.slug, nombre: p.nombre };
}

/** Clave del punto que corresponde a un destino (para centrar el mapa en el lugar elegido o guardado). */
export function claveDeDestino(d: Destino): string {
  return d.puerto ? `puerto-${d.slug}` : d.comuna ? `${d.comuna.slug}/${d.slug}` : d.slug;
}
