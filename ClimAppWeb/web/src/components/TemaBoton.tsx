"use client";

// Botón de tema (claro/oscuro). Sin elección guardada, la app sigue el tema del sistema; al elegir, queda
// guardado en el dispositivo (localStorage "climapp:tema") y el script de <head> (layout.tsx) lo aplica antes
// de pintar en las visitas siguientes, también con la app instalada en el celular.
import { useEffect, useSyncExternalStore } from "react";

export const CLAVE_TEMA = "climapp:tema";
const COLOR_BARRA = { claro: "#eef2f7", oscuro: "#0a1020" } as const;   // = --color-climapp-bg de cada tema
type Tema = keyof typeof COLOR_BARRA;

const sistemaClaro = () => window.matchMedia("(prefers-color-scheme: light)");

function temaActual(): Tema {
  const elegido = document.documentElement.dataset.theme;
  if (elegido === "light") return "claro";
  if (elegido === "dark") return "oscuro";
  return sistemaClaro().matches ? "claro" : "oscuro";
}

function suscribir(aviso: () => void) {
  const mq = sistemaClaro();
  mq.addEventListener("change", aviso);
  window.addEventListener("climapp:tema", aviso);
  return () => {
    mq.removeEventListener("change", aviso);
    window.removeEventListener("climapp:tema", aviso);
  };
}

/** Color de la barra del navegador/sistema según el tema que se ve. */
function pintarBarra(tema: Tema) {
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = COLOR_BARRA[tema];
  });
}

function elegir(tema: Tema) {
  document.documentElement.dataset.theme = tema === "claro" ? "light" : "dark";
  try {
    localStorage.setItem(CLAVE_TEMA, tema);
  } catch {
    // sin almacenamiento (navegación privada): vale para esta visita
  }
  pintarBarra(tema);
  window.dispatchEvent(new Event("climapp:tema"));
}

export default function TemaBoton() {
  const tema = useSyncExternalStore(suscribir, temaActual, () => null);
  useEffect(() => {
    if (tema) pintarBarra(tema);
  }, [tema]);
  const siguiente: Tema = tema === "claro" ? "oscuro" : "claro";
  return (
    <button
      type="button"
      onClick={() => elegir(siguiente)}
      aria-label={tema ? `Cambiar a modo ${siguiente}` : "Cambiar tema"}
      title={tema ? `Modo ${siguiente}` : "Cambiar tema"}
      className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-300 hover:bg-climapp-card hover:text-white focus-visible:outline-2 focus-visible:outline-climapp-teal"
    >
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
        strokeLinejoin="round" aria-hidden="true">
        {tema === "claro" ? (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
      </svg>
    </button>
  );
}
