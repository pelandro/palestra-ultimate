#!/bin/bash
# Lancia le prove di interfaccia nel simulatore. SOLO=Schermate/testTutte limita le prove; TELEFONO sceglie il modello.
set -u
F="$RUNNER_TEMP/foto"; mkdir -p "$F"; TUTTO=0
telefono() { xcrun simctl list devices available -j | python3 -c "
import json, sys
d = json.load(sys.stdin)['devices']; n = sys.argv[1]
t = [x['udid'] for k, v in sorted(d.items(), reverse=True) if 'iOS' in k for x in v if x['name'] == n or (n == 'Pro' and x['name'].startswith('iPhone') and x['name'].endswith(' Pro'))]
print(t[0] if t else '')" "$1"; }
giro() { # nome della serie, telefono, aspetto, testo, prove…
  local nome="$1" id="$2" aspetto="$3" testo="$4"; shift 4
  xcrun simctl bootstatus "$id" -b >/dev/null; xcrun simctl ui "$id" appearance "$aspetto"; xcrun simctl status_bar "$id" override --time 9:41 --batteryState charged --batteryLevel 100
  local solo=(); for p in "$@"; do solo+=("-only-testing:ProveInterfaccia/$p"); done
  TEST_RUNNER_FOTO="$F" TEST_RUNNER_SERIE="$nome" TEST_RUNNER_DATI="$RUNNER_TEMP/dati.json" TEST_RUNNER_DATI_SEDUTA="$RUNNER_TEMP/dati-seduta.json" ${testo:+env TEST_RUNNER_TESTO="$testo"} \
    xcodebuild test-without-building -project Palestra.xcodeproj -scheme Palestra -derivedDataPath "$RUNNER_TEMP/dd" -destination "id=$id" "${solo[@]}" > "$F/$nome.log" 2>&1 || TUTTO=1
  echo "== $nome"; grep -E "Test Case .*(passed|failed)|error:|ACCESSIBILITA|Fatal error|crash" "$F/$nome.log" | sort -u | head -60
}
PRO=$(telefono Pro)
if [ -n "${SOLO:-}" ]; then giro scuro "$PRO" dark "" $SOLO; else
  giro scuro "$PRO" dark "" Flussi Schermate
  giro chiaro "$PRO" light "" Schermate/testTutte
  giro grande "$PRO" dark UICTContentSizeCategoryAccessibilityL Schermate/testTutte
fi
exit $TUTTO
