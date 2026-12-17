from datetime import datetime, timedelta, timezone

import pytest

from climapp_etl import snapshot

NOW = datetime(2026, 10, 1, 15, 20, tzinfo=timezone.utc)   # 12:20 en Chile
LOCATION = {"slug": "valparaiso", "nombre": "Valparaíso", "region": "Valparaiso", "tipo": "comuna",
            "lat": -33.05, "lon": -71.62, "es_costera": True}


def values(temp, code=1, wind=5.0, wind_dir=0.0, rain=0.0, pp=10.0, uv=None):
    return {"temperatura": temp, "sensacion_termica": temp - 1, "estado_cielo": code, "indice_uv": uv,
            "humedad": 70.0, "precip_prob": pp, "precipitacion": rain, "viento_vel": wind,
            "viento_dir": wind_dir, "viento_rafaga": wind * 2, "presion": 1015.0}


def make_rows(hours=72):
    start = NOW.replace(hour=0, minute=0)
    rows = []
    for i in range(hours):
        t = start + timedelta(hours=i)
        rows.append(("gfs", t, values(10 + i % 24 / 2, code=1, wind=4.0, wind_dir=350, uv=5.0)))
        rows.append(("ecmwf", t, values(12 + i % 24 / 2, code=1, wind=6.0, wind_dir=10)))
        rows.append(("icon", t, values(14 + i % 24 / 2, code=61, wind=5.0, wind_dir=0, rain=0.5)))
    return rows


def test_hora_de_consenso():
    hours = snapshot.consensus_hours(make_rows(1))
    h = next(iter(hours.values()))
    assert h["temperatura"] == pytest.approx(12)
    assert (h["temperatura_min"], h["temperatura_max"]) == (10, 14)
    assert h["estado_cielo"] == 1                      # dos modelos dicen 1, uno 61
    assert h["viento_dir"] == pytest.approx(0, abs=0.5) or h["viento_dir"] == pytest.approx(360, abs=0.5)
    assert h["indice_uv"] == 5.0                       # solo GFS lo trae


def test_payload():
    p = snapshot.build(LOCATION, make_rows(), marine=None, observation=None, fetched_at=NOW, now=NOW)
    assert p["ubicacion"]["slug"] == "valparaiso" and p["provisional"] is True
    assert p["modelos"] == ["ecmwf", "gfs", "icon"]
    assert len(p["horas"]) == 72 - 15            # desde la hora actual hasta el fin de los datos (≤ 6 días)
    assert p["horas"][0]["hora"] == "2026-10-01T12:00-03:00"      # hora actual, en hora de Chile
    assert p["horas"][0]["viento"] == round(5.0 * 3.6)            # m/s → km/h
    assert p["unidades"]["viento"] == "km/h"
    assert p["marino"] is None


def test_dias_en_hora_de_chile_con_rango_entre_modelos():
    p = snapshot.build(LOCATION, make_rows(), marine=None, observation=None, fetched_at=NOW, now=NOW)
    dias = p["dias"]
    assert dias[0]["fecha"] == "2026-10-01"
    d1 = dias[1]                                   # primer día completo
    assert d1["rango_max"][0] < d1["temperatura_max"] < d1["rango_max"][1]
    assert d1["estado_cielo"] == 80       # solo ICON llueve todo el día: sin horas de lluvia de consenso, pero
    assert d1["precip_prob"] >= 40         # ≥ 40 % en el día → chubascos débiles (§12)
    assert d1["precipitacion"] == 0      # solo ICON llueve: la mediana de los 3 totales es 0 (§10)
    assert d1["viento_max"] == 18


def test_dia_incompleto_no_inventa_maximas():
    p = snapshot.build(LOCATION, make_rows(30), marine=None, observation=None, fetched_at=NOW, now=NOW)
    ultimo = p["dias"][-1]
    assert ultimo["temperatura_max"] is None and ultimo["rango_max"] is None


def test_oleaje_solo_en_costeras():
    marine = [(NOW.replace(minute=0) + timedelta(hours=i),
               {"oleaje_altura": 1.5, "oleaje_periodo": 11.0, "oleaje_dir": 225.0, "marejada_altura": 1.2})
              for i in range(48)]
    p = snapshot.build(LOCATION, make_rows(), marine, None, NOW, now=NOW)
    assert p["marino"]["horas"][0] == {"hora": "2026-10-01T12:00-03:00", "altura": 1.5, "periodo": 11.0,
                                       "direccion": 225.0, "marejada": 1.2}
    assert p["marino"]["dias"][0]["altura_max"] == 1.5
    interior = dict(LOCATION, es_costera=False)
    assert snapshot.build(interior, make_rows(), marine, None, NOW, now=NOW)["marino"] is None


