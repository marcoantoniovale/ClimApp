import json
from datetime import datetime, timezone
from pathlib import Path

import pytest

from climapp_etl import open_meteo
from climapp_etl.open_meteo import MinuteBudget, Point, call_weight

FIXTURES = Path(__file__).parent / "fixtures" / "open_meteo"


@pytest.fixture(scope="module")
def response():
    # 2 puntos × 3 modelos × 8 variables × 7 días (spike del 2026-10-01).
    return json.loads((FIXTURES / "forecast_3modelos_2puntos.json").read_text(encoding="utf-8"))


def test_filas_por_modelo_y_hora(response):
    # El fixture trae GFS, ECMWF e ICON; ClimApp usa solo ICON y GFS (complementario).
    rows = list(open_meteo.rows(response[0], open_meteo.VARIABLES))
    assert len(rows) == 2 * 168
    assert {m for m, _, _ in rows} == {"gfs", "icon"}
    model, valid_time, values = rows[0]
    assert valid_time == datetime(2026, 10, 1, 0, tzinfo=timezone.utc)
    assert set(values) == set(open_meteo.COLUMNS)          # las capas de nubes quedan resumidas en nubosidad


def test_variables_ausentes_quedan_nulas(response):
    # El fixture no pide weather_code ni uv_index: deben quedar en None, sin romper.
    _, _, values = next(open_meteo.rows(response[0], open_meteo.VARIABLES))
    assert values["estado_cielo"] is None and values["indice_uv"] is None
    assert values["temperatura"] is not None and values["presion"] > 900


def test_nubosidad_efectiva_y_punto_de_rocio():
    assert open_meteo.nubosidad_efectiva(0, 0) == pytest.approx(0)
    assert open_meteo.nubosidad_efectiva(100, 0) == pytest.approx(100)
    assert open_meteo.nubosidad_efectiva(50, 50) == pytest.approx(75)
    assert open_meteo.nubosidad_efectiva(None, None) is None
    assert open_meteo.punto_de_rocio(20, 50) == pytest.approx(9.3, abs=0.1)
    assert open_meteo.punto_de_rocio(20, 100) == pytest.approx(20)
    assert open_meteo.punto_de_rocio(20, None) is None


def test_icon_y_ecmwf_no_gastan_mas_cuota():
    assert len(open_meteo.MODEL_VARIABLES["ecmwf"]) <= 10       # más de 10 variables cuentan como llamadas extra
    assert len(open_meteo.MODEL_VARIABLES["icon"]) <= 14
    assert not set(open_meteo.CAPAS_NUBES) & set(open_meteo.COLUMNS)


def test_horas_sin_datos_se_omiten():
    data = {"hourly": {"time": ["2026-10-01T00:00", "2026-10-01T01:00"],
                       "temperature_2m_gfs_seamless": [10.0, None]}}
    rows = list(open_meteo.rows(data, {"temperature_2m": "temperatura"}))
    assert [(m, t.hour) for m, t, _ in rows] == [("gfs", 0)]


def test_peso_de_llamadas():
    assert call_weight(1, 8, 1, 7) == 1                        # ≤ 10 variables
    assert call_weight(50, 11, 3, 7) == pytest.approx(165)     # 33 variables → 3,3 por punto
    assert call_weight(10, 7, 3, 3) == pytest.approx(21)


def test_fetch_en_lotes_y_alineado():
    points = [Point(i, -33.0 - i / 100, -71.0) for i in range(120)]
    calls = []

    def fake_get_json(url, params):
        n = len(params["latitude"].split(","))
        calls.append(n)
        return [{"hourly": {"time": []}} for _ in range(n)]

    budget = MinuteBudget(per_minute=10_000)
    result = open_meteo.fetch(points, open_meteo.VARIABLES, 7, budget=budget, get_json=fake_get_json)
    assert calls == [50, 50, 20]
    assert [p.key for p, _ in result] == list(range(120))


def test_fetch_falla_si_la_respuesta_no_calza():
    with pytest.raises(RuntimeError):
        open_meteo.fetch([Point(1, -33, -71), Point(2, -34, -71)], open_meteo.VARIABLES, 7,
                         budget=MinuteBudget(per_minute=10_000), get_json=lambda url, params: [{}])


def test_presupuesto_por_minuto_espera():
    clock = {"t": 0.0}
    sleeps = []

    def sleep(seconds):
        sleeps.append(seconds)
        clock["t"] += seconds

    budget = MinuteBudget(per_minute=500, clock=lambda: clock["t"], sleep=sleep)
    budget.acquire(300)
    budget.acquire(300)          # supera 500 en la misma ventana → espera ~60 s
    assert len(sleeps) == 1 and 59 < sleeps[0] < 62


def test_ultima_corrida_por_modelo():
    from datetime import datetime, timezone

    ts = lambda h: datetime(2026, 10, 1, h, tzinfo=timezone.utc).timestamp()
    meta = {
        "ncep_gfs013": {"last_run_initialisation_time": ts(12), "last_run_availability_time": ts(17)},
        "ncep_gfs025": {"last_run_initialisation_time": ts(6), "last_run_availability_time": ts(19)},
        "ecmwf_ifs": {"last_run_initialisation_time": ts(12), "last_run_availability_time": ts(20)},
        "dwd_icon": {"last_run_initialisation_time": ts(18), "last_run_availability_time": ts(21)},
    }
    runs = open_meteo.latest_runs(get_json=lambda url, **kw: meta[url.split("/data/")[1].split("/")[0]])
    assert runs["gfs"].init.hour == 12          # la más nueva entre GFS 0.13° y 0.25°
    assert runs["icon"].init.hour == 18 and runs["icon"].available.hour == 21
    assert runs["ecmwf"].init.hour == 12


def test_fetch_solo_los_modelos_pedidos():
    params = {}

    def fake(url, p):
        params.update(p)
        return [{"hourly": {"time": []}}]

    open_meteo.fetch([Point(1, -33, -71)], open_meteo.VARIABLES, 7, models=["icon"],
                     budget=MinuteBudget(per_minute=10_000), get_json=fake)
    assert params["models"] == "icon_seamless"


def test_respuesta_de_un_solo_modelo_sin_sufijo():
    data = {"hourly": {"time": ["2026-10-01T00:00"], "temperature_2m": [12.5], "freezing_level_height": [3800.0]}}
    rows = list(open_meteo.rows(data, open_meteo.MODEL_VARIABLES["icon"], models=["icon"]))
    assert len(rows) == 1
    model, _, values = rows[0]
    assert model == "icon" and values["temperatura"] == 12.5 and values["isoterma_0"] == 3800.0


def test_altura_solo_si_todo_el_lote_la_trae():
    from climapp_etl.open_meteo import _elevation_param
    assert _elevation_param([Point(1, -32.8, -70.1, 2900), Point(2, -35.1, -70.5, 2505)]) == {"elevation": "2900,2505"}
    assert _elevation_param([Point(1, -32.8, -70.1, 2900), Point(2, -33.4, -70.6)]) == {}
