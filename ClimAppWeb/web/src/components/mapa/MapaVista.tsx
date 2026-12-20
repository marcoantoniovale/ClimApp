"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { minutoActual, minutoServidor, suscribirMinuto } from "@/lib/ahora";
import { clave, claveDeDestino, decodificar, destinoDe, type MapaPayload, type PuntoMapa } from "@/lib/mapa";
import { rutaDe, ubicacionGuardada, ubicar, ErrorUbicacion } from "@/lib/ubicacion";

import FichaLugar from "./FichaLugar";
import type { Vista } from "./MapaLeaflet";
import Pestanas from "./Pestanas";

// Leaflet usa `window`: solo en el navegador (node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md).
const MapaLeaflet = dynamic(() => import("./MapaLeaflet"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-400">Cargando el mapa…</div>,
});

const SANTIAGO: [number, number] = [-33.4489, -70.6693];
const ZOOM = { comuna: 10, puerto: 12, localidad: 13 } as const;

/** Clave del punto de una ruta de la app (/comuna/x, /lugar/c/x, /puerto/x). */
function claveDeRuta(ruta: string | undefined): string | null {
  const m = ruta?.match(/^\/(comuna|lugar|puerto)\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/);
  if (!m) return null;
  return m[1] === "lugar" ? `${m[2]}/${m[3]}` : m[1] === "puerto" ? `puerto-${m[2]}` : m[2];
}

function posicionGps(): Promise<[number, number]> {
  return new Promise((ok, mal) => navigator.geolocation
    ? navigator.geolocation.getCurrentPosition((p) => ok([p.coords.latitude, p.coords.longitude]), mal, { timeout: 15_000, maximumAge: 300_000 })
    : mal(new Error("sin geolocalización")));
}

/**
 * Pestaña "Mapa": centrada en el lugar pedido (`en`, la ruta de su página), en el lugar guardado en el
 * dispositivo o en Santiago. Al tocar un marcador, la ficha de abajo pasa a ese lugar.
 */
export default function MapaVista({ en }: { en?: string }) {
  const [datos, setDatos] = useState<{ puntos: PuntoMapa[]; horas: string[]; tau: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<PuntoMapa | null>(null);
  const [vista, setVista] = useState<Vista>({ centro: SANTIAGO, zoom: 10, id: 0 });
  const [listo, setListo] = useState(false);
  const [yo, setYo] = useState<[number, number] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const minuto = useSyncExternalStore(suscribirMinuto, minutoActual, minutoServidor);

  const nombresComunas = useMemo(() => new Map((datos?.puntos ?? []).filter((p) => p.tipo === "comuna").map((p) => [p.slug, p.nombre])), [datos]);

  function elegir(p: PuntoMapa, mover: boolean) {
    setSel(p);
    if (mover) setVista((v) => ({ centro: [p.lat, p.lon], zoom: ZOOM[p.tipo], id: v.id + 1 }));
    const destino = destinoDe(p, nombresDe(datos?.puntos ?? []));
    window.history.replaceState(null, "", `/mapa?en=${encodeURIComponent(rutaDe(destino))}`);
  }

  // Datos del mapa y lugar inicial.
  useEffect(() => {
    let cancelado = false;
    fetch("/api/mapa")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: MapaPayload) => {
        if (cancelado) return;
        const puntos = decodificar(m);
        setDatos({ puntos, horas: m.horas, tau: m.tau_h });
        const guardada = ubicacionGuardada();
        const buscada = claveDeRuta(en) ?? (guardada ? claveDeDestino(guardada) : "santiago");
        const inicial = puntos.find((p) => clave(p) === buscada) ?? puntos.find((p) => p.slug === "santiago") ?? null;
        if (inicial) {
          setSel(inicial);
          setVista({ centro: [inicial.lat, inicial.lon], zoom: ZOOM[inicial.tipo], id: 1 });
        }
        setListo(true);
      })
      .catch(() => { if (!cancelado) setError("No pudimos cargar el mapa. Intenta de nuevo en unos minutos."); });
    // Punto azul solo si el permiso ya está concedido (no se pide al abrir).
    navigator.permissions?.query({ name: "geolocation" as PermissionName })
      .then((s) => { if (s.state === "granted") posicionGps().then((p) => { if (!cancelado) setYo(p); }).catch(() => {}); })
      .catch(() => {});
    return () => { cancelado = true; };
  }, [en]);

  async function miUbicacion() {
    if (!datos) return;
    setBuscando(true);
    setError(null);
    try {
      const [pos, destino] = await Promise.all([posicionGps(), ubicar()]);
      setYo(pos);
      const p = datos.puntos.find((x) => clave(x) === claveDeDestino(destino));
      if (p) elegir(p, false);
      setVista((v) => ({ centro: pos, zoom: Math.max(ZOOM[p?.tipo ?? "localidad"], 12), id: v.id + 1 }));
    } catch (e) {
      setError(e instanceof ErrorUbicacion ? e.message : "No pudimos obtener tu ubicación.");
    } finally {
      setBuscando(false);
    }
  }

  const destino = sel ? destinoDe(sel, nombresComunas) : null;
  return (
    <div className="space-y-3">
      <Pestanas activa="mapa" pronostico={destino ? rutaDe(destino) : "/"} mapa="/mapa" />
      <div className="relative h-[52vh] min-h-80 overflow-hidden rounded-3xl border border-climapp-line bg-climapp-card">
        {datos && listo ? (
          <MapaLeaflet puntos={datos.puntos} horas={datos.horas} tau={datos.tau} ahora={minuto ?? Date.parse(datos.horas[0])}
            seleccionado={sel ? clave(sel) : null} vista={vista} yo={yo} onSeleccionar={(p) => elegir(p, false)} />
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-400" aria-live="polite">
            {error ?? "Cargando el mapa…"}
          </div>
        )}
        <button type="button" onClick={miUbicacion} disabled={!datos || buscando}
          className="absolute right-[10px] top-[86px] z-[1000] flex h-[30px] w-[34px] items-center justify-center rounded-md border border-climapp-line bg-climapp-card text-climapp-teal disabled:opacity-60"
          aria-label="Centrar en mi ubicación" title="Centrar en mi ubicación">
          <svg className={`h-5 w-5 ${buscando ? "animate-pulse" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
        </button>
      </div>
      {error && datos && <p className="text-sm text-climapp-warn" aria-live="polite">{error}</p>}
      {datos && <p className="text-xs text-slate-400">Acércate para ver localidades, barrios y puertos. Toca un marcador para ver su pronóstico.</p>}
      {destino && <FichaLugar key={rutaDe(destino)} destino={destino} etiqueta="Seleccionado en el mapa" />}
    </div>
  );
}

function nombresDe(puntos: PuntoMapa[]) {
  return new Map(puntos.filter((p) => p.tipo === "comuna").map((p) => [p.slug, p.nombre]));
}