def test_modelos_pendientes():
    from climapp_etl.jobs import pending_models
    from climapp_etl.open_meteo import Run

    h = lambda hour: datetime(2026, 10, 1, hour, tzinfo=timezone.utc)
    runs = {"gfs": Run(h(12), h(17)), "ecmwf": Run(h(12), h(20)), "icon": Run(h(18), h(21))}
    state = {"gfs": (h(12), h(20)), "ecmwf": (h(12), h(20)), "icon": (h(12), h(20))}
    assert pending_models(state, runs, now=h(22)) == ["icon"]                 # solo ICON trae corrida nueva
    assert pending_models({k: v for k, v in state.items() if k != "gfs"}, runs, now=h(22)) == ["icon", "gfs"]
    viejo = {m: (h(12), h(5)) for m in runs}
    assert set(pending_models(viejo, runs, now=h(22))) == {"gfs", "ecmwf", "icon"}   # > 9 h sin renovar


def test_dias_limitados_a_hoy_mas_seis():
    p = snapshot.build(LOCATION, make_rows(24 * 8), marine=None, observation=None, fetched_at=NOW, now=NOW,
                       cercanas=[{"slug": "vina-del-mar", "nombre": "Viña del Mar", "km": 8}])
    assert len(p["dias"]) == 7
    assert p["horas"][-1]["hora"].startswith("2026-10-07T23:00")
    assert p["cercanas"][0]["slug"] == "vina-del-mar" and p["version"] == 2


def test_comunas_cercanas_con_empates():
    from climapp_etl.jobs import _nearest_locations

    locs = [{"id": i, "slug": f"c{i}", "nombre": f"C{i}", "lat": -33.0, "lon": -71.0 + d}
            for i, d in enumerate([0, 0.1, -0.1, 0.2])]   # c1 y c2 a la misma distancia de c0
    near = _nearest_locations(locs, n=2)
    assert {c["slug"] for c in near[0]} == {"c1", "c2"}
    assert all(c["slug"] != "c0" for c in near[0])


def test_alertas_de_paso():
    dia = lambda **kw: {"fecha": "2026-10-02", "nieve": 0, "rafaga_max": 20, "temperatura_min": 2,
                        "isoterma_0_min": 4000, "precipitacion": 0, **kw}
    a = snapshot.alertas_paso
    assert a([dia()], 2900) == []
    assert [x["texto"] for x in a([dia(nieve=12)], 2900)] == ["Nieve intensa: 12 cm"]
    ventisca = a([dia(nieve=3, rafaga_max=65)], 2900)
    assert {x["tipo"] for x in ventisca} == {"nieve", "ventisca"} and any(x["nivel"] == "alerta" for x in ventisca)
    assert a([dia(rafaga_max=85)], 2900)[0]["nivel"] == "alerta"
    assert a([dia(rafaga_max=62)], 2900)[0]["nivel"] == "aviso"
    assert a([dia(temperatura_min=-14)], 2900)[0]["tipo"] == "frio"
    assert a([dia(isoterma_0_min=2500, precipitacion=4)], 2900)[0]["tipo"] == "hielo"
    assert a([dia(isoterma_0_min=2500, precipitacion=4)], 2000) == []      # isoterma sobre el paso


def test_solo_los_pasos_llevan_alertas():
    rows = make_rows(48)
    assert snapshot.build(LOCATION, rows, None, None, NOW, now=NOW)["alertas"] == []
    paso = dict(LOCATION, tipo="paso", altura_m=2900, es_costera=False)
    p = snapshot.build(paso, rows, None, None, NOW, now=NOW)
    assert p["ubicacion"]["altura_m"] == 2900 and isinstance(p["alertas"], list)


def test_umbrales_de_viento_mas_altos_en_el_altiplano():
    dia = {"fecha": "2026-10-02", "nieve": 0, "rafaga_max": 70, "temperatura_min": -5,
           "isoterma_0_min": 5000, "precipitacion": 0}
    assert snapshot.alertas_paso([dia], 2900)[0]["nivel"] == "aviso"     # 70 km/h a 2.900 m: aviso
    assert snapshot.alertas_paso([dia], 4680) == []                       # 70 km/h en Chungará: habitual
    assert snapshot.alertas_paso([dict(dia, rafaga_max=100)], 4680)[0]["nivel"] == "alerta"


