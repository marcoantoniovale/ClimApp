// Serializa a texto un árbol de elementos SVG de React (componentes de función sin hooks, fragmentos y
// listas), para dibujar WeatherIcon en el servidor: las rutas de Next.js no pueden importar react-dom/server.

import { Fragment, isValidElement, type ReactNode } from "react";

const SIN_GUION = new Set(["viewBox"]);
const atributo = (nombre: string) =>
  nombre === "className" ? "class" : SIN_GUION.has(nombre) ? nombre : nombre.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const escapar = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function svgATexto(nodo: ReactNode): string {
  if (nodo == null || typeof nodo === "boolean") return "";
  if (typeof nodo === "string" || typeof nodo === "number") return escapar(String(nodo));
  if (Array.isArray(nodo)) return nodo.map(svgATexto).join("");
  if (!isValidElement(nodo)) return "";
  const { type } = nodo;
  const props = nodo.props as Record<string, unknown> & { children?: ReactNode };
  if (type === Fragment) return svgATexto(props.children);
  if (typeof type === "function") return svgATexto((type as (p: unknown) => ReactNode)(props));
  if (typeof type !== "string") return "";
  const attrs = Object.entries(props)
    .filter(([k, v]) => k !== "children" && v != null && v !== false && typeof v !== "function" && typeof v !== "object")
    .map(([k, v]) => ` ${atributo(k)}="${escapar(String(v))}"`)
    .join("");
  return `<${type}${attrs}>${svgATexto(props.children)}</${type}>`;
}
