// Widget de la pantalla de inicio (/api/widget): resumen de "Ahora" para una posición, con los mismos
// cálculos que la página (lib/ahora.ts, lib/lluvia.ts, lib/dia.ts), para que el widget y la app coincidan.
// Sin dependencias de React ni de Next.js, para probarlo con node --test.

import { ajustarDias, ajustarHoras, estimacionActual } from "./ahora.ts";
import type { PronosticoConAvisos } from "./data.ts";
import { restoDeHoy } from "./dia.ts";
import { cardinal, categoriaUV, cielo, hora as horaTexto, region as nombreRegion } from "./format.ts";
import { comunaEnPosicion, distanciaKm, type Geometria } from "./geo.ts";
import { cieloAhora, estadoLluvia } from "./lluvia.ts";
import type { PuntoMapa } from "./mapa.ts";
import { salidaPuesta } from "./sol.ts";
import type { Destino } from "./ubicacion.ts";
import { desdeAhora } from "./vigencia.ts";

/** Igual que "Usar mi ubicación" (lib/ubicacion.ts). */
const MAX_KM_UBICACION = 80;
const MAX_KM_LOCALIDAD = 3;

/** Chile continental, islas oceánicas y territorio antártico (cajas con margen; lat, lon). */
export function enChile(lat: number, lon: number): boolean {
  const en = (la0: number, la1: number, lo0: number, lo1: number) => lat >= la0 && lat <= la1 && lon >= lo0 && lon <= lo1;
  return en(-56.6, -17.4, -76, -66) || en(-34, -26, -110, -78) || en(-90, -60, -90, -53);
}

/** Coordenadas redondeadas a 0,01° (~1 km): basta para elegir la localidad y no identifica una casa. */
export const redondear2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Lugar de la posición, como "Usar mi ubicación": la comuna cuyo polígono la contiene (o la cabecera más
 * cercana) y, si hay una localidad de esa comuna más cerca que la cabecera (≤ 3 km), esa localidad.
 * `puntos` son los de la clave `mapa` (comunas y localidades con coordenadas). null si está fuera de Chile.
 */
export async function lugarEnPosicion(puntos: PuntoMapa[], lat: number, lon: number,
                                      cargarGeo: (slug: string) => Promise<Geometria>): Promise<Destino | null> {
  const comunas = puntos.filter((p) => p.tipo === "comuna");
  const r = await comunaEnPosicion(comunas, lat, lon, cargarGeo);
  if (!r || (!r.exacta && r.km > MAX_KM_UBICACION)) return null;
  const comuna = { slug: r.lugar.slug, nombre: r.lugar.nombre };
  const aCabecera = distanciaKm(lat, lon, r.lugar.lat, r.lugar.lon);
  const cerca = puntos
    .filter((p) => p.tipo === "localidad" && p.comuna === comuna.slug)
    .map((p) => ({ p, km: distanciaKm(lat, lon, p.lat, p.lon) }))
    .sort((a, b) => a.km - b.km)[0];
  return cerca && cerca.km <= MAX_KM_LOCALIDAD && cerca.km < aCabecera
    ? { slug: cerca.p.slug, nombre: cerca.p.nombre, comuna } : comuna;
}

/** Destino a partir de la ruta de una página (/comuna/x, /lugar/c/x, /puerto/x), para un widget fijo. */
export function destinoDeRuta(ruta: string): Destino | null {
  const slug = "[a-z0-9]+(?:-[a-z0-9]+)*";
  let m = ruta.match(new RegExp(`^/comuna/(${slug})$`));
  if (m) return { slug: m[1], nombre: m[1] };
  m = ruta.match(new RegExp(`^/lugar/(${slug})/(${slug})$`));
  if (m) return { slug: m[2], nombre: m[2], comuna: { slug: m[1], nombre: m[1] } };
  m = ruta.match(new RegExp(`^/puerto/(${slug})$`));
  if (m) return { slug: m[1], nombre: m[1], puerto: true };
  return null;
}

// ---------------------------------------------------------------------------
// Fase de la luna (Meeus, cap. 48, términos principales: error ~1 % en la iluminación)

const RAD = Math.PI / 180;
const FASES: [number, string][] = [   // límite superior de la edad (días) de cada nombre
  [1, "Luna nueva"], [6.4, "Luna creciente"], [8.4, "Cuarto creciente"], [13.8, "Gibosa creciente"],
  [15.8, "Luna llena"], [21.1, "Gibosa menguante"], [23.1, "Cuarto menguante"], [28.5, "Luna menguante"], [30, "Luna nueva"],
];