def test_lluvia_diaria_no_cuenta_modelos_sin_lluvia():
    rows = [("icon", NOW + timedelta(hours=h), {"temperatura": 15.0, "precipitacion": 0.5}) for h in range(24)]
    rows += [("gfs", NOW + timedelta(hours=h), {"indice_uv": 3.0}) for h in range(24)]
    rows += [("ecmwf", NOW + timedelta(hours=h), {"temperatura": 13.0}) for h in range(24)]
    dia = snapshot.daily(rows, NOW.astimezone(snapshot.CHILE).date(), 2)[0]
    assert dia["precipitacion"] == pytest.approx(0.5 * len([r for r in rows[:24]
                                                           if r[1].astimezone(snapshot.CHILE).date() == NOW.astimezone(snapshot.CHILE).date()]))


def test_gfs_solo_dos_veces_al_dia():
    from climapp_etl.jobs import pending_models
    from climapp_etl.open_meteo import Run

    h = lambda hour: datetime(2026, 10, 1, hour, tzinfo=timezone.utc)
    runs = {"gfs": Run(h(18), h(21)), "ecmwf": Run(h(12), h(20)), "icon": Run(h(12), h(20))}
    reciente = {"gfs": (h(12), h(19)), "ecmwf": (h(12), h(20)), "icon": (h(12), h(20))}
    assert pending_models(reciente, runs, now=h(22)) == []                      # GFS nuevo, pero hace 3 h
    luego = reciente | {m: (h(12), h(22) + timedelta(hours=7)) for m in ("icon", "ecmwf")}
    assert pending_models(luego, runs, now=h(22) + timedelta(hours=8)) == ["gfs"]   # pasaron 11 h


def test_lluvia_rotulada_por_la_hora_que_empieza():
    t0 = NOW.replace(minute=0)
    rows = [("icon", t0, {"temperatura": 15.0, "precipitacion": 0.0, "precip_prob": 5, "estado_cielo": 3}),
            ("icon", t0 + timedelta(hours=1), {"temperatura": 14.0, "precipitacion": 0.3, "precip_prob": 60, "estado_cielo": 61})]
    out = snapshot.a_hora_de_inicio(rows)
    assert out[0][2] == {"temperatura": 15.0, "precipitacion": 0.3, "precip_prob": 60, "estado_cielo": 61}
    assert out[1][2]["temperatura"] == 14.0 and out[1][2]["precipitacion"] is None   # sin hora siguiente
    gfs = snapshot.a_hora_de_inicio([("gfs", t0, {"indice_uv": 3.0})])
    assert gfs[0][2] == {"indice_uv": 3.0}                                           # no agrega columnas


def test_lluvia_de_consenso_entre_modelos():
    t0 = NOW.replace(minute=0)
    h = snapshot.consensus_hours([("icon", t0, {"precipitacion": 0.0, "precip_prob": 10, "estado_cielo": 3}),
                                  ("ecmwf", t0, {"precipitacion": 0.4, "precip_prob": 30, "estado_cielo": 61})])[t0]
    assert h["precipitacion"] == pytest.approx(0.2)
    assert h["precip_prob"] == pytest.approx(snapshot.probabilidad_calibrada(20, [0.0, 0.4]))   # media 20 %, calibrada
    assert h["estado_cielo"] == 3          # una hora de lluvia aislada no alcanza: nublado (§10, suavizado)


def test_modelos_de_lluvia_sin_metadatos_cada_6_horas():
    from climapp_etl.jobs import pending_models
    from climapp_etl.open_meteo import Run
    h = lambda hour: datetime(2026, 10, 6, hour, tzinfo=timezone.utc)
    runs = {"icon": Run(h(0), h(4))}                        # UKMO y JMA no tienen metadatos
    modelos = ["icon", "ukmo", "jma"]
    assert pending_models({"icon": (h(0), h(4))}, runs, now=h(5), modelos=modelos) == ["ukmo", "jma"]   # nunca descargados
    hecho = {"icon": (h(0), h(4)), "ukmo": (h(4), h(4)), "jma": (h(4), h(4))}
    assert pending_models(hecho, runs, now=h(8), modelos=modelos) == []                 # hace 4 h
    assert pending_models(hecho, runs, now=h(10), modelos=modelos) == ["ukmo", "jma"]   # 6 h (con margen)


