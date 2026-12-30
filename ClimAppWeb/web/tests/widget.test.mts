// Widget de la pantalla de inicio (lib/widget.ts). Ejecutar: npm test
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { ajustarHoras, estimacionActual } from "../src/lib/ahora.ts";
import type { PronosticoConAvisos } from "../src/lib/data.ts";
import type { PuntoMapa } from "../src/lib/mapa.ts";
import { destinoDeRuta, enChile, faseLunar, isoChile, lugarEnPosicion, redondear2, resumenWidget } from "../src/lib/widget.ts";

const ROOT = new URL("../", import.meta.url);
const csv = await readFile(new URL("../etl/data/catalog/comunas.csv", ROOT), "utf8");
const slugify = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const [header, ...lines] = csv.trim().split(/\r?\n/);
const cols = header.split(",");
const punto = (slug: string, nombre: string, tipo: PuntoMapa["tipo"], lat: number, lon: number, comuna = ""): PuntoMapa =>
  ({ slug, nombre, tipo, lat, lon, comuna, temperaturas: [], cielos: [], neblinas: null, hoy: null, ancla: null });
const comunas = lines.map((line) => {
  const row = Object.fromEntries(line.split(",").map((v, i) => [cols[i], v]));
  return punto(slugify(row.nombre), row.nombre, "comuna", Number(row.lat), Number(row.lon));
});
const localidades = (JSON.parse(await readFile(new URL("public/localidades.json", ROOT), "utf8")) as
  { s: string; n: string; c: string; la: number; lo: number }[]).map((l) => punto(l.s, l.n, "localidad", l.la, l.lo, l.c));
const puntos = [...comunas, ...localidades];
const geo = async (slug: string) => JSON.parse(await readFile(new URL(`public/geo/${slug}.json`, ROOT), "utf8"));

test("la posición lleva a la localidad cercana, como 'Usar mi ubicación'", async () => {
  const d = await lugarEnPosicion(puntos, redondear2(-32.7861), redondear2(-71.5079), geo);
  assert.deepEqual(d, { slug: "loncura", nombre: "Loncura", comuna: { slug: "quintero", nombre: "Quintero" } });
});

test("en el centro de una ciudad queda la comuna (polígono, no la cabecera más cercana)", async () => {
  const d = await lugarEnPosicion(puntos, -33.4172, -70.6064, geo);   // Costanera Center
  assert.equal(d?.comuna?.slug ?? d?.slug, "providencia");
});

test("fuera de Chile", async () => {
  assert.equal(enChile(-34.6, -58.4), false);   // Buenos Aires: al este del límite
  assert.equal(enChile(-33.45, -70.66), true);
  assert.equal(await lugarEnPosicion(puntos, -30, -100, geo), null);   // en el Pacífico, lejos de todo
});

test("ruta de una página → destino", () => {
  assert.deepEqual(destinoDeRuta("/comuna/quintero"), { slug: "quintero", nombre: "quintero" });
  assert.equal(destinoDeRuta("/lugar/quintero/loncura")?.comuna?.slug, "quintero");
  assert.equal(destinoDeRuta("/puerto/quintero")?.puerto, true);
  assert.equal(destinoDeRuta("/comuna/../x"), null);
});

test("fase de la luna", () => {
  assert.ok(faseLunar(Date.UTC(2026, 0, 3, 10)).iluminacion >= 98);              // luna llena del 3-ene-2026
  assert.equal(faseLunar(Date.UTC(2026, 0, 3, 10)).fase, "Luna llena");
  assert.ok(faseLunar(Date.UTC(2026, 0, 18, 19)).iluminacion <= 2);              // luna nueva del 18-ene-2026
  // Hora de la captura del usuario: 56,5 % según PyEphem; cuarto menguante a las 18:59 UTC del mismo día.
  const l = faseLunar(Date.UTC(2026, 11, 30, 4, 28));
  assert.equal(l.creciente, false);
  assert.equal(l.fase, "Cuarto menguante");
  assert.ok(Math.abs(l.iluminacion - 56.5) <= 1.5, String(l.iluminacion));
});

test("hora de Chile con su desfase", () => {
  assert.equal(isoChile(Date.UTC(2026, 11, 30, 4, 28)), "2026-12-30T01:28-03:00");   // horario de verano
  assert.equal(isoChile(Date.UTC(2026, 6, 1, 16, 0)), "2026-07-01T12:00-04:00");     // horario de invierno
});

const hora = (h: string, temperatura: number, extra = {}) => ({
  hora: h, temperatura, rango: [null, null] as [null, null], sensacion_termica: temperatura - 1, estado_cielo: 61,
  indice_uv: 0, humedad: 88, precip_prob: 60, precipitacion: 0.6, viento: 12, viento_dir: 225, rafaga: 25, presion: null,
  nubosidad: 90, ...extra,
});

