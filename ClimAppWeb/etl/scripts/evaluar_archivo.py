"""Pronóstico archivado (ICON, ECMWF y Yr, 0–48 h) contra las mediciones DMC/SINCA. Solo lectura.

Uso: python scripts/evaluar_archivo.py      (necesita DATABASE_URL; ~30 días de forecast_archive)

Temperatura: cada modelo, la mezcla ICON + ECMWF y la mezcla corregida por el algoritmo ClimApp, con el sesgo
aprendido solo con los errores anteriores a la emisión (fuera de muestra). Viento: cada modelo y la mezcla.
La medición se interpola a la hora en punto: las lecturas llegan al minuto 30 o 45 y compararlas directo
introduce un error falso en la mañana y la tarde (docs/precision-evaluacion.md §14).
"""

from __future__ import annotations

import bisect
import sys
from collections import defaultdict
from datetime import timedelta
from pathlib import Path
from statistics import mean

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from climapp_etl import correccion, db  # noqa: E402

MAX_HUECO = timedelta(minutes=75)
DIAS_APRENDIZAJE = 8      # primeras emisiones que no se evalúan (el sesgo aún no tiene datos)


def en_punto(serie: list[tuple], t):
    """Valor interpolado en t entre las dos lecturas vecinas, o None si están muy separadas."""
    j = bisect.bisect_right(serie, t, key=lambda x: x[0])
    if j == 0 or j == len(serie) or serie[j][0] - serie[j - 1][0] > MAX_HUECO:
        return None
    (t0, a), (t1, b) = serie[j - 1], serie[j]
    return a + (b - a) * ((t - t0) / (t1 - t0))


def main() -> None:
    conn = db.connect()
    pron = defaultdict(dict)
    for s, m, i, v, t, w in conn.execute("""select station_id, modelo, issued_at, valid_time, temperatura, viento_vel
                                            from forecast_archive where valid_time < now()"""):
        pron[(s, i, v)][m] = (t, w)
    medido = {"temperatura": defaultdict(list), "viento_vel": defaultdict(list)}
    for s, t, temp, w in conn.execute("""select station_id, observed_at, temperatura, viento_vel from observations
                                         where observed_at > now() - interval '32 days' order by 1, 2"""):
        if temp is not None:
            medido["temperatura"][s].append((t, temp))
        if w is not None:
            medido["viento_vel"][s].append((t, w))
    errores = defaultdict(list)
    for s, t, r in conn.execute("""select station_id, observed_at, icon - medido from station_residuals
                                   where qc = 'ok' order by 1, 2"""):
        errores[s].append((t, correccion.hora_cercana(t), r))
    emisiones = sorted({i for _, i, _ in pron})[DIAS_APRENDIZAJE:]
    if not emisiones:
        sys.exit("Archivo insuficiente")
    sesgos: dict = {}
    temp, viento = defaultdict(list), defaultdict(list)
    for (s, i, v), m in pron.items():
        if not {"icon", "ecmwf", "yr"} <= set(m):
            continue
        w = en_punto(medido["viento_vel"][s], v)
        ws = {k: m[k][1] for k in ("icon", "ecmwf", "yr")}
        if w is not None and None not in ws.values():
            for k, x in (ws | {"mezcla": (ws["icon"] + ws["ecmwf"]) / 2}).items():
                viento[k].append((x - w) * 3.6)
        o = en_punto(medido["temperatura"][s], v)
        ts = {k: m[k][0] for k in ("icon", "ecmwf", "yr")}
        if i < emisiones[0] or s not in errores or o is None or None in ts.values() or abs(ts["icon"] - o) > 12:
            continue
        if (s, i) not in sesgos:
            sesgos[(s, i)] = correccion.sesgos([(h, r) for t, h, r in errores[s] if t < i], i)
        mezcla = (ts["icon"] + ts["ecmwf"]) / 2
        b = sesgos[(s, i)].get(correccion.franja(v), {"sesgo": 0.0})["sesgo"]
        for k, x in (ts | {"mezcla": mezcla, "climapp": mezcla - b}).items():
            temp[k].append(x - o)
    for nombre, datos in (("Temperatura (°C)", temp), ("Viento (km/h)", viento)):
        print(nombre)
        for k, e in sorted(datos.items(), key=lambda x: mean(map(abs, x[1]))):
            print(f"  {k:8} {len(e):6} horas  error medio {mean(map(abs, e)):.2f}  sesgo {mean(e):+.2f}")


if __name__ == "__main__":
    main()
