// Schermata della seduta: inserimento rapido delle serie, salvataggio a ogni tocco, timer di recupero.
import { scegliSostituto } from './sostituisci.js';
import { MOTIVI_SOSTITUZIONE } from '../core/sostituzione.js';
import { applicaVariazioni } from '../core/progressione.js';
import { ritmoDi } from '../core/isometrie.js';
import { h, icon, openSheet, askConfirm, toast, badge, sheetBar, segmented, chooseAction, empty, apriInfo, list, cell } from './kit.js';
import { replace } from './dom.js';
import { addSet, updateSet, removeSet, replaceEntry, doneSetsOf, visibleSets, autoBodyweightPatch, elapsedMs, propagateLoad } from '../core/workout.js';
import { lastPerformance, kgFmt, numeroIt, righePreviste, countedSets, isWrittenLoad } from '../core/calc.js';
import { unitaSerie, unitaDi, unitaFatta, addCoppia, addRiscaldamento, riscaldamentoPossibile, conteggioSerie, conteggioSeduta, testoCoppia, latiDiversi } from '../core/lati.js';
import { describePlan, newPrescription } from '../core/programs.js';
import { formatDate, dateStr } from '../core/dates.js';
import { entryFor } from '../data/sessione.js';
import { creaEmergenza } from './emergenza.js';
import { indicazioneFase, FASI } from '../core/fase.js';
import { sequenzaSerie, compagno, recuperoDelGiro, normalizzaRighe } from '../core/superset.js';
import { tocco, conferma, compare, vibra, riduci, segnale } from './movimento.js';
import { avvisoRecuperoNativo, annullaAvvisoRecupero } from './piattaforma.js';
import { aggiornaSchermoBlocco, chiudiSchermoBlocco, valoriSerie } from './schermoBlocco.js';
import { serieDaFare, postoSerie } from '../core/schermoBlocco.js';
import { allineaSalute } from './salute.js';
import { restMini } from './restmini.js';
import { schermoAcceso } from './schermo.js';
import { spiegaProposta, spiegaCorrezione } from './programmazione.js';
import { correzioneOggi, annullaCorrezione } from '../core/correzioneSerie.js';
import { setText, serieRaggruppate, effortText, showExercise, undoToast } from './comuni.js';
import { pickExercise } from './elencoEsercizi.js';
import { preferitiPerSostituzione } from '../core/alternative.js';
import { nonProporre } from '../core/memoria.js';
import { usaDischi, dischiPerLato, testoDischi, normalizzaDischi, BARRA_PREDEFINITA, DISCHI_PREDEFINITI } from '../core/dischi.js';
import { rampaRiscaldamento } from '../core/rampa.js';
import { p as par } from '../core/parametri.js';
import { caricoLeggero } from '../core/serieDiverse.js';
import { pianoTempo, applicaTempo, unitaLasciata } from '../core/tempoRimasto.js';
import { faseDelGiorno, FASI_SENZA_AUMENTI } from '../core/fase.js';
import { rigaObiettivo, testoSerie } from './sedutaObiettivo.js';
import { scriviObiettivo } from '../core/obiettivoSerie.js';
import { apriRecupero } from './sedutaRecupero.js';
import { workoutRecords } from '../core/tendenze.js';
import { anello } from './anelli.js';
import { apriEsito, riepilogoSeduta, rigaEsercizioChiuso } from './sedutaFine.js';
import { passoPer, unitaCarico, cambiaManubri, MANUBRI_DA_DIRE } from '../core/carichi.js';
import { domandaInsolita } from '../core/normalizza.js';
import { ruoloDi } from '../core/catalog.js';

const nowIso = () => new Date().toISOString();
const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};

// Suono di fine recupero: l'audio va «sbloccato» da un tocco (iPhone), lo fa «Fatta».
let audio = null;
function unlockAudio() {
  try {
    audio = audio || new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}
function beep() {
  if (!audio) return;
  try {
    const t = audio.currentTime;
    for (const [i, f] of [[0, 880], [0.22, 1175]]) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i);
      g.gain.exponentialRampToValueAtTime(0.25, t + i + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i + 0.18);
      o.connect(g).connect(audio.destination);
      o.start(t + i);
      o.stop(t + i + 0.2);
    }
  } catch { /* il suono è facoltativo */ }
}

// Scritture della seduta in coda, condivise tra un'apertura e l'altra della schermata: uscendo e rientrando subito, la seduta
// si rilegge solo dopo che le scritture già partite sono finite (altrimenti si leggerebbe uno stato vecchio e la scrittura
// successiva cancellerebbe quella ancora in corso).
let codaSalvataggi = Promise.resolve();
const emergenza = creaEmergenza();

