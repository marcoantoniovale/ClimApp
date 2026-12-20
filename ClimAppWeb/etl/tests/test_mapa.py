from climapp_etl import mapa

HORAS = [f"2026-12-20T{h:02d}:00-03:00" for h in range(14, 21)]


def test_desfase_igual_que_la_web():
    franjas = {str(h): 0.1 * h for h in range(24)}
    assert mapa.desfase({"franjas": franjas, "por_altura": -0.5}, "2026-12-20T15:00-03:00") == 1.5 - 0.5
    assert mapa.desfase({"franjas": franjas, "perfil": [0.2] * 24}, "2026-12-20T03:00-03:00") == 0.3 + 0.2
    viejo = {"franjas": {"0": 1.0, "1": 2.0, "2": 3.0, "3": 4.0}}               # formato de 4 franjas de 6 h
    assert mapa.desfase(viejo, "2026-12-20T13:00-03:00") == 3.0
    assert mapa.desfase({}, "2026-12-20T13:00-03:00") == 0.0


def test_punto_de_comuna_y_de_localidad():
    curva = {h: (20.0 + i, 2, None) for i, h in enumerate(HORAS)}
    dia = {"estado_cielo": 3, "temperatura_max": 26.04, "temperatura_min": 12.0, "precip_prob": 5, "neblina": None}
    base = mapa.punto_base("quintero", "Quintero", "c", -32.7801, -71.52345, "", HORAS, curva, dia,
                           {"anomalia": -0.8, "hora": "2026-12-20T13:15-03:00"})
    assert base[:6] == ["quintero", "Quintero", "c", -32.7801, -71.5234, ""]
    assert base[6] == [20.0, 21.0, 22.0, 23.0, 24.0, 25.0, 26.0] and base[7] == [2] * 7 and base[8] == 0
    assert base[9] == [3, 26.0, 12.0, 5, None] and base[10] == [-0.8, "2026-12-20T13:15-03:00"]
    lugar = {"nombre": "Loncura", "lat": -32.7862, "lon": -71.5081, "franjas": {str(h): -0.5 for h in range(24)},
             "por_altura": 0.1, "anomalia": 0.3, "hora": "2026-12-20T13:30-03:00"}
    loc = mapa.punto_localidad("loncura", lugar, "quintero", base, HORAS, "2026-12-20T15:00-03:00", None)
    assert loc[:6] == ["loncura", "Loncura", "l", -32.7862, -71.5081, "quintero"]
    assert loc[6][0] == 19.6                                     # 20 − 0,5 + 0,1
    assert loc[9][1] == 25.6 and loc[9][2] == 11.6               # máx./mín. con su desfase
    assert loc[10] == [0.3, "2026-12-20T13:30-03:00"]


def test_punto_sin_dia_ni_anomalia():
    p = mapa.punto_base("x", "X", "p", -33.0, -71.6, "valparaiso", HORAS, {}, None, {})
    assert p[6] == [None] * 7 and p[9] == 0 and p[10] == 0