def _horas(precip, humedad=80.0, codigo=3, nubosidad=90.0):
    """Horas consecutivas ya consolidadas (como las deja consensus_hours) para probar cielo_por_hora."""
    return {NOW + timedelta(hours=i): {"precipitacion": p, "humedad": humedad, "estado_cielo": codigo,
                                       "nubosidad": nubosidad} for i, p in enumerate(precip)}


def test_lluvia_es_la_mediana_de_los_modelos():
    rows = [(m, NOW, {"temperatura": 10.0, "precipitacion": p})
            for m, p in (("icon", 0.0), ("ecmwf", 0.4), ("gfs", 0.3), ("ukmo", 0.0), ("jma", 2.0))]
    h = snapshot.consensus_hours(rows)[NOW]
    assert h["precipitacion"] == pytest.approx(0.3)
    dos = snapshot.consensus_hours([("icon", NOW, {"precipitacion": 0.0}), ("ecmwf", NOW, {"precipitacion": 0.4})])
    assert dos[NOW]["precipitacion"] == pytest.approx(0.2)        # con 2 modelos, el promedio


def test_cielo_suavizado_sin_horas_sueltas():
    # Lluvia con una hora seca en medio (lo que antes mostraba "nublado" entre dos horas de lluvia).
    h = _horas([0.0, 1.2, 0.0, 1.5, 0.0, 0.0], codigo=61)
    snapshot.cielo_por_hora(h)
    codigos = [x["estado_cielo"] for x in h.values()]
    assert codigos[1:4] == [63, 61, 63]           # la hora seca del medio se rellena (débil: 0 mm)
    assert codigos[5] == 3                         # sin lluvia: nublado aunque el modelo dijera 61
    aislada = _horas([0.0, 0.0, 0.8, 0.0, 0.0], codigo=61)
    snapshot.cielo_por_hora(aislada)
    assert all(x["estado_cielo"] == 3 for x in aislada.values())   # una hora suelta no alcanza la mayoría


def test_intensidad_por_milimetros_y_tipo_del_modelo():
    h = _horas([0.7, 2.0, 6.0], codigo=81)
    snapshot.cielo_por_hora(h)
    assert [x["estado_cielo"] for x in h.values()] == [80, 81, 82]
    nieve = _horas([0.3, 0.3, 0.3], codigo=73)
    snapshot.cielo_por_hora(nieve)
    assert all(x["estado_cielo"] == 73 for x in nieve.values())    # nieve y tormenta con precipitación: código del modelo


def test_neblina_por_humedad_y_no_por_codigo_del_modelo():
    h = _horas([0.0, 0.0, 0.0], humedad=97.0, codigo=3)
    snapshot.cielo_por_hora(h)
    assert all(x["estado_cielo"] == 45 and x["neblina"] == 1 for x in h.values())
    no = _horas([0.0, 0.0, 0.0], humedad=95.0, codigo=3)            # 95 % sin calma: bajo el umbral (§13)
    snapshot.cielo_por_hora(no)
    assert all(x["estado_cielo"] == 3 for x in no.values())
    seca = _horas([0.0, 0.0, 0.0], humedad=85.0, codigo=45, nubosidad=40.0)
    snapshot.cielo_por_hora(seca)
    assert all(x["estado_cielo"] == 2 for x in seca.values())       # código 45 del modelo con HR 85 %: parcial
    lluvia = _horas([1.5, 1.5, 1.5], humedad=98.0, codigo=61)
    snapshot.cielo_por_hora(lluvia)
    assert all(x["estado_cielo"] == 63 for x in lluvia.values())    # con lluvia manda la lluvia


def _dia(codigos, nubes=None, mm=None):
    """Horas de un día de Chile (00:00 → 23:00) para cielo_del_dia."""
    t0 = datetime(2026, 11, 20, 3, tzinfo=timezone.utc)   # 00:00 de Chile (UTC−3)
    return [(t0 + timedelta(hours=i), {"estado_cielo": c, "nubosidad": (nubes[i] if nubes else None),
                                        "precipitacion": (mm[i] if mm else 0.0)}) for i, c in enumerate(codigos)]


def test_cielo_del_dia_y_neblina():
    assert snapshot.cielo_del_dia(_dia([45, 45, 3, 3, 2] + [1] * 19)) == 1      # 2 h de neblina: manda el resto
    assert snapshot.cielo_del_dia(_dia([45] * 8 + [3] * 16)) == 45              # neblina buena parte del día
    assert snapshot.cielo_del_dia(_dia([45] * 10 + [61] * 3 + [3] * 11), 1.0) == 80   # la lluvia manda sobre la neblina
    assert snapshot.cielo_del_dia([]) is None


