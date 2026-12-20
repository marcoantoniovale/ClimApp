"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Inicio", icon: "M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" },
  { href: "/mapa", label: "Mapa", icon: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" },
  { href: "/pasos", label: "Pasos", icon: "M2 20l7-12 4 6 3-4 6 10z" },
  { href: "/puertos", label: "Puertos", icon: "M12 3v18M12 5a2 2 0 1 0 0-.01M5 13a7 7 0 0 0 14 0M8 9h8" },
  { href: "/avisos", label: "Avisos", icon: "M12 3l10 18H2zM12 10v5M12 18h.01" },
];

/** Navegación inferior en móvil (en escritorio la navegación está en el encabezado). */
export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-climapp-line/60 bg-climapp-bg/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-md justify-around">
        {ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href) || (item.href === "/pasos" && pathname.startsWith("/paso/"))
            || (item.href === "/puertos" && pathname.startsWith("/puerto/"));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 px-3 py-2 text-xs font-medium ${active ? "text-climapp-teal" : "text-slate-400"}`}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={item.icon} />
                </svg>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
