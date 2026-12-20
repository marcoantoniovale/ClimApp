"""Mapa de la web (pestaña "Mapa"): resumen compacto de comunas, puertos y localidades, cada hora.

Clave `mapa` (solo en el respaldo de GitHub, como `loc:`/`lugares:`). Para cada punto: la temperatura de las
próximas horas (las mismas que ve su página: comuna corregida; localidad = comuna + su desfase, como
web/src/lib/lugar.ts), el cielo, el resumen de hoy y la anomalía del momento (algoritmo ClimApp). La web
calcula la temperatura actual con la misma fórmula que "Ahora" (web/src/lib/ahora.ts), así el marcador y la
ficha coinciden.

Formato (listas por posición, para que pese poco):
    {"generado", "tau_h", "horas": [iso, …],                    # horas compartidas por todos los puntos
     "puntos": [[slug, nombre, tipo, lat, lon, comuna,             # tipo: "c" comuna, "p" puerto, "l" localidad
                 [temperatura por hora], [cielo por hora], [neblina por hora] | 0,
                 [cielo del día, máx., mín., prob. de lluvia, neblina del día],
                 [anomalía, hora de la anomalía] | 0], …]}
"""

from __future__ import annotations

HORAS_MAPA = 7           # hora actual y las 6 siguientes (el mapa se renueva cada hora)
MAX_HORA, MIN_HORA = 15, 6   # sin la hora de la máxima/mínima de la comuna, la típica


def hora_local(iso: str) -> int:
    """Hora local de un instante ISO con su desfase ("2026-10-03T15:00-03:00" → 15)."""
    return int(iso[11:13])


def desfase(lugar: dict, iso: str) -> float:
    """°C a sumar a la curva de la comuna a la hora `iso` en esta localidad (igual que lugar.ts)."""
    h = hora_local(iso)
    franjas = lugar.get("franjas") or {}
    por_hora = len(franjas) > 4
    sesgo = franjas.get(str(h if por_hora else h // 6), 0.0)
    perfil = lugar.get("perfil")
    return sesgo + ((perfil[h] if h < len(perfil) else 0.0) if perfil else (lugar.get("por_altura") or 0.0))


def _r(v, n=1):
    return None if v is None else round(v, n)


def punto_base(slug: str, nombre: str, tipo: str, lat: float, lon: float, comuna: str, horas: list[str],
               curva: dict[str, tuple], dia: dict | None, ancla: dict) -> list:
    """Punto de una comuna o un puerto. curva: {hora: (temperatura, cielo, neblina)}; dia: dias[hoy] del JSON."""
    t = [_r(curva.get(h, (None,))[0]) for h in horas]
    c = [curva.get(h, (None, None))[1] for h in horas]
    nb = [curva.get(h, (None, None, None))[2] for h in horas]
    d = [dia.get("estado_cielo"), _r(dia.get("temperatura_max")), _r(dia.get("temperatura_min")),
         dia.get("precip_prob"), dia.get("neblina")] if dia else 0
    a = [ancla["anomalia"], ancla["hora"]] if ancla.get("anomalia") is not None and ancla.get("hora") else 0
    return [slug, nombre, tipo, round(lat, 4), round(lon, 4), comuna, t, c, nb if any(nb) else 0, d, a]


def punto_localidad(slug: str, lugar: dict, comuna: str, base: list, horas: list[str],
                    hora_max: str | None, hora_min: str | None) -> list:
    """Punto de una localidad a partir del de su comuna (mismo cielo; temperatura con su desfase)."""
    t = [None if v is None else round(v + desfase(lugar, h), 1) for v, h in zip(base[6], horas)]
    d = base[9]
    if d:
        dmax = desfase(lugar, hora_max) if hora_max else desfase(lugar, f"0000-00-00T{MAX_HORA:02d}:00")
        dmin = desfase(lugar, hora_min) if hora_min else desfase(lugar, f"0000-00-00T{MIN_HORA:02d}:00")
        d = [d[0], None if d[1] is None else round(d[1] + dmax, 1), None if d[2] is None else round(d[2] + dmin, 1),
             d[3], d[4]]
    a = [lugar["anomalia"], lugar["hora"]] if lugar.get("anomalia") is not None and lugar.get("hora") else 0
    return [slug, lugar["nombre"], "l", lugar["lat"], lugar["lon"], comuna, t, base[7], base[8], d, a]
