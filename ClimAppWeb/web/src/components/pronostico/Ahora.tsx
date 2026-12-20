"use client";

import { type ReactNode, useSyncExternalStore } from "react";

import { estimacionActual, minutoActual, minutoServidor, suscribirMinuto } from "@/lib/ahora";
import type { AnclaUbicacion, Dia, Hora, Observacion } from "@/lib/data";
import { cardinal, categoriaUV, cielo, esNoche, fechaHora, grados, grados1, hora, region as nombreRegion } from "@/lib/format";
import { cieloAhora, estadoLluvia, lluviaRestoDelDia, mm, type LluviaMedida } from "@/lib/lluvia";
import { textoProximaLluvia, type ProximaLluvia } from "@/lib/proximaLluvia";

import WeatherIcon from "../WeatherIcon";
import Flecha from "./Flecha";
import { useViento } from "./viento";

const OBS_MAX_MIN = 120; // una medición más antigua no se muestra como "actual"

/** Casilla de "Ahora": todas con la misma forma (título, valor, una línea de detalle y, a veces, una nota). */
function Casilla({ titulo, valor, detalle, extra, title }: {
  titulo: string; valor: ReactNode; detalle?: ReactNode; extra?: ReactNode; title?: string;
}) {
  return (
    <div className="flex min-h-[4.75rem] flex-col rounded-xl bg-climapp-bg/60 px-3 py-2" title={title}>
      <dt className="text-xs text-slate-400">{titulo}</dt>
      <dd className="flex items-center gap-1 text-base font-medium text-slate-100">{valor}</dd>
      {detalle != null && <dd className="text-xs text-slate-400">{detalle}</dd>}
      {extra}
    </div>
  );
}

/** "más fría" / "más cálida" que la temperatura real (diferencia de al menos 1 °C). */
function comparaSensacion(sensacion: number | null | undefined, temperatura: number | null | undefined) {
  if (sensacion == null || temperatura == null) return undefined;
  const d = sensacion - temperatura;
  return d <= -1 ? "más fría" : d >= 1 ? "más cálida" : "igual a la real";
}

/**
 * Bloque superior: el tiempo de la hora actual (pronóstico ICON + ECMWF) y, si es reciente, la medición
 * cercana. Manda la lluvia medida en la estación DMC cercana: si llovió en la última hora, el cielo es
 * lluvia; si una estación cercana estuvo seca y el pronóstico decía lluvia, el cielo pasa a nublado.
 */
