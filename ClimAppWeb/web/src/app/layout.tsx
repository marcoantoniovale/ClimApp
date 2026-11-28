import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";

import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";
import Header from "@/components/Header";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://climapp-chile.vercel.app"),
  title: { default: "ClimApp · Pronóstico para Chile", template: "%s · ClimApp" },
  description:
    "El tiempo donde estás: pronóstico hora a hora y a 7 días para las 346 comunas de Chile (modelo ICON), con avisos marítimos y oleaje de la Armada de Chile.",
  applicationName: "ClimApp",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "ClimApp" },
  openGraph: { type: "website", locale: "es_CL", siteName: "ClimApp" },
};

export const viewport: Viewport = {
  // Sigue al sistema; si el usuario eligió un tema, TemaBoton ajusta estas etiquetas.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1020" },
  ],
  colorScheme: "dark light",
};

// Tema elegido en este dispositivo (TemaBoton): se aplica antes de pintar, sin parpadeo
// (node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md).
const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("climapp:tema");if(t==="claro"||t==="oscuro")document.documentElement.setAttribute("data-theme",t==="claro"?"light":"dark")}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CL" className={`${geistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="flex min-h-full flex-col font-sans selection:bg-climapp-teal selection:text-climapp-on">
        <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-climapp-card focus:px-4 focus:py-2">
          Saltar al contenido
        </a>
        <Header />
        <main id="contenido" className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
          {children}
        </main>
        <Footer />
        <BottomNav />
        <Analytics />
      </body>
    </html>
  );
}
