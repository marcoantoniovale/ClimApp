# Evaluación de la lluvia (docs/precision-evaluacion.md §12)

1. Datos: `python ../evaluar_lluvia.py --desde AAAA-MM-DD --hasta AAAA-MM-DD --salida DIR` (necesita
   `DATABASE_URL` y red hacia Open-Meteo; en la práctica, desde GitHub Actions). Lluvia medida por los
   pluviógrafos DMC (`observations.precipitacion_1h`) y pronóstico de los 5 modelos (corridas previas de
   Open-Meteo, plazos 0–24 y 24–48 h).
2. Análisis (sin red, con los datos de DIR):
   - `python horaria.py DIR`: regla de la mediana (umbral `LLUVIA_MM`) y confiabilidad de la probabilidad horaria.
   - `python calibrar.py DIR`: ajusta `PROB_CALIBRACION` (validación cruzada octubre ↔ noviembre).
   - `python diaria.py DIR`: probabilidad del día y del resto del día.
   - `python coherencia.py DIR`: ícono del día frente a la probabilidad y a lo medido.
3. Neblina: datos con `python ../evaluar_neblina.py --desde … --hasta … --salida DIR` (METAR de Iowa State + modelos) y
   análisis con `python neblina.py DIR`.
