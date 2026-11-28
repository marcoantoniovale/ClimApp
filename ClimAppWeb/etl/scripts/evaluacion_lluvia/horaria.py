"""Lluvia hora a hora: regla de la mediana + suavizado y probabilidad calibrada, contra pluviógrafos DMC.
Uso: python horaria.py <dir_datos>"""
import math, sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import median, mean

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from climapp_etl import snapshot as s  # noqa: E402
from cargar import cargar, MODELOS, H  # noqa: E402

LLUVIA_OBS = 0.2   # mm medidos en la hora para "llovió" (como §11)
CORTE = datetime(2026, 11, 1, 3, tzinfo=timezone.utc)   # octubre (entrenamiento previo) / noviembre


def horas_estacion(mod_est, lead, prob_fn=s.probabilidad_calibrada):
    """{t: {mm_med, mms, prob_raw, prob}} con lead 0/1."""
    out = {}
    for t, v in mod_est.items():
        mms = [v[f"{m}_{lead}"] for m in MODELOS if v.get(f"{m}_{lead}") is not None]
        ps = [v[f"p{m}_{lead}"] for m in ("icon", "ecmwf") if v.get(f"p{m}_{lead}") is not None]
        if len(mms) < 3:
            continue
        raw = mean(ps) if ps else None
        out[t] = {"mm": median(mms), "mms": mms, "raw": raw, "prob": prob_fn(raw, mms) if raw is not None else None}
    return out


def lluvia_suavizada(horas, umbral):
    cruda = {t for t, h in horas.items() if h["mm"] >= umbral}
    rellena = cruda | {t for t in horas if t - H in cruda and t + H in cruda}
    return {t for t in rellena if t - H in rellena or t + H in rellena}


def tabla(pares):
    """pares: [(pronostica_lluvia, llovio)] → CSI, sesgo, falsas alarmas, detección."""
    a = sum(1 for p, o in pares if p and o); b = sum(1 for p, o in pares if p and not o)
    c = sum(1 for p, o in pares if not p and o)
    csi = a / (a + b + c) if a + b + c else float("nan")
    return f"CSI {csi:.3f} · sesgo {(a + b) / (a + c) if a + c else float('nan'):.2f} · falsas {b / (a + b) if a + b else float('nan'):.0%} · detecta {a / (a + c) if a + c else float('nan'):.0%}"


def brier(pares):
    """pares: [(p 0–1, llovió)]"""
    if not pares:
        return float("nan"), float("nan")
    bs = mean((p - o) ** 2 for p, o in pares)
    clim = mean(o for _, o in pares)
    ref = clim * (1 - clim)
    return bs, 1 - bs / ref if ref else float("nan")


def confiabilidad(pares, cortes=(0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.01)):
    filas = []
    for lo, hi in zip(cortes, cortes[1:]):
        g = [o for p, o in pares if lo <= p < hi]
        if g:
            filas.append(f"{lo:.0%}–{min(hi, 1):.0%}: {mean(g):.0%} (n={len(g)})")
    return " | ".join(filas)


def main(d):
    est, mod, obs = cargar(Path(d))
    print(f"{len(est)} estaciones; {sum(map(len, obs.values()))} horas medidas")
    for lead in (0, 1):
        for nombre, filtro in (("oct", lambda t: t < CORTE), ("nov", lambda t: t >= CORTE)):
            res = {u: [] for u in (0.2, 0.3, 0.4, 0.5, 0.7, 1.0)}
            probs = []
            n_llovio = n = 0
            for sid, o in obs.items():
                hs = horas_estacion(mod.get(sid, {}), lead)
                flags = {u: lluvia_suavizada(hs, u) for u in res}
                for t, mm in o.items():
                    if t not in hs or not filtro(t):
                        continue
                    llovio = mm >= LLUVIA_OBS
                    n += 1; n_llovio += llovio
                    for u in res:
                        res[u].append((t in flags[u], llovio))
                    if hs[t]["prob"] is not None:
                        probs.append((hs[t]["prob"] / 100, llovio))
            print(f"\n== plazo {'0–24' if lead == 0 else '24–48'} h · {nombre}: {n} horas, llovió {n_llovio} ({n_llovio / max(n, 1):.1%})")
            for u, p in res.items():
                print(f"  umbral {u} mm: {tabla(p)}")
            bs, bss = brier(probs)
            print(f"  probabilidad (calibración vigente): Brier {bs:.4f} · BSS {bss:+.3f}")
            print(f"  confiabilidad: {confiabilidad(probs)}")


if __name__ == "__main__":
    main(sys.argv[1])
