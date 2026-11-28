// Resumen de lluvia y cielo del día (lib/dia.ts), mismas reglas que snapshot.py. Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { cieloDelDia, horaMasProbable, probabilidadDelDia, restoDeHoy } from "../src/lib/dia.ts";

// Horas de un día de Chile (UTC−3 en noviembre) desde las 00:00.
const horas = (codes: number[], extra: (i: number) => Partial<{ precip_prob: number; precipitacion: number; nubosidad: number }> = () => ({}), dia = "20") =>
  codes.map((c, i) => ({ hora: `2026-11-${dia}T${String(i).padStart(2, "0")}:00:00-03:00`, estado_cielo: c,
    precip_prob: 5, precipitacion: 0, nubosidad: 20, ...extra(i) }));

test("probabilidad del día: une las horas y nunca baja de la mayor", () => {
  assert.equal(probabilidadDelDia([50, 50, 50, 50]), 75);
  assert.equal(probabilidadDelDia([80, 0, 0]), 80);
  assert.equal(probabilidadDelDia([null, undefined]), null);
  assert.equal(probabilidadDelDia(Array(21).fill(0)), 0);                              // horas en 0 %: día en 0 %
});

test("cielo del día igual que el ETL", () => {
  assert.equal(cieloDelDia(horas([51, ...Array(23).fill(0)]), 0.3, 20), 80);        // llovizna aislada: chubascos
  assert.equal(cieloDelDia(horas([...Array(8).fill(61), ...Array(16).fill(3)]), 3, 90), 63);
  assert.equal(cieloDelDia(horas(Array(24).fill(1)), 0, 45), 80);                    // ≥ 40 % sin horas de lluvia
  assert.equal(cieloDelDia(horas(Array(24).fill(1)), 0, 20), 1);
  assert.equal(cieloDelDia(horas([...Array(8).fill(3), ...Array(12).fill(0), ...Array(4).fill(3)],
    (i) => ({ nubosidad: i >= 8 && i < 20 ? 10 : 100 })), 0, 5), 0);                // la noche nublada no cuenta
  assert.equal(cieloDelDia(horas([...Array(8).fill(45), ...Array(16).fill(3)], () => ({ nubosidad: 90 })), 0, 5), 45);
  assert.equal(cieloDelDia([], 0, 0), null);
});

test("hoy se resume con las horas que quedan", () => {
  // Llovió en la mañana (pasado); desde las 14:00 viene seco.
  const tarde = horas(Array(24).fill(1), () => ({ precip_prob: 3 })).slice(14);
  const dias = [{ fecha: "2026-11-20", estado_cielo: 63, precip_prob: 90, precipitacion: 8 },
                { fecha: "2026-11-21", estado_cielo: 61, precip_prob: 70, precipitacion: 3 }];
  const [hoy, manana] = restoDeHoy(dias, tarde);
  assert.equal(hoy.estado_cielo, 1);
  assert.ok(hoy.precip_prob! < 20);
  assert.equal(hoy.precipitacion, 0);
  assert.deepEqual(manana, dias[1]);                                                    // los otros días no cambian
  assert.deepEqual(restoDeHoy(dias, []), dias);
});

test("hora más probable", () => {
  const hs = horas(Array(24).fill(1), (i) => ({ precip_prob: i === 15 ? 40 : 10 }));
  assert.equal(horaMasProbable(hs)?.hora, "2026-11-20T15:00:00-03:00");
  assert.equal(horaMasProbable([]), null);
});

test("densidad de la neblina del día y su texto", async () => {
  const { cielo } = await import("../src/lib/format.ts");
  const { neblinaDelDia } = await import("../src/lib/dia.ts");
  const hs = (ns: (number | null)[]) => ns.map((n, i) => ({ hora: `2026-11-20T0${i}:00:00-03:00`, estado_cielo: 45, precip_prob: 0, precipitacion: 0, neblina: n }));
  assert.equal(neblinaDelDia(hs([1, 3, 3, 3, 2])), 3);
  assert.equal(neblinaDelDia(hs([1, 2, 3])), 1);
  assert.equal(neblinaDelDia(hs([null])), null);
  assert.equal(cielo(45, 1).texto, "Neblina débil");
  assert.equal(cielo(45, 3).texto, "Niebla densa");
  assert.equal(cielo(45).texto, "Neblina");
  assert.equal(cielo(3, 3).texto, "Nublado");
});
