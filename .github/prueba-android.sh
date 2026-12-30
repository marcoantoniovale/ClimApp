#!/usr/bin/env bash
# Prueba temporal en el emulador: instala, da una ubicación, agrega el widget y toma capturas.
set -x
mkdir -p capturas
cap() { adb exec-out screencap -p > "capturas/$1.png"; }
tocar() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml ui.xml >/dev/null 2>&1
  cp ui.xml "capturas/ui-$(date +%s).xml"
  local c
  c=$(python3 - "$@" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
nodos = list(ET.parse("ui.xml").getroot().iter("node"))
for buscado in sys.argv[1:]:
    for n in nodos:
        if buscado.lower() in (n.get("text") or "").lower() and n.get("bounds"):
            x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
            print((x1 + x2) // 2, (y1 + y2) // 2); sys.exit(0)
sys.exit(1)
PY
) || return 1
  adb shell input tap $c
}
# El launcher del emulador a veces no responde recién encendido: esperar y cerrar el aviso ("Wait").
sleep 25; for i in 1 2 3; do tocar "Wait" && sleep 5; done
adb shell input keyevent KEYCODE_HOME; sleep 3
adb shell settings put secure location_mode 3
adb shell cmd location set-location-enabled true
# Sin la bienvenida de Chrome (solo en el emulador).
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb install -r ClimApp.apk
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION; do adb shell pm grant cl.climapp.app android.permission.$p; done
adb shell cmd location providers add-test-provider gps 2>/dev/null
adb shell cmd location providers set-test-provider-enabled gps true 2>/dev/null
for i in 1 2 3; do adb emu geo fix -71.5081 -32.7862; adb shell cmd location providers set-test-provider-location gps --location -32.7862,-71.5081 2>/dev/null; sleep 2; done
adb shell am start -n cl.climapp.app/.ConfigActivity; sleep 6; cap 1-config
tocar "Agregar el widget"; sleep 10; cap 2-dialogo
tocar "Add to home screen" "Add automatically" "ADD TO HOME" "Agregar" "Add" ; sleep 6; cap 3-tras-agregar
adb shell am start -n cl.climapp.app/.ConfigActivity; sleep 4
tocar "Listo"; sleep 2
adb shell input keyevent KEYCODE_HOME; sleep 2
adb shell am broadcast -n cl.climapp.app/.ClimaWidget -a cl.climapp.app.RENOVAR
adb shell input keyevent KEYCODE_HOME
for i in $(seq 1 6); do adb emu geo fix -71.5081 -32.7862; sleep 10; done
cap 4-inicio
adb shell input swipe 900 1200 150 1200 300; sleep 3; cap 4b-pagina2
adb shell input swipe 150 1200 900 1200 300; sleep 2
# Renovar tocando la hora de actualización no es necesario: el atajo ya programó la tarea.
adb shell am start -W -a android.intent.action.VIEW -d "https://climapp-chile.vercel.app/lugar/quintero/loncura" cl.climapp.app; sleep 20; cap 5-app
adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell input swipe 900 1200 150 1200 300; sleep 3; cap 6-pagina2-final
# Agrandar el widget (mantener pulsado y arrastrar el borde inferior) para ver el diseño 4×3.
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml ui.xml >/dev/null 2>&1
B=$(python3 -c "
import re, xml.etree.ElementTree as ET
for n in ET.parse('ui.xml').getroot().iter('node'):
    if n.get('resource-id') == 'cl.climapp.app:id/raiz':
        print(*map(int, re.findall(r'\\d+', n.get('bounds')))); break")
echo "widget: $B"
if [ -n "$B" ]; then
  set -- $B; cx=$(( ($1 + $3) / 2 )); cy=$(( ($2 + $4) / 2 ))
  adb shell input swipe $cx $cy $cx $cy 1200; sleep 2; cap 7-redimensionar
  adb shell input swipe $cx $(( $4 + 8 )) $cx $(( $4 + 330 )) 1500; sleep 2
  adb shell input swipe $cx $(( $4 + 2 )) $cx $(( $4 + 330 )) 1500; sleep 2
  adb shell input keyevent KEYCODE_BACK; sleep 4; cap 8-grande
fi
adb shell dumpsys appwidget > capturas/appwidget.txt
adb logcat -d > capturas/logcat-completo.txt
grep -iE "ClimAppWidget|climapp|AndroidRuntime|FATAL|Pin" capturas/logcat-completo.txt | tail -300 > capturas/logcat.txt
exit 0
