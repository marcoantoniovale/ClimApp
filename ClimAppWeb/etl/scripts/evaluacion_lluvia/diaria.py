"""Probabilidad de lluvia del día y del resto del día, desde las horas calibradas, contra lo medido.
Uso: python diaria.py <dir_datos>"""
import math, sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import mean
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from climapp_etl import snapshot as s  # noqa: E402
from cargar import cargar, H  # noqa: E402
from horaria import horas_estacion, brier, confiabilidad, CORTE, LLUVIA_OBS  # noqa: E402

CHILE = ZoneInfo("America/Santiago")


def actual(ps):
    return s.probabilidad_del_dia(ps) / 100


def exponente(k):
    return lambda ps: 1 - math.prod(1 - p / 100 for p in ps) ** k


def maximo(ps):
    return max(ps) / 100


def logit(p):
    p = min(max(p, 1e-3), 1 - 1e-3)
    return math.log(p / (1 - p))


def casos(est, mod, obs, lead, desde_hora=0):
    """Por estación y día de Chile (horas desde `desde_hora`): (probs horarias %, mm medianos, llovió, fecha)."""
    out = []
    for sid, o in obs.items():
        hs = horas_estacion(mod.get(sid, {}), lead)
        por_dia = defaultdict(list)
        for t, mm in o.items():
            if t in hs and hs[t]["prob"] is not None:
                loc = t.astimezone(CHILE)
                if loc.hour >= desde_hora:
                    por_dia[loc.date()].append((hs[t]["prob"], hs[t]["mm"], mm))
        for d, filas in por_dia.items():
            if len(filas) < (24 - desde_hora) - 3:      # día casi completo medido
                continue
            out.append(([f[0] for f in filas], [f[1] for f in filas], any(f[2] >= LLUVIA_OBS for f in filas), d))
    return out


def ajustar_logistica(X, y, iters=3000, lr=0.1):
    w = [0.0] * (len(X[0]) + 1)
    for _ in range(iters):
        g = [0.0] * len(w)
        for x, o in zip(X, y):
            z = w[0] + sum(wi * xi for wi, xi in zip(w[1:], x))
            p = 1 / (1 + math.exp(-z))
            g[0] += p - o
            for i, xi in enumerate(x):
                g[i + 1] += (p - o) * xi
        w = [wi - lr * gi / len(X) for wi, gi in zip(w, g)]
    return w


def rasgos(ps, mms):
    """Rasgos calculables también en la web desde las horas del JSON (precip_prob, precipitacion)."""
    pmax = max(ps) / 100
    suma = sum(p / 100 for p in ps)
    return [logit(pmax), math.log(suma + 0.05), math.log(sum(mms) + 0.1)]


def evaluar(nombre, c, fn):
    pares = [(fn(ps, mms), o) for ps, mms, o, _ in c]
    bs, bss = brier(pares)
    print(f"  {nombre:<28} Brier {bs:.4f} BSS {bss:+.3f} | {confiabilidad(pares)}")


def main(d):
    est, mod, obs = cargar(Path(d))
    for lead in (0, 1):
        for desde_hora in ((0, 12) if lead == 0 else (0,)):
            todos = casos(est, mod, obs, lead, desde_hora)
            octu = [x for x in todos if x[3] < CORTE.date()]
            novi = [x for x in todos if x[3] >= CORTE.date()]
            print(f"\n== plazo {lead}, horas desde las {desde_hora}: {len(todos)} días-estación "
                  f"(llovió {mean(x[2] for x in todos):.0%}); oct {len(octu)}, nov {len(novi)}")
            for etiqueta, entrena, prueba in (("oct→nov", octu, novi), ("nov→oct", novi, octu)):
                w = ajustar_logistica([rasgos(ps, mms) for ps, mms, _, _ in entrena], [o for *_, o, _ in entrena])
                log = lambda ps, mms, w=w: 1 / (1 + math.exp(-(w[0] + sum(a * b for a, b in zip(w[1:], rasgos(ps, mms))))))
                print(f" {etiqueta} (prueba en {len(prueba)}): logística {[round(x, 3) for x in w]}")
                evaluar("actual (exp 0,5)", prueba, lambda ps, mms: actual(ps))
                for k in (0.15, 0.25, 0.35):
                    evaluar(f"exp {k}", prueba, lambda ps, mms, k=k: exponente(k)(ps))
                evaluar("máximo horario", prueba, lambda ps, mms: maximo(ps))
                evaluar("logística", prueba, log)


if __name__ == "__main__":
    main(sys.argv[1])