const P = {
  version: 2, generado: "2026-12-30T00:59-03:00", actualizado: "2026-12-30T00:59-03:00", provisional: false,
  modelos: [], unidades: {}, marino: null, fuentes: [], avisos: [], observacion: null,
  ubicacion: { slug: "loncura", nombre: "Loncura", region: "Valparaíso", tipo: "localidad", lat: -32.786, lon: -71.508,
               es_costera: true, comuna: { slug: "quintero", nombre: "Quintero" } },
  horas: [hora("2026-12-30T00:00-03:00", 17), hora("2026-12-30T01:00-03:00", 16), hora("2026-12-30T02:00-03:00", 15)],
  dias: [{ fecha: "2026-12-30", temperatura_max: 22.4, temperatura_min: 14.6, rango_max: null, rango_min: null,
           estado_cielo: 61, precip_prob: 70, precipitacion: 2, viento_max: 20, rafaga_max: 30, indice_uv_max: 9, horas: 24 }],
  ancla: { anomalia: -1, hora: "2026-12-30T00:30-03:00", tau_h: 4, estaciones: [] },
  lluvia: { codigo: "330007", nombre: "Quintero, Climatológica", lat: -32.79, lon: -71.52, hasta: "2026-12-30T01:15-03:00",
            mm_1h: 0, mm_3h: 0, mm_6h: 0, mm_12h: 0, mm_24h: 0, mm_36h: 0, km: 1.4 },
} as unknown as PronosticoConAvisos;

test("resumen: mismos cálculos que 'Ahora'", () => {
  const t = Date.parse("2026-12-30T01:28-03:00");
  const r = resumenWidget(P, t, { sitio: "https://climapp-chile.vercel.app", rutaPagina: "/lugar/quintero/loncura" })!;
  const esperada = estimacionActual(P.horas, P.ancla, t)!.temperatura;
  assert.equal(r.temperatura, esperada);
  assert.equal(r.temperatura_texto, `${esperada.toLocaleString("es-CL", { minimumFractionDigits: 1 })}°`);
  assert.equal(r.titulo, "Loncura · Quintero");
  assert.equal(r.url, "https://climapp-chile.vercel.app/lugar/quintero/loncura");
  // La estación a 1,4 km estuvo seca: la lluvia pronosticada pasa a nublado, como en "Ahora".
  assert.equal(r.cielo, "Nublado");
  assert.equal(r.noche, true);
  assert.match(r.icono, /\/api\/widget\/icono\?c=3&noche=1$/);
  assert.equal(r.viento_texto, "SO 12 - 25 km/h");
  assert.equal(r.max_min_texto, "22° / 14°");   // la mínima (14,6° a las 02:00) baja con la anomalía de −1°, como en "Ahora"
  assert.equal(r.hora, "2026-12-30T01:28-03:00");
});

test("franja de próximas horas: cada 2 h desde la hora siguiente, con el ajuste de 'Ahora'", () => {
  const t = Date.parse("2026-12-30T01:28-03:00");
  const horas = Array.from({ length: 14 }, (_, i) =>
    hora(`2026-12-30T${String(i).padStart(2, "0")}:00-03:00`, 14 + i * 0.5,
         i >= 8 ? { estado_cielo: 1, precip_prob: 10, precipitacion: 0 } : {}));
  const r = resumenWidget({ ...P, horas }, t, { sitio: "https://climapp-chile.vercel.app", rutaPagina: "/lugar/quintero/loncura" })!;
  assert.deepEqual(r.horas.map((h) => h.hora), ["02:00", "04:00", "06:00", "08:00", "10:00"]);
  const ajustadas = ajustarHoras(horas, P.ancla, t);
  assert.equal(r.horas[0].temperatura, Math.round(ajustadas[2].temperatura!));
  assert.equal(r.horas[0].temperatura_texto, `${Math.round(ajustadas[2].temperatura!)}°`);
  assert.equal(r.horas[0].noche, true);
  assert.match(r.horas[0].icono, /c=61&noche=1$/);
  assert.equal(r.horas[0].lluvia, true);           // 60 % y 0,6 mm
  assert.equal(r.horas[4].noche, false);
  assert.match(r.horas[4].icono, /c=1$/);
  assert.equal(r.horas[4].lluvia, false);          // 10 % sin mm
});

test("puerto: viento en nudos", () => {
  const puerto = { ...P, ubicacion: { ...P.ubicacion, tipo: "puerto", comuna: undefined } } as PronosticoConAvisos;
  const r = resumenWidget(puerto, Date.parse("2026-12-30T01:28-03:00"), { sitio: "https://x.cl", rutaPagina: "/puerto/quintero" })!;
  assert.equal(r.viento_texto, "SO 6 - 13 nudos");
  assert.equal(r.titulo, "Puerto de Loncura");
});
