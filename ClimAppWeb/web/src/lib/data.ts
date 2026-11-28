// Tipos y acceso a los datos precalculados por el ETL (ver ClimAppWeb/etl/src/climapp_etl/snapshot.py).

import { lluviaCercana, type LluviaMedida, type LluviaPayload } from "./lluvia";
import { diasDe, horasDe, type LugaresPayload } from "./lugar";
import type { ProximaLluvia } from "./proximaLluvia";
import { getJson, getPorUbicacion, type ReadOptions } from "./redis";

export type Aviso = {
  id: string;
  tipo: string;
  titulo: string;
  zona: string;
  emitido: string;
  url: string;
  documento: string | null;
  ubicaciones: string[];
};

export type AvisoUbicacion = Omit<Aviso, "ubicaciones">;

export type AvisosPayload = { generado: string; avisos: Aviso[] };

export type UbicacionIndice = {
  slug: string;
  nombre: string;
  alias: string | null;
  region: string;
  costera: boolean;
  /** Cabecera comunal (para "Usar mi ubicación"); puede faltar en índices antiguos. */
  lat?: number;
  lon?: number;
};

export type Hora = {
  hora: string;
  temperatura: number | null;
  rango: [number | null, number | null];
  sensacion_termica: number | null;
  estado_cielo: number | null;
  indice_uv: number | null;
  humedad: number | null;
  precip_prob: number | null;
  precipitacion: number | null;
  viento: number | null;
  viento_dir: number | null;
  rafaga: number | null;
  presion: number | null;
  // Desde la versión 2 del JSON:
  punto_rocio?: number | null;
  nubosidad?: number | null;
  visibilidad?: number | null;  // m (GFS)
  isoterma_0?: number | null;   // m
  nieve?: number | null;        // cm/h
  neblina?: number | null;      // densidad si el cielo es neblina: 1 débil, 2 neblina, 3 niebla densa
};

export type Dia = {
  fecha: string;
  temperatura_max: number | null;
  temperatura_min: number | null;
  rango_max: [number, number] | null;
  rango_min: [number, number] | null;
  estado_cielo: number | null;
  precip_prob: number | null;
  precipitacion: number | null;
  viento_max: number | null;
  rafaga_max: number | null;
  indice_uv_max: number | null;
  viento_dir?: number | null;
  nieve?: number | null;
  isoterma_0_min?: number | null;
  neblina?: number | null;      // densidad si el día es de neblina (1–3)
  horas: number;
};

export type Marino = {
  horas: { hora: string; altura: number | null; periodo: number | null; direccion: number | null; marejada: number | null }[];
  dias: { fecha: string; altura_max: number | null; periodo_max: number | null; direccion: number | null }[];
};

export type Observacion = {
  estacion: string;
  red: string;
  hora: string;
  temperatura: number | null;
  humedad: number | null;
  presion: number | null;
  viento: number | null;
  viento_dir: number | null;
  /** Distancia de la estación a la comuna (algoritmo ClimApp: estación más cercana de la misma zona). */
  km?: number;
};

/** Algoritmo ClimApp (clave `algoritmo`, se publica cada hora): ajuste del momento por comuna. */
export type EstacionUsada = { nombre: string; km: number; peso: number };
export type AjusteComuna = { anomalia?: number; hora?: string; estaciones?: EstacionUsada[]; medicion?: Observacion };
export type Validacion = {
  horas?: number; icon?: number; tau_h?: number;
  sin_estacion?: { sesgo?: number; ahora_1h?: number }; con_estacion?: { sesgo?: number; ahora_1h?: number };
};
type AlgoritmoPayload = { generado: string; tau_h: number; validacion?: Validacion; comunas: Record<string, AjusteComuna> };

/** Ancla del momento en la ubicación: anomalía (°C a sumar a la curva), su hora, τ y estaciones usadas. */
export type AnclaUbicacion = { anomalia: number; hora: string; tau_h: number; estaciones: EstacionUsada[] };

export type Pronostico = {
  version: number;
  ubicacion: { slug: string; nombre: string; region: string; tipo: string; lat: number; lon: number; es_costera: boolean;
               altura_m?: number | null;
               /** Solo localidades: su comuna. */
               comuna?: { slug: string; nombre: string } };
  generado: string;
  actualizado: string | null;
  provisional: boolean;
  modelos: string[];
  /** Inicio de la corrida de cada modelo (hora de Chile, ISO). Puede faltar en datos antiguos. */
  corridas?: Record<string, string>;
  unidades: Record<string, string>;
  horas: Hora[];
  dias: Dia[];
  marino: Marino | null;
  observacion: Observacion | null;
  fuentes: { nombre: string; licencia?: string; url: string }[];
  fuente?: { modelo: string; complementario: string };
  cercanas?: { slug: string; nombre: string; km: number }[];
  /** Algoritmo ClimApp: temperatura de ICON corregida con estaciones DMC cercanas. */
  correccion?: { aplicada: boolean; estaciones: { nombre: string; km: number }[]; franjas: Record<string, number> };
  /** Próxima lluvia en 48 h y rango de inicio entre modelos (RF05.3; lib/proximaLluvia.ts). */
  proxima_lluvia?: ProximaLluvia;
};

