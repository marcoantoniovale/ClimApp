// Resumen de lluvia y cielo de un día desde sus horas: las mismas reglas que el ETL (snapshot.py,
// probabilidad_del_dia y cielo_del_dia; docs/precision-evaluacion.md §12). La tarjeta "Hoy" se rehace con
// las horas que quedan: si llovió en la mañana y la tarde viene seca, el día no debe seguir diciendo lluvia.
// Sin dependencias, para probarlo con node --test.

export const PROB_DIA_EXPONENTE = 0.5;   // las horas de un mismo día no son independientes
export const PROB_HORA_MIN = 0.5;        // las horas que se muestran como "0 %" no suman al día
export const LLUVIA_DIA_HORAS = 6;
export const LLUVIA_DIA_MM = 5;
export const CHUBASCOS_PROB = 40;
export const NEBLINA_HORAS_DIA = 8;
const HORAS_DE_LUZ = [8, 20];            // 8:00 a 19:59, hora de Chile

type HoraDia = {
  hora: string;
  estado_cielo: number | null;
  precip_prob: number | null;
  precipitacion: number | null;
  nubosidad?: number | null;
  neblina?: number | null;
};

type DiaLluvia = { fecha: string; estado_cielo: number | null; precip_prob: number | null; precipitacion: number | null;
  neblina?: number | null };

const horaChile = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", hour: "2-digit", hour12: false });
const fechaChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });

/** Probabilidad (%) de lluvia en algún momento, desde las probabilidades por hora; nunca menor que la mayor.
 * Las horas que se muestran como 0 % no suman (21 horas de ~1 % daban 10 % en días en que llovió ~1 %). */
export function probabilidadDelDia(probs: (number | null | undefined)[]): number | null {
  const ps = probs.filter((p): p is number => p != null);
  if (ps.length === 0) return null;
  const union = 100 * (1 - ps.filter((p) => p >= PROB_HORA_MIN).reduce((acc, p) => acc * (1 - p / 100), 1) ** PROB_DIA_EXPONENTE);
  return Math.max(union, ...ps);
}

const LLUVIA = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82);
const HELADA = new Set([56, 57, 66, 67]);
const NIEVE = new Set([71, 73, 75, 77, 85, 86]);
const TORMENTA = new Set([95, 96, 99]);

/** Código del cielo de un día (o de lo que queda de él): ver cielo_del_dia en snapshot.py. */
export function cieloDelDia(horas: HoraDia[], lluviaMm: number | null, probDia: number | null): number | null {
  const codes = horas.map((h) => h.estado_cielo).filter((c): c is number => c != null);
  if (codes.length === 0) return null;
  const tormentas = codes.filter((c) => TORMENTA.has(c));
  if (tormentas.length) return Math.max(...tormentas);
  const nieves = codes.filter((c) => NIEVE.has(c));
  if (nieves.length) return Math.max(...nieves);
  const lluvias = codes.filter(LLUVIA);
  if (lluvias.length) {
    const total = lluviaMm ?? horas.reduce((s, h) => s + (h.precipitacion ?? 0), 0);
    const i = total < 2 ? 0 : total < 10 ? 1 : 2;
    if (lluvias.length < LLUVIA_DIA_HORAS && total < LLUVIA_DIA_MM) return [80, 81, 82][i];
    const helada = lluvias.some((c) => HELADA.has(c));
    if (lluvias.every((c) => c >= 51 && c <= 57)) return helada ? (i ? 57 : 56) : [51, 53, 55][i];
    return helada ? [66, 67, 67][i] : [61, 63, 65][i];
  }
  if (probDia != null && probDia >= CHUBASCOS_PROB) return 80;
  if (codes.filter((c) => c === 45 || c === 48).length >= NEBLINA_HORAS_DIA) return 45;
  const deLuz = horas.filter((h) => {
    const hh = Number(horaChile.format(new Date(h.hora)));
    return hh >= HORAS_DE_LUZ[0] && hh < HORAS_DE_LUZ[1];
  });
  const nubes = (deLuz.length ? deLuz : horas).map((h) => h.nubosidad).filter((n): n is number => n != null);
  if (nubes.length === 0) {
    const cielos = codes.filter((c) => c <= 3);
    return cielos.length ? Math.round(cielos.reduce((a, b) => a + b, 0) / cielos.length) : Math.max(...codes);
  }
  const media = nubes.reduce((a, b) => a + b, 0) / nubes.length;
  return media < 15 ? 0 : media < 35 ? 1 : media < 70 ? 2 : 3;
}

/** Densidad de la neblina de un día: el nivel más alto que dura al menos 3 horas (si no, débil); ver snapshot.py. */
export function neblinaDelDia(horas: HoraDia[]): number | null {
  const niveles = horas.map((h) => h.neblina).filter((n): n is number => !!n);
  if (niveles.length === 0) return null;
  return [3, 2].find((k) => niveles.filter((n) => n >= k).length >= 3) ?? 1;
}

/**
 * La tarjeta de hoy con lo que queda del día: probabilidad, cielo y lluvia desde las horas vigentes
 * (`horas` ya empieza en la hora actual). Máxima y mínima no cambian (son del día completo).
 * Los demás días quedan como vienen del ETL.
 */
export function restoDeHoy<D extends DiaLluvia>(dias: D[], horas: HoraDia[]): D[] {
  if (dias.length === 0 || horas.length === 0) return dias;
  const hoy = fechaChile.format(new Date(horas[0].hora));
  return dias.map((d) => {
    if (d.fecha !== hoy) return d;
    const quedan = horas.filter((h) => fechaChile.format(new Date(h.hora)) === hoy);
    if (quedan.length === 0) return d;
    const prob = probabilidadDelDia(quedan.map((h) => h.precip_prob));
    const mm = Math.round(quedan.reduce((s, h) => s + (h.precipitacion ?? 0), 0) * 10) / 10;
    const estado = cieloDelDia(quedan, mm, prob) ?? d.estado_cielo;
    return {
      ...d,
      precip_prob: prob == null ? d.precip_prob : Math.round(prob),
      precipitacion: mm,
      estado_cielo: estado,
      neblina: estado === 45 ? neblinaDelDia(quedan) : null,
    };
  });
}

/** La hora más probable de lluvia de un día (para explicar el % del día en el hora a hora). */
export function horaMasProbable<H extends HoraDia>(horas: H[]): H | null {
  return horas.reduce<H | null>((mejor, h) => ((h.precip_prob ?? 0) > (mejor?.precip_prob ?? 0) ? h : mejor), null);
}