/** Iluminación (%), edad aproximada (días desde la luna nueva) y nombre de la fase en el instante t (ms). */
export function faseLunar(t: number) {
  const T = (t / 86_400_000 + 2440587.5 - 2451545) / 36525;
  const norm = (g: number) => ((g % 360) + 360) % 360;
  const D = norm(297.8501921 + 445267.1114034 * T);    // elongación media
  const M = norm(357.5291092 + 35999.0502909 * T);     // anomalía media del sol
  const Mp = norm(134.9633964 + 477198.8675055 * T);   // anomalía media de la luna
  const i = 180 - D - 6.289 * Math.sin(Mp * RAD) + 2.1 * Math.sin(M * RAD) - 1.274 * Math.sin((2 * D - Mp) * RAD)
    - 0.658 * Math.sin(2 * D * RAD) - 0.214 * Math.sin(2 * Mp * RAD) - 0.11 * Math.sin(D * RAD);
  const iluminacion = Math.round(((1 + Math.cos(i * RAD)) / 2) * 100);
  const elongacion = norm(180 - i);                    // 0 luna nueva, 180 luna llena
  const edad = (elongacion / 360) * 29.530588853;
  const fase = FASES.find(([hasta]) => edad < hasta)![1];
  return { edad: Math.round(edad * 10) / 10, iluminacion, fase, creciente: elongacion < 180 };
}

// ---------------------------------------------------------------------------

const decimal = (v: number) => v.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const entero = (v: number | null | undefined) => (v == null ? null : Math.round(v));

export type ResumenWidget = {
  lugar: string;
  /** "Loncura · Quintero" (localidades) o el nombre de la comuna. */
  titulo: string;
  comuna: string | null;
  region: string;
  /** Página del lugar en ClimApp (al tocar el widget). */
  url: string;
  /** Instante de la estimación (ISO, hora de Chile). */
  hora: string;
  temperatura: number | null;
  temperatura_texto: string;
  sensacion: number | null;
  sensacion_texto: string;
  maxima: number | null;
  minima: number | null;
  max_min_texto: string;
  cielo: string;
  cielo_codigo: number | null;
  neblina: number | null;
  noche: boolean;
  /** PNG del estado del cielo (fondo transparente). */
  icono: string;
  viento: number | null;
  rafaga: number | null;
  viento_dir: number | null;
  viento_cardinal: string;
  viento_texto: string;
  humedad: number | null;
  indice_uv: number | null;
  indice_uv_texto: string;
  prob_lluvia: number | null;
  prob_lluvia_hoy: number | null;
  lluvia_medida: boolean;
  luna: ReturnType<typeof faseLunar>;
  luna_texto: string;
  /** Próximas horas para la franja del widget (cada 2 h desde la hora siguiente). */
  horas: HoraWidget[];
  actualizado: string;
};

export type HoraWidget = {
  hora: string;            // "15:00"
  temperatura: number | null;
  temperatura_texto: string;
  cielo_codigo: number | null;
  noche: boolean;
  icono: string;
  prob_lluvia: number | null;
  /** Como el hora a hora de la página: se destaca la lluvia con ≥ 30 % o con mm pronosticados. */
  lluvia: boolean;
};

/** Franja del widget: 5 horas, cada 2 h desde la hora siguiente (cubre las próximas 10 horas). */
export const HORAS_WIDGET = 5;
export const PASO_HORAS_WIDGET = 2;

function urlIcono(sitio: string, codigo: number | null | undefined, neblina: number | null | undefined, noche: boolean): string {
  const icono = new URL("/api/widget/icono", sitio);
  icono.searchParams.set("c", String(codigo ?? 3));
  if (codigo === 45 && neblina) icono.searchParams.set("n", String(neblina));
  if (noche) icono.searchParams.set("noche", "1");
  return icono.toString();
}

function esDeNoche(t: number, lat: number, lon: number): boolean {
  const sol = salidaPuesta(new Date(t), lat, lon);
  return sol ? t < sol.salida.getTime() || t > sol.puesta.getTime() : false;
}

const horaChile = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const fechaChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });

/** "2026-12-30T01:15-03:00" (hora de Chile con su desfase). */
export function isoChile(t: number): string {
  const local = horaChile.format(new Date(t)).replace(" ", "T");
  const desfase = Math.round((Date.parse(`${local}:00Z`) - Math.floor(t / 60_000) * 60_000) / 3_600_000);
  const signo = desfase <= 0 ? "-" : "+";
  return `${local}${signo}${String(Math.abs(desfase)).padStart(2, "0")}:00`;
}

/**
 * Resumen del widget en el instante `t` (ms): temperatura estimada (curva + ajuste de las mediciones),
 * cielo con la lluvia medida cercana, viento, humedad, UV, máx./mín. de hoy y fase de la luna.
 */
