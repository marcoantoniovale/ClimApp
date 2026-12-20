// Pestaña "Mapa" (lib/mapa.ts). Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { estimacionActual } from "../src/lib/ahora.ts";
import {
  cieloActual, clave, claveDeDestino, decodificar, destinoDe, sinSuperponer, temperaturaActual, visibleEnZoom,
  type MapaPayload,
} from "../src/lib/mapa.ts";

const HORAS = ["2026-12-20T14:00-03:00", "2026-12-20T15:00-03:00", "2026-12-20T16:00-03:00"];
const MAPA: MapaPayload = {
  generado: "2026-12-20T13:59-03:00", tau_h: 4, horas: HORAS,
  puntos: [
    ["quintero", "Quintero", "c", -32.78, -71.52, "", [20, 22, 21], [2, 45, 3], [null, 2, null], [3, 24, 12, 5, null], [-1, "2026-12-20T13:30-03:00"]],
    ["loncura", "Loncura", "l", -32.786, -71.508, "quintero", [19.5, 21.5, 20.5], [2, 45, 3], 0, [3, 23.6, 11.8, 5, null], 0],
    ["puerto-quintero", "Quintero", "p", -32.77, -71.53, "quintero", [20, 21, 21], [1, 1, 1], 0, 0, 0],
  ],
};

test("decodifica los puntos compactos", () => {
  const [c, l, p] = decodificar(MAPA);
  assert.equal(c.tipo, "comuna");
  assert.deepEqual(c.hoy, { cielo: 3, max: 24, min: 12, prob: 5, neblina: null });
  assert.deepEqual(c.ancla, { anomalia: -1, hora: "2026-12-20T13:30-03:00" });
  assert.equal(l.tipo, "localidad");
  assert.equal(l.ancla, null);
  assert.equal(p.tipo, "puerto");
  assert.equal(p.hoy, null);
});

test("la temperatura del marcador es la misma que la de 'Ahora'", () => {
  const [c] = decodificar(MAPA);
  const t = Date.parse("2026-12-20T14:30-03:00");
  const esperada = estimacionActual(HORAS.map((hora, i) => ({ hora, temperatura: c.temperaturas[i] })),
    { anomalia: -1, hora: "2026-12-20T13:30-03:00", tau_h: 4 }, t)!.temperatura;
  assert.equal(temperaturaActual(c, HORAS, 4, t), esperada);
  assert.ok(esperada < 21);                          // curva 21° a las 14:30, menos la anomalía desvanecida
});

test("cielo de la hora en curso con la densidad de la neblina", () => {
  const [c] = decodificar(MAPA);
  assert.deepEqual(cieloActual(c, HORAS, Date.parse("2026-12-20T15:20-03:00")), { codigo: 45, neblina: 2 });
  assert.deepEqual(cieloActual(c, HORAS, Date.parse("2026-12-20T14:10-03:00")), { codigo: 2, neblina: null });
});

test("lo que se ve depende del zoom", () => {
  const [c, l, p] = decodificar(MAPA);
  assert.ok(visibleEnZoom(c, 8) && !visibleEnZoom(p, 8) && !visibleEnZoom(l, 8));
  assert.ok(visibleEnZoom(p, 10) && !visibleEnZoom(l, 10));
  assert.ok(visibleEnZoom(l, 12));
});

test("los marcadores que se tapan se descartan", () => {
  const pts = [{ x: 0, y: 0 }, { x: 30, y: 10 }, { x: 200, y: 0 }, { x: 0, y: 80 }];
  assert.deepEqual(sinSuperponer(pts, (p) => p), [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 80 }]);
});

test("destino y clave de cada tipo", () => {
  const [c, l, p] = decodificar(MAPA);
  const nombres = new Map([["quintero", "Quintero"]]);
  assert.deepEqual(destinoDe(c, nombres), { slug: "quintero", nombre: "Quintero" });
  assert.deepEqual(destinoDe(l, nombres), { slug: "loncura", nombre: "Loncura", comuna: { slug: "quintero", nombre: "Quintero" } });
  assert.deepEqual(destinoDe(p, nombres), { slug: "quintero", nombre: "Puerto de Quintero", puerto: true });
  for (const x of [c, l, p]) assert.equal(claveDeDestino(destinoDe(x, nombres)), clave(x));
});
