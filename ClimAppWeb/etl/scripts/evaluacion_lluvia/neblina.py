"""Neblina: detección y densidad contra la visibilidad METAR (datos de scripts/evaluar_neblina.py).
Uso: python neblina.py DIR"""
import csv, gzip, sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import mean, median

H = timedelta(hours=1)


def _f(v):
    return float(v) if v not in ("", None) else None


def cargar(d: Path):
    obs = {}
    with gzip.open(d / "metar.csv.gz", "rt") as f:
        for r in csv.DictReader(f):
            obs[(r["icao"], datetime.fromisoformat(r["hora"]))] = r
    mod = {}
    with gzip.open(d / "modelos.csv.gz", "rt") as f:
        for r in csv.DictReader(f):
            t = datetime.fromisoformat(r["hora"]).replace(tzinfo=timezone.utc)
            mod[(r["icao"], t)] = {k: _f(v) for k, v in r.items() if k not in ("icao", "hora")}
    return obs, mod


def clase_obs(r) -> int | None:
    """0 sin neblina; 1 débil (3–5 km); 2 neblina (1–3 km); 3 niebla (< 1 km). None si llueve o no hay visibilidad."""
    wx = r["tiempo"]
    if any(p in wx for p in ("RA", "DZ", "SN", "SH", "TS")):
        return None
    vis = _f(r["visibilidad_m"])
    if vis is None:
        return None
    if vis < 1000 or "FG" in wx and "BCFG" not in wx and "MIFG" not in wx and "PRFG" not in wx:
        return 3
    if vis < 3000:
        return 2
    if vis < 5000 or "BR" in wx or "HZ" in wx and vis < 5000:
        return 1 if vis < 5000 or "BR" in wx else 0
    return 0


def rasgos(m):
    hr = [m.get("icon_relative_humidity_2m"), m.get("ecmwf_relative_humidity_2m")]
    hr = [x for x in hr if x is not None]
    if not hr:
        return None
    dif = [m[f"{k}_temperature_2m"] - m[f"{k}_dew_point_2m"] for k in ("icon", "ecmwf")
           if m.get(f"{k}_temperature_2m") is not None and m.get(f"{k}_dew_point_2m") is not None]
    low = [m[f"{k}_cloud_cover_low"] for k in ("icon", "ecmwf") if m.get(f"{k}_cloud_cover_low") is not None]
    vien = [m[f"{k}_wind_speed_10m"] for k in ("icon", "ecmwf") if m.get(f"{k}_wind_speed_10m") is not None]
    lluvia = [m[f"{k}_precipitation"] for k in ("icon", "ecmwf", "gfs") if m.get(f"{k}_precipitation") is not None]
    return {"hr": mean(hr), "hrmin": min(hr), "dif": mean(dif) if dif else None, "low": mean(low) if low else None,
            "viento": mean(vien) if vien else None, "vis_gfs": m.get("gfs_visibility"),
            "lluvia": median(lluvia) if lluvia else 0}


def main(d):
    obs, mod = cargar(Path(d))
    filas = []
    for (icao, t), r in obs.items():
        c = clase_obs(r)
        # Humedad, temperatura, nubes y viento de Open-Meteo son instantáneos (como el METAR): misma hora.
        # La lluvia es del período que termina en el rótulo: se miran las dos horas vecinas.
        m = mod.get((icao, t))
        if c is None or m is None:
            continue
        x = rasgos(m)
        sig = rasgos(mod.get((icao, t + H)) or m) or x
        if x is None or max(x["lluvia"], sig["lluvia"]) >= 0.1:
            continue
        filas.append((c, x, icao))
    print(f"{len(filas)} horas sin lluvia; clases observadas:",
          {k: sum(1 for c, *_ in filas if c == k) for k in range(4)})
    # 1) ¿qué pasa por tramos de humedad?
    print("\nPor humedad media ICON+ECMWF:")
    for lo, hi in ((85, 90), (90, 93), (93, 95), (95, 97), (97, 99), (99, 101)):
        g = [c for c, x, _ in filas if lo <= x["hr"] < hi]
        if g:
            print(f"  {lo}–{hi} %: {len(g):5d} h · con neblina {mean(c > 0 for c in g):.0%} · "
                  f"densa(≥2) {mean(c >= 2 for c in g):.0%} · niebla(3) {mean(c == 3 for c in g):.0%}")
    # 2) dentro de las horas que hoy se rotulan neblina (hr ≥ 93): ¿qué separa la densidad?
    ne = [(c, x) for c, x, _ in filas if x["hr"] >= 93]
    print(f"\nHoras con neblina pronosticada (hr ≥ 93 %): {len(ne)}")
    for nombre, clave, cortes in (("humedad", "hr", (93, 96, 98, 101)), ("T−Td", "dif", (-1, 0.5, 1, 2, 9)),
                                  ("nubes bajas", "low", (0, 30, 70, 90, 101)), ("viento", "viento", (0, 5, 10, 20, 99)),
                                  ("visib. GFS (m)", "vis_gfs", (0, 1000, 5000, 20000, 1e9)),
                                  ("humedad mínima de los 2", "hrmin", (0, 93, 96, 98, 101))):
        print(f" {nombre}:")
        for lo, hi in zip(cortes, cortes[1:]):
            g = [c for c, x in ne if x[clave] is not None and lo <= x[clave] < hi]
            if len(g) >= 10:
                print(f"   {lo}–{hi}: {len(g):4d} h · neblina {mean(c > 0 for c in g):.0%} · ≥ 1–3 km {mean(c >= 2 for c in g):.0%} · "
                      f"niebla {mean(c == 3 for c in g):.0%}")


if __name__ == "__main__":
    main(sys.argv[1])
