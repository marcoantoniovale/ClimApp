import math, sys, random
from pathlib import Path
from statistics import median, mean
import cargar as C
from horaria import horas_estacion, confiabilidad, brier, CORTE
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from climapp_etl import snapshot as s

est, mod, obs = C.cargar(Path(sys.argv[1]))
filas = []   # (x, y, t)
for sid, o in obs.items():
    hs = horas_estacion(mod.get(sid, {}), 0)
    for t, mm in o.items():
        h = hs.get(t)
        if h is None or h["raw"] is None or len(h["mms"]) < 5:
            continue
        raw = min(max(h["raw"] / 100, .01), .99)
        x = [math.log(raw / (1 - raw)), sum(v >= .1 for v in h["mms"]) / len(h["mms"]), math.log(median(h["mms"]) + .1)]
        filas.append((x, mm >= .2, t, h["prob"]))

def fit(data, iters=400):
    # Newton-Raphson (IRLS) para logística
    import itertools
    k = len(data[0][0]) + 1
    w = [0.0] * k
    for _ in range(25):
        g = [0.0] * k; Hm = [[0.0] * k for _ in range(k)]
        for x, y, *_ in data:
            xv = [1.0] + x
            z = sum(a * b for a, b in zip(w, xv)); p = 1 / (1 + math.exp(-z))
            for i in range(k):
                g[i] += (y - p) * xv[i]
                for j in range(k):
                    Hm[i][j] += p * (1 - p) * xv[i] * xv[j]
        # resolver Hm d = g
        n = k; A = [row[:] + [g[i]] for i, row in enumerate(Hm)]
        for i in range(n):
            piv = max(range(i, n), key=lambda r: abs(A[r][i])); A[i], A[piv] = A[piv], A[i]
            for r in range(n):
                if r != i:
                    f = A[r][i] / A[i][i]
                    A[r] = [a - f * b for a, b in zip(A[r], A[i])]
        d = [A[i][n] / A[i][i] for i in range(n)]
        w = [a + b for a, b in zip(w, d)]
    return w

pred = lambda w, x: 1 / (1 + math.exp(-(w[0] + sum(a * b for a, b in zip(w[1:], x)))))
octu = [f for f in filas if f[2] < CORTE]; novi = [f for f in filas if f[2] >= CORTE]
cortes = (0, .1, .2, .3, .4, .5, .6, .7, .8, 1.01)
for nom, tr, te in (("oct→nov", octu, novi), ("nov→oct", novi, octu)):
    w = fit(tr)
    print(nom, [round(v, 3) for v in w])
    print("  vigente BSS %+.3f | %s" % (brier([(p / 100, y) for _, y, _, p in te])[1], confiabilidad([(p / 100, y) for _, y, _, p in te], cortes)))
    print("  nueva   BSS %+.3f | %s" % (brier([(pred(w, x), y) for x, y, *_ in te])[1], confiabilidad([(pred(w, x), y) for x, y, *_ in te], cortes)))
w = fit(filas)
print("todos", [round(v, 3) for v in w], len(filas))
print("  nueva (dentro) BSS %+.3f | %s" % (brier([(pred(w, x), y) for x, y, *_ in filas])[1], confiabilidad([(pred(w, x), y) for x, y, *_ in filas], cortes)))
