"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { ajustarDias, minutoActual, minutoServidor, suscribirMinuto } from "@/lib/ahora";
import { desdeAhora, type PronosticoConAvisos } from "@/lib/data";
import { restoDeHoy } from "@/lib/dia";
import { fechaLocal } from "@/lib/format";
import { apiDe, rutaDe, type Destino } from "@/lib/ubicacion";

import Ahora from "../pronostico/Ahora";
import { VientoEnNudos } from "../pronostico/viento";

type Estado = { destino: Destino; p: PronosticoConAvisos | null; error: boolean };

/**
 * Ficha del lugar elegido en el mapa: el bloque "Ahora" de su página (mismos ajustes que Pronostico.tsx)
 * y el enlace a su pronóstico completo.
 */
export default function FichaLugar({ destino, etiqueta }: { destino: Destino; etiqueta: string }) {
  const [estado, setEstado] = useState<Estado>({ destino, p: null, error: false });
  const minuto = useSyncExternalStore(suscribirMinuto, minutoActual, minutoServidor);
  const ruta = rutaDe(destino);

  useEffect(() => {
    let cancelado = false;
    fetch(apiDe(destino))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json: PronosticoConAvisos) => { if (!cancelado) setEstado({ destino, p: json, error: false }); })
      .catch(() => { if (!cancelado) setEstado({ destino, p: null, error: true }); });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un pedido por lugar
  }, [ruta]);

  const vigente = estado.destino === destino || rutaDe(estado.destino) === ruta;
  if (!vigente || (!estado.p && !estado.error)) {
    return <p className="rounded-3xl border border-climapp-line bg-climapp-card/70 p-5 text-sm text-slate-400" aria-live="polite">
      Cargando el tiempo en {destino.nombre}…</p>;
  }
  if (!estado.p) {
    return <p className="rounded-3xl border border-climapp-line bg-climapp-card/70 p-5 text-sm text-climapp-warn">
      No pudimos cargar el pronóstico de {destino.nombre}. Toca de nuevo el marcador.</p>;
  }

  const recibido = estado.p;
  const p = minuto != null ? desdeAhora(recibido, new Date(minuto)) : desdeAhora(recibido);
  const base = [...(p.horasPrevias ?? []), ...p.horas];
  const dias = restoDeHoy((minuto != null ? ajustarDias(p.dias, p.horas, p.ancla, minuto, fechaLocal) : p.dias).slice(0, 7), p.horas);
  const ahora = p.horas[0];
  const hoy = dias.find((d) => ahora && d.fecha === fechaLocal(ahora.hora)) ?? dias[0];
  return (
    <VientoEnNudos activo={p.ubicacion.tipo === "puerto"}>
      <div className="space-y-2">
        <Ahora nombre={p.ubicacion.nombre} region={p.ubicacion.region} comuna={p.ubicacion.comuna?.nombre} etiqueta={etiqueta}
          ahora={ahora} horas={base} hoy={hoy} observacion={p.observacion} ancla={p.ancla} lluvia={p.lluvia} proxima={p.proxima_lluvia} />
        <Link href={ruta} className="block rounded-2xl px-2 py-1 text-sm font-medium text-climapp-teal hover:underline">
          Ver pronóstico completo de {destino.nombre} →
        </Link>
      </div>
    </VientoEnNudos>
  );
}
