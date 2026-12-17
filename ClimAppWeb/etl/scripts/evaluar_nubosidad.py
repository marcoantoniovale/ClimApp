"""Nubosidad y cielo de las horas secas contra los METAR de los aeropuertos (archivo de Iowa State). Sin base de datos.

Uso: python scripts/evaluar_nubosidad.py --desde 2026-09-20 --hasta 2026-12-16     (~15 min, por las pausas)

Observado: la capa más cubierta del METAR (FEW 19 %, SCT 44, BKN 75, OVC 100; sin nubes o CAVOK, 0). CAVOK solo
asegura que no hay nubes bajo 5.000 pies: las altas pueden faltar en lo observado (docs/precision-evaluacion.md §14).
"""

from __future__ import annotations

import argparse
import csv
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from statistics import mean

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from climapp_etl import http, open_meteo, snapshot  # noqa: E402
from evaluar_neblina import AEROPUERTOS, IEM_URL, PREVIAS_URL  # noqa: E402

CUBIERTO = {"FEW": 19, "SCT": 44, "BKN": 75, "OVC": 100, "VV": 100}
CAPAS = ["cloud_cover_low", "cloud_cover_mid"]


def observado(r: dict) -> int | None:
    if "CAVOK" in r["metar"]:
        return 0
    capas = [r[f"skyc{i}"].strip() for i in range(1, 5) if r[f"skyc{i}"] not in ("", "///")]
    return max(CUBIERTO.get(c, 0) for c in capas) if capas else None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--desde", type=date.fromisoformat, required=True)
    ap.add_argument("--hasta", type=date.fromisoformat, required=True)
    a = ap.parse_args()
    obs, puntos = {}, {}
    for icao in AEROPUERTOS:
        try:
            texto = http.get_text(IEM_URL, {
                "station": icao, "data": "skyc1,skyc2,skyc3,skyc4,metar", "latlon": "yes", "tz": "Etc/UTC",
                "year1": a.desde.year, "month1": a.desde.month, "day1": a.desde.day, "year2": a.hasta.year,
                "month2": a.hasta.month, "day2": a.hasta.day, "format": "onlycomma", "missing": "empty",
                "report_type": 3}, timeout=120)
        except Exception as exc:
            print(f"{icao}: {exc}")
            continue
        for r in csv.DictReader(texto.splitlines()):
            hora = (datetime.strptime(r["valid"], "%Y-%m-%d %H:%M") + timedelta(minutes=30)).replace(minute=0)
            if (o := observado(r)) is not None:
                obs[(icao, hora)] = o
                puntos[icao] = (r["lat"], r["lon"])
        time.sleep(2)
    icaos = sorted(puntos)
    total, efectiva = {}, {"icon": {}, "ecmwf": {}}
    for modelo in efectiva:
        resp = http.get_json(PREVIAS_URL, {
            "latitude": ",".join(puntos[i][0] for i in icaos), "longitude": ",".join(puntos[i][1] for i in icaos),
            "start_date": a.desde, "end_date": a.hasta, "timezone": "GMT", "hourly": ",".join(["cloud_cover", *CAPAS]),
            "models": open_meteo.MODELS[modelo]}, timeout=120)
        for icao, r in zip(icaos, resp):
            h = r["hourly"]
            for j, t in enumerate(h["time"]):
                k = (icao, datetime.fromisoformat(t))
                efectiva[modelo][k] = open_meteo.nubosidad_efectiva(*(h[c][j] for c in CAPAS))
                if modelo == "icon":
                    total[k] = h["cloud_cover"][j]
        time.sleep(10)
    filas = [(o, total[k], snapshot.nubosidad_calibrada((efectiva["icon"][k] + efectiva["ecmwf"][k]) / 2))
             for k, o in obs.items()
             if total.get(k) is not None and efectiva["icon"].get(k) is not None and efectiva["ecmwf"].get(k) is not None]
    clase = lambda v: 1 if v < 30 else 2 if v < 70 else 3   # noqa: E731
    for nombre, i in (("ICON, nubosidad total", 1), ("ClimApp", 2)):
        print(f"{nombre:24} {len(filas)} horas  error medio {mean(abs(f[i] - f[0]) for f in filas):.1f}  "
              f"sesgo {mean(f[i] - f[0] for f in filas):+.1f}  acierto {mean(clase(f[i]) == clase(f[0]) for f in filas):.3f}  "
              f"error grave {mean(abs(clase(f[i]) - clase(f[0])) == 2 for f in filas):.3f}")


if __name__ == "__main__":
    main()
