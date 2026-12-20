import type { Metadata } from "next";

import MapaVista from "@/components/mapa/MapaVista";
import Search from "@/components/Search";

export const metadata: Metadata = {
  title: "Mapa del tiempo",
  description: "Mapa con la temperatura actual y el pronóstico de hoy en comunas, localidades, barrios y puertos de Chile.",
  alternates: { canonical: "/mapa" },
};

/** Pestaña "Mapa": `?en=` es la ruta del lugar en que se centra (/comuna/x, /lugar/c/x, /puerto/x). */
export default async function MapaPage({ searchParams }: PageProps<"/mapa">) {
  const { en } = await searchParams;
  return (
    <div className="space-y-3">
      <Search size="md" />
      <MapaVista en={typeof en === "string" ? en : undefined} />
    </div>
  );
}