export async function view(ctx, { id }) {
  const { repo, app } = ctx;
  await codaSalvataggi;
  let w = await repo.getWorkout(id);
  // un salvataggio fallito ha lasciato una copia più recente (ui/emergenza.js): si riparte da lì, o il primo salvataggio riuscito la butterebbe via
  const copia = emergenza.leggi();
  const daCopia = !!(w && copia && copia.seduta.id === id && !(w.updatedAt >= copia.salvataIl));
  if (daCopia) w = copia.seduta;
  if (!w) {
    return h('div', { class: 'page' }, h('div', { class: 'nav solid' }, h('div', { class: 'left' }, h('a', { class: 'back', href: '#/oggi' }, icon('indietro'), h('span', null, 'Oggi'))), h('div'), h('div')),
      h('div', { class: 'mt-4' }, empty('info', 'Seduta non trovata', 'Questa seduta non esiste più.')));
  }
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const others = (await repo.listWorkouts()).filter((x) => x.id !== w.id);
  const settings = await repo.getSettings();
  app.settings = settings;
  const tempi = await repo.tempi(); // recupero predefinito e ritmo personale, per le durate stimate
  const profiloSeduta = await repo.getProfile();
  const bodyKg = Number(profiloSeduta.pesoKg) || null; // peso corporeo del profilo
  const rpeMode = settings.effort === 'rir' ? 'rir' : 'rpe';
    // bilanciere e dischi dell'utente (Impostazioni → «Bilanciere e dischi»): solo un aiuto visivo sotto il carico
  const barraKg = Number(settings.barraKg) > 0 ? Number(settings.barraKg) : BARRA_PREDEFINITA;
  const dischiKg = normalizzaDischi(settings.dischiKg).length ? normalizzaDischi(settings.dischiKg) : DISCHI_PREDEFINITI;
  // fase rispetto a tornei e partite, calcolata dal calendario: un gettone nella barra, mai un riquadro in più
  const eventiSeduta = await repo.listEvents();
  const faseSeduta = w.status === 'in_corso' ? faseDelGiorno({ today: w.date, events: eventiSeduta, workouts: others }) : null;
  const live = () => w.status === 'in_corso';
  let active = live() ? firstUndone() : null;
  let tick = null;
  let restTick = null;
  let aggiornaTempo = null; // ricalcola il tempo di seduta dagli orari
  let aggiornaRecupero = null; // ricalcola il recupero dagli orari
  // (0.42.0) «Annulla» dopo «Fatta» sta dentro il timer appena partito per qualche secondo, invece di un avviso sopra il timer
  let annullaNelTimer = null; // { rest, testo, fn, fino }
  const DURATA_ANNULLA_MS = 5000; // tempo per correggere un tocco sbagliato (scelta di interfaccia, non decisionale)
  // dopo l'ultima serie «Annulla» sta sotto «Termina la seduta»: un avviso in basso coprirebbe proprio quel pulsante
  let annullaFinale = null; // () => void
  // dopo l'ultima serie di un esercizio che sale di carico si chiede la fatica, nel recupero (decide la progressione)
  let chiediSforzo = null; // { eid, ids }
  const recordSegnati = new Set(); // esercizi per cui il segnale di record è già partito in questa seduta
  let ultimaUnita = null; // { eid, ids }: la serie appena fatta (nella vista grande del recupero si può segnarne la fatica)
  let vistaRecupero = null;
  let tenuta = null; // conto alla rovescia di una serie a tempo: { uid, eid, passi, i, endsAt, tempoEl, nomeEl }
  let tenutaTick = null;
  let recBtn = null; // pulsante «Avvia il recupero» nella barra
  const extraAperti = new Set(); // serie per cui l'utente ha aperto «Nota e disagio»
  const latiAperti = new Set(); // serie accoppiate (Dx e Sx) di cui l'utente vuole vedere i lati separati

  // Comandi in basso (impostazione «comandiFissi», accesa di default dalla 0.47.0): carico, ripetizioni e «Fatta» della serie in corso stanno fissi in fondo,
  // sempre nello stesso punto; sopra scorre l'elenco. È lo stesso pannello di sempre (stessa logica), cambia solo dove sta.
  // Dx e Sx con valori diversi restano nell'elenco, dove c'è più spazio per i due lati.
  const dockOn = () => live() && settings.comandiFissi !== false;
  const inDock = (u) => dockOn() && !!u && !(u.coppia && (latiAperti.has(u.id) || latiDiversi(u)));
  const rpeAperti = new Set(); // serie per cui l'utente ha aperto la riga della fatica (nel dock è chiusa finché non serve)
  const dockBox = h('div', { class: 'dock-serie', hidden: true, role: 'region', 'aria-label': 'Serie in corso' });

  const root = h('div', { class: 'page' });
  const bar = h('div', { class: 'sessionbar' });
  const summaryBox = h('div');
  const listBox = h('div');
  const foot = h('div');
  const pill = h('div');
  const faseBox = h('div');
  const gettoneFase = () => {
    const f = faseSeduta;
    if (!live() || !f || !FASI_SENZA_AUMENTI.includes(f.fase)) return null;
    const tra = f.giorni === 1 ? 'domani' : `tra ${f.giorni} giorni`;
    const testo = f.fase === 'dopo-torneo' ? 'Dopo la gara' : f.fase === 'torneo' || f.giorni === 0 ? 'Giorno di gara' : `${f.fase === 'vigilia-partita' ? 'Partita' : 'Gara'} ${tra}`;
    return h('button', { class: 'chip gettone-fase', 'aria-label': `${testo}: che cosa significa`, onClick: () => apriInfo(FASI[f.fase], [indicazioneFase(f.fase)]) }, icon('trofeo'), h('span', null, testo), icon('info'));
  };
  root.append(bar, faseBox, summaryBox, listBox, foot);
  // il timer sta fuori dalla pagina: durante l'entrata animata la pagina si sposta, e un elemento fisso al suo interno si sposterebbe con lei
  document.querySelectorAll('body > .restwrap').forEach((n) => n.remove());
  pill.className = 'restwrap';
  document.querySelectorAll('body > .dock-serie').forEach((n) => n.remove());
  if (dockOn()) document.body.append(dockBox); else document.body.append(pill);

  // ---- salvataggio automatico (in coda: l'ordine delle scritture è quello dei tocchi)
  // persist() restituisce una promessa che dice se la scrittura è riuscita: nessun «Salvato» se non lo è.
  let state = { text: 'Salvato', cls: 'ok' };
  const savedEl = h('button', { class: 'saved ok', style: 'background:none;border:0;min-height:40px;padding:0', 'aria-live': 'polite', hidden: true });
  // «Salvato» non si mostra: serve solo quando qualcosa non va («Salvataggio…» che dura, «Non salvato · riprova»). Resta nel DOM per i lettori di schermo.
  const showSaved = () => { savedEl.replaceChildren(state.text); savedEl.className = `saved ${state.cls}`; savedEl.hidden = state.cls === 'ok'; };
  let attesaSalvataggio = null;
  // Sulla schermata di blocco (solo app per iPhone) la seduta segue quella vera: si riscrive dopo ogni cambiamento, a giro finito
  // (quando la serie attiva è già quella nuova), una volta sola anche se i salvataggi sono più di uno.
  let bloccoInAttesa = null;
  function aggiornaBlocco(forza = false) {
    clearTimeout(bloccoInAttesa);
    bloccoInAttesa = setTimeout(() => { if (live()) aggiornaSchermoBlocco(w, { settings, attiva: active, forza }); }, 0);
  }
  function persist() {
    const snapshot = w;
    aggiornaBlocco();
    state = { text: 'Salvataggio…', cls: '' };
    clearTimeout(attesaSalvataggio);
    attesaSalvataggio = setTimeout(() => { if (state.cls === '') showSaved(); }, 800); // se è lento lo dice, altrimenti niente lampeggi
    const esito = codaSalvataggi.then(() => repo.saveWorkout(snapshot)).then(
      (rec) => { w = { ...w, updatedAt: rec.updatedAt }; state = { text: 'Salvato', cls: 'ok' }; showSaved(); emergenza.togli(snapshot.id); mostraAllarme(null); return true; },
      () => { state = { text: 'Non salvato · riprova', cls: 'err' }; showSaved(); mostraAllarme(emergenza.salva(snapshot, nowIso())); return false; },
    );
    codaSalvataggi = esito;
    return esito;
  }
  savedEl.addEventListener('click', () => { if (state.cls === 'err') persist(); });
  // Se l'archivio non risponde nemmeno dopo la riapertura, la seduta è messa da parte (ui/emergenza.js) e si può ricaricare senza
  // perdere nulla. Sta nella barra, sempre visibile. `copiata`: null = tutto a posto, altrimenti se la copia è riuscita.
  const allarme = h('div', { class: 'notice danger allarme-salvataggio', role: 'alert', hidden: true });
  function mostraAllarme(copiata) {
    allarme.hidden = copiata == null;
    if (copiata == null) { allarme.replaceChildren(); return; }
    replace(allarme, icon('attenzione'), h('div', null,
      h('p', null, copiata ? 'L\'archivio del telefono non risponde. Ho messo da parte una copia di questa seduta: ricarica l\'app per salvarla.' : 'L\'archivio del telefono non risponde e non riesco a mettere da parte una copia. Non chiudere l\'app.'),
      h('div', { class: 'row gap-2 mt-2' },
        h('button', { class: 'btn sm gray', onClick: () => persist() }, 'Riprova'),
        copiata ? h('button', { class: 'btn sm gray', onClick: () => location.reload() }, 'Ricarica l\'app') : null)));
  }

  // La prossima serie da fare, nell'ordine di esecuzione: esercizio per esercizio, oppure a giri tra i due esercizi di un superset.
  function firstUndone() { return serieDaFare(w); }
  // La serie in corso con il suo esercizio, la posizione tra le serie di lavoro (`i`) e quella tra i riscaldamenti (`k`): gli stessi numeri
  // con cui si disegna la card.
  function unitaAttiva() {
    const e = w.entries.find((x) => x.sets.some((z) => z.id === active));
    if (!e) return null;
    const unita = unitaSerie(e);
    const u = unita.find((x) => x.righe.some((z) => z.id === active));
    if (!u) return null;
    let lavoro = 0;
    let risc = 0;
    let i = 0;
    let k = 0;
    for (const x of unita) {
      const idx = x.warmup ? lavoro : lavoro++;
      const kk = x.warmup ? ++risc : 0;
      if (x.id === u.id) { i = idx; k = kk; break; }
    }
    return { e, u, i, k, nRisc: unita.filter((x) => x.warmup).length };
  }
  const entryIndex = (eid) => w.entries.findIndex((e) => e.id === eid);
  function mutateEntry(eid, fn) {
    const i = entryIndex(eid);
    const res = fn(w.entries[i]);
    w = { ...w, entries: w.entries.map((e, k) => (k === i ? res : e)) };
    persist();
  }

  // Porta in vista la serie in corso, scorrendo solo #view (il documento non scorre mai) e solo quanto serve. In ordine:
  // 1. se ci sta, insieme al nome dell'esercizio (si vede «che cosa» si fa: a pannello centrato il nome restava sotto la barra);
  // 2. altrimenti con il fondo («Fatta») sopra timer e avviso, così sopra restano le serie appena fatte;
  // 3. se con l'avviso non ci sta, dall'inizio del pannello: l'avviso «Serie fatta · Annulla» dura pochi secondi;
  // 4. se non ci sta nemmeno così, con «Fatta» sopra il timer (a portata di pollice).
  function mostraAttiva() {
    const sc = document.getElementById('view');
    if (inDock(unitaAttiva()?.u) && sc) { mostraRigaAttiva(sc); return; }
    const p = root.querySelector('.panel');
    if (!p || !sc) return;
    const vista = sc.getBoundingClientRect();
    const fissa = getComputedStyle(bar).position === 'sticky';
    const alto = (fissa ? bar.getBoundingClientRect().bottom : vista.top) + 8;
    const timer = document.body.classList.contains('has-rest') ? (pill.firstElementChild?.offsetHeight || 0) + 24 : 0;
    const basso0 = Math.min(vista.bottom, innerHeight - timer) - 12;
    const avviso = document.querySelector('.toast')?.getBoundingClientRect().top;
    const basso = Math.min(basso0, (avviso || Infinity) - 12);
    const testa = p.closest('.entry')?.querySelector('.entry-head');
    const pr = p.getBoundingClientRect();
    const tr = testa ? testa.getBoundingClientRect() : pr;
    const delta = pr.bottom - tr.top <= basso - alto ? tr.top - alto
      : pr.height <= basso - alto ? pr.bottom - basso
        : pr.height <= basso0 - alto ? pr.top - alto
          : pr.bottom - basso0;
    if (Math.abs(delta) < 4) return;
    sc.scrollBy({ top: delta, behavior: riduci() ? 'auto' : 'smooth' });
  }

  // Con i comandi in basso la serie in corso è una riga evidenziata nell'elenco: si porta in vista tra la barra e i comandi fissi.
  function mostraRigaAttiva(sc) {
    const riga = root.querySelector('.setrow.attiva');
    if (!riga) return;
    const alto = (getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().bottom : sc.getBoundingClientRect().top) + 8;
    const avviso = document.querySelector('.toast')?.getBoundingClientRect().top;
    const basso = Math.min(dockBox.hidden ? innerHeight : dockBox.getBoundingClientRect().top, avviso || Infinity) - 12;
    const testa = riga.closest('.entry')?.querySelector('.entry-head');
    const rr = riga.getBoundingClientRect();
    const tr = testa ? testa.getBoundingClientRect() : rr;
    const delta = rr.bottom - tr.top <= basso - alto ? tr.top - alto : rr.bottom - basso; // con il nome dell'esercizio, se ci sta; altrimenti la riga sopra i comandi
    if (Math.abs(delta) < 4) return;
    sc.scrollBy({ top: delta, behavior: riduci() ? 'auto' : 'smooth' });
  }

  // «Ora: esercizio · serie»: compare (sotto la barra) solo quando la serie attiva è fuori schermo; toccandola si va alla serie.
  // (Mai la parola «termina» nel nome del pulsante: «Termina» è il pulsante della seduta.)
  let nowEl = null;
  let io = null;
  // Titolo della barra: il nome della seduta. Con i comandi in basso l'esercizio in corso è già scritto lì; senza, quando la serie in corso è in vista ma il nome del suo esercizio è uscito sotto
  // la barra (serie più in basso nella card), il nome dell'esercizio, come il titolo compatto di iOS: si sa sempre che cosa si fa.
  let titoloEl = null;
  let ioTesta = null;
  let aggiornaOra = () => {};
  let inVista = { pannello: true, testa: true };
  function aggiornaTitolo() {
    if (!titoloEl) return;
    const e = live() && !dockOn() && inVista.pannello && !inVista.testa ? w.entries.find((x) => x.sets.some((z) => z.id === active)) : null;
    const testo = e ? e.exerciseName : w.name;
    if (titoloEl.textContent !== testo) titoloEl.textContent = testo;
    titoloEl.classList.toggle('esercizio', !!e);
  }
  const areaSeduta = document.getElementById('view');
  const alMovimento = () => aggiornaOra();
  areaSeduta?.addEventListener('scroll', alMovimento, { passive: true });

  function osservaPannello(panel) {
    aggiornaOra = () => {};
    io?.disconnect();
    ioTesta?.disconnect();
    io = null;
    ioTesta = null;
    inVista = { pannello: true, testa: true };
    aggiornaTitolo();
    if (!nowEl) return;
    if (!panel || !('IntersectionObserver' in globalThis)) { nowEl.hidden = false; return; }
    nowEl.hidden = true;
    // «Ora» resta raggiungibile se la barra o il timer coprono il pannello.
    // Lo scroll aggiorna lo stato subito, anche quando il rapporto osservato
    // dal browser non passa una soglia di IntersectionObserver.
    // Al primo disegno la schermata non è ancora nella pagina (altezza 0, stile non calcolato): si rimisura al fotogramma dopo
    if (!bar.isConnected) requestAnimationFrame(() => { if (bar.isConnected && live()) osservaPannello(root.querySelector('.panel')); });
    const sotto = getComputedStyle(bar).position === 'sticky' ? Math.round(bar.getBoundingClientRect().height) : 0;
    aggiornaOra = () => {
      if (!panel.isConnected || !nowEl) return;
      const r = panel.getBoundingClientRect();
      const p = panel.querySelector('.fatta')?.getBoundingClientRect();
      const alto = Math.max(areaSeduta?.getBoundingClientRect().top || 0, getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().bottom : 0);
      const basso = Math.min(innerHeight, pill.querySelector('.restpill')?.getBoundingClientRect().top ?? innerHeight);
      const comandiVisibili = p ? p.top >= alto && p.bottom <= basso : r.bottom <= basso;
      inVista.pannello = r.top >= alto - 1 && comandiVisibili;
      nowEl.hidden = inVista.pannello;
      aggiornaTitolo();
    };
    io = new IntersectionObserver(aggiornaOra, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    io.observe(panel);
    requestAnimationFrame(aggiornaOra);
    const testa = panel.closest('.entry')?.querySelector('.entry-head h2');
    if (testa && sotto) {
      ioTesta = new IntersectionObserver(([en]) => { inVista.testa = en.intersectionRatio >= 0.5; aggiornaTitolo(); }, { rootMargin: `-${sotto}px 0px 0px 0px`, threshold: [0, 0.5, 1] });
      ioTesta.observe(testa);
    }
  }
  function oraRiga() {
    nowEl = null;
    if (!w.entries.length || !active || dockOn()) return null;
    const vaiAllaSerie = () => mostraAttiva();
    const e = w.entries.find((x) => x.sets.some((z) => z.id === active));
    if (!e) return null;
    const unita = unitaSerie(e);
    const lav = unita.filter((x) => !x.warmup);
    const u = unita.find((x) => x.righe.some((z) => z.id === active));
    const testo = u?.warmup ? `Ora: ${e.exerciseName} · riscaldamento` : `Ora: ${e.exerciseName} · serie ${lav.findIndex((x) => x.id === u?.id) + 1} di ${lav.length}${u?.coppia ? ' (Dx e Sx)' : ''}`;
    nowEl = h('button', { class: 'nowline', hidden: true, onClick: vaiAllaSerie }, h('i', { class: 'dot', 'aria-hidden': 'true' }), h('span', null, testo));
    return nowEl;
  }

  // ---- barra superiore: titolo, tempo, avanzamento, salvataggio
  function drawBar() {
    // serie come le vede chi si allena: nei lavori unilaterali Dx + Sx sono una serie (core/lati.js)
    const cs = conteggioSeduta(w);
    const planned = Math.max(cs.previste, cs.fatte);
    const pct = planned ? Math.min(100, Math.round((cs.fatte / planned) * 100)) : 0;
    const elapsed = h('span', { class: 'num' });
    // tempo di allenamento: i tratti già svolti più quello in corso (le pause tra chiusura e riapertura non contano)
    const upd = () => { elapsed.textContent = live() ? clock(elapsedMs(w, Date.now())) : w.durationMin ? `${w.durationMin} min` : '—'; };
    upd();
    aggiornaTempo = upd;
    clearInterval(tick);
    if (live()) tick = setInterval(upd, 1000);
    // il recupero si avvia con un tocco dalla barra, senza cercarlo nel menu dell'esercizio; con il recupero in corso c'è già il timer
    // (se parte da solo dopo «Fatta» il pulsante torna solo quando lo si è chiuso a mano)
    recBtn = live() ? h('button', { class: 'iconbtn sm ghost', 'aria-label': 'Avvia il recupero', hidden: senzaAvvio(), onClick: () => { unlockAudio(); tocco(); startRest(settings.restDefaultSec || 90); } }, icon('cronometro')) : null;
    // Un solo «Termina», di testo (il pulsante pieno è «Fatta»); a serie finite ne compare uno pieno in fondo. Le azioni rare stanno in «⋯».
    // In corso la barra è una riga sola (nome della seduta, tempo e serie): lo spazio serve all'elenco. Chiusa, è l'intestazione del documento.
    replace(bar,
      live()
        ? h('div', { class: 'row gap-1 viva' },
          h('a', { class: 'back', href: '#/oggi', 'aria-label': 'Torna a Oggi' }, icon('indietro')),
          h('div', { class: 'grow centro' }, titoloEl = h('div', { class: 'titolo fw-7' }, w.name),
            h('div', { class: 'meta' }, elapsed, h('span', { 'aria-hidden': 'true' }, '·'), h('span', { class: 'num' }, planned ? `${cs.fatte}/${planned} serie` : `${cs.fatte} serie`))),
          recBtn,
          h('button', { class: 'iconbtn sm ghost', 'aria-label': 'Altre azioni della seduta', onClick: menuSeduta }, icon('menu')),
          h('button', { class: 'navbtn termina', onClick: finishSheet }, 'Termina'))
        : [h('div', { class: 'row' },
          h('a', { class: 'back', href: '#/oggi', 'aria-label': 'Torna a Oggi' }, icon('indietro'), h('span', null, 'Oggi')),
          h('div', { class: 'grow' }),
          h('button', { class: 'iconbtn sm ghost', 'aria-label': 'Altre azioni della seduta', onClick: menuSeduta }, icon('menu'))),
        h('div', { class: 'row between gap-2 mt-1' }, h('div', { class: 'grow', style: 'min-width:0' }, titoloEl = h('div', { class: 'titolo fs-title1 fw-7' }, w.name),
          h('div', { class: 'meta' }, h('span', null, formatDate(w.date, { weekday: true })))), badge(w.status))],
      savedEl,
      live() ? h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Serie svolte', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `width:${pct}%` })) : null,
      live() ? oraRiga() : null,
      allarme);
    osservaPannello(live() ? root.querySelector('.panel') : null);
    drawFoot();
    showSaved();
  }

  // ---- timer di recupero: si salva la fine prevista, il tempo si calcola dagli orari (regge il background)
  function rigaSforzo() {
    const opts = rpeMode === 'rpe' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4];
    return h('div', { class: 'rpe sforzo-ultima', role: 'group', 'aria-label': `Fatica dell'ultima serie (${rpeMode.toUpperCase()})` },
      h('span', { class: 'lbl' }, `Ultima serie, ${rpeMode.toUpperCase()}`),
      opts.map((v) => h('button', { onClick: () => segnaSforzo(v) }, String(v))));
  }
  function segnaSforzo(v) {
    const s = chiediSforzo;
    if (!s) return;
    chiediSforzo = null;
    mutateEntry(s.eid, (x) => s.ids.reduce((acc, id) => updateSet(acc, id, { [rpeMode]: v }, nowIso()), x));
    redrawEntry(s.eid); drawRest(); drawBar();
    toast(`Fatica segnata: ${rpeMode.toUpperCase()} ${v}`);
  }
  function drawRest() {
    disegnaRecupero();
    if (dockOn()) mostraDock(); // il timer sta nella zona fissa: compare e sparisce con il recupero
  }
  function disegnaRecupero() {
    clearInterval(restTick);
    aggiornaRecupero = null;
    const r = w.rest;
    if (recBtn) recBtn.hidden = senzaAvvio();
    document.body.classList.toggle('has-rest', !!r && live());
    // la pillola piccola tiene il tempo anche se si esce dalla seduta
    restMini.imposta(r && live() ? { workoutId: w.id, endsAt: r.endsAt, durationSec: r.durationSec, nome: w.name } : null);
    if (!r || !live()) { replace(pill); return; }
    const time = h('span', { class: 'time num' });
    const lab = h('span', { class: 'lab' });
    // dopo il recupero: quale esercizio e quale serie (così non serve scorrere per saperlo)
    const dopo = prossima() ? h('span', { class: 'next' }, `Poi: ${prossima()}`) : null;
    const giro = anello(1, { spesso: 13 }); // il tempo che resta, come nel Timer di iPhone
    const an = annullaNelTimer && annullaNelTimer.rest === r && Date.now() < annullaNelTimer.fino ? annullaNelTimer : null;
    const annullaBtn = an ? h('button', { class: 'btn sm plain annulla-rec', onClick: () => { annullaNelTimer = null; an.fn(); } }, 'Annulla') : null;
    const sforzo = chiediSforzo ? rigaSforzo() : null;
    const box = h('div', { class: `restpill${sforzo ? ' con-sforzo' : ''}`, role: 'timer', 'aria-label': 'Timer di recupero' },
      h('button', { class: 'grow rest-apri', 'aria-label': 'Apri il recupero a tutto schermo', onClick: apriVista }, giro, h('span', { class: 'rest-testi' }, lab, time, dopo)),
      an ? h('span', { class: 'sr', role: 'status' }, an.testo) : null,
      annullaBtn,
      h('button', { class: 'iconbtn', 'aria-label': 'Togli 15 secondi', onClick: () => shiftRest(-15) }, '−15'),
      h('button', { class: 'iconbtn', 'aria-label': 'Aggiungi 15 secondi', onClick: () => shiftRest(15) }, '+15'),
      h('button', { class: 'iconbtn', 'aria-label': 'Chiudi il timer', onClick: () => { timerChiuso = true; stopRest(); } }, icon('chiudi')), sforzo);
    let beeped = false;
    const upd = () => {
      const left = Date.parse(r.endsAt) - Date.now();
      const tot = (r.durationSec || 0) * 1000;
      giro.imposta(left > 0 && tot ? left / tot : 1);
      // nei primi secondi l'etichetta dice che cosa è appena stato segnato, accanto ad «Annulla»; poi torna «Recupero»
      const conAnnulla = annullaBtn && annullaNelTimer === an && Date.now() < an.fino;
      if (annullaBtn && !conAnnulla && annullaBtn.isConnected) { annullaBtn.remove(); if (annullaNelTimer === an) annullaNelTimer = null; }
      if (left > 0) { lab.textContent = conAnnulla ? an.testo : 'Recupero'; time.textContent = clock(left); box.classList.remove('done'); return; }
      lab.textContent = 'Recupero finito';
      time.textContent = `+${clock(-left)}`;
      box.classList.add('done');
      if (!beeped && left > -2000) { beeped = true; if (settings.restSound) beep(); segnale('recupero'); }
      if (left < -120000) stopRest();
    };
    upd();
    aggiornaRecupero = upd;
    restTick = setInterval(upd, 500);
    replace(pill, box);
    // l'avviso dopo «Fatta» si appoggia sopra il timer: serve l'altezza vera (con il testo grande la pillola cresce)
    if (box.offsetHeight) document.body.style.setProperty('--rest-h', `${box.offsetHeight}px`);
  }
  // La serie che viene dopo il recupero, a parole. Dello stesso esercizio appena fatto basta «5 rip · 80 kg»;
  // se cambia esercizio, il nome (è la cosa da sapere mentre si prepara l'attrezzo).
  let ultimoFatto = null; // esercizio dell'ultima serie segnata «Fatta»
  function prossima() {
    const e = w.entries.find((x) => x.sets.some((z) => z.id === active));
    if (!e) return '';
    const u = unitaDi(e, active);
    if (!u || e.id !== ultimoFatto) return e.exerciseName;
    if (u.warmup) return 'riscaldamento';
    const lav = unitaSerie(e).filter((x) => !x.warmup);
    const val = u.coppia ? testoCoppia(u, (r) => setText({ ...r, side: null }, e.measure)) : setText(u.righe[0], e.measure);
    // con i valori pronti bastano quelli (il numero della serie è già nel pannello sotto)
    return val.includes('—') ? `serie ${lav.findIndex((x) => x.id === u.id) + 1} di ${lav.length}` : val;
  }
  // Tutto ciò che serve a preparare la serie che viene: per la vista grande e per la notifica sullo schermo bloccato.
  function prossimaCompleta() {
    const posto = postoSerie(w, active);
    if (!posto) return null;
    const { e, u, serie } = posto;
    const r = usaDischi(exMap.get(e.exerciseId)) ? dischiPerLato(Number(u.righe[0].load), { barraKg, dischi: dischiKg }) : null;
    return { nome: e.exerciseName, serie, valori: valoriSerie(e, u), dischi: r ? testoDischi(r) : null };
  }
  function sforzoUltima() {
    const s = ultimaUnita;
    const e = s && w.entries.find((x) => x.id === s.eid);
    const riga = e?.sets.find((x) => x.id === s.ids[0] && x.done && !x.deletedAt);
    if (!riga) return null;
    return {
      etichetta: `Fatica della serie appena fatta (${rpeMode.toUpperCase()})`,
      opzioni: rpeMode === 'rpe' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4],
      scelto: riga[rpeMode] ?? null,
      scegli: (v) => {
        chiediSforzo = null;
        mutateEntry(s.eid, (x) => s.ids.reduce((acc, id) => updateSet(acc, id, { [rpeMode]: v }, nowIso()), x));
        redrawEntry(s.eid); drawRest(); drawBar();
      },
    };
  }
  function apriVista() {
    if (!w.rest) return;
    vistaRecupero = apriRecupero({
      clock,
      dati: () => (w.rest && live() ? { endsAt: w.rest.endsAt, durationSec: w.rest.durationSec, prossima: prossimaCompleta(), sforzo: sforzoUltima() } : null),
      sposta: shiftRest,
      salta: stopRest,
    });
  }
  // con il recupero in corso c'è già il timer; se parte da solo dopo «Fatta», il pulsante serve solo dopo averlo chiuso a mano
  let timerChiuso = false;
  const senzaAvvio = () => !!w.rest || (settings.restAuto && !timerChiuso);
  function startRest(sec) {
    timerChiuso = false;
    w = { ...w, rest: { endsAt: new Date(Date.now() + sec * 1000).toISOString(), durationSec: sec } };
    persist();
    drawRest();
    avvisaFineRecupero();
  }
  function shiftRest(d) {
    if (!w.rest) return;
    w = { ...w, rest: { ...w.rest, endsAt: new Date(Date.parse(w.rest.endsAt) + d * 1000).toISOString() } };
    persist();
    drawRest();
    avvisaFineRecupero();
  }
  function stopRest() {
    if (!w.rest) return;
    w = { ...w, rest: null };
    persist();
    drawRest();
    togliAvviso();
  }
  const togliAvviso = () => { if (settings.avvisoRecupero) annullaAvvisoRecupero(); };
  // a seduta chiusa o annullata non resta niente sulla schermata di blocco
  function chiudiNativo() {
    clearTimeout(bloccoInAttesa);
    chiudiSchermoBlocco();
    togliAvviso();
  }
  // L'avviso alla fine del recupero (solo app per iPhone, solo se acceso). Il conto sulla schermata di blocco segue da solo i salvataggi.
  function avvisaFineRecupero() {
    if (!w.rest || !settings.avvisoRecupero) return;
    const secondi = (Date.parse(w.rest.endsAt) - Date.now()) / 1000;
    if (secondi < 1) return;
    const n = prossimaCompleta();
    avvisoRecuperoNativo(secondi, { testo: n ? `Poi: ${[n.nome, n.valori || n.serie].join(' · ')}` : 'Tocca a te.' });
  }

  // ---- una card per esercizio
  // In seduta solo l'esercizio in corso è aperto: quelli già fatti sono una riga con la spunta, quelli da fare una riga con la
  // prescrizione (si toccano per aprirli). Un superset resta aperto per tutti e due gli esercizi. A seduta chiusa ogni esercizio è una riga
  // con il risultato (ui/sedutaFine.js): toccandola si vedono e si correggono le serie.
  const cards = new Map();
  const aperte = new Set(); // esercizi che l'utente ha aperto a mano
  const haSerieAttiva = (e) => !!e && unitaSerie(e).some((u) => u.righe.some((z) => z.id === active));
  function statoCard(e) {
    if (!live()) return aperte.has(e.id) || haSerieAttiva(e) ? 'aperta' : 'chiusa';
    if (e.skipped || e.stopped || aperte.has(e.id)) return 'aperta';
    const altro = compagno(w.entries, e.id)?.altro;
    if (haSerieAttiva(e) || haSerieAttiva(altro)) return 'aperta';
    const unita = unitaSerie(e);
    if (!unita.some((u) => !u.warmup)) return 'aperta';
    if (unita.every((u) => unitaFatta(u) || unitaLasciata(u)) && unita.some(unitaFatta)) return 'fatta';
    if (unita.every((u) => !unitaFatta(u))) return 'prossima';
    return 'aperta'; // iniziato e non finito
  }
  function cardCompatta(e, stato) {
    const unita = unitaSerie(e);
    const c = conteggioSerie(e);
    const kgMax = Math.max(0, ...countedSets(e).filter(isWrittenLoad).map((x) => x.load));
    const sub = stato === 'fatta'
      ? `${c.fatte}${c.previste ? `/${c.previste}` : ''} serie${kgMax > 0 ? ` · ${kgFmt(kgMax)} kg` : ''}`
      : e.plan ? describePlan({ ...e.plan, abbinato: false }, e.measure) : `${unita.filter((u) => !u.warmup).length} serie`;
    const apri = () => {
      aperte.add(e.id);
      if (stato === 'prossima') {
        const prima = unita.find((u) => !unitaFatta(u));
        if (prima) { setActive(prima.righe[0].id, true); return; }
      }
      redrawEntry(e.id);
    };
    return h('section', { class: `card entry compatta ${stato}`, 'data-entry': e.id },
      h('button', { class: 'compatta-main', 'aria-label': `${stato === 'fatta' ? 'Riapri' : 'Apri'} ${e.exerciseName}`, onClick: apri },
        // fatto: la spunta; da fare: il numero d'ordine nella seduta (si vede dove si è e quanto manca)
        h('span', { class: `compatta-stato${stato === 'fatta' ? ' ok' : ''}`, 'aria-hidden': 'true' }, stato === 'fatta' ? icon('spunta') : String(entryIndex(e.id) + 1)),
        h('span', { class: 'grow', style: 'min-width:0' },
          h('span', { class: 'compatta-nome' }, e.exerciseName),
          h('span', { class: 'compatta-sub num' }, stato === 'fatta' ? `Fatto · ${sub}` : sub))),
      h('button', { class: 'iconbtn sm', 'aria-label': `Azioni per ${e.exerciseName}`, onClick: () => entryMenu(e) }, icon('menu')),
      // senza timer la domanda sulla fatica sta sotto l'esercizio appena finito
      chiediSforzo?.eid === e.id && !w.rest ? rigaSforzo() : null);
  }
  function drawEntry(e) {
    const stato = statoCard(e);
    const ex = exMap.get(e.exerciseId);
    if (stato === 'chiusa') return rigaEsercizioChiuso({ w, others, ex, e, apri: () => { aperte.add(e.id); redrawEntry(e.id); } });
    if (stato !== 'aperta') return cardCompatta(e, stato);
    const last = lastPerformance(others, e.exerciseId);
    const comp = compagno(w.entries, e.id);
    const card = h('section', { class: `card entry${e.skipped ? ' skipped' : ''}${comp ? ' superset' : ''}`, 'data-entry': e.id });
    card.append(h('div', { class: 'entry-head' },
      h('div', { class: 'grow' },
        // il nome apre video e istruzioni: la piccola «i» lo dice senza bisogno di cercarlo nel menu
        h('h2', null, h('button', { class: 'namebtn', 'aria-label': `Informazioni su ${e.exerciseName}`, onClick: () => ex && showExercise(ex) }, e.exerciseName, ex ? icon('info', 'nameinfo') : null)),
        comp ? h('div', { class: 'foot' }, h('span', { class: 'tag' }, `Superset ${comp.primo ? 'A1' : 'A2'}`), ` ${comp.primo ? 'poi' : 'dopo'} ${comp.altro.exerciseName}, un solo recupero`) : null,
        settings.noteEsercizi?.[e.exerciseId] ? h('div', { class: 'foot nota-esercizio' }, icon('matita'), ' ', settings.noteEsercizi[e.exerciseId]) : null,
        e.replacedFrom ? h('div', { class: 'foot' }, `al posto di ${exMap.get(e.replacedFrom)?.name || 'un altro esercizio'}`) : null,
        e.plan ? h('div', { class: 'plan num' }, describePlan({ ...e.plan, abbinato: false }, e.measure), e.plan.intent ? h('span', { style: 'font-family:var(--font)' }, ` · ${e.plan.intent}`) : '') : null),
      live() ? null : h('button', { class: 'iconbtn sm', 'aria-label': `Chiudi ${e.exerciseName}`, onClick: () => { aperte.delete(e.id); active = null; redrawEntry(e.id); } }, icon('su')),
      h('button', { class: 'iconbtn sm', 'aria-label': `Azioni per ${e.exerciseName}`, onClick: () => entryMenu(e) }, icon('menu'))));
    if (e.skipped) {
      card.append(h('p', { class: 'muted mt-3' }, e.skipReason === 'sostituito' ? 'Sostituito.' : e.skipReason === 'tempo' ? 'Lasciato per mancanza di tempo.' : 'Esercizio saltato.'),
        e.skipReason === 'sostituito' ? null : h('button', { class: 'btn sm gray mt-2', onClick: () => { mutateEntry(e.id, (x) => ({ ...x, skipped: false, skipReason: '' })); active = active || firstUndone(); redrawAll(); drawBar(); } }, 'Riprendi'));
      return card;
    }
    // Criterio di carico e indicazione della fase servono quando si lavora su quell'esercizio: nelle altre card restano nascosti
    // (meno testo da scorrere con una mano). La nota scritta nella scheda si vede sempre.
    const corrente = live() && unitaSerie(e).some((u) => u.righe.some((z) => z.id === active));
    // (0.59.0) il criterio del carico serve la prima volta; con un'«Ultima volta» da cui partire sta dietro «Perché?», non sopra ogni serie
    const criteri = [corrente && !last ? e.plan?.loadCriterion : null, e.plan?.note].filter(Boolean);
    if (criteri.length) card.append(h('p', { class: 'foot mt-2' }, criteri.join(' — ')));
    // Un solo riquadro di contesto: l'ultima volta e, sotto un filo, la proposta di carico (prima erano due blocchi e tre righe)
    const proposta = e.caricoProposto ? propostaBox(e) : null; // null se non c'è nulla da proporre
    if (last || proposta) {
      card.append(h('div', { class: 'last' },
        last ? h('div', null, 'Ultima volta · ', h('b', { class: 'num' }, lastText(last, e.measure)), ` · ${formatDate(last.date)}`) : null,
        proposta));
    }
    const cmp = confrontoUltima(e, last);
    if (cmp) card.append(h('div', { class: 'foot mt-1' }, cmp));
    const box = h('div', { class: 'sets' });
    // Si disegnano le «serie»: nei lavori unilaterali Dx e Sx insieme sono una riga sola (core/lati.js).
    // La numerazione conta solo le serie di lavoro: il riscaldamento si vede come «R» (e, se sono più d'uno, «Riscaldamento 1, 2…»).
    let lavoro = 0;
    let risc = 0;
    const nRisc = unitaSerie(e).filter((x) => x.warmup).length;
    unitaSerie(e).forEach((u) => {
      const idx = u.warmup ? lavoro : lavoro++;
      const k = u.warmup ? ++risc : 0;
      // a seduta chiusa la card è il resoconto di ciò che è stato fatto: le serie mai svolte non si elencano come righe vuote
      // (lo dice già «2 di 3 serie» nella testa); per continuarle c'è «Riapri per continuare»
      if ((!live() || e.stopped) && !u.righe.some((r) => r.done)) return;
      const attiva = u.righe.some((z) => z.id === active);
      box.append(attiva && !inDock(u) ? panel(e, u, idx, last, { k, nRisc }) : row(e, u, idx, { k, nRisc, attiva: attiva && inDock(u) }));
    });
    card.append(box);
    // le card aperte in seduta sono quelle in corso, quelle iniziate e quelle aperte a mano: solo lì servono questi comandi
    if (live() && e.stopped) card.append(h('button', { class: 'btn sm gray mt-2', onClick: () => {
      mutateEntry(e.id, (x) => ({ ...x, stopped: false }));
      active = firstUndone(); redrawAll(); drawBar();
    } }, 'Riprendi esercizio'));
    // il riscaldamento serve prima delle serie di lavoro: dopo la prima resta nel menu dell'esercizio
    const primaDelLavoro = !unitaSerie(e).some((u) => !u.warmup && unitaFatta(u));
    if (live() && !e.stopped) card.append(h('div', { class: 'row wrap gap-3 mt-2' },
      h('button', { class: 'btn sm plain pl-0', onClick: () => addNewSet(e) }, icon('piu'), 'Aggiungi serie'),
      primaDelLavoro && riscaldamentoPossibile(e, exMap.get(e.exerciseId)) ? h('button', { class: 'btn sm plain pl-0', 'aria-label': 'Aggiungi riscaldamento', onClick: () => scegliRiscaldamento(e) }, icon('riscalda'), 'Riscaldamento') : null));
    return card;
  }
  // Rispetto all'ultima volta: solo con almeno una serie di lavoro già fatta oggi; a parole, non solo con un colore.
  function confrontoUltima(e, last) {
    const oggi = countedSets(e);
    if (!oggi.length || !last) return null;
    const kgOggi = Math.max(0, ...oggi.filter(isWrittenLoad).map((x) => x.load));
    if (kgOggi > 0 && last.topLoad > 0) {
      const d = Math.round((kgOggi - last.topLoad) * 100) / 100;
      return d > 0 ? `Oggi ${kgFmt(d)} kg in più dell'ultima volta.` : d < 0 ? `Oggi ${kgFmt(-d)} kg in meno dell'ultima volta.` : 'Oggi lo stesso carico dell\'ultima volta.';
    }
    const repsOggi = Math.max(0, ...oggi.map((x) => x.reps || 0));
    if (repsOggi > 0 && last.maxSetReps > 0) {
      const d = repsOggi - last.maxSetReps;
      return d > 0 ? `Oggi ${d} ${d === 1 ? 'ripetizione' : 'ripetizioni'} in più nella serie migliore.` : d < 0 ? `Oggi ${-d} ${-d === 1 ? 'ripetizione' : 'ripetizioni'} in meno nella serie migliore.` : 'Oggi le stesse ripetizioni dell\'ultima volta nella serie migliore.';
    }
    return null;
  }

  // Nella testa dell'esercizio resta solo ciò che chiede una scelta: l'obiettivo di oggi sta sopra i campi della serie.
  function propostaBox(e) {
    if (e.caricoProposto?.decisione?.azione !== 'chiedi') return null;
    const { domanda } = e.caricoProposto.decisione;
    if (domanda?.tipo === 'non-finito') return null; // qui c'è già l'obiettivo di oggi: la domanda sta in Oggi e nella Progressione
    return h('div', { class: 'proposta row between gap-2' }, h('p', null, domanda?.tipo === 'sostituito' ? 'Di solito ne fai un altro: vuoi cambiarlo nella scheda?' : 'Lo hai saltato spesso: vuoi cambiarlo?'),
      h('button', { class: 'btn sm plain pr-0', onClick: () => spiegaProposta(e) }, 'Perché?'));
  }
  // Obiettivo di oggi: si applica con un tocco alle serie ancora da fare, mai da solo (core/obiettivoSerie.js).
  function obiettivo(e) {
    const righe = visibleSets(e).filter((x) => !x.warmup && !x.done && !x.leggera); // le leggere seguono la pesante
    if (!righe.length || e.stopped) return null;
    return rigaObiettivo({
      entry: e, righe, spiega: spiegaProposta,
      correzione: live() ? correzioneOggi(e, exMap.get(e.exerciseId), passoPer(exMap.get(e.exerciseId), settings)) : null, spiegaCorrezione: (o) => spiegaCorrezione(o, e.exerciseName),
      rispondi: (v) => { mutateEntry(e.id, (x) => ({ ...x, caricoProposto: { ...x.caricoProposto, margineRisposta: { v, at: nowIso() } } })); redrawEntry(e.id); drawBar(); },
      applica: (o, ids) => {
        const kgLeggero = o.kg && e.plan?.leggere ? caricoLeggero(o.kg, e.plan.leggere.pct, passoPer(exMap.get(e.exerciseId), settings)) : null;
        const prima = w.entries.find((x) => x.id === e.id).sets;
        mutateEntry(e.id, (x) => scriviObiettivo(x, o, ids, { now: nowIso(), leggero: kgLeggero }));
        redrawEntry(e.id); drawBar();
        if (o.correzione) {
          toast(`${testoSerie(o.kg, o.reps)} per le serie rimaste, solo oggi`, { action: { label: 'Annulla', fn: () => { if (live()) { mutateEntry(e.id, (x) => annullaCorrezione(x, prima, nowIso())); redrawEntry(e.id); drawBar(); } } } });
          return;
        }
        const n = unitaSerie(w.entries.find((x) => x.id === e.id)).filter((u) => u.righe.some((r) => ids.includes(r.id))).length;
        toast(`${testoSerie(o.kg, o.reps)} su ${n} ${n === 1 ? 'serie' : 'serie'} da fare`);
      },
    });
  }
  const lastText = (pr, measure) => serieRaggruppate(pr.sets, measure);
  function redrawEntry(eid) {
    const e = w.entries.find((x) => x.id === eid);
    if (!e) return;
    const old = cards.get(eid);
    const fresh = drawEntry(e);
    cards.set(eid, fresh);
    old?.replaceWith(fresh);
    if (live() && nowEl) osservaPannello(root.querySelector('.panel'));
    drawDock();
  }
  function redrawAll() {
    cards.clear();
    listBox.replaceChildren(...w.entries.map((e) => { const c = drawEntry(e); cards.set(e.id, c); return c; }));
    if (!w.entries.length) listBox.append(empty('schede', 'Seduta vuota', 'Aggiungi il primo esercizio per cominciare.'));
    drawDock();
  }

  // ---- comandi della serie in basso (impostazione «comandiFissi»): lo stesso pannello, in una zona fissa sopra l'area sicura.
  // Il timer di recupero sta nella stessa zona, sopra i comandi: durante il recupero si può già sistemare la serie dopo.
  function drawDock() {
    if (!dockOn()) return;
    const a = unitaAttiva();
    const conPannello = a && inDock(a.u);
    const ultima = conPannello ? lastPerformance(others, a.e.exerciseId) : null;
    replace(dockBox, pill, conPannello ? panel(a.e, a.u, a.i, ultima, { k: a.k, nRisc: a.nRisc, dock: true }) : null);
    mostraDock();
  }
  function mostraDock() {
    dockBox.hidden = !(live() && (dockBox.querySelector('.panel') || w.rest));
    document.body.classList.toggle('has-dock', !dockBox.hidden);
    document.body.classList.remove('has-rest');
    misuraDock();
  }
  function misuraDock() {
    // Alla comparsa del timer il toast deve usare subito la nuova altezza.
    const altezza = dockBox.hidden ? 0 : Math.ceil(dockBox.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--dock-h', altezza + 'px');
  }
  const roDock = dockOn() && 'ResizeObserver' in globalThis ? new ResizeObserver(misuraDock) : null;
  roDock?.observe(dockBox);
  function setActive(sid, scroll = false) {
    const prev = active;
    active = sid;
    for (const e of w.entries) if (e.sets.some((s) => s.id === prev || s.id === sid)) redrawEntry(e.id);
    drawBar();
    aggiornaBlocco();
    if (scroll && sid) requestAnimationFrame(mostraAttiva);
  }

  function row(e, u, i, { k = 0, nRisc = 0, attiva = false } = {}) {
    const s = u.righe[0];
    const fatta = unitaFatta(u);
    const eff = effortText(s);
    const flag = u.righe.some((r) => r.flag);
    const testo = u.coppia ? testoCoppia(u, (r) => setText({ ...r, side: null }, e.measure)) : setText(s, e.measure);
    const nome = u.warmup ? (nRisc > 1 ? `Riscaldamento ${k}` : 'Riscaldamento') : `Serie ${i + 1}`;
    const lasciata = !u.warmup && unitaLasciata(u);
    // subito dopo «Fatta» un secondo tocco (doppio tocco) può cadere su questa riga: non deve riaprire la serie appena fatta
    return h('button', { class: `setrow${fatta ? ' done' : ''}${u.warmup ? ' warm' : ''}${attiva ? ' attiva' : ''}${lasciata ? ' lasciata' : ''}`, 'data-set': s.id, 'aria-current': attiva ? 'true' : null, onClick: (ev) => { if (doppioTocco(ev)) return; setActive(s.id, true); }, 'aria-label': `${nome}, ${attiva ? 'in corso' : fatta ? 'svolta' : lasciata ? 'non svolta' : 'da fare'}: ${testo}` },
      h('span', { class: 'n' }, fatta ? icon('spunta') : u.warmup ? 'R' : lasciata ? '–' : String(i + 1)),
      h('span', { class: 'v' }, testo, eff ? h('small', null, `  ${eff}`) : null, s.leggera ? h('small', null, '  · leggera') : s.libera ? h('small', null, '  · libera') : null, lasciata ? h('small', null, '  · non svolta') : null, flag ? h('small', null, '  · disagio') : null));
  }

  // Pannello di una serie. `u` è la serie (core/lati.js): una riga, oppure Dx e Sx insieme nei lavori unilaterali.
  // Le modifiche valgono per tutte le righe della serie (un solo carico, un solo numero di ripetizioni, un solo «Fatta»);
  // «Valori diversi per Dx e Sx» mostra i due lati separati, e si apre da solo se i valori sono già diversi.
  function panel(e, u, i, last, { k = 0, nRisc = 0, dock = false } = {}) {
    const s = u.righe[0]; // riga di riferimento
    const ids = u.righe.map((r) => r.id);
    const unilateral = e.laterality === 'unilaterale';
    const kg = e.measure === 'kg_reps' || e.measure === 'kg_time';
    const reps = e.measure === 'kg_reps' || e.measure === 'reps';
    const time = e.measure === 'time' || e.measure === 'kg_time';
    const unita = unitaSerie(e);
    const lavoroU = unita.filter((x) => !x.warmup);
    const total = lavoroU.length; // il riscaldamento non è una «serie» della scheda
    const split = u.coppia && (latiAperti.has(u.id) || latiDiversi(u));
    const flagAny = u.righe.some((r) => r.flag);
    // `quiet`: i campi di testo salvano senza ridisegnare il pannello. Altrimenti, se scrivi un valore e
    // tocchi subito «Fatta», il campo perde il fuoco, il pannello viene ricostruito e il tocco va perso.
    // `su`: le righe da aggiornare (di norma tutte quelle della serie).
    let aggDischi = () => {};
    const upd = (patch, { quiet = false, su = ids } = {}) => {
      mutateEntry(e.id, (x) => su.reduce((acc, id) => updateSet(acc, id, patch, nowIso()), x));
      if (!quiet) redrawEntry(e.id); else aggDischi();
      drawBar();
    };
    const cur = (id = s.id) => w.entries.find((x) => x.id === e.id).sets.find((x) => x.id === id);
    const stepper = (label, unit, key, st, min, dec, su = ids, lato = '') => {
      const rif = su[0];
      const input = h('input', { type: 'text', inputmode: dec ? 'decimal' : 'numeric', value: numeroIt(cur(rif)[key]), 'aria-label': `${label}${lato ? ` ${lato}` : ''} (${unit})`, placeholder: key === 'load' && e.usesBodyweight && bodyKg ? numeroIt(bodyKg) : '—',
        onChange: (ev) => {
          const v = parseFloat(String(ev.target.value).replace(',', '.'));
          upd({ [key]: Number.isFinite(v) && v >= min ? v : null, ...(key === 'load' ? { autoBodyweight: false, autoLoad: false, caricoManuale: true } : { doseManuale: true }) }, { quiet: true, su });
          // il salvataggio silenzioso non ridisegna: «Prima volta» si toglie qui, appena il carico c'è
          const prima = key === 'load' ? ev.target.closest('.panel')?.querySelector('.obiettivo.prima') : null;
          if (prima) prima.hidden = v > 0;
        } });
      const bump = (d) => {
        const base = Number(cur(rif)[key]) || 0;
        // dal peso corporeo automatico si parte per aggiungere o togliere zavorra
        upd({ [key]: Math.max(min, Math.round((base + d) * 100) / 100), ...(key === 'load' ? { autoBodyweight: false, autoLoad: false, caricoManuale: true } : { doseManuale: true }) }, { su });
      };
      return h('div', { class: 'stepper' },
        h('button', { 'aria-label': `Diminuisci ${label}${lato ? ` ${lato}` : ''}`, onClick: () => bump(-st) }, '−'),
        h('div', { class: 'val' }, h('small', null, key === 'load' ? etichettaKg : dock ? ({ ripetizioni: 'rip.', secondi: 'sec' }[unit] || unit) : unit), input),
        h('button', { 'aria-label': `Aumenta ${label}${lato ? ` ${lato}` : ''}`, onClick: () => bump(st) }, '+'));
    };
    // il passo è quello dell'attrezzo (2 kg con manubri e kettlebell), lo stesso usato dalle proposte di aumento
    const passoKg = passoPer(exMap.get(e.exerciseId), settings);
    const etichettaKg = unitaCarico(e.exerciseId, settings);
    const campi = (su, lato = '') => [
      kg ? stepper('carico', 'kg', 'load', passoKg, 0, true, su, lato) : null,
      reps ? stepper('ripetizioni', 'ripetizioni', 'reps', 1, 0, false, su, lato) : null,
      time ? stepper('durata', 'secondi', 'durationSec', 5, 0, false, su, lato) : null,
    ];
    // per le serie di lavoro la precedente è l'ultima serie di lavoro (mai il riscaldamento); per il riscaldamento, quella prima
    const pos = unita.findIndex((x) => x.id === u.id);
    // una serie leggera si confronta solo con la leggera precedente: copiarne una pesante sarebbe sbagliato
    const prima = u.warmup ? unita[pos - 1] : i > 0 ? lavoroU[i - 1] : null;
    const prevU = prima && !!prima.righe[0].leggera !== !!s.leggera ? null : prima;
    const precedenti = prevU ? prevU.righe : u.warmup || s.leggera || prima ? [] : (last?.sets || []).filter((x) => !x.leggera);
    const riferimenti = u.righe.map((r) => {
      const ref = r.side ? precedenti.find((p) => p.side === r.side) || precedenti.find((p) => !p.side) : precedenti[0];
      return ref && { load: ref.autoBodyweight ? null : ref.load ?? null, reps: ref.reps ?? null, durationSec: ref.durationSec ?? null };
    });
    const el = h('div', { class: `panel${dock ? ' dock' : ''}` });
    const titolo = u.warmup ? (nRisc > 1 ? `Riscaldamento ${k}` : 'Riscaldamento') : `Serie ${i + 1} di ${total}${s.leggera ? ' · leggera' : ''}`;
    el.append(h('div', { class: 'head' }, h('span', { class: dock ? 'dock-titolo' : null }, dock ? h('b', null, e.exerciseName) : null, dock ? ' · ' : null, titolo, u.coppia ? h('small', { class: 'muted fw-5' }, ' · Dx e Sx') : null),
      h('span', { class: 'row gap-2' },
        // il lato si sceglie solo per una riga sola di un lavoro unilaterale (la serie Dx + Sx li ha già tutti e due)
        unilateral && !u.coppia && !u.warmup ? ['dx', 'sx'].map((sd) => h('button', { class: 'chip', 'aria-pressed': String(s.side === sd), onClick: () => upd({ side: s.side === sd ? null : sd }) }, sd === 'dx' ? 'Dx' : 'Sx')) : null)));
    if (!u.warmup && !unitaFatta(u) && live() && !s.leggera) {
      const riga = obiettivo(w.entries.find((x) => x.id === e.id));
      if (riga) el.append(riga);
    }
    if (!u.warmup && !unitaFatta(u) && (s.leggera || s.libera)) {
      el.append(h('p', { class: 'foot serie-diversa' }, [s.leggera && e.plan?.leggere ? `Serie leggera: ${e.plan.leggere.pct}% del carico della serie pesante.` : null,
        s.libera ? 'Ultima serie libera: quante ripetizioni riesci con buona tecnica, poi ti fermi.' : null].filter(Boolean).join(' ')));
    }
    const togli = async () => {
          if (unitaFatta(u) && !(await askConfirm({ title: 'Togliere la serie?', text: 'Non conterà più nelle statistiche, ma resta nello storico delle correzioni.', ok: 'Togli la serie', danger: true }))) return;
          mutateEntry(e.id, (x) => ids.reduce((acc, id) => removeSet(acc, id, nowIso()), x));
          active = ids.includes(active) ? firstUndone() : active;
          redrawEntry(e.id); drawBar();
          undoToast('Serie tolta', () => { mutateEntry(e.id, (x) => ({ ...x, sets: x.sets.map((z) => (ids.includes(z.id) ? { ...z, deletedAt: null } : z)) })); redrawEntry(e.id); drawBar(); });
        };
    if (split) {
      for (const r of u.righe) el.append(h('div', { class: 'mb-2' }, h('div', { class: 'foot fw-6' }, r.side === 'dx' ? 'Destra' : 'Sinistra'), campi([r.id], r.side === 'dx' ? 'Dx' : 'Sx')));
    } else {
      el.append(...(dock ? [h('div', { class: 'dock-campi' }, ...campi(ids).filter(Boolean))] : campi(ids).filter(Boolean)));
    }
    // dischi da mettere sul bilanciere: una riga tenue sotto il carico (solo per bilanciere e trap bar, solo un aiuto)
    if (kg && usaDischi(exMap.get(e.exerciseId)) && !split) {
      const dischiEl = h('p', { class: 'foot dischi' });
      aggDischi = () => {
        const r = dischiPerLato(Number(cur(s.id).load), { barraKg, dischi: dischiKg });
        dischiEl.textContent = r ? testoDischi(r) : '';
        dischiEl.hidden = !r;
      };
      aggDischi();
      el.append(dischiEl);
    }
    if (kg && e.usesBodyweight) {
      const nota = !bodyKg ? 'Inserisci il peso corporeo nel Profilo (Dati atleta) per usarlo in automatico.'
        : s.autoBodyweight ? `Peso corporeo: ${kgFmt(s.load)} kg. Con una zavorra scrivi il carico totale.`
          : `Se lasci vuoto vale il tuo peso corporeo (${kgFmt(bodyKg)} kg).`;
      el.append(h('p', { class: 'foot', style: 'margin:calc(-1 * var(--sp-1)) var(--sp-1) var(--sp-3)' }, nota));
    }
    // Dx e Sx con valori diversi: serve di rado, ma deve essere a portata di tocco (le ripetizioni del lato debole sono spesso meno)
    const latiBtn = u.coppia ? h('button', { class: `btn plain sm pl-0${dock ? '' : ' mb-2'}`, 'aria-label': dock ? 'Lati diversi: valori diversi per Dx e Sx' : null, onClick: () => {
        if (split) { upd({ load: s.load ?? null, reps: s.reps ?? null, durationSec: s.durationSec ?? null, ...(s.autoLoad ? { autoLoad: true } : {}) }); latiAperti.delete(u.id); redrawEntry(e.id); } else { latiAperti.add(u.id); redrawEntry(e.id); }
      } }, icon(split ? 'unisci' : 'dividi'), dock ? 'Lati diversi' : split ? 'Stessi valori per Dx e Sx' : 'Valori diversi per Dx e Sx') : null;
    if (latiBtn && !dock) el.append(latiBtn);
    const key = rpeMode;
    const opts = rpeMode === 'rpe' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4];
    const rpeEl = h('div', { class: 'rpe', role: 'group', 'aria-label': rpeMode === 'rpe' ? 'Sforzo percepito (RPE)' : 'Ripetizioni in riserva (RIR)' },
      h('span', { class: 'lbl' }, rpeMode.toUpperCase()),
      opts.map((v) => h('button', { 'aria-pressed': String(s[key] === v && s[key] != null), onClick: () => upd({ [key]: s[key] === v ? null : v }) }, String(v))));
    // nel dock la fatica è facoltativa e sta dietro un tocco (si apre da sola se la serie ne ha già una); lo stesso vale per i
    // lavori la cui prescrizione non prevede un RPE (salti, equilibrio, mobilità: conta la qualità, non la fatica)
    const rpeChiusa = dock || (e.plan && e.plan.rpe == null);
    const rpeAperto = !rpeChiusa || s[key] != null || rpeAperti.has(u.id);
    rpeEl.hidden = !rpeAperto;
    const rpeToggle = rpeChiusa ? h('button', { class: 'btn plain sm pl-0 rpe-toggle', 'aria-expanded': String(rpeAperto), 'aria-label': `Fatica (${rpeMode.toUpperCase()})${s[key] != null ? `: ${numeroIt(s[key])}` : ''}`, onClick: (ev) => {
      rpeEl.hidden = !rpeEl.hidden;
      if (rpeEl.hidden) rpeAperti.delete(u.id); else { rpeAperti.add(u.id); compare(rpeEl); }
      ev.currentTarget.setAttribute('aria-expanded', String(!rpeEl.hidden));
    } }, icon('fiamma'), h('span', null, s[key] != null ? `${rpeMode.toUpperCase()} ${numeroIt(s[key])}` : 'Fatica')) : null;
    if (!rpeChiusa) el.append(rpeEl);
    // Nota e disagio servono di rado: stanno dietro un tocco, così il pannello resta leggibile durante la serie.
    // Si aprono da soli se la serie ne ha già uno. Nota e disagio stanno sulla prima riga della serie (non si contano due volte).
    const extra = h('div', { class: 'extra' });
    const note = h('input', { type: 'text', placeholder: 'Nota (facoltativa)', value: s.note || '', 'aria-label': 'Nota sulla serie', onChange: (ev) => upd({ note: ev.target.value.trim() }, { quiet: true, su: [s.id] }) });
    extra.append(h('div', { class: 'row mb-3' }, h('div', { class: 'grow' }, note),
      h('button', { class: 'chip', 'aria-pressed': String(flagAny), onClick: () => upd({ flag: !flagAny }, { su: flagAny ? ids : [s.id] }) }, 'Disagio')));
    // Un riscaldamento messo per sbaglio si riporta tra le serie di lavoro. Il contrario non esiste: una serie di lavoro non si trasforma
    // in riscaldamento (toglieva una serie dalla scheda); il riscaldamento si aggiunge come serie in più («Aggiungi riscaldamento»).
    if (u.warmup) {
      extra.append(h('div', { class: 'row mb-3 gap-3' },
        h('button', { class: 'chip', onClick: () => upd({ warmup: false }) }, 'Non è un riscaldamento'),
        h('span', { class: 'foot' }, 'Non conta come serie di lavoro né nei massimali.')));
    }
    // togliere la serie è raro e distruttivo: sta qui dentro, non accanto al titolo dove si tocca per sbaglio
    extra.append(h('button', { class: 'btn plain danger sm pl-0', onClick: togli }, icon('cestino'), 'Togli questa serie'));
    const categoria = exMap.get(e.exerciseId)?.categoria;
    if (!u.warmup && ['pliometria', 'potenza'].includes(categoria)) {
      extra.append(h('div', { class: 'stack gap-1 mt-2' },
        h('span', { class: 'foot' }, 'Qualità del movimento (facoltativa)'),
        h('div', { class: 'chips' }, [['mantenuta', 'Mantenuta'], ['in-calo', 'In calo']].map(([key, label]) =>
          h('button', { class: 'chip', 'aria-pressed': String(s.quality === key), onClick: () => upd({ quality: s.quality === key ? null : key }) }, label)))));
    }
    const aperto = !!(s.note || flagAny || s.quality || extraAperti.has(u.id));
    extra.hidden = !aperto;
    const altro = h('button', { class: 'btn plain sm altro', 'aria-expanded': String(aperto), onClick: (ev) => {
      extra.hidden = !extra.hidden;
      if (extra.hidden) extraAperti.delete(u.id); else { extraAperti.add(u.id); compare(extra); }
      ev.currentTarget.setAttribute('aria-expanded', String(!extra.hidden));
    } }, icon('regola'), h('span', null, 'Altro'));
    if (rpeChiusa) el.append(h('div', { class: 'row wrap between dock-extra' }, rpeToggle, dock ? latiBtn : null, altro), rpeEl, extra); else el.append(altro, extra);
    // superset: dopo questa serie si passa subito all'altro esercizio, senza recupero
    if (!unitaFatta(u) && !u.warmup && compagno(w.entries, e.id)) {
      const seq = sequenzaSerie(w.entries);
      const kk = seq.findIndex((x) => x.setId === u.righe[u.righe.length - 1].id);
      const dopo = kk >= 0 && !seq[kk].fineGiro ? w.entries.find((x) => x.id === seq[kk + 1]?.entryId) : null;
      el.append(h('p', { class: 'foot', style: 'margin:0 var(--sp-1) var(--sp-3)' }, dopo ? `Poi: ${dopo.exerciseName}, senza recupero.` : 'Fine del giro: poi il recupero.'));
    }
    if (tenuta && tenuta.uid === u.id && !unitaFatta(u)) { el.append(boxTenuta()); return el; }
    const actions = h('div', { class: 'row' });
    // «Copia» solo quando cambierebbe qualcosa: di solito la serie parte già dai valori della precedente (propagateLoad),
    // e un pulsante che non fa nulla toglie spazio a «Fatta»
    // con «Avvia» accanto, «Copia» resta solo icona (ha l'etichetta per i lettori di schermo): «Fatta» non si accorcia
    const conAvvia = !!(time && live());
    const diversa = u.righe.some((r, j) => riferimenti[j] && Object.keys(riferimenti[j]).some((k) => riferimenti[j][k] !== (r[k] ?? null)));
    if (diversa && !unitaFatta(u)) {
      actions.append(h('button', { class: 'btn gray', 'aria-label': 'Copia precedente', title: i > 0 ? 'Copia i valori della serie precedente' : 'Copia i valori dell\'ultima volta', onClick: () => {
        mutateEntry(e.id, (x) => u.righe.reduce((acc, r, j) => riferimenti[j]
          ? updateSet(acc, r.id, { ...riferimenti[j], autoBodyweight: false, autoLoad: false, caricoManuale: true, doseManuale: true }, nowIso())
          : acc, x));
        redrawEntry(e.id); drawBar();
        toast(i > 0 ? 'Valori della serie precedente' : 'Valori dell\'ultima volta');
      } }, icon('copia'), conAvvia ? null : 'Copia'));
    }
    if (unitaFatta(u)) actions.append(h('button', { class: 'btn gray grow', onClick: () => upd({ done: false }) }, 'Segna non fatta'), h('button', { class: 'btn primary grow', onClick: () => setActive(firstUndone(), true) }, 'Ok'));
    else {
      // nelle serie a tempo il gesto principale è «Avvia» (a fine conto la serie si segna da sola); «Fatta» resta a fianco
      if (conAvvia) actions.append(h('button', { class: 'btn primary grow fs-title3', style: 'min-height:56px', 'aria-label': 'Avvia il conto alla rovescia', onClick: () => avviaTenuta(e, u) }, icon('cronometro'), 'Avvia'));
      actions.append(h('button', { class: conAvvia ? 'btn gray fatta' : 'btn primary grow fs-title3 fatta', style: 'min-height:56px', onClick: (ev) => finishSet(e, u, ev) }, icon('spunta'), 'Fatta'));
    }
    el.append(actions);
    return el;
  }

  // Un doppio tocco su «Fatta» non deve segnare anche la serie dopo: il secondo tocco cadrebbe sul pannello nuovo
  // (o sulla riga della serie appena fatta, riaprendola). Si ignora solo un secondo tocco ravvicinato (400 ms) nello stesso
  // punto (40 px) e senza nient'altro in mezzo: se l'utente ha già usato il pannello nuovo (carico, + o −, RPE) o tocca un
  // altro esercizio (superset), il suo «Fatta» è voluto.
  let ultimaFatta = { t: -1e9, x: 0, y: 0 };
  const adesso = () => globalThis.performance?.now?.() ?? Date.now();
  const doppioTocco = (ev) => adesso() - ultimaFatta.t < 400 && Math.hypot((ev?.clientX ?? 0) - ultimaFatta.x, (ev?.clientY ?? 0) - ultimaFatta.y) < 40;
  // i comandi fissi in basso stanno fuori dalla pagina: vale anche per loro
  for (const zona of [root, dockBox]) {
    zona.addEventListener('click', (ev) => { if (!ev.target.closest?.('.fatta, .setrow')) ultimaFatta = { t: -1e9, x: 0, y: 0 }; }, true);
    zona.addEventListener('input', () => { ultimaFatta = { t: -1e9, x: 0, y: 0 }; }, true);
  }
  // `u`: la serie che si conclude (core/lati.js): una riga, oppure Dx e Sx insieme, con un solo tocco.
  function finishSet(e, u, ev) {
    if (doppioTocco(ev)) return;
    // un valore molto lontano dal solito (1000 al posto di 100) si chiede subito: dopo entrerebbe in record e proposte
    // (il pannello non si ridisegna mentre si scrive: i valori si leggono dalla seduta, non da `u`)
    const adessoE = w.entries.find((x) => x.id === e.id);
    const strano = u.warmup || !adessoE ? null : domandaInsolita(adessoE.sets.filter((x) => u.righe.some((r) => r.id === x.id)), adessoE, lastPerformance(others, e.exerciseId));
    if (strano) {
      askConfirm({ title: strano.titolo, text: strano.testo, ok: 'È giusto', cancel: 'Correggo' }).then((ok) => {
        const en = ok && live() ? w.entries.find((x) => x.id === e.id) : null;
        if (!en || !unitaDi(en, u.id) || unitaFatta(unitaDi(en, u.id))) return;
        mutateEntry(e.id, (x) => strano.ids.reduce((acc, id) => updateSet(acc, id, { confermata: true }, nowIso()), x));
        const pronto = w.entries.find((x) => x.id === e.id);
        finishSet(pronto, unitaDi(pronto, u.id), null);
      });
      return;
    }
    ultimaFatta = { t: adesso(), x: ev?.clientX ?? 0, y: ev?.clientY ?? 0 };
    ultimoFatto = e.id;
    unlockAudio();
    const s = u.righe[0];
    const ultimaRiga = u.righe[u.righe.length - 1];
    const restPrima = w.rest;
    const numero = unitaSerie(e).filter((x) => !x.warmup).findIndex((x) => x.id === u.id) + 1;
    // una riga sola di un lavoro unilaterale (sedute vecchie, lato scelto a mano): la successiva propone l'altro lato
    const sdNext = e.laterality === 'unilaterale' && !u.coppia && s.side ? (s.side === 'dx' ? 'sx' : 'dx') : null;
    // senza carico indicato, per gli esercizi a peso corporeo vale il peso corporeo del profilo
    const passo = passoPer(exMap.get(e.exerciseId), settings);
    mutateEntry(e.id, (x) => u.righe.reduce((acc, r) => propagateLoad(updateSet(acc, r.id, { done: true, ...autoBodyweightPatch(acc, acc.sets.find((z) => z.id === r.id), bodyKg) }, nowIso()), r.id, { passo }), x));
    if (sdNext) {
      const en = w.entries.find((x) => x.id === e.id);
      const nxt = visibleSets(en).find((x) => !x.done);
      if (nxt && !nxt.side) mutateEntry(e.id, (x) => updateSet(x, nxt.id, { side: sdNext }, nowIso()));
    }
    active = firstUndone();
    const finito = w.entries.find((x) => x.id === e.id);
    const lavoroFinito = unitaSerie(finito).filter((x) => !x.warmup);
    // con le serie differenziate lo sforzo si chiede alla fine di quelle pesanti: è quello che serve a salire
    chiediSforzo = !u.warmup && !s.leggera && e.measure === 'kg_reps' && e.plan?.rpe != null && lavoroFinito.filter((x) => !x.righe[0].leggera).every((x) => unitaFatta(x) || unitaLasciata(x)) && u.righe.every((r) => r.rpe == null && r.rir == null)
      ? { eid: e.id, ids: u.righe.map((r) => r.id) } : null;
    ultimaUnita = u.warmup ? null : { eid: e.id, ids: u.righe.map((r) => r.id) };
    redrawEntry(e.id);
    // a esercizio finito la card si chiude in una riga con la spunta: la conferma la dà quella spunta
    const chiusa = cards.get(e.id)?.classList.contains('fatta');
    conferma(chiusa ? cards.get(e.id).querySelector('.compatta-stato') : root.querySelector(`.setrow[data-set="${s.id}"] .n`));
    const nxtEntry = w.entries.find((x) => x.sets.some((z) => z.id === active));
    if (nxtEntry && nxtEntry.id !== e.id) redrawEntry(nxtEntry.id);
    drawBar();
    // un record di carico ha il suo segnale; ogni esercizio una volta sola nella seduta
    const record = u.warmup ? null : workoutRecords(others.concat([w]), w).find((r) => r.exerciseId === e.exerciseId);
    if (record && !recordSegnati.has(e.exerciseId)) { recordSegnati.add(e.exerciseId); segnale('record'); toast(`Nuovo record: ${record.name}, ${kgFmt(record.load)} kg`); } else segnale('serie');
    // il recupero parte solo a fine giro: in un superset, dopo la serie del secondo esercizio (e dura quanto il più lungo dei due)
    const fineGiro = sequenzaSerie(w.entries).find((x) => x.setId === ultimaRiga.id)?.fineGiro !== false;
    if (settings.restAuto && active && !u.warmup && fineGiro) startRest(recuperoDelGiro(w.entries, e.id, ultimaRiga.id, settings.restDefaultSec || 90));
    if (active) requestAnimationFrame(mostraAttiva);
    else stopRest();
    // un tocco sbagliato su «Fatta» si annulla subito: la serie torna da fare e il recupero appena partito si ferma
    const restNuovo = w.rest && w.rest !== restPrima ? w.rest : null;
    const annulla = () => {
      if (!live()) return;
      chiediSforzo = null;
      ultimaUnita = null;
      ultimaFatta = { t: -1e9, x: 0, y: 0 }; // dopo «Annulla» il prossimo «Fatta» è voluto, anche se subito e nello stesso punto
      mutateEntry(e.id, (x) => u.righe.reduce((acc, r) => updateSet(acc, r.id, { done: false }, nowIso()), x));
      if (restNuovo && w.rest === restNuovo) stopRest();
      active = s.id;
      redrawAll(); drawBar();
      requestAnimationFrame(mostraAttiva);
    };
    const testo = u.warmup ? 'Riscaldamento fatto' : chiusa ? `Serie ${numero} fatta: esercizio completato` : `Serie ${numero} fatta`;
    // (0.42.0) con il recupero appena partito «Annulla» sta nel timer (un avviso in più lo copriva); altrimenti l'avviso di sempre
    if (restNuovo && w.rest === restNuovo) {
      document.querySelectorAll('#layer .toast[data-solo-qui]').forEach((t) => t.remove()); // un «Annulla» solo: quello dell'ultima serie
      annullaNelTimer = { rest: restNuovo, testo: !active ? 'Tutte fatte' : u.warmup ? 'Riscaldamento fatto' : `Serie ${numero} fatta`, fn: annulla, fino: Date.now() + DURATA_ANNULLA_MS };
      drawRest();
    } else {
      if (annullaNelTimer) { annullaNelTimer = null; drawRest(); } // l'«Annulla» del timer era della serie prima: ne resta uno solo
      if (active) { toast(testo, { action: { label: 'Annulla', fn: annulla }, soloQui: true }); return; }
      document.querySelectorAll('#layer .toast[data-solo-qui]').forEach((t) => t.remove());
      annullaFinale = () => { annullaFinale = null; annulla(); };
      chiaveFoot = '';
      drawFoot();
      requestAnimationFrame(mostraFine);
    }
  }
  // Porta in vista «Termina la seduta», scorrendo solo #view.
  function mostraFine() {
    const sc = document.getElementById('view');
    if (!sc || !foot.firstElementChild) return;
    const basso = Math.min(sc.getBoundingClientRect().bottom, dockOn() && !dockBox.hidden ? dockBox.getBoundingClientRect().top : innerHeight) - 16;
    const delta = foot.getBoundingClientRect().bottom - basso;
    if (delta > 4) sc.scrollBy({ top: delta, behavior: riduci() ? 'auto' : 'smooth' });
  }

  // «Aggiungi serie»: nei lavori unilaterali è una serie intera (Dx e Sx), negli altri una riga. I valori partono da quelli dell'ultima serie di lavoro.
  function addNewSet(e) {
    const lavoro = unitaSerie(e).filter((x) => !x.warmup);
    const ref = lavoro[lavoro.length - 1]?.righe[0] || visibleSets(e).filter((x) => !x.warmup).pop();
    const vals = ref ? { load: ref.load, reps: ref.reps, durationSec: ref.durationSec, ...(ref.leggera ? { leggera: true, autoLoad: !!ref.autoLoad } : {}) } : {};
    let primaId = null;
    if (e.laterality === 'unilaterale') {
      mutateEntry(e.id, (x) => { const y = addCoppia(x, vals, nowIso()); primaId = y.sets[y.sets.length - 2].id; return y; });
    } else {
      mutateEntry(e.id, (x) => { const y = addSet(x, vals, nowIso()); primaId = y.sets[y.sets.length - 1].id; return y; });
    }
    active = primaId;
    redrawAll(); drawBar();
  }

  // ---- serie a tempo: conto alla rovescia (preparazione, tenuta, cambio lato). Il tempo si calcola dagli orari, non dai tick:
  // al ritorno in primo piano si ricalcola subito. Alla fine scrive la durata nelle righe e segna la serie «Fatta».
  function avviaTenuta(e, u) {
    unlockAudio(); tocco();
    const en = w.entries.find((x) => x.id === e.id);
    const righe = u.righe.map((r) => en.sets.find((z) => z.id === r.id)).filter(Boolean);
    const passi = [{ nome: 'Preparati', sec: par('tempo.preparazioneSec') }];
    righe.forEach((r, i) => {
      passi.push({ nome: righe.length > 1 ? `Tenuta · ${r.side === 'sx' ? 'Sinistra' : 'Destra'}` : 'Tenuta', sec: Number(r.durationSec) > 0 ? Number(r.durationSec) : 30, riga: r.id });
      if (i < righe.length - 1) passi.push({ nome: 'Cambia lato', sec: par('tempo.cambioLatoSec') });
    });
    // con un ritmo (contrazioni ripetute) la tenuta dice quando spingere e quando rilassare, con una vibrazione a ogni cambio
    tenuta = { uid: u.id, eid: e.id, passi, i: 0, endsAt: Date.now() + passi[0].sec * 1000, tempoEl: null, nomeEl: null, ritmo: ritmoDi(en.plan), fase: null };
    clearInterval(tenutaTick);
    tenutaTick = setInterval(tickTenuta, 250);
    redrawEntry(e.id);
  }
  function fermaTenuta() {
    if (!tenuta) return;
    const t = tenuta;
    const passo = t.passi[t.i];
    // fermata a metà tenuta: si scrive il tempo davvero tenuto, la serie la conferma l'utente con «Fatta»
    if (passo.riga) {
      const fatti = Math.max(0, Math.round(passo.sec - (t.endsAt - Date.now()) / 1000));
      if (fatti > 0) mutateEntry(t.eid, (x) => updateSet(x, passo.riga, { durationSec: fatti, doseManuale: true }, nowIso()));
    }
    tenuta = null;
    clearInterval(tenutaTick);
    redrawEntry(t.eid); drawBar();
  }
  function tickTenuta() {
    if (!tenuta) return;
    const now = Date.now();
    while (tenuta && now >= tenuta.endsAt) {
      const passo = tenuta.passi[tenuta.i];
      if (settings.restSound) beep();
      vibra([120, 80, 120]);
      if (tenuta.i + 1 >= tenuta.passi.length) {
        const t = tenuta;
        tenuta = null;
        clearInterval(tenutaTick);
        mutateEntry(t.eid, (x) => t.passi.filter((q) => q.riga).reduce((acc, q) => updateSet(acc, q.riga, { durationSec: q.sec, doseManuale: true }, nowIso()), x));
        const en = w.entries.find((x) => x.id === t.eid);
        const u = en && unitaDi(en, t.passi.find((q) => q.riga).riga);
        if (en && u && !unitaFatta(u)) finishSet(en, u, null); else redrawEntry(t.eid);
        return;
      }
      tenuta.i += 1;
      tenuta.endsAt += tenuta.passi[tenuta.i].sec * 1000;
      if (passo.riga && tenuta) mutateEntry(tenuta.eid, (x) => updateSet(x, passo.riga, { durationSec: passo.sec, doseManuale: true }, nowIso()));
    }
    if (tenuta?.tempoEl) {
      const t = tenuta;
      const passo = t.passi[t.i];
      const fase = faseRitmo(t, now);
      const chiave = fase && `${t.i}-${fase.numero}-${fase.spingi}`;
      if (chiave && chiave !== t.fase) { if (t.fase) vibra(fase.spingi ? [200] : [60]); t.fase = chiave; }
      t.nomeEl.textContent = nomePasso(passo, fase, t.ritmo);
      t.tempoEl.textContent = clock(Math.max(0, t.endsAt - now) + 999);
    }
  }
  function faseRitmo(t, now) {
    const passo = t.passi[t.i];
    if (!t.ritmo || !passo.riga) return null;
    const passati = Math.max(0, passo.sec - (t.endsAt - now) / 1000);
    const periodo = t.ritmo.su + t.ritmo.giu;
    return { numero: Math.min(t.ritmo.n, Math.floor(passati / periodo) + 1), spingi: passati % periodo < t.ritmo.su };
  }
  const nomePasso = (passo, fase, ritmo) => (fase ? `${passo.nome} · ${fase.spingi ? 'Spingi' : 'Rilassa'} ${fase.numero} di ${ritmo.n}` : passo.nome);
  function boxTenuta() {
    const t = tenuta;
    t.nomeEl = h('div', { class: 'foot fw-6' });
    t.tempoEl = h('div', { class: 'tempo num', role: 'timer', 'aria-live': 'off' });
    const box = h('div', { class: 'tenuta' }, t.nomeEl, t.tempoEl,
      h('button', { class: 'btn gray', onClick: fermaTenuta }, 'Ferma'));
    const passo = t.passi[t.i];
    t.nomeEl.textContent = nomePasso(passo, faseRitmo(t, Date.now()), t.ritmo);
    t.tempoEl.textContent = clock(Math.max(0, t.endsAt - Date.now()) + 999);
    return box;
  }

  // «Rampa»: tre serie di riscaldamento con carichi crescenti verso la serie di lavoro (core/rampa.js). Si aggiunge, non trasforma mai una
  // serie di lavoro, e non conta come lavoro. Si propone solo per i lavori principali con un carico di lavoro già scritto e nessun riscaldamento.
  const caricoLavoroDi = (e) => { const x = visibleSets(e).find((z) => !z.warmup && Number(z.load) > 0 && !z.autoBodyweight); return x ? Number(x.load) : null; };
  function rampaDi(e) {
    const ex = exMap.get(e.exerciseId);
    if (!live() || e.stopped || e.skipped || !ex || e.measure !== 'kg_reps' || ruoloDi(ex) !== 'principale') return [];
    if (!riscaldamentoPossibile(e, ex) || visibleSets(e).some((x) => x.warmup)) return [];
    const lavoro = caricoLavoroDi(e);
    return lavoro ? rampaRiscaldamento({ caricoLavoro: lavoro, passo: passoPer(ex, settings), barraKg, conBarra: usaDischi(ex) }) : [];
  }
  // Un solo comando: dove la rampa ha senso si sceglie tra le serie già calcolate e una serie da decidere, altrimenti si aggiunge subito.
  async function scegliRiscaldamento(e) {
    const rampa = rampaDi(e);
    if (!rampa.length) { addWarmup(e); return; }
    const v = await chooseAction('Riscaldamento', [
      { label: `Rampa: ${rampa.map((r) => `${kgFmt(r.load)} kg × ${r.reps}`).join(', ')}`, value: 'rampa', icon: 'tendenza' },
      { label: 'Una serie, scelgo io il carico', value: 'una', icon: 'piu' },
    ]);
    if (v === 'rampa') addRampa(e);
    if (v === 'una') addWarmup(e);
  }
  function addRampa(e) {
    const rampa = rampaDi(e);
    if (!rampa.length) return;
    let primaId = null;
    mutateEntry(e.id, (x) => rampa.reduce((acc, r, i) => {
      const o = addRiscaldamento(acc, { load: r.load, reps: r.reps }, nowIso());
      if (i === 0) primaId = o.nuova.id;
      return o.entry;
    }, x));
    active = primaId;
    redrawAll(); drawBar();
    requestAnimationFrame(mostraAttiva);
  }

  // «Aggiungi riscaldamento»: una serie in più, mai una serie di lavoro trasformata. Si può ripetere quante volte serve, ognuna
  // con il suo carico: la nuova parte dai valori dell'ultimo riscaldamento (da cambiare), oppure vuota la prima volta.
  function addWarmup(e) {
    const prec = unitaSerie(e).filter((x) => x.warmup).pop()?.righe[0];
    const vals = prec ? { load: prec.load ?? null, reps: prec.reps ?? null, durationSec: prec.durationSec ?? null } : {};
    let nuovaId = null;
    mutateEntry(e.id, (x) => { const r = addRiscaldamento(x, vals, nowIso()); nuovaId = r.nuova.id; return r.entry; });
    active = nuovaId;
    redrawAll(); drawBar();
    requestAnimationFrame(mostraAttiva);
  }

  async function entryMenu(e) {
    const ex = exMap.get(e.exerciseId);
    const hasDone = e.sets.some((s) => s.done && !s.deletedAt);
    const v = await chooseAction(e.exerciseName, [
      ex ? { label: 'Come si esegue (video e istruzioni)', value: 'info', icon: 'video' } : null,
      { label: 'Sostituisci esercizio (attrezzo occupato?)', value: 'swap', icon: 'scambia' },
      { label: settings.noteEsercizi?.[e.exerciseId] ? 'Modifica la tua nota' : 'Scrivi una nota per questo esercizio', value: 'nota', icon: 'matita' },
      !e.skipped && !e.stopped ? { label: 'Aggiungi una serie', value: 'serie', icon: 'piu' } : null,
      riscaldamentoPossibile(e, ex) ? { label: 'Aggiungi un riscaldamento', value: 'warm', icon: 'riscalda' } : null,
      MANUBRI_DA_DIRE.has(e.exerciseId) ? { label: settings.dueManubri?.[e.exerciseId] ? 'Scrivi il peso totale' : 'Uso due manubri: scrivo il peso di uno', value: 'manubri', icon: 'schede' } : null,
      e.caricoProposto ? { label: 'Perché questo carico', value: 'perche', icon: 'info' } : null,
      { label: 'Avvia recupero', value: 'rest', icon: 'cronometro' },
      e.skipped || e.stopped ? null : { label: doneSetsOf(e).length ? 'Termina qui (conserva le serie svolte)' : 'Salta esercizio', value: 'skip', icon: 'salta' },
      !hasDone && !e.plan ? { label: 'Rimuovi dalla seduta', value: 'remove', icon: 'cestino', danger: true } : null,
    ].filter(Boolean));
    if (v === 'info') showExercise(ex);
    if (v === 'swap') substitute(e);
    if (v === 'nota') notaEsercizio(e);
    if (v === 'manubri') {
      const dueManubri = cambiaManubri(settings, e.exerciseId);
      await repo.saveSettings({ dueManubri });
      settings.dueManubri = dueManubri;
      const due = !!dueManubri[e.exerciseId];
      mutateEntry(e.id, (x) => ({ ...x, manubri: due ? 2 : undefined }));
      redrawAll();
      toast(due ? 'Da ora qui scrivi il peso di un manubrio: il volume ne conta due. Le sedute passate restano come sono.' : 'Da ora qui scrivi il peso totale. Le sedute passate restano come sono.', { duration: 5200 });
    }
    if (v === 'serie') { aperte.add(e.id); addNewSet(e); }
    if (v === 'warm') scegliRiscaldamento(e);
    if (v === 'perche') spiegaProposta(e);
    if (v === 'rest') { unlockAudio(); startRest(e.plan?.restSec || settings.restDefaultSec || 90); }
    if (v === 'skip') { mutateEntry(e.id, (x) => (doneSetsOf(x).length ? { ...x, stopped: true } : { ...x, skipped: true, skipReason: 'saltato' })); active = firstUndone(); redrawAll(); drawBar(); }
    if (v === 'remove') { w = { ...w, entries: w.entries.filter((x) => x.id !== e.id) }; persist(); active = firstUndone(); redrawAll(); drawBar(); }
  }

  // Nota personale dell'esercizio (es. «sedile 4, presa stretta»): resta con l'esercizio in ogni seduta, nelle impostazioni (finisce nel backup).
  function notaEsercizio(e) {
    const att = settings.noteEsercizi?.[e.exerciseId] || '';
    const ta = h('textarea', { rows: '3', maxlength: '200', 'aria-label': `Nota per ${e.exerciseName}`, placeholder: 'Per esempio: sedile 4, presa stretta' });
    ta.value = att;
    openSheet((close) => h('div', null,
      h('h2', null, e.exerciseName),
      h('p', { class: 'foot mb-3' }, 'Resta con l\'esercizio, in ogni seduta. Non viene mai inviata a Claude.'),
      ta,
      h('div', { class: 'row gap-2 mt-3' },
        h('button', { class: 'btn gray grow', onClick: () => close() }, 'Annulla'),
        h('button', { class: 'btn primary grow', onClick: async () => {
          const testo = ta.value.trim().slice(0, 200);
          const nuove = { ...(settings.noteEsercizi || {}) };
          if (testo) nuove[e.exerciseId] = testo; else delete nuove[e.exerciseId];
          await repo.saveSettings({ noteEsercizi: nuove });
          settings.noteEsercizi = nuove;
          close();
          redrawAll();
        } }, 'Salva'))), { label: 'Nota personale' });
  }

  // L'azione «Anche nella scheda» dell'avviso: nasce una versione nuova, la seduta di oggi e quelle passate non cambiano.
  async function ancheNellaScheda(e, pick, motivo) {
    const prog = w.source?.programId ? await repo.getProgram(w.source.programId) : null;
    if (!prog?.isCurrent || !prog.active.sessions.some((s) => s.exercises.some((x) => x.id === e.plan.id && x.exerciseId === e.exerciseId))) return null;
    const m = MOTIVI_SOSTITUZIONE.find((x) => x.id === motivo);
    return { label: 'Anche nella scheda', fn: async () => {
      const res = applicaVariazioni(prog.active, [{ tipo: 'sostituisci', peId: e.plan.id, aExerciseId: pick.id, motivoId: m.motivoId, motivo: `${m.label} (in seduta)` }], exMap, nowIso());
      if (!res.ok) { toast(res.errors[0]); return; }
      const v = await repo.saveProgramVersion(prog.id, { sessions: res.sessions, note: 'Sostituzione decisa in seduta', origin: 'progressione', changeLog: res.changeLog });
      toast(`Versione ${v.number} della scheda creata: la precedente resta.`);
    } };
  }

  async function substitute(e) {
    const done = doneSetsOf(e).length;
    const total = righePreviste(e.plan, e.laterality) || visibleSets(e).filter((x) => !x.warmup).length;
    if (done && done >= total) {
      toast('Tutte le serie di questo esercizio sono già svolte: se vuoi continuare, aggiungi un altro esercizio.', { duration: 5200 });
      return;
    }
    const ex = exMap.get(e.exerciseId);
    // prima le alternative scritte nella scheda, poi quelle tipizzate del catalogo (simili, stesso movimento, più facili…)
    const prefer = preferitiPerSostituzione(ex, [...exMap.values()], { alternativeScheda: e.plan?.alternatives || [], attrezzi: profiloSeduta.attrezzatura || [], evita: profiloSeduta.eserciziEvitati || [] });
    const scelta = await scegliSostituto(repo, { ex, esercizi: [...exMap.values()], profilo: profiloSeduta, preferiti: settings.preferiti || [], nonProposti: nonProporre(settings), prefer, presenti: w.entries.filter((x) => !(x.skipped && x.skipReason === 'sostituito')).map((x) => x.exerciseId) });
    if (!scelta) return;
    const pick = scelta.ex;
    exMap.set(pick.id, pick);
    const cambiaMisura = e.plan && e.measure !== pick.measure;
    const dose = cambiaMisura ? newPrescription(pick) : e.plan;
    const { keep, fresh, remaining, bloccata } = replaceEntry(e, pick, nowIso(), dose);
    if (bloccata) return;
    if ((cambiaMisura || e.laterality !== pick.laterality) && !(await askConfirm({
      title: 'Sostituire con ' + pick.name + '?',
      text: fresh.plan ? describePlan(fresh.plan, pick.measure) + '. Puoi modificare i valori in seduta.' : 'Le serie svolte rimangono nello storico.',
      ok: 'Sostituisci',
    }))) return;
    // le serie del nuovo esercizio sono solo quelle rimaste (con i valori iniziali dell'ultima volta)
    const fresh0 = await entryFor(repo, pick, fresh.plan, nowIso(), remaining, w.date);
    const i = entryIndex(e.id);
    const next = [...w.entries];
    // se l'originale resta in seduta (serie già svolte) il superset resta con lui; il nuovo esercizio va da solo
    const nuova = { ...fresh, motivoSostituzione: scelta.motivo, sets: fresh0.sets, caricoProposto: fresh0.caricoProposto, manubri: fresh0.manubri };
    if (!keep.skipped && nuova.plan?.abbinato) nuova.plan = (({ abbinato, ...r }) => r)(nuova.plan);
    next.splice(i, 1, keep, nuova);
    // il nuovo esercizio (o quello che lo segue) potrebbe non essere più compatibile: in quel caso si fa un esercizio alla volta
    const norm = normalizzaRighe(next, exMap);
    w = { ...w, entries: norm.entries };
    const notaSuperset = norm.rimossi.length ? ' Il superset non è più possibile: un esercizio alla volta.' : '';
    persist();
    active = firstUndone();
    redrawAll(); drawBar();
    // un attrezzo occupato vale per oggi; con gli altri motivi si può cambiare anche la scheda, con il motivo già scritto
    const anche = scelta.motivo !== 'occupato' && e.plan?.id && !e.plan.daSeduta ? await ancheNellaScheda(e, pick, scelta.motivo) : null;
    toast((done ? `Sostituito con ${pick.name}: ${remaining === 1 ? 'resta 1 serie' : `restano ${remaining} serie`}.` : `Sostituito con ${pick.name}.`) + notaSuperset, { duration: notaSuperset || anche ? 5200 : undefined, action: anche });
  }

  async function addExercise() {
    const pick = await pickExercise(repo, { title: 'Aggiungi esercizio' });
    if (!pick) return;
    exMap.set(pick.id, pick);
    const entry = await entryFor(repo, pick, null, nowIso(), null, w.date);
    w = { ...w, entries: [...w.entries, entry] };
    persist();
    active = visibleSets(entry)[0]?.id || active;
    redrawAll(); drawBar();
    requestAnimationFrame(mostraAttiva);
  }

  // ---- chiusura e stato della seduta (foglio dell'esito e riepilogo in sedutaFine.js)
  function finishSheet() {
    apriEsito({
      w, live,
      persist: async (nuova) => {
        const prima = w;
        w = nuova;
        const ok = await persist();
        // non salvata: resta «in corso» con ciò che c'era (anche le modifiche non ancora scritte), mai chiusa a metà
        if (!ok) { w = prima; mostraAllarme(emergenza.salva(prima, nowIso())); }
        document.body.classList.remove('has-rest');
        return ok;
      },
      onSalvata: async () => {
        chiudiNativo();
        allineaSalute(repo, w.id).catch(() => {});
        const sc = document.getElementById('view');
        if (sc) sc.scrollTop = 0; // il riepilogo sta in cima: non si resta in fondo alla pagina
        await ctx.render();
      },
    });
  }
  function drawSummary() {
    if (live()) { replace(summaryBox); return; }
    replace(summaryBox, h('div', { class: 'riepilogo' }, riepilogoSeduta({ w, others, exMap })));
  }

  // Azioni della seduta: le rare (data, esito, riapertura, annullamento) stanno qui, mai a tutta larghezza in fondo alla pagina.
  async function menuSeduta() {
    const chiusa = ['completata', 'parziale', 'saltata'].includes(w.status);
    const v = await chooseAction(w.name, [
      live() ? { label: 'Aggiungi esercizio', value: 'add', icon: 'piu' } : null,
      live() ? { label: 'Ho poco tempo', value: 'tempo', icon: 'cronometro' } : null,
      chiusa ? { label: 'Cambia esito, sforzo o note', value: 'esito', icon: 'matita' } : null,
      w.status !== 'annullata' ? { label: 'Cambia data', value: 'data', icon: 'calendario' } : null,
      chiusa ? { label: 'Riapri per continuare', value: 'riapri', icon: 'ripristina' } : null,
      w.status !== 'annullata' ? { label: 'Annulla questa seduta', value: 'annulla', icon: 'cestino', danger: true } : null,
    ].filter(Boolean));
    if (v === 'add') addExercise();
    if (v === 'tempo') tempoSheet();
    if (v === 'esito') finishSheet();
    if (v === 'data') changeDate();
    if (v === 'riapri') reopen();
    if (v === 'annulla') annullaSeduta();
  }
  async function annullaSeduta() {
    if (!(await askConfirm({ title: 'Annullare la seduta?', text: 'Non viene cancellata: resta nello storico come «annullata», non conta come lavoro svolto e puoi ripristinarla.', ok: 'Annulla la seduta', cancel: 'Indietro', danger: true }))) return;
    await persist();
    await repo.cancelWorkout(w.id);
    chiudiNativo();
    allineaSalute(repo, w.id).catch(() => {});
    document.body.classList.remove('has-rest');
    undoToast('Seduta annullata', async () => { await repo.restoreWorkout(w.id); allineaSalute(repo, w.id).catch(() => {}); ctx.render(); });
    ctx.render();
  }

  // In fondo: in corso, «Aggiungi esercizio» e, a serie finite, il pulsante principale «Termina la seduta» (l'azione che viene dopo);
  // chiusa, la seduta è un documento da consultare (le modifiche si fanno dal menu «⋯»); annullata, si può ripristinare.
  let chiaveFoot = '';
  function drawFoot() {
    const items = [];
    const tutteFatte = live() && !active && w.entries.some((e) => !e.skipped && unitaSerie(e).some((u) => !u.warmup));
    if (!tutteFatte) annullaFinale = null;
    const chiave = `${w.status}|${tutteFatte}|${!!annullaFinale}`;
    if (chiave === chiaveFoot) return;
    chiaveFoot = chiave;
    if (live()) {
      items.push(h('button', { class: 'btn gray block', onClick: addExercise }, icon('piu'), 'Aggiungi esercizio'));
      if (tutteFatte) items.push(h('button', { class: 'btn primary block', style: 'min-height:56px', onClick: finishSheet }, 'Termina la seduta'));
      if (annullaFinale) items.push(h('button', { class: 'btn plain block annulla-finale', onClick: () => annullaFinale?.() }, 'Annulla l\'ultima serie'));
    } else if (w.status === 'annullata') {
      items.push(h('button', { class: 'btn primary block', onClick: async () => { await repo.restoreWorkout(w.id); allineaSalute(repo, w.id).catch(() => {}); toast('Seduta ripristinata'); ctx.render(); } }, icon('ripristina'), 'Ripristina la seduta'));
    }
    replace(foot, items.length ? h('div', { class: 'stack mt-2' }, items) : null);
  }

  // «Ho poco tempo»: l'app stima il tempo delle serie che restano e propone che cosa lasciare. Non applica nulla da sola.
  function tempoSheet() {
    openSheet((close) => {
      const esito = h('div', { class: 'tempo-esito mt-3', 'aria-live': 'polite' });
      const testoPasso = (x) => (x.tipo === 'superset' ? `${x.nomi[0]} e ${x.nomi[1]} in superset`
        : x.tipo === 'esercizio' ? `${x.nome}: si lascia` : `${x.nome}: ${x.quante} serie in meno (ne ${x.restano === 1 ? 'resta 1' : `restano ${x.restano}`})`);
      const mostra = (minuti) => {
        const piano = pianoTempo(w.entries, exMap, { minuti, ...tempi });
        const stima = piano.minutiOra ? `Con quello che resta servono circa ${piano.minutiOra} minuti.` : 'Non restano serie da fare.';
        replace(esito,
          h('p', { class: 'fw-6' }, stima),
          piano.passi.length ? list(piano.passi.map((x) => cell({ title: testoPasso(x) }))) : null,
          piano.passi.length ? h('p', { class: 'foot mt-2' }, `Così circa ${piano.minutiDopo} minuti.`) : null,
          !piano.ci ? h('p', { class: 'foot mt-2' }, 'Principali, potenza e prevenzione restano. Puoi fermarti quando vuoi: quello che non fai risulta non svolto.')
            : !piano.passi.length && piano.minutiOra ? h('p', { class: 'foot' }, 'Ci stai senza togliere nulla.') : null,
          piano.passi.length ? h('button', { class: 'btn primary block mt-3', onClick: () => { close(); accorcia(piano); } }, 'Applica') : null,
          h('p', { class: 'foot mt-2' }, 'Stima con tempi medi: le serie lasciate non si cancellano, restano come non svolte.'));
      };
      const scelte = segmented([10, 15, 20, 30, 45].map((m) => [m, String(m)]), null, mostra, 'Minuti disponibili');
      return h('div', null, sheetBar('Ho poco tempo', { onClose: close }), h('div', { class: 'scala-h' }, 'Quanti minuti hai ancora?'), scelte, esito);
    }, { label: 'Ho poco tempo' });
  }
  function accorcia(piano) {
    const prima = new Map(w.entries.map((e) => [e.id, e]));
    w = { ...w, entries: normalizzaRighe(applicaTempo(w.entries, piano), exMap).entries };
    persist();
    active = firstUndone(); redrawAll(); drawBar();
    // «Annulla» toglie solo ciò che ha messo la proposta: le serie fatte nel frattempo restano fatte
    undoToast('Seduta accorciata', () => {
      w = { ...w, entries: w.entries.map((e) => {
        const p0 = prima.get(e.id);
        if (!p0) return e;
        const lasciateOra = new Set(p0.sets.filter((s) => s.lasciata).map((s) => s.id));
        const x = { ...e, plan: p0.plan, sets: e.sets.map((s) => { if (!s.lasciata || lasciateOra.has(s.id)) return s; const { lasciata, ...resto } = s; return resto; }) };
        return e.skipped && e.skipReason === 'tempo' && !p0.skipped ? { ...x, skipped: false, skipReason: p0.skipReason || '' } : x;
      }) };
      persist(); active = firstUndone(); redrawAll(); drawBar();
    });
  }

  function changeDate() {
    openSheet((close) => {
      const input = h('input', { type: 'date', value: w.date, max: dateStr(), 'aria-label': 'Data della seduta' });
      const legata = w.source?.sessionId ? (w.plannedDate || w.date) : null;
      return h('div', null, sheetBar('Data della seduta', { onCancel: () => close(), onDone: async () => {
        if (!input.value) return;
        await persist();
        await repo.setWorkoutDate(w.id, input.value);
        close(); toast('Data aggiornata'); ctx.render();
      } }), input,
      legata ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, `Resta collegata alla seduta prevista del ${formatDate(legata)}: cambiare il giorno non la trasforma in un allenamento in più.`) : null);
    }, { label: 'Data della seduta' });
  }

  async function reopen() {
    try {
      await persist();
      await repo.reopenWorkout(w.id);
      toast('Seduta riaperta');
      ctx.render();
    } catch (e) {
      toast(e.message || 'Non posso riaprirla');
    }
  }

  // ---- app sospesa e ripresa (iPhone: schermo bloccato, cambio di app). I tempi si calcolano dagli orari salvati, mai dal numero di tick:
  // al ritorno si ricalcola subito, senza aspettare il prossimo giro del timer. Uscendo, un valore scritto e non confermato si salva.
  const inSospeso = () => {
    const a = document.activeElement;
    if (live() && a?.matches?.('.panel input, .panel textarea')) a.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const alRitorno = () => { if (document.visibilityState === 'hidden') return; aggiornaTempo?.(); aggiornaRecupero?.(); vistaRecupero?.aggiorna(); tickTenuta(); aggiornaBlocco(true); };
  const alCambio = () => { if (document.visibilityState === 'hidden') inSospeso(); else alRitorno(); };
  document.addEventListener('visibilitychange', alCambio);
  window.addEventListener('pageshow', alRitorno);
  window.addEventListener('pagehide', inSospeso);

  // ---- tastiera aperta su un campo della serie: una barra appoggiata sopra la tastiera con «Chiudi» e «Fatta», come le barre
  // sopra la tastiera delle app di iOS. Il tastierino numerico di iPhone non ha il tasto «Fine» e con la tastiera aperta
  // «Fatta» resterebbe sotto di lei: così, scritto il carico, si conclude la serie con un tocco, su qualunque schermo.
  // Si posiziona con --kb, la stessa misura della tastiera usata dai pannelli (vista.js).
  const campoSerie = () => { const a = document.activeElement; return a?.matches?.('.panel .stepper input') ? a : null; };
  const confermaCampo = (a) => { if (a) { a.dispatchEvent(new Event('change', { bubbles: true })); a.blur(); } };
  // il campo si ricorda al primo contatto del dito: toccando la barra il fuoco può lasciarlo prima del click
  // (niente preventDefault sul pointerdown: con il tocco annullerebbe anche il click, su iPhone come in WebKit)
  let campoAlTocco = null;
  const ricorda = () => { campoAlTocco = campoSerie() || campoAlTocco; };
  const campo = () => { const c = campoSerie() || campoAlTocco; campoAlTocco = null; return c; };
  const barraTastiera = h('div', { class: 'barra-tastiera', hidden: true, role: 'toolbar', 'aria-label': 'Serie in corso' },
    h('button', { class: 'btn gray', onPointerdown: ricorda, onClick: () => confermaCampo(campo()) }, 'Chiudi'),
    h('button', { class: 'btn primary grow', onPointerdown: ricorda, onClick: (ev) => {
      confermaCampo(campo());
      const e = w.entries.find((x) => x.sets.some((z) => z.id === active));
      const u = e ? unitaDi(e, active) : null; // la serie intera (Dx e Sx insieme, se è una serie unilaterale)
      if (e && u && live()) finishSet(e, u, ev);
    } }, icon('spunta'), 'Fatta'));
  document.querySelectorAll('body > .barra-tastiera').forEach((n) => n.remove());
  document.body.append(barraTastiera);
  const aggiornaBarraTastiera = () => { barraTastiera.hidden = !(live() && campoSerie() && document.documentElement.classList.contains('kb-aperta')); };
  const allaTastiera = () => { aggiornaBarraTastiera(); setTimeout(aggiornaBarraTastiera, 120); };
  for (const zona of [root, dockBox]) {
    zona.addEventListener('focusin', allaTastiera);
    zona.addEventListener('focusout', () => setTimeout(aggiornaBarraTastiera, 250)); // non sparire sotto il dito mentre si tocca la barra
  }
  window.visualViewport?.addEventListener('resize', allaTastiera);
  // ---- schermo acceso mentre la seduta è aperta (se l'impostazione lo chiede e il telefono lo consente)
  schermoAcceso(live() && settings.schermoAcceso !== false);

  replace(faseBox, gettoneFase());
  redrawAll();
  drawBar();
  drawSummary();
  drawFoot();
  drawRest();
  aggiornaBlocco(true); // la schermata di blocco segue la seduta da quando si apre
  if (daCopia) persist(); // si riprova subito: se non riesce, l'allarme resta in vista
  return { node: root, destroy: () => {
    clearInterval(tick); clearInterval(restTick); clearInterval(tenutaTick); clearTimeout(attesaSalvataggio); osservaPannello(null); pill.remove(); document.body.classList.remove('has-rest', 'has-dock');
    areaSeduta?.removeEventListener('scroll', alMovimento);
    roDock?.disconnect(); dockBox.remove(); document.documentElement.style.removeProperty('--dock-h');
    document.removeEventListener('visibilitychange', alCambio);
    window.removeEventListener('pageshow', alRitorno);
    window.removeEventListener('pagehide', inSospeso);
    window.visualViewport?.removeEventListener('resize', allaTastiera);
    barraTastiera.remove();
    schermoAcceso(false);
  } };
}