export function resumenWidget(recibido: PronosticoConAvisos, t: number, base: { sitio: string; rutaPagina: string }): ResumenWidget | null {
  const p = desdeAhora(recibido, new Date(t));
  const ahora = p.horas[0];
  if (!ahora) return null;
  const horas = [...(p.horasPrevias ?? []), ...p.horas];
  const fechaDe = (iso: string) => fechaChile.format(new Date(iso));
  const dias = restoDeHoy(ajustarDias(p.dias, p.horas, p.ancla, t, fechaDe), p.horas);
  const hoy = dias.find((d) => d.fecha === fechaDe(ahora.hora)) ?? dias[0];

  const estimada = estimacionActual(horas, p.ancla, t);
  const temperatura = estimada?.temperatura ?? ahora.temperatura;
  const sensacion = estimada?.sensacion_termica ?? ahora.sensacion_termica;
  const medida = estadoLluvia(p.lluvia, t);
  const { codigo } = cieloAhora(ahora.estado_cielo, ahora.nubosidad, medida);
  const neblina = codigo === 45 ? (ahora.neblina ?? null) : null;

  const { lat, lon } = p.ubicacion;
  const noche = esDeNoche(t, lat, lon);
  const luna = faseLunar(t);
  const puerto = p.ubicacion.tipo === "puerto";
  const kmh = (v: number | null | undefined) => (v == null ? null : puerto ? Math.round(v * 0.539957) : Math.round(v));
  const unidad = puerto ? "nudos" : "km/h";
  const viento = kmh(ahora.viento);
  const rafaga = kmh(ahora.rafaga);
  const dir = cardinal(ahora.viento_dir);
  const comuna = p.ubicacion.comuna?.nombre ?? null;
  const lugar = puerto ? `Puerto de ${p.ubicacion.nombre}` : p.ubicacion.nombre;
  const icono = urlIcono(base.sitio, codigo, neblina, noche);
  const siguientes = ajustarHoras(p.horas, p.ancla, t)
    .filter((_, i) => i >= 1 && (i - 1) % PASO_HORAS_WIDGET === 0)
    .slice(0, HORAS_WIDGET)
    .map((h): HoraWidget => {
      const enNoche = esDeNoche(Date.parse(h.hora) + 30 * 60_000, lat, lon);
      const temp = h.temperatura == null ? null : Math.round(h.temperatura);
      return {
        hora: horaTexto(h.hora),
        temperatura: temp,
        temperatura_texto: temp == null ? "–" : `${temp}°`,
        cielo_codigo: h.estado_cielo ?? null,
        noche: enNoche,
        icono: urlIcono(base.sitio, h.estado_cielo, h.neblina, enNoche),
        prob_lluvia: h.precip_prob ?? null,
        lluvia: (h.precip_prob ?? 0) >= 30 || (h.precipitacion ?? 0) > 0,
      };
    });
  return {
    lugar,
    titulo: comuna && !puerto ? `${lugar} · ${comuna}` : lugar,
    comuna,
    region: nombreRegion(p.ubicacion.region),
    url: new URL(base.rutaPagina, base.sitio).toString(),
    hora: isoChile(t),
    temperatura,
    temperatura_texto: temperatura == null ? "–" : `${decimal(temperatura)}°`,
    sensacion,
    sensacion_texto: sensacion == null ? "Sensación –" : `Sensación de ${Math.round(sensacion)}°`,
    maxima: entero(hoy?.temperatura_max),
    minima: entero(hoy?.temperatura_min),
    max_min_texto: `${hoy?.temperatura_max == null ? "–" : Math.round(hoy.temperatura_max)}° / ${hoy?.temperatura_min == null ? "–" : Math.round(hoy.temperatura_min)}°`,
    cielo: cielo(codigo, neblina).texto,
    cielo_codigo: codigo,
    neblina,
    noche,
    icono,
    viento,
    rafaga,
    viento_dir: ahora.viento_dir,
    viento_cardinal: dir,
    viento_texto: viento == null ? "–" : `${dir ? `${dir} ` : ""}${viento}${rafaga != null && rafaga > viento ? ` - ${rafaga}` : ""} ${unidad}`,
    humedad: entero(ahora.humedad),
    indice_uv: entero(ahora.indice_uv),
    indice_uv_texto: ahora.indice_uv == null ? "UV –" : `UV ${Math.round(ahora.indice_uv)} ${categoriaUV(ahora.indice_uv).toLowerCase()}`,
    prob_lluvia: ahora.precip_prob,
    prob_lluvia_hoy: hoy?.precip_prob ?? null,
    lluvia_medida: !!medida?.lloviendo,
    luna,
    luna_texto: `${luna.fase} ${luna.iluminacion} %`,
    horas: siguientes,
    actualizado: p.actualizado ?? p.generado,
  };
}
