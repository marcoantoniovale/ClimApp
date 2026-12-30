import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ClimApp para Android",
  description: "App de ClimApp para Android con el widget \"El tiempo donde estás\", que se actualiza cada 15 minutos.",
};

const APK = "https://github.com/marcoantoniovale/ClimApp/releases/latest/download/ClimApp.apk";

const PASOS = [
  "Toca \"Descargar ClimApp.apk\" desde el celular.",
  "Abre el archivo descargado. Android pedirá permitir instalar apps desde el navegador: acéptalo solo para esta instalación.",
  "Abre ClimApp una vez. Para el widget, mantén pulsado el ícono de ClimApp → \"Widget\", o mantén pulsada la pantalla de inicio → Widgets → ClimApp.",
  "Permite la ubicación y luego \"Permitir todo el tiempo\": así el widget se actualiza solo, aunque la app esté cerrada.",
  "En Samsung: Ajustes → Aplicaciones → ClimApp → Batería → \"Sin restricciones\", para que Android no lo duerma.",
];

export default function AndroidPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">ClimApp para Android</h1>
        <p className="mt-1 text-sm text-slate-300">
          La misma ClimApp, instalada como app, con el widget <strong>El tiempo donde estás</strong>: hora,
          lugar, cielo, temperatura actual, máxima y mínima, sensación, viento y fase de la luna. Se actualiza
          cada 15 minutos con tu ubicación y, al tocarlo, abre el pronóstico de ese lugar.
        </p>
      </header>

      <a href={APK} className="inline-flex items-center gap-2 rounded-2xl bg-sky-700 px-5 py-3 font-semibold text-white hover:bg-sky-600">
        <span aria-hidden="true">⬇</span> Descargar ClimApp.apk
      </a>

      <section className="rounded-3xl border border-climapp-line bg-climapp-card/70 p-5">
        <h2 className="text-lg font-semibold">Instalación</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-300">
          {PASOS.map((p) => <li key={p}>{p}</li>)}
        </ol>
      </section>

      <section className="rounded-3xl border border-climapp-line bg-climapp-card/70 p-5 text-sm text-slate-300">
        <h2 className="text-lg font-semibold text-slate-100">Privacidad</h2>
        <p className="mt-2">
          Para el widget, la app envía tu posición redondeada a ~1 km cada 15 minutos; no se guarda ni se asocia a
          ti. La app no usa cuentas, publicidad ni rastreadores. Requiere Android 8 o superior.
        </p>
      </section>
    </div>
  );
}