def test_cielo_del_dia_no_es_el_peor_momento():
    # una hora de llovizna de madrugada en un día de sol: chubascos débiles, no "Lluvia"
    assert snapshot.cielo_del_dia(_dia([51] + [0] * 23), 0.3) == 80
    # día lluvioso: ≥ 6 h o ≥ 5 mm → lluvia, con la intensidad del total
    assert snapshot.cielo_del_dia(_dia([61] * 8 + [3] * 16), 3.0) == 63
    assert snapshot.cielo_del_dia(_dia([63] * 3 + [3] * 21), 12.0) == 65
    assert snapshot.cielo_del_dia(_dia([61] * 2 + [3] * 22), 1.2) == 80
    # solo llovizna → llovizna
    assert snapshot.cielo_del_dia(_dia([53] * 7 + [3] * 17), 1.0) == 51
    # día seco: nubosidad media de las horas de luz (la madrugada nublada no cuenta)
    nubes = [100] * 8 + [10] * 12 + [100] * 4
    assert snapshot.cielo_del_dia(_dia([3] * 8 + [0] * 12 + [3] * 4, nubes)) == 0
    assert snapshot.cielo_del_dia(_dia([2] * 24, [50] * 24)) == 2
    assert snapshot.cielo_del_dia(_dia([1] * 24, [25] * 24)) == 1
    # sin horas de lluvia pero con ≥ 40 % en el día: chubascos débiles (el ícono no contradice el %)
    assert snapshot.cielo_del_dia(_dia([1] * 24, [20] * 24), 0.0, 45) == 80
    assert snapshot.cielo_del_dia(_dia([1] * 24, [20] * 24), 0.0, 35) == 1
    # tormenta y nieve mandan
    assert snapshot.cielo_del_dia(_dia([95] + [61] * 10 + [3] * 13), 8.0) == 95
    assert snapshot.cielo_del_dia(_dia([73] * 3 + [3] * 21)) == 73


def test_probabilidad_calibrada():
    # Media ICON + ECMWF de 90 % (calibración del 2026-11-28, §12): todos los modelos con 0,5 mm ~37 %, con
    # 3 mm ~56 %; si casi ninguno llueve, ~6 %.
    assert 33 < snapshot.probabilidad_calibrada(90, [0.5] * 5) < 40
    assert 52 < snapshot.probabilidad_calibrada(90, [3.0] * 5) < 60
    assert 3 < snapshot.probabilidad_calibrada(90, [0.5, 0, 0, 0, 0]) < 9
    assert snapshot.probabilidad_calibrada(10, [0] * 5) < 5
    sube = [snapshot.probabilidad_calibrada(p, [0.3, 0.3, 0.0, 0.0, 0.0]) for p in (10, 30, 50, 70, 90)]
    assert sube == sorted(sube)                                       # monótona en la probabilidad de los modelos
    assert snapshot.probabilidad_calibrada(None, [0.3] * 5) is None
    assert snapshot.probabilidad_calibrada(40, [0.3, 0.3, 0.3]) != snapshot.probabilidad_calibrada(40, [0.3] * 5)


def test_probabilidad_del_dia():
    assert snapshot.probabilidad_del_dia([50, 50, 50, 50]) == pytest.approx(100 * (1 - (0.5 ** 4) ** 0.5))   # 75 %
    assert snapshot.probabilidad_del_dia([5] * 24) > max([5] * 24)    # varias horas suman
    assert snapshot.probabilidad_del_dia([80] + [0] * 23) == 80        # nunca menos que la hora más probable
    assert snapshot.probabilidad_del_dia([0.3] * 21) == pytest.approx(0.3)   # horas en "0 %": el día no suma 10 %
    assert snapshot.probabilidad_del_dia([None, None]) is None


