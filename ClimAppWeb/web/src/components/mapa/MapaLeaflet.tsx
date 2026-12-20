"use client";

// Mapa (Leaflet) con los marcadores del pronóstico. Solo en el navegador (MapaVista lo carga con ssr: false).
// Mapa base: OpenStreetMap (sin clave; política de uso liviano con atribución). En el tema oscuro los mosaicos
// se oscurecen con un filtro CSS (.cm-oscuro en globals.css). CARTO exige clave desde 2026.
import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { esNoche } from "@/lib/format";
import {
  cieloActual, clave, prioridad, sinSuperponer, temperaturaActual, visibleEnZoom, type PuntoMapa,
} from "@/lib/mapa";

import WeatherIcon from "../WeatherIcon";

const MOSAICOS = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATRIBUCION = '© <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>';

function temaActual(): "claro" | "oscuro" {
  const elegido = document.documentElement.dataset.theme;
  if (elegido) return elegido === "light" ? "claro" : "oscuro";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "oscuro";
}

const iconos = new Map<string, string>();
function iconoHtml(codigo: number | null, neblina: number | null, noche: boolean): string {
  const k = `${codigo}-${neblina}-${noche}`;
  if (!iconos.has(k)) iconos.set(k, renderToStaticMarkup(<WeatherIcon code={codigo} neblina={neblina} night={noche} size={22} />));
  return iconos.get(k)!;
}

const grado = (v: number | null | undefined, decimal = false) =>
  v == null ? "–" : `${decimal ? v.toFixed(1).replace(".", ",") : Math.round(v)}°`;
const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function htmlMarcador(p: PuntoMapa, horas: string[], tau: number, t: number, sel: boolean): string {
  const { codigo, neblina } = cieloActual(p, horas, t);
  const temp = temperaturaActual(p, horas, tau, t);
  const nombre = (p.tipo === "puerto" ? "⚓ " : "") + escapar(p.nombre);
  const hoy = p.hoy ? `<span class="cm-pinm">${grado(p.hoy.max)} / ${grado(p.hoy.min)}</span>` : "";
  return `<div class="cm-pin${sel ? " cm-sel" : ""}${p.tipo === "localidad" ? " cm-loc" : ""}">` +
    `<span class="cm-pinc">${iconoHtml(codigo, neblina, esNoche(new Date(t).toISOString()))}<b>${grado(temp, true)}</b></span>` +
    `<span class="cm-pinn">${nombre}</span>${hoy}</div>`;
}

export type Vista = { centro: [number, number]; zoom: number; id: number };

export default function MapaLeaflet({ puntos, horas, tau, ahora, seleccionado, vista, yo, onSeleccionar }: {
  puntos: PuntoMapa[];
  horas: string[];
  tau: number;
  /** Instante de la estimación (ms); se renueva cada 15 min (lib/ahora.ts). */
  ahora: number;
  seleccionado: string | null;
  /** Centro y zoom pedidos; cada `id` nuevo mueve el mapa. */
  vista: Vista;
  yo: [number, number] | null;
  onSeleccionar: (p: PuntoMapa) => void;
}) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const fondo = useRef<L.TileLayer | null>(null);
  const yoCapa = useRef<L.Marker | null>(null);
  const datos = useRef({ puntos, horas, tau, ahora, seleccionado, onSeleccionar });
  const dibujar = useRef<() => void>(() => {});
  // Últimos datos para los eventos de Leaflet (antes que el efecto que redibuja).
  useEffect(() => {
    datos.current = { puntos, horas, tau, ahora, seleccionado, onSeleccionar };
  });

  // Crear el mapa una vez.
  useEffect(() => {
    if (!div.current || mapa.current) return;
    const m = L.map(div.current, { zoomControl: false, attributionControl: true, minZoom: 4, maxZoom: 15 })
      .setView(vista.centro, vista.zoom);
    m.attributionControl.setPrefix(false);
    L.control.zoom({ position: "topright", zoomInText: "+", zoomOutText: "−" }).addTo(m);
    fondo.current = L.tileLayer(MOSAICOS, { attribution: ATRIBUCION, maxZoom: 19 }).addTo(m);
    div.current.classList.toggle("cm-oscuro", temaActual() === "oscuro");
    capa.current = L.layerGroup().addTo(m);
    mapa.current = m;

    dibujar.current = () => {
      const { puntos, horas, tau, ahora, seleccionado, onSeleccionar } = datos.current;
      const zoom = m.getZoom();
      const limites = m.getBounds();
      const centro = m.getCenter();
      const { x: ancho, y: alto } = m.getSize();
      // Que el marcador quepa entero (se dibuja sobre el punto) y no quede bajo los botones de la derecha.
      const cabe = (p: PuntoMapa) => {
        const { x, y } = m.latLngToContainerPoint([p.lat, p.lon]);
        return x > 44 && x < ancho - 44 && y > 52 && y < alto - 12 && !(x > ancho - 96 && y < 150);
      };
      const candidatos = puntos
        .filter((p) => (visibleEnZoom(p, zoom) || clave(p) === seleccionado) && limites.contains([p.lat, p.lon]) && cabe(p))
        .sort((a, b) => prioridad(a, seleccionado) - prioridad(b, seleccionado)
          || centro.distanceTo([a.lat, a.lon]) - centro.distanceTo([b.lat, b.lon]));
      const visibles = sinSuperponer(candidatos, (p) => m.latLngToContainerPoint([p.lat, p.lon]));
      capa.current!.clearLayers();
      for (const p of visibles) {
        const sel = clave(p) === seleccionado;
        L.marker([p.lat, p.lon], {
          icon: L.divIcon({ className: "cm-icono", html: htmlMarcador(p, horas, tau, ahora, sel), iconSize: [0, 0] }),
          zIndexOffset: sel ? 1000 : 0,
          keyboard: true,
          title: p.nombre,
        }).on("click", () => onSeleccionar(p)).addTo(capa.current!);
      }
    };
    m.on("moveend zoomend", () => dibujar.current());

    const cambiarTema = () => div.current?.classList.toggle("cm-oscuro", temaActual() === "oscuro");
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    window.addEventListener("climapp:tema", cambiarTema);
    mq.addEventListener("change", cambiarTema);
    return () => {
      window.removeEventListener("climapp:tema", cambiarTema);
      mq.removeEventListener("change", cambiarTema);
      m.remove();
      mapa.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el mapa se crea una sola vez
  }, []);

  // Mover el mapa cuando se pide una vista nueva (lugar elegido o "mi ubicación").
  useEffect(() => {
    mapa.current?.flyTo(vista.centro, vista.zoom, { duration: 0.6 });
  }, [vista.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Redibujar con datos, selección u hora nuevos.
  useEffect(() => {
    dibujar.current();
  }, [puntos, horas, tau, ahora, seleccionado]);

  // Punto azul de la posición del usuario.
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    yoCapa.current?.remove();
    yoCapa.current = yo
      ? L.marker(yo, { icon: L.divIcon({ className: "cm-yo", iconSize: [16, 16] }), interactive: false, zIndexOffset: 2000 }).addTo(m)
      : null;
  }, [yo]);

  return <div ref={div} className="h-full w-full" role="application" aria-label="Mapa del pronóstico" />;
}
