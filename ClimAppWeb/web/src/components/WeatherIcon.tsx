// Íconos del estado del cielo en el estilo del logo (figuras planas: sol naranja, nube turquesa).
// La lluvia muestra su intensidad (gotas: 2 débil, 3 moderada, 4 fuerte; la llovizna, puntos) y los
// chubascos (lluvia a ratos) dejan ver el sol o la luna.
import type { ReactNode } from "react";

import { cielo, intensidad } from "@/lib/format";

const SUN = "var(--color-climapp-sun)";
const CLOUD = "var(--color-climapp-teal)";
const GREY = "#94a3b8";
const DARK = "#64748b";
const DROP = "#38bdf8";
const MOON = "var(--color-climapp-moon)";   // más oscura en el tema claro

function Cloud({ color = CLOUD, x = 0, y = 0, scale = 1 }: { color?: string; x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={color}>
      <circle cx="22" cy="38" r="10" />
      <circle cx="34" cy="32" r="13" />
      <rect x="22" y="32" width="22" height="16" rx="2" />
      <circle cx="44" cy="40" r="8" />
    </g>
  );
}

function Sun({ cx, cy, r, rays = true }: { cx: number; cy: number; r: number; rays?: boolean }) {
  return (
    <g>
      {rays && (
        <g stroke={SUN} strokeWidth="3" strokeLinecap="round">
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            const [c, s] = [Math.cos(a), Math.sin(a)];
            return <line key={i} x1={cx + c * (r + 4)} y1={cy + s * (r + 4)} x2={cx + c * (r + 9)} y2={cy + s * (r + 9)} />;
          })}
        </g>
      )}
      <circle cx={cx} cy={cy} r={r} fill={SUN} />
    </g>
  );
}

/** Luna creciente con el centro del disco en (cx, cy) y radio r. */
function Moon({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <path
      d={`M${cx + r * 0.3} ${cy - r}a${r} ${r} 0 1 0 ${r * 0.7} ${r * 1.55}a${r * 0.8} ${r * 0.8} 0 0 1 ${-r * 0.7} ${-r * 1.55}z`}
      fill={MOON}
    />
  );
}

/** Gotas bajo una nube subida 8 unidades (y 48–58). */
function Drops({ n }: { n: number }) {
  const xs = n >= 4 ? [18, 27, 36, 45] : n === 3 ? [22, 32, 42] : [26, 40];
  return (
    <g stroke={DROP} strokeWidth="3" strokeLinecap="round">
      {xs.map((x, i) => (
        <line key={x} x1={x} y1={i % 2 ? 49 : 47} x2={x - 3} y2={i % 2 ? 58 : 56} />
      ))}
    </g>
  );
}

function Drizzle({ n }: { n: number }) {
  const puntos = n >= 3 ? [[20, 51], [30, 55], [40, 51], [48, 56], [26, 59]] : n === 2 ? [[22, 52], [32, 56], [42, 52]] : [[26, 53], [40, 53]];
  return <g fill={DROP}>{puntos.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.3" />)}</g>;
}

export default function WeatherIcon({
  code,
  neblina,
  night = false,
  size = 40,
  className,
}: {
  code: number | null | undefined;
  /** Densidad de la neblina (1 débil, 2 neblina, 3 niebla densa); sin dato, el ícono intermedio. */
  neblina?: number | null;
  night?: boolean;
  size?: number;
  className?: string;
}) {
  const { tipo, texto } = cielo(code, neblina);
  const nivel = Math.max(1, intensidad(code));

  let content: ReactNode;
  switch (tipo) {
    case "despejado":
      content = night ? <Moon cx={30} cy={32} r={17} /> : <Sun cx={32} cy={32} r={12} />;
      break;
    case "pocas_nubes":
      content = (
        <>
          {night ? <Moon cx={26} cy={26} r={15} /> : <Sun cx={27} cy={27} r={11} />}
          <Cloud x={22} y={22} scale={0.62} />
        </>
      );
      break;
    case "parcial":
      content = (
        <>
          {night ? <Moon cx={41} cy={21} r={12} /> : <Sun cx={42} cy={20} r={10} />}
          <Cloud />
        </>
      );
      break;
    case "nublado":
      content = (<><Cloud color={GREY} y={-6} /><Cloud y={2} /></>);
      break;
    case "niebla":
      // Densidad: débil (se ve el sol o la luna, dos líneas tenues), neblina (nube y tres líneas) y niebla densa
      // (franjas gruesas que lo tapan todo).
      if (neblina === 1) {
        content = (
          <>
            {night ? <Moon cx={32} cy={24} r={14} /> : <Sun cx={32} cy={24} r={11} rays={false} />}
            <g stroke={GREY} strokeWidth="4" strokeLinecap="round" opacity="0.9">
              <line x1="10" y1="42" x2="54" y2="42" />
              <line x1="16" y1="52" x2="48" y2="52" />
            </g>
          </>
        );
      } else if (neblina === 3) {
        content = (
          <g stroke={DARK} strokeWidth="6" strokeLinecap="round">
            <line x1="8" y1="14" x2="56" y2="14" />
            <line x1="12" y1="24" x2="52" y2="24" />
            <line x1="6" y1="34" x2="58" y2="34" />
            <line x1="12" y1="44" x2="52" y2="44" />
            <line x1="8" y1="54" x2="56" y2="54" />
          </g>
        );
      } else {
        content = (
          <>
            <Cloud color={GREY} y={-14} scale={1} />
            <g stroke={GREY} strokeWidth="4" strokeLinecap="round">
              <line x1="12" y1="42" x2="52" y2="42" />
              <line x1="8" y1="51" x2="46" y2="51" />
              <line x1="18" y1="60" x2="56" y2="60" />
            </g>
          </>
        );
      }
      break;
    case "llovizna":
      content = (<><Cloud y={-8} /><Drizzle n={nivel} /></>);
      break;
    case "lluvia":
      content = (<><Cloud color={nivel >= 3 ? DARK : CLOUD} y={-8} /><Drops n={nivel + 1} /></>);
      break;
    case "chubascos":
      content = (
        <>
          {night ? <Moon cx={44} cy={14} r={10} /> : <Sun cx={45} cy={14} r={9} rays={false} />}
          <Cloud color={nivel >= 3 ? DARK : CLOUD} y={-8} />
          <Drops n={nivel + 1} />
        </>
      );
      break;
    case "nieve":
      content = (
        <>
          <Cloud color={GREY} y={-8} />
          <g fill="var(--color-climapp-moon)">
            <circle cx="22" cy="52" r="3" />
            <circle cx="33" cy="56" r="3" />
            <circle cx="44" cy="52" r="3" />
          </g>
        </>
      );
      break;
    case "tormenta":
      content = (
        <>
          <Cloud color={GREY} y={-8} />
          <path d="M34 42l-8 12h7l-3 9 10-14h-7l3-7z" fill="var(--color-climapp-warn)" />
        </>
      );
      break;
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={texto} className={className}>
      <title>{texto}</title>
      {content}
    </svg>
  );
}