def test_proxima_lluvia_consenso_y_rango_entre_modelos():
    t0 = NOW.replace(minute=0)
    h = lambda n: t0 + timedelta(hours=n)
    rows = []
    for m, empieza in (("icon", 6), ("ecmwf", 3), ("gfs", 5), ("ukmo", 9)):
        rows += [(m, h(n), {"precipitacion": 1.0 if n >= empieza else 0.0}) for n in range(12)]
    rows += [("jma", h(n), {"precipitacion": 0.0}) for n in range(12)]
    hours = {h(n): {"estado_cielo": 63 if 5 <= n <= 8 else 3} for n in range(12)}
    p = snapshot.proxima_lluvia(rows, hours, t0)
    assert p["modelos"] == 5 and p["modelos_con_lluvia"] == 4
    assert p["desde"] == snapshot._iso_local(h(3)) and p["hasta"] == snapshot._iso_local(h(9))
    assert p["inicio"] == snapshot._iso_local(h(5)) and p["fin"] == snapshot._iso_local(h(9))
    secos = [(m, h(n), {"precipitacion": 0.0}) for m in ("icon", "ecmwf") for n in range(12)]
    assert snapshot.proxima_lluvia(secos, {h(n): {"estado_cielo": 1} for n in range(12)}, t0) is None


def test_puertos_de_norte_a_sur_con_islas_al_final_de_su_region():
    from climapp_etl.jobs import _puertos_payload
    locs = [{"id": i, "tipo": "puerto", "slug": f"puerto-{n}", "nombre": n, "region": r, "lat": la, "lon": lo, "comuna": None}
            for i, (n, r, la, lo) in enumerate([("Coquimbo", "Coquimbo", -29.9, -71.3), ("Hanga Roa", "Valparaiso", -27.1, -109.4),
                                                ("Valparaíso", "Valparaiso", -33.0, -71.6), ("Arica", "Arica", -18.5, -70.3)])]
    payloads = {l["id"]: {"horas": [], "dias": [], "marino": None} for l in locs}
    orden = [p["nombre"] for p in _puertos_payload(locs, payloads, NOW)["puertos"]]
    assert orden == ["Arica", "Coquimbo", "Valparaíso", "Hanga Roa"]


def test_tormenta_o_nieve_sin_precipitacion_no_se_muestran():
    horas = _horas([0.0, 0.0, 0.0], codigo=95)
    for h in horas.values():
        h["nubosidad"] = 50.0
    snapshot.cielo_por_hora(horas)
    assert all(h["estado_cielo"] == 2 for h in horas.values())      # un solo modelo con tormenta y 0 mm: nubes
    con_lluvia = _horas([1.2, 1.2, 1.2], codigo=95)
    snapshot.cielo_por_hora(con_lluvia)
    assert all(h["estado_cielo"] == 95 for h in con_lluvia.values())
    nieve = _horas([0.0, 0.0, 0.0], codigo=73)
    for h in nieve.values():
        h["nieve"] = 0.4
    snapshot.cielo_por_hora(nieve)
    assert all(h["estado_cielo"] == 73 for h in nieve.values())     # nieve pronosticada: se mantiene


def test_densidad_de_la_neblina():
    def nivel(humedad, viento_ms=None):
        return snapshot.nivel_neblina(snapshot.indice_neblina({"humedad": humedad, "viento_vel": viento_ms}))
    assert nivel(95.0) is None and nivel(97.0) == 1 and nivel(98.5) == 2 and nivel(99.6) == 3
    assert nivel(95.0, 0.5) == 1            # en calma (< 5 km/h) la neblina es más probable y más densa
    assert nivel(97.0, 4.0) is None         # con viento (≥ 10 km/h) se disipa
    assert nivel(None) is None
    t0 = datetime(2026, 11, 20, 3, tzinfo=timezone.utc)
    horas = [(t0 + timedelta(hours=i), {"neblina": n}) for i, n in enumerate([1, 1, 3, 3, 3, 2, None])]
    assert snapshot.neblina_del_dia(horas) == 3
    assert snapshot.neblina_del_dia(horas[:2] + horas[5:]) == 1
    assert snapshot.neblina_del_dia([(t0, {})]) is None


def test_hora_seca_segun_la_nubosidad_calibrada():
    assert [snapshot.nubosidad_calibrada(v) for v in (None, 0, 30, 45, 100)] == [None, 0, 30, 70, 100]
    horas = [snapshot.nubosidad_calibrada(v) for v in range(0, 101, 5)]
    assert horas == sorted(horas)
    for nubes, cielo in ((5, 0), (20, 1), (50, 2), (80, 3)):
        h = _horas([0.0, 0.0], codigo=3, nubosidad=nubes)       # el modelo dice "nublado": manda la nubosidad
        snapshot.cielo_por_hora(h)
        assert {x["estado_cielo"] for x in h.values()} == {cielo}
