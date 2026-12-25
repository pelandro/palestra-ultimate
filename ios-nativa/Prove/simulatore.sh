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
# il tema dei dati di prova segue il telefono, così «chiaro» è davvero chiaro
python3 - "$RUNNER_TEMP/dati.json" "$RUNNER_TEMP/dati-seduta.json" <<'PY'
import json, sys
for f in sys.argv[1:]:
    d = json.load(open(f)); imp = next((x for x in d['kv'] if x['id'] == 'settings'), None)
    if imp is None: imp = {'id': 'settings'}; d['kv'].append(imp)
    imp['theme'] = 'auto'; json.dump(d, open(f, 'w'))
PY
sudo -n mdutil -a -i off >/dev/null 2>&1 # niente indicizzazione del Mac durante le prove
xcrun simctl bootstatus "$ID" -b >/dev/null
# un simulatore appena creato riordina iOS per qualche minuto e il Mac non risponde più: si comincia quando si è calmato (al massimo 6 minuti)
carico() { sysctl -n vm.loadavg | tr ',' '.' | awk '{print int($2)}'; }
for i in $(seq 1 24); do L=$(carico); [ "$L" -lt 15 ] && break; [ $((i % 6)) = 1 ] && { echo "carico $L, aspetto. Chi lavora:"; ps -Aro %cpu,comm | head -9 | sed 's#/.*/##'; }; sleep 15; done; echo "comincio con carico $(carico)"
xcrun simctl ui "$ID" appearance $ASPETTO
xcrun simctl status_bar "$ID" override --time 9:41 --batteryState charged --batteryLevel 100
export TEST_RUNNER_FOTO="$F" TEST_RUNNER_SERIE="$GIRO" TEST_RUNNER_DATI="$RUNNER_TEMP/dati.json" TEST_RUNNER_DATI_SEDUTA="$RUNNER_TEMP/dati-seduta.json"
[ -n "$TESTO" ] && export TEST_RUNNER_TESTO="$TESTO"
prova() { xcodebuild test-without-building -xctestrun "$(ls "$RUNNER_TEMP"/dd/Build/Products/*.xctestrun | head -1)" -destination "id=$ID" -only-testing:"ProveInterfaccia/$PROVE" > "$F/$GIRO.log" 2>&1; }
# se l'app occupa a lungo il processore si guarda che cosa sta facendo (al massimo 6 volte)
( N=0; ALTO=0; mkdir -p "$F/campioni"; while [ $N -lt 6 ]; do sleep 2; P=$(pgrep -nx Palestra) || { ALTO=0; continue; }
  C=$(ps -o %cpu= -p "$P" | tr ',' '.' | cut -d. -f1 | tr -d ' '); if [ "${C:-0}" -ge 75 ]; then ALTO=$((ALTO+1)); else ALTO=0; fi
  if [ $ALTO -ge 2 ]; then N=$((N+1)); ALTO=0; date -u +"%T cpu $C" > "$F/campioni/$GIRO-$N.txt"; uptime >> "$F/campioni/$GIRO-$N.txt"; sample "$P" 1 -mayDie >> "$F/campioni/$GIRO-$N.txt" 2>/dev/null; fi; done ) & GUARDA=$!
prova; ESITO=$?
# solo se il simulatore non si è avviato (nessuna prova partita) si ritenta: una prova fallita non si ripete mai
if [ $ESITO -ne 0 ] && ! grep -q "^Test Case .* started" "$F/$GIRO.log"; then echo "Il simulatore non era pronto: riprovo."; sleep 20; prova; ESITO=$?; fi
kill $GUARDA 2>/dev/null; echo "carico del Mac: $(uptime)"
xcrun simctl spawn "$ID" log show --last 40m --style compact --predicate 'subsystem == "it.palestraultimate.app" OR (process == "PalestraWidget" AND messageType >= 16)' > "$F/$GIRO-registro.log" 2>/dev/null; grep -v "^Timestamp" "$F/$GIRO-registro.log" | tail -25 | cut -c1-260
cp -r "$HOME/Library/Logs/DiagnosticReports" "$F/arresti" 2>/dev/null
grep -E "Test Case .*(passed|failed)|error:|ACCESSIBILITA|VUOTA|Fatal error|crashed" "$F/$GIRO.log" | sort -u | cut -c1-300 | head -80
exit $ESITO
