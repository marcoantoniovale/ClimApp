import Link from "next/link";

/** Pestañas "Pronóstico | Mapa" de un lugar (inicio, páginas de comuna, localidad y puerto, y mapa). */
export default function Pestanas({ activa, pronostico, mapa }: { activa: "pronostico" | "mapa"; pronostico: string; mapa: string }) {
  const clase = (on: boolean) =>
    `flex-1 rounded-xl py-1.5 text-center text-sm font-medium transition-colors ${on ? "bg-sky-700 text-climapp-on" : "text-slate-400 hover:text-white"}`;
  return (
    <nav aria-label="Vista" className="flex rounded-2xl border border-climapp-line bg-climapp-card p-1">
      <Link href={pronostico} className={clase(activa === "pronostico")} aria-current={activa === "pronostico" ? "page" : undefined}>Pronóstico</Link>
      <Link href={mapa} className={clase(activa === "mapa")} aria-current={activa === "mapa" ? "page" : undefined}>Mapa</Link>
    </nav>
  );
}

/** Ruta de la página de un lugar desde la `ubicacion` de su pronóstico. */
export function rutaDeUbicacion(u: { slug: string; tipo?: string; comuna?: { slug: string } | null }): string {
  if (u.tipo === "puerto") return `/puerto/${u.slug.replace(/^puerto-/, "")}`;
  if (u.comuna) return `/lugar/${u.comuna.slug}/${u.slug}`;
  return `/comuna/${u.slug}`;
}
