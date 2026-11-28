"""Datos para evaluar la lluvia del algoritmo ClimApp contra los pluviógrafos DMC (docs/precision-evaluacion.md).

Uso (necesita DATABASE_URL y red hacia Open-Meteo; en la práctica desde GitHub Actions, flujo evaluacion.yml):
    python scripts/evaluar_lluvia.py --desde 2026-10-03 --hasta 2026-11-27 --salida /tmp/eval

Escribe en --salida:
- estaciones.csv: id, nombre, lat, lon de las estaciones DMC con lluvia medida en el período.
- medido.csv.gz: station_id, fin (UTC, fin del período de 1 h), mm (observations.precipitacion_1h).
- modelos.csv.gz: station_id, hora (UTC, rótulo de Open-Meteo = FIN de la hora) y, por modelo, la lluvia (mm)
  de la corrida más reciente (plazo 0–24 h, `<m>_0`) y de la del día anterior (24–48 h, `<m>_1`); para ICON y
  ECMWF también la probabilidad (`p<m>_0`, `p<m>_1`). API de corridas previas de Open-Meteo.

No toca producción: solo lee la base y no escribe en ella.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import sys
import time
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from climapp_etl import db, http, open_meteo  # noqa: E402

URL = "https://previous-runs-api.open-meteo.com/v1/forecast"
MODELOS_LLUVIA = ["icon", "ecmwf", "gfs", "ukmo", "jma"]
MODELOS_PROB = ["icon", "ecmwf"]
LOTE = 25           # estaciones por petición
PAUSA_S = 20        # entre peticiones (cuota por minuto de Open-Meteo)


def estaciones_y_medido(desde: date, hasta: date):
    with db.connect() as conn:
        est = list(conn.execute("""
            select s.id, s.nombre, s.lat, s.lon from stations s
            where s.red = 'dmc' and exists (
                select 1 from observations o where o.station_id = s.id and o.precipitacion_1h is not null
                and o.observed_at >= %s and o.observed_at < %s::date + 1)
            order by s.id""", (desde, hasta)))
        medido = list(conn.execute("""
            select station_id, observed_at, precipitacion_1h from observations
            where precipitacion_1h is not null and observed_at >= %s and observed_at < %s::date + 1
              and station_id like 'dmc-%%'
            order by station_id, observed_at""", (desde, hasta)))
    return est, medido


def pedir(lote, variables: list[str], modelos: list[str], desde: date, hasta: date) -> list[dict]:
    params = {"latitude": ",".join(f"{e[2]:.4f}" for e in lote), "longitude": ",".join(f"{e[3]:.4f}" for e in lote),
              "hourly": ",".join(variables), "models": ",".join(open_meteo.MODELS[m] for m in modelos),
              "start_date": desde.isoformat(), "end_date": hasta.isoformat(), "timezone": "GMT"}
    data = http.get_json(URL, params, timeout=120)
    return data if isinstance(data, list) else [data]


def series(resp: dict, base: str, modelo: str, dia: int) -> list:
    clave = base if dia == 0 else f"{base}_previous_day{dia}"
    return resp["hourly"].get(f"{clave}_{open_meteo.MODELS[modelo]}") or []


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--desde", type=date.fromisoformat, required=True)
    ap.add_argument("--hasta", type=date.fromisoformat, required=True)
    ap.add_argument("--salida", type=Path, required=True)
    args = ap.parse_args()
    args.salida.mkdir(parents=True, exist_ok=True)

    est, medido = estaciones_y_medido(args.desde, args.hasta)
    print(f"{len(est)} estaciones, {len(medido)} horas medidas")
    with (args.salida / "estaciones.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows([("id", "nombre", "lat", "lon"), *est])
    with gzip.open(args.salida / "medido.csv.gz", "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(("station_id", "fin", "mm"))
        w.writerows((s, t.isoformat(), mm) for s, t, mm in medido)

    columnas = [f"{m}_{d}" for m in MODELOS_LLUVIA for d in (0, 1)] + [f"p{m}_{d}" for m in MODELOS_PROB for d in (0, 1)]
    faltan = set()
    with gzip.open(args.salida / "modelos.csv.gz", "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(("station_id", "hora", *columnas))
        for i in range(0, len(est), LOTE):
            lote = est[i:i + LOTE]
            mm = pedir(lote, ["precipitation", "precipitation_previous_day1"], MODELOS_LLUVIA, args.desde, args.hasta)
            time.sleep(PAUSA_S)
            try:
                pr = pedir(lote, ["precipitation_probability", "precipitation_probability_previous_day1"],
                           MODELOS_PROB, args.desde, args.hasta)
            except Exception as exc:  # si la API no la entrega, se evalúa sin probabilidad
                print(f"probabilidad no disponible: {exc}")
                pr = [None] * len(lote)
            time.sleep(PAUSA_S)
            for e, rm, rp in zip(lote, mm, pr):
                horas = rm["hourly"]["time"]
                cols = {f"{m}_{d}": series(rm, "precipitation", m, d) for m in MODELOS_LLUVIA for d in (0, 1)}
                cols |= {f"p{m}_{d}": series(rp, "precipitation_probability", m, d) if rp else []
                         for m in MODELOS_PROB for d in (0, 1)}
                faltan |= {c for c, v in cols.items() if not v}
                for j, t in enumerate(horas):
                    w.writerow((e[0], t, *(v[j] if j < len(v) and v[j] is not None else "" for v in cols.values())))
            print(f"{min(i + LOTE, len(est))}/{len(est)} estaciones")
    print("columnas sin datos:", sorted(faltan) or "ninguna")


if __name__ == "__main__":
    main()
