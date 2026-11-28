"""Carga los datos de evaluar_lluvia.py en series por estación y hora de inicio (UTC)."""
import csv, gzip, math, sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from statistics import median, mean
from pathlib import Path

H = timedelta(hours=1)
MODELOS = ["icon", "ecmwf", "gfs", "ukmo", "jma"]


def _t(s):
    t = datetime.fromisoformat(s)
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def cargar(d: Path):
    est = {r["id"]: (float(r["lat"]), float(r["lon"]), r["nombre"]) for r in csv.DictReader(open(d / "estaciones.csv"))}
    # modelos: rótulo = fin de la hora → inicio = rótulo − 1 h
    mod = defaultdict(dict)
    with gzip.open(d / "modelos.csv.gz", "rt") as f:
        for r in csv.DictReader(f):
            t = _t(r["hora"]) - H
            mod[r["station_id"]][t] = {k: (float(v) if v != "" else None) for k, v in r.items() if k not in ("station_id", "hora")}
    # medido: fin del período → hora de inicio = redondeo de (fin − 1 h) a la hora más cercana
    obs = defaultdict(dict)
    with gzip.open(d / "medido.csv.gz", "rt") as f:
        for r in csv.DictReader(f):
            s = _t(r["fin"]) - H
            t0 = s.replace(minute=0, second=0, microsecond=0)
            if s - t0 >= timedelta(minutes=30):
                t0 += H
            obs[r["station_id"]][t0] = float(r["mm"])
    return est, mod, obs
