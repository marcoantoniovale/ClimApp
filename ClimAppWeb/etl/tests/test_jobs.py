from datetime import datetime, timedelta, timezone

from climapp_etl.jobs import NO_FATALES, espera_tras_falla

AHORA = datetime(2026, 11, 28, 5, 0, tzinfo=timezone.utc)
HACE = lambda **kw: AHORA - timedelta(**kw)  # noqa: E731


def test_tras_una_falla_el_catalogo_sinca_espera_24_h():
    # último éxito hace 6 semanas, último intento (fallido) hace 1 h: no se reintenta cada hora
    assert espera_tras_falla("sinca_catalogo", HACE(days=42), HACE(hours=1), AHORA)
    assert espera_tras_falla("sinca_catalogo", None, HACE(hours=23), AHORA)
    assert not espera_tras_falla("sinca_catalogo", HACE(days=42), HACE(hours=24), AHORA)


def test_sin_falla_reciente_no_espera():
    assert not espera_tras_falla("sinca_catalogo", HACE(days=8), HACE(days=8), AHORA)   # el último intento fue el éxito
    assert not espera_tras_falla("sinca_catalogo", None, None, AHORA)                   # nunca corrió
    assert not espera_tras_falla("dmc_obs", HACE(days=1), HACE(hours=1), AHORA)        # job sin espera


def test_solo_el_sinca_es_complementario():
    assert NO_FATALES == {"sinca_catalogo", "sinca_obs"}
