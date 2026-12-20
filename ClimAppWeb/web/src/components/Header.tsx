import Image from "next/image";
import Link from "next/link";

import TemaBoton from "./TemaBoton";

export default function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-climapp-line/60 bg-climapp-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-climapp-teal">
          <Image src="/brand/climapp_icon.svg" alt="" width={28} height={28} priority />
          <span className="text-lg font-semibold tracking-tight">ClimApp</span>
        </Link>
        <nav aria-label="Principal" className="ml-auto mr-2 hidden gap-1 text-sm font-medium text-slate-300 md:flex">
          <Link href="/" className="rounded-lg px-3 py-2 hover:bg-climapp-card hover:text-white">Inicio</Link>
          <Link href="/mapa" className="rounded-lg px-3 py-2 hover:bg-climapp-card hover:text-white">Mapa</Link>
          <Link href="/pasos" className="rounded-lg px-3 py-2 hover:bg-climapp-card hover:text-white">Pasos fronterizos</Link>
          <Link href="/puertos" className="rounded-lg px-3 py-2 hover:bg-climapp-card hover:text-white">Puertos</Link>
          <Link href="/avisos" className="rounded-lg px-3 py-2 hover:bg-climapp-card hover:text-white">Avisos marítimos</Link>
        </nav>
        <TemaBoton />
      </div>
    </header>
  );
}
