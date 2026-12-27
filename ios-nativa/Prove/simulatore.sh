#!/bin/bash
# Prove di interfaccia nel simulatore, un giro dopo l'altro sullo stesso telefono (si avvia una volta sola).
# Uso: simulatore.sh flussi scuro chiaro grande
#   flussi  i percorsi con i tocchi        scuro   ogni schermata, accessibilità, primo avvio
#   chiaro  le schermate principali e l'analisi di un video        grande  le stesse, con il testo grande
set -u
F="$RUNNER_TEMP/foto"; mkdir -p "$F/campioni"; ESITO=0
ID=$(xcrun simctl list devices available -j | python3 -c "
import json, sys
d = json.load(sys.stdin)['devices']
print([x['udid'] for k, v in sorted(d.items(), reverse=True) if 'iOS' in k for x in v if x['name'].startswith('iPhone') and x['name'].endswith(' Pro')][0])")
# il tema dei dati di prova segue il telefono, così «chiaro» è davvero chiaro
python3 - "$RUNNER_TEMP/dati.json" "$RUNNER_TEMP/dati-seduta.json" "$RUNNER_TEMP/dati-velocita.json" <<'PY'
import json, sys
for f in sys.argv[1:]:
    d = json.load(open(f)); imp = next((x for x in d['kv'] if x['id'] == 'settings'), None)
    if imp is None: imp = {'id': 'settings'}; d['kv'].append(imp)
    imp['theme'] = 'auto'; json.dump(d, open(f, 'w'))
PY
sudo -n mdutil -a -i off >/dev/null 2>&1 # niente indicizzazione del Mac durante le prove
xcrun simctl bootstatus "$ID" -b >/dev/null
# un simulatore appena creato riordina iOS e per un po' il Mac non risponde: si comincia quando si è calmato, al massimo dopo 4 minuti
carico() { sysctl -n vm.loadavg | tr ',' '.' | awk '{print int($2)}'; }
for i in $(seq 1 24); do L=$(carico); [ "$L" -lt 25 ] && break; [ $((i % 8)) = 1 ] && { echo "carico $L, aspetto. Chi lavora:"; ps -Aro %cpu,comm | head -8 | sed 's#/.*/##'; }; sleep 10; done; echo "comincio con carico $(carico)"
xcrun simctl status_bar "$ID" override --time 9:41 --batteryState charged --batteryLevel 100
export TEST_RUNNER_FOTO="$F" TEST_RUNNER_DATI="$RUNNER_TEMP/dati.json" TEST_RUNNER_DATI_SEDUTA="$RUNNER_TEMP/dati-seduta.json" TEST_RUNNER_DATI_VELOCITA="$RUNNER_TEMP/dati-velocita.json"

for GIRO in "$@"; do
  ASPETTO=dark; PROVE=Schermate; unset TEST_RUNNER_TESTO TEST_RUNNER_PRINCIPALI
  case "$GIRO" in
    flussi) PROVE=Flussi ;;
    chiaro) PROVE="Schermate/testTutte Schermate/testAnalisi"; ASPETTO=light; export TEST_RUNNER_PRINCIPALI=si ;;
    grande) PROVE="Schermate/testTutte Schermate/testAnalisi"; export TEST_RUNNER_PRINCIPALI=si TEST_RUNNER_TESTO=UICTContentSizeCategoryAccessibilityL ;;
  esac
  export TEST_RUNNER_SERIE="$GIRO"; xcrun simctl ui "$ID" appearance $ASPETTO; INIZIO=$(date +%s)
  # se l'app occupa a lungo il processore si guarda che cosa sta facendo (al massimo 3 volte)
  ( N=0; ALTO=0; while [ $N -lt 3 ]; do sleep 3; P=$(pgrep -nx Palestra) || { ALTO=0; continue; }
    C=$(ps -o %cpu= -p "$P" | tr ',' '.' | cut -d. -f1 | tr -d ' '); if [ "${C:-0}" -ge 80 ]; then ALTO=$((ALTO+1)); else ALTO=0; fi
    if [ $ALTO -ge 3 ]; then N=$((N+1)); ALTO=0; date -u +"%T cpu $C" > "$F/campioni/$GIRO-$N.txt"; uptime >> "$F/campioni/$GIRO-$N.txt"; sample "$P" 1 -mayDie >> "$F/campioni/$GIRO-$N.txt" 2>/dev/null; fi; done ) & GUARDA=$!
  prova() { xcodebuild test-without-building -xctestrun "$(ls "$RUNNER_TEMP"/dd/Build/Products/*.xctestrun | head -1)" -destination "id=$ID" $(printf -- "-only-testing:ProveInterfaccia/%s " $PROVE) > "$F/$GIRO.log" 2>&1; }
  prova; E=$?
  # solo se il simulatore non si è avviato (nessuna prova partita) si ritenta: una prova fallita non si ripete mai
  if [ $E -ne 0 ] && ! grep -q "^Test Case .* started" "$F/$GIRO.log"; then echo "Il simulatore non era pronto: riprovo."; sleep 20; prova; E=$?; fi
  kill $GUARDA 2>/dev/null; [ $E -ne 0 ] && ESITO=1
  echo "== $GIRO: $([ $E = 0 ] && echo superato || echo FALLITO) in $(( $(date +%s) - INIZIO )) s, $(uptime | sed 's/.*load/load/')"
  grep -E "Test Case .*(passed|failed)|error:|ACCESSIBILITA|VUOTA|ATTESA|VELOCITÀ|CONSIGLIO|DISCO|Fatal error|crashed" "$F/$GIRO.log" | sort -u | cut -c1-300 | head -60
done
xcrun simctl spawn "$ID" log show --last 60m --style compact --predicate 'subsystem == "it.palestraultimate.app" OR ((process == "linkd" OR process == "SpringBoard" OR process == "chronod" OR process == "liveactivitiesd") AND eventMessage CONTAINS[c] "SaltaRecupero")' > "$F/registro.log" 2>/dev/null; grep -E "ripartita|pulsanti|error" "$F/registro.log" | tail -25 | cut -c1-200
cp -r "$HOME/Library/Logs/DiagnosticReports" "$F/arresti" 2>/dev/null
exit $ESITO