export default function Ahora({
  nombre,
  region,
  comuna,
  etiqueta,
  ahora,
  horas,
  hoy,
  observacion,
  ancla,
  lluvia,
  proxima,
}: {
  nombre: string;
  region: string;
  /** Solo localidades: nombre de su comuna. */
  comuna?: string;
  etiqueta?: string;
  ahora: Hora | undefined;
  horas: Hora[];
  hoy: Dia | undefined;
  observacion: Observacion | null;
  ancla?: AnclaUbicacion | null;
  lluvia?: LluviaMedida | null;
  proxima?: ProximaLluvia;
}) {
  const viento = useViento();
  // Temperatura actual cada 15 minutos (algoritmo ClimApp, lib/ahora.ts); en el servidor, el valor horario.
  const minuto = useSyncExternalStore(suscribirMinuto, minutoActual, minutoServidor);
  // Lluvia medida (lib/lluvia.ts): en el servidor se compara con la mitad de la hora mostrada.
  const medida = ahora ? estadoLluvia(lluvia, minuto ?? Date.parse(ahora.hora) + 30 * 60_000) : null;
  const { codigo, nota } = cieloAhora(ahora?.estado_cielo, ahora?.nubosidad, medida);
  const neblina = codigo === 45 ? ahora?.neblina : null;
  const estado = cielo(codigo, neblina);
  const estimada = minuto != null ? estimacionActual(horas, ancla, minuto) : null;
  const temperatura = estimada?.temperatura ?? ahora?.temperatura;
  const sensacion = estimada?.sensacion_termica ?? ahora?.sensacion_termica;
  // Antigüedad de la medición respecto de la hora mostrada (no de Date.now(): el render debe ser puro).
  const obsReciente =
    observacion && ahora &&
    Math.abs(new Date(ahora.hora).getTime() - new Date(observacion.hora).getTime()) / 60_000 <= OBS_MAX_MIN
      ? observacion : null;
  const estacionCercana = obsReciente?.estacion ?? medida?.medida.nombre;
  // Lluvia acumulada en 24 h: solo si llueve en la estación o queda lluvia pronosticada hoy (pedido del usuario).
  const mostrar24h = !!medida && (medida.lloviendo || (!!ahora && lluviaRestoDelDia(horas, ahora.hora)));

  return (
    <section aria-labelledby="ahora" className="relative overflow-hidden rounded-3xl border border-climapp-line bg-climapp-card/70 p-5 shadow-xl sm:p-7">
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-climapp-teal/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-12 h-40 w-40 rounded-full bg-climapp-sun/15 blur-3xl" />

      {etiqueta && <p className="text-xs font-semibold uppercase tracking-wide text-climapp-teal">{etiqueta}</p>}
      <h1 id="ahora" className="text-2xl font-semibold tracking-tight">{nombre}</h1>
      <p className="text-sm text-slate-400">{comuna ? `${comuna} · ` : ""}{nombreRegion(region)}</p>

      {ahora ? (
        <div className="mt-4 flex items-center gap-4">
          <WeatherIcon code={codigo} neblina={neblina} night={esNoche(ahora.hora)} size={84} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-6xl font-extralight leading-none tracking-tighter">{grados1(temperatura)}</p>
            <p className="mt-1 text-lg font-medium text-slate-100">
              {estado.texto}{nota && <span className="text-sm font-normal text-slate-400"> ({nota})</span>}
            </p>
          </div>
        </div>
      ) : (
        <p className="my-6 text-slate-300">Sin pronóstico disponible por ahora.</p>
      )}

      {ahora && (
        <dl className="mt-4 grid grid-cols-3 gap-2 text-sm sm:grid-cols-6">
          <Casilla titulo="Sensación" valor={grados(sensacion)} detalle={comparaSensacion(sensacion, temperatura)} />
          <Casilla titulo="Viento"
            valor={<span className="whitespace-nowrap"><Flecha desde={ahora.viento_dir} /> {viento.valor(ahora.viento)} <span className="text-xs font-normal">{viento.unidad}</span></span>}
            detalle={`${cardinal(ahora.viento_dir)}${ahora.rafaga != null ? ` · ráf. ${viento.valor(ahora.rafaga)}` : ""}`} />
          <Casilla titulo="Lluvia" valor={`${ahora.precip_prob ?? "–"} %`}
            detalle={medida?.lloviendo ? `${mm(medida.medida.mm_1h)} medidos`
              : nota ? `${mm(ahora.precipitacion)} pronost.` : mm(ahora.precipitacion)}
            extra={mostrar24h && medida.medida.mm_24h != null && (
              <dd className={`text-xs ${medida.medida.mm_24h > 0 ? "text-sky-300" : "text-slate-400"}`}
                title={`Lluvia caída en las últimas 24 h en ${medida.medida.nombre}`}>
                24&nbsp;h: {mm(medida.medida.mm_24h)}
              </dd>
            )} />
          <Casilla titulo="Humedad" valor={ahora.humedad == null ? "–" : `${Math.round(ahora.humedad)} %`}
            detalle={ahora.punto_rocio != null ? `rocío ${grados(ahora.punto_rocio)}` : "punto de rocío –"} />
          <Casilla titulo="Índice UV" valor={ahora.indice_uv == null ? "–" : Math.round(ahora.indice_uv)}
            detalle={ahora.indice_uv == null ? "sin dato"
              : `${categoriaUV(ahora.indice_uv)}${hoy?.indice_uv_max != null && Math.round(hoy.indice_uv_max) > Math.round(ahora.indice_uv) ? ` · máx. ${Math.round(hoy.indice_uv_max)}` : ""}`}
            title="Índice UV del modelo GFS; el máximo es el de hoy" />
          <Casilla titulo="Hoy" valor={`${grados(hoy?.temperatura_max)} / ${grados(hoy?.temperatura_min)}`} detalle="máx. / mín." />
        </dl>
      )}

      {/* Próxima lluvia (en el navegador, con la hora real); no se muestra si la estación cercana mide lluvia ahora. */}
      {minuto != null && !medida?.lloviendo && textoProximaLluvia(proxima, minuto) && (
        <p className="mt-3 flex gap-2 rounded-xl bg-climapp-bg/60 px-3 py-2 text-sm text-slate-300">
          <span aria-hidden="true" className="text-climapp-rain">☂</span>
          <span>{textoProximaLluvia(proxima, minuto)}</span>
        </p>
      )}

      {/* Mediciones cercanas y nota de la estimación: plegadas en una fila que se despliega al tocarla. */}
      {(medida || obsReciente || ahora) && (
        <details className="group mt-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl bg-climapp-bg/60 px-3 py-2 text-sm text-slate-300 hover:text-white focus-visible:outline-2 focus-visible:outline-climapp-teal [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 truncate">
              {estacionCercana ? <>Mediciones en <strong className="font-semibold text-slate-100">{estacionCercana}</strong></> : "Detalle de la estimación"}
            </span>
            <svg className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </summary>
          <div className="mt-2 space-y-2">
          {medida && (
            <p className="rounded-xl bg-climapp-bg/60 px-3 py-2 text-sm text-slate-300">
              {medida.lloviendo ? "Lluvia medida en " : "Sin lluvia en la última hora en "}
              <strong className="font-semibold text-slate-100">{medida.medida.nombre}</strong>
              {medida.medida.km >= 1 && ` (a ${medida.medida.km.toLocaleString("es-CL")} km)`}
              {medida.lloviendo
                ? `: ${mm(medida.medida.mm_1h)} entre las ${hora(new Date(Date.parse(medida.medida.hasta) - 3_600_000).toISOString())} y las ${hora(medida.medida.hasta)}`
                : ` hasta las ${hora(medida.medida.hasta)}`}
              {(medida.medida.mm_3h ?? 0) > 0 && medida.medida.mm_3h !== medida.medida.mm_24h && ` · ${mm(medida.medida.mm_3h)} en 3 h`}
              {mostrar24h && (medida.medida.mm_24h ?? 0) > 0 && ` · ${mm(medida.medida.mm_24h)} en 24 h`}
            </p>
          )}

          {obsReciente && (
            <p className="rounded-xl bg-climapp-bg/60 px-3 py-2 text-sm text-slate-300">
              Medido en <strong className="font-semibold text-slate-100">{obsReciente.estacion}</strong>
              {obsReciente.km != null && obsReciente.km >= 1 && ` (a ${obsReciente.km.toLocaleString("es-CL")} km)`} a las {hora(obsReciente.hora)}:{" "}
              {grados1(obsReciente.temperatura)}
              {obsReciente.viento != null && `, viento ${viento.valor(obsReciente.viento)} ${viento.unidad}`}
            </p>
          )}

          {ahora && (
            <p className="px-1 text-xs text-slate-400">
              {minuto != null
                ? <>Estimación ClimApp para las {hora(new Date(minuto).toISOString())}{estimada?.ajustada ? `, con ${ancla!.estaciones.length === 1 ? "1 estación" : `${ancla!.estaciones.length} estaciones`} cercanas` : ""} · se actualiza cada 15 minutos</>
                : <>Pronóstico para las {hora(ahora.hora)} · {fechaHora(ahora.hora).split(",")[0]}</>}
            </p>
          )}
          </div>
        </details>
      )}
    </section>
  );
}