export type LocalidadEnlace = { slug: string; nombre: string };

export type PronosticoConAvisos = Pronostico & {
  avisos: AvisoUbicacion[];
  ancla?: AnclaUbicacion | null;
  /** Localidades y barrios de la comuna (para navegar entre ellas). */
  localidades?: LocalidadEnlace[];
  /** Puertos de la comuna (slug sin prefijo, para /puerto/<slug>). */
  puertos?: LocalidadEnlace[];
  /** Lluvia medida en la estación DMC más cercana (lib/lluvia.ts). */
  lluvia?: LluviaMedida | null;
};

const enlaces = (lugares: LugaresPayload | null): LocalidadEnlace[] =>
  Object.entries(lugares?.lugares ?? {})
    .map(([slug, l]) => ({ slug, nombre: l.nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(slug: string): boolean {
  return slug.length <= 60 && SLUG.test(slug);
}

/** Avisos vigentes sin la lista de ubicaciones (para incluirlos en una ubicación). */
function avisosDe(avisos: AvisosPayload | null, slug: string): AvisoUbicacion[] {
  return (avisos?.avisos ?? [])
    .filter((a) => a.ubicaciones.includes(slug))
    .map((a) => ({ id: a.id, tipo: a.tipo, titulo: a.titulo, zona: a.zona, emitido: a.emitido,
                   url: a.url, documento: a.documento }));
}

/**
 * Claves comunes a todas las páginas, leídas siempre en la misma petición: Next.js guarda una sola
 * respuesta para todo el sitio (no una por página), lo que ahorra comandos y transferencia de Upstash.
 */
async function comunes(options?: ReadOptions) {
  const [avisos, algoritmo, lluvia, puertos] = await getJson<[AvisosPayload, AlgoritmoPayload, LluviaPayload, PuertosPayload]>(
    ["avisos", "algoritmo", "lluvia", "puertos"], options);
  return { avisos, algoritmo, lluvia, puertos };
}

/** Lo mismo para los pasos fronterizos (resumen y pronóstico oficial DMC). */
async function comunesPasos(options?: ReadOptions) {
  return getJson<[{ generado: string; pasos: PasoResumen[] }, { generado: string; pasos: Record<string, PasoDmc> }]>(
    ["pasos", "pasos_dmc"], options);
}

/** Pronóstico de una ubicación con sus avisos vigentes, o null si no existe. */
export async function getPronostico(slug: string, options?: ReadOptions): Promise<PronosticoConAvisos | null> {
  const [[pronostico, lugares], { avisos, algoritmo, lluvia, puertos }] = await Promise.all([
    getPorUbicacion<[Pronostico, LugaresPayload]>([`loc:${slug}`, `lugares:${slug}`], options), comunes(options)]);
  if (!pronostico) return null;
  const ajuste = algoritmo?.comunas?.[slug];
  const ancla = ajuste?.anomalia != null && ajuste.hora
    ? { anomalia: ajuste.anomalia, hora: ajuste.hora, tau_h: algoritmo!.tau_h, estaciones: ajuste.estaciones ?? [] }
    : null;
  return { ...pronostico, observacion: masReciente(pronostico.observacion, ajuste?.medicion), ancla,
           avisos: avisosDe(avisos, pronostico.ubicacion.comuna?.slug ?? slug), localidades: enlaces(lugares),
           puertos: (puertos?.puertos ?? []).filter((x) => x.comuna?.slug === slug)
             .map((x) => ({ slug: rutaPuerto(x.slug), nombre: x.nombre })),
           lluvia: lluviaCercana(lluvia, pronostico.ubicacion.lat, pronostico.ubicacion.lon) };
}

/**
 * Pronóstico de una localidad o barrio: el de su comuna con el ajuste propio de la localidad
 * (lib/lugar.ts). null si la comuna o la localidad no existen.
 */
export async function getLugar(comuna: string, slug: string, options?: ReadOptions): Promise<PronosticoConAvisos | null> {
  const [[pronostico, lugares], { avisos, lluvia }] = await Promise.all([
    getPorUbicacion<[Pronostico, LugaresPayload]>([`loc:${comuna}`, `lugares:${comuna}`], options), comunes(options)]);
  const l = lugares?.lugares?.[slug];
  if (!pronostico || !l) return null;
  return {
    ...pronostico,
    ubicacion: { ...pronostico.ubicacion, slug, nombre: l.nombre, lat: l.lat, lon: l.lon, tipo: "localidad",
                 altura_m: l.altura, comuna: { slug: comuna, nombre: pronostico.ubicacion.nombre } },
    horas: horasDe(pronostico.horas, l),
    dias: diasDe(pronostico.dias, pronostico.horas, l),
    observacion: l.medicion ? { estacion: l.medicion.estacion, red: l.medicion.red ?? "", hora: l.medicion.hora,
                                temperatura: l.medicion.temperatura, humedad: null, presion: null,
                                viento: l.medicion.viento ?? null, viento_dir: null, km: l.medicion.km } : null,
    ancla: l.anomalia != null && l.hora
      ? { anomalia: l.anomalia, hora: l.hora, tau_h: lugares!.tau_h, estaciones: l.estaciones ?? [] } : null,
    avisos: avisosDe(avisos, comuna),
    localidades: enlaces(lugares).filter((x) => x.slug !== slug),
    lluvia: lluviaCercana(lluvia, l.lat, l.lon),
  };
}

/** La medición más nueva: la del JSON de la comuna o la de `algoritmo` (se publica cada hora). */
function masReciente(a: Observacion | null, b: Observacion | undefined): Observacion | null {
  if (!b) return a;
  if (!a) return b;
  return Date.parse(b.hora) >= Date.parse(a.hora) ? b : a;
}

/** Todos los avisos vigentes, con las ubicaciones que cubre cada uno. */
export async function getAvisos(options?: ReadOptions) {
  return (await comunes(options)).avisos;
}

/** Avisos vigentes que cubren una ubicación. */
export async function getAvisosDe(slug: string, options?: ReadOptions) {
  const avisos = await getAvisos(options);
  return { generado: avisos?.generado ?? null, avisos: avisosDe(avisos, slug) };
}

export async function getIndice(options?: ReadOptions) {
  const [indice] = await getJson<[UbicacionIndice[]]>(["indice"], options);
  return indice;
}

export async function getMeta(options?: ReadOptions) {
  const [meta] = await getJson<[{ generado: string; ubicaciones: number }]>(["meta"], options);
  return meta;
}

export { desdeAhora } from "./vigencia";

// ---------------------------------------------------------------------------
// Puertos (tipo 'puerto' en el ETL; slug "puerto-<nombre>", página /puerto/<nombre>)

export type PuertoResumen = {
  slug: string;              // "puerto-quintero"
  nombre: string;
  region: string;
  comuna: { slug: string; nombre: string } | null;
  lat: number;
  lon: number;
  ahora: { estado_cielo: number | null; temperatura: number | null; viento: number | null; viento_dir: number | null;
           rafaga: number | null; ola: number | null; periodo: number | null; ola_dir: number | null };
  hoy: { viento_max: number | null; rafaga_max: number | null; precip_prob: number | null; ola_max: number | null };
};
type PuertosPayload = { generado: string; puertos: PuertoResumen[] };

export const slugPuerto = (ruta: string) => `puerto-${ruta}`;
export const rutaPuerto = (slug: string) => slug.replace(/^puerto-/, "");

/** Resumen de todos los puertos (página /puertos) con los avisos vigentes de su comuna. */
export async function getPuertos(options?: ReadOptions) {
  const { puertos, avisos } = await comunes(options);
  return (puertos?.puertos ?? []).map((p) => ({ ...p, avisos: p.comuna ? avisosDe(avisos, p.comuna.slug).length : 0 }));
}

// ---------------------------------------------------------------------------
// Pasos fronterizos

export type AlertaPaso = { fecha: string; nivel: "alerta" | "aviso"; tipo: string; texto: string };

export type PasoResumen = {
  slug: string;              // "paso-los-libertadores"
  nombre: string;
  region: string;
  altura_m: number | null;
  lat: number;
  lon: number;
  hoy: { estado_cielo: number | null; temperatura_max: number | null; temperatura_min: number | null;
         nieve: number | null; rafaga_max: number | null };
  alertas: AlertaPaso[];
};

export type PasoDmc = {
  emision: string | null;
  apreciacion: string | null;
  dias: { fecha: string | null; etiqueta: string | null; icono: string | null; texto: string | null; isoterma: string | null }[];
};

export const slugPaso = (ruta: string) => `paso-${ruta}`;
export const rutaPaso = (slug: string) => slug.replace(/^paso-/, "");

export async function getPasos(options?: ReadOptions) {
  const [pasos, dmc] = await comunesPasos(options);
  return { pasos: pasos?.pasos ?? [], dmc: dmc?.pasos ?? {} };
}

/** Pronóstico ICON del paso (con sus alertas) y pronóstico oficial de la DMC. */
export async function getPaso(ruta: string, options?: ReadOptions) {
  const slug = slugPaso(ruta);
  const [[pronostico], [, dmc]] = await Promise.all([
    getPorUbicacion<[Pronostico & { alertas?: AlertaPaso[] }]>([`loc:${slug}`], options), comunesPasos(options)]);
  if (!pronostico || pronostico.ubicacion.tipo !== "paso") return null;
  return { p: { ...pronostico, avisos: [] as AvisoUbicacion[] }, alertas: pronostico.alertas ?? [], dmc: dmc?.pasos?.[slug] ?? null };
}
