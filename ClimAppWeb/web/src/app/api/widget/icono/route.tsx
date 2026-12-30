import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

import WeatherIcon from "@/components/WeatherIcon";

import { svgATexto } from "./svg";

/** Colores del tema oscuro (globals.css): el widget va sobre el fondo de pantalla. */
const COLORES: Record<string, string> = {
  "var(--color-climapp-sun)": "#f97316",
  "var(--color-climapp-teal)": "#0ea5e9",
  "var(--color-climapp-moon)": "#e2e8f0",
  "var(--color-climapp-warn)": "#fbbf24",
};

/**
 * GET /api/widget/icono?c=63&n=2&noche=1&s=128 — ícono del estado del cielo (código WMO, densidad de la
 * neblina, noche) en PNG con fondo transparente, para widgets que no dibujan SVG. No cambia: caché de un año.
 */
export function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const codigo = Number(q.get("c"));
  const neblina = Number(q.get("n")) || null;
  const lado = Math.min(512, Math.max(32, Number(q.get("s")) || 128));
  let svg = svgATexto(
    <WeatherIcon code={Number.isFinite(codigo) ? codigo : 3} neblina={neblina} night={q.get("noche") === "1"} size={lado} />);
  for (const [variable, color] of Object.entries(COLORES)) svg = svg.replaceAll(variable, color);
  svg = svg.replace(/var\(--[a-z-]+\)/g, "#94a3b8");   // un color nuevo del tema sin traducir: gris, no negro
  svg = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return new ImageResponse(
    // eslint-disable-next-line @next/next/no-img-element -- ImageResponse (Satori) dibuja <img>, no next/image
    <div style={{ display: "flex", width: "100%", height: "100%" }}><img src={src} width={lado} height={lado} alt="" /></div>,
    { width: lado, height: lado, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
