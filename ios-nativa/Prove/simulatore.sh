#!/bin/bash
# Un giro di prove di interfaccia nel simulatore: flussi | scuro | chiaro | grande (testo grande, iPhone piccolo).
set -u
GIRO="$1"; F="$RUNNER_TEMP/foto"; mkdir -p "$F"
telefono() { xcrun simctl list devices available -j | python3 -c "
import json, sys
d = json.load(sys.stdin)['devices']; fine = sys.argv[1]
t = [x for k, v in sorted(d.items(), reverse=True) if 'iOS' in k for x in v if x['name'].startswith('iPhone') and x['name'].endswith(fine)]
print(t[0]['name'], file=sys.stderr); print(t[0]['udid'])" "$1"; }
ASPETTO=dark; TESTO=""; ID=$(telefono ' Pro')
case "$GIRO" in
  flussi) PROVE="Flussi" ;;
  chiaro) PROVE="Schermate/testTutte"; ASPETTO=light ;;
  grande) PROVE="Schermate/testTutte"; TESTO=UICTContentSizeCategoryAccessibilityL; ID=$(telefono 'e') ;;
  *) PROVE="Schermate" ;;
esac
xcrun simctl bootstatus "$ID" -b >/dev/null; xcrun simctl ui "$ID" appearance $ASPETTO
xcrun simctl status_bar "$ID" override --time 9:41 --batteryState charged --batteryLevel 100
export TEST_RUNNER_FOTO="$F" TEST_RUNNER_SERIE="$GIRO" TEST_RUNNER_DATI="$RUNNER_TEMP/dati.json" TEST_RUNNER_DATI_SEDUTA="$RUNNER_TEMP/dati-seduta.json"
[ -n "$TESTO" ] && export TEST_RUNNER_TESTO="$TESTO"
xcodebuild test-without-building -xctestrun "$(ls "$RUNNER_TEMP"/dd/Build/Products/*.xctestrun | head -1)" -destination "id=$ID" -only-testing:"ProveInterfaccia/$PROVE" > "$F/$GIRO.log" 2>&1
ESITO=$?
grep -E "Test Case .*(passed|failed)|error:|ACCESSIBILITA|Fatal error|crashed" "$F/$GIRO.log" | sort -u | cut -c1-300 | head -80
exit $ESITO
