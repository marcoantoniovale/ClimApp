"""Datos para evaluar la neblina del algoritmo ClimApp contra la visibilidad de los aeropuertos (METAR).

Uso (necesita red hacia aviationweather.gov y Open-Meteo; en la práctica desde GitHub Actions):
    python scripts/evaluar_neblina.py --salida /tmp/eval

Escribe en --salida:
- metar.csv.gz: icao, lat, lon, hora (UTC, redondeada), visibilidad_m, tiempo (wxString), temp, rocio, viento_kt.
  Últimos 15 días (lo que entrega la API de aviationweather.gov).
- modelos.csv.gz: icao, hora (UTC, rótulo de Open-Meteo) y, de la corrida más reciente (plazo 0–24 h): humedad,
  punto de rocío, temperatura, nubes bajas, viento y lluvia de ICON y ECMWF; visibilidad y lluvia de GFS.
No usa la base de datos ni escribe en producción. Análisis: scripts/evaluacion_lluvia/neblina.py.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from climapp_etl import http  # noqa: E402

METAR_URL = "https://aviationweather.gov/api/data/metar"
PREVIAS_URL = "https://previous-runs-api.open-meteo.com/v1/forecast"
# Aeropuertos con METAR de norte a sur (costa e interior).
AEROPUERTOS = ["SCAR", "SCDA", "SCFA", "SCCF", "SCAT", "SCHA", "SCSE", "SCVM", "SCEL", "SCRG", "SCCH", "SCIE", "SCQP",
               "SCVD", "SCJO", "SCTE", "SCPQ", "SCBA", "SCCI", "SCFM", "SCNT", "SCGZ"]
VARIABLES = {"icon_seamless": ["relative_humidity_2m", "dew_point_2m", "temperature_2m", "cloud_cover_low",
                               "wind_speed_10m", "precipitation"],
             "ecmwf_ifs": ["relative_humidity_2m", "dew_point_2m", "temperature_2m", "cloud_cover_low",
                           "wind_speed_10m", "precipitation"],
             "gfs_seamless": ["visibility", "precipitation"]}
MILLA_M = 1609.34


def visibilidad_m(v) -> float | None:
    if v is None or v == "":
        return None
    s = str(v).strip()
    if s.endswith("+"):
        return float(s[:-1]) * MILLA_M          # "10+" o "6+": al menos eso
    return float(s) * MILLA_M


def metar():
    datos = http.get_json(METAR_URL, {"ids": ",".join(AEROPUERTOS), "format": "json", "hours": 360}, timeout=120)
    filas = []
    for m in datos:
        t = datetime.fromtimestamp(m["obsTime"], timezone.utc)
        hora = (t + timedelta(minutes=30)).replace(minute=0, second=0, microsecond=0)
        filas.append((m["icaoId"], m.get("lat"), m.get("lon"), hora.isoformat(), visibilidad_m(m.get("visib")),
                      m.get("wxString") or "", m.get("temp"), m.get("dewp"), m.get("wspd")))
    return filas


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--salida", type=Path, required=True)
    args = ap.parse_args()
    args.salida.mkdir(parents=True, exist_ok=True)

    filas = metar()
    with gzip.open(args.salida / "metar.csv.gz", "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(("icao", "lat", "lon", "hora", "visibilidad_m", "tiempo", "temp", "rocio", "viento_kt"))
        w.writerows(filas)
    puntos = {}
    for icao, lat, lon, *_ in filas:
        puntos.setdefault(icao, (lat, lon))
    horas = [datetime.fromisoformat(r[3]) for r in filas]
    desde, hasta = min(horas).date(), max(horas).date()
    print(f"{len(filas)} METAR de {len(puntos)} aeropuertos, {desde} a {hasta}")

    icaos = sorted(puntos)
    params_base = {"latitude": ",".join(f"{puntos[i][0]:.4f}" for i in icaos),
                   "longitude": ",".join(f"{puntos[i][1]:.4f}" for i in icaos),
                   "start_date": desde.isoformat(), "end_date": hasta.isoformat(), "timezone": "GMT"}
    columnas, series = [], {i: {} for i in icaos}
    for modelo, variables in VARIABLES.items():
        resp = http.get_json(PREVIAS_URL, params_base | {"hourly": ",".join(variables), "models": modelo}, timeout=120)
        resp = resp if isinstance(resp, list) else [resp]
        for icao, r in zip(icaos, resp):
            for v in variables:
                series[icao][f"{modelo.split('_')[0]}_{v}"] = r["hourly"].get(v) or r["hourly"].get(f"{v}_{modelo}") or []
            series[icao]["_horas"] = r["hourly"]["time"]
        columnas += [f"{modelo.split('_')[0]}_{v}" for v in variables]
        time.sleep(10)
    with gzip.open(args.salida / "modelos.csv.gz", "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(("icao", "hora", *columnas))
        for icao in icaos:
            s = series[icao]
            for j, t in enumerate(s["_horas"]):
                w.writerow((icao, t, *(s[c][j] if j < len(s[c]) and s[c][j] is not None else "" for c in columnas)))
    print("columnas vacías:", [c for c in columnas if not any(series[i][c] for i in icaos)] or "ninguna")


if __name__ == "__main__":
    main()
