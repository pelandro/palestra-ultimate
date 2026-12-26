// «Questa settimana è diversa» (0.55): meno giorni, meno minuti, una gara o un rientro. La scheda NON si tocca: ne esce un foglio
// valido solo per una settimana (record in `kv`), con le stesse sedute (stessi ID) adattate. La settimana dopo torna la scheda.
// Priorità dichiarata (scelta applicata, docs/PROGRAMMAZIONE.md): prima il lavoro pesante dei principali, anche con poche serie; poi la
// prevenzione se si gioca; poi potenza e salti se il campo non li dà già; i complementari per ultimi. Le serie perse non si
// accumulano: non si recuperano nelle altre sedute né la settimana dopo. Dati puri, propone e basta.
import { ruoloDi } from './catalog.js';
import { p } from './parametri.js';
import { durataSeduta } from './durata.js';
import { direzioneDi } from './identita.js';
import { compatibili, normalizza } from './superset.js';
import { conSerie } from './serieDiverse.js';
import { sedutaAlleggerita, sedutaPochiSalti } from './serieLeggere.js';
import { orePrimaGara } from './fase.js';
import { addDays, daysBetween, isoWeekday, weekStart, eachDay, GIORNI_NOMI } from './dates.js';
import { isActive, eventTitle } from './eventi.js';
import { isCounted } from './calc.js';

const SETTE = GIORNI_NOMI.length;
const ruolo = (x) => x.pe.ruolo || ruoloDi(x.ex);
const gambeForza = (ex) => ex.gruppo === 'gambe' && ex.categoria === 'forza';
// Le tre famiglie che una settimana, anche di una seduta sola, non dovrebbe perdere.
function famiglia(ex) {
  if (gambeForza(ex)) return 'gambe';
  const d = direzioneDi(ex);
  if (d) return d.split('-')[0];
  return ex.pattern === 'push' ? 'spinta' : ex.pattern === 'pull' ? 'tirata' : null;
}
const chiave = (ex) => direzioneDi(ex) || (gambeForza(ex) ? `gambe-${ex.pattern}` : ex.pattern || ex.id);
const minutiDi = (exercises, exMap, ritmo = 1) => durataSeduta({ exercises }, exMap, { ritmo }).secondi / 60;

export function impegnoGambe(exercises, exMap) {
  const xs = exercises.map((pe) => ({ pe, ex: exMap.get(pe.exerciseId) })).filter((x) => x.ex);
  return { gambe: xs.some((x) => gambeForza(x.ex) && ruolo(x) === 'principale'), esplosiva: xs.some((x) => ['pliometria', 'potenza'].includes(x.ex.categoria)) };
}

const gare = (eventi) => eventi.filter((e) => isActive(e) && ['torneo', 'partita'].includes(e.type) && !['saltato', 'annullato'].includes(e.status));

// Un giorno troppo vicino a una gara per gambe pesanti e salti: durante, nelle ore prima (di più per chi è meno abituato) e, dopo un torneo, prima
// che siano passate circa 72 ore.
export function vicinoAGara(eventi, d, principiante = false) {
  const prima = Math.ceil(orePrimaGara(principiante) / 24);
  const dopo = Math.ceil(p('settimana.oreDopoTorneo') / 24);
  return gare(eventi).find((e) => { const fine = e.endDate || e.date; return (d >= e.date && d <= fine) || (d < e.date && daysBetween(d, e.date) < prima) || (e.type === 'torneo' && d > fine && daysBetween(fine, d) < dopo); }) || null;
}

// Il rientro dopo una pausa dura due settimane: circa metà delle serie, poi tre quarti (docs/ricerca, stag-rientro). `pausa`: i giorni
// senza sedute (fino a `data`, oppure quelli prima della ripresa); `dal`: il giorno della ripresa, se c'è già stata.
export function statoRientro(workouts, data) {
  const date = [...new Set(workouts.filter((w) => isCounted(w) && w.date < data).map((w) => w.date))].sort();
  const pausa = date.length ? daysBetween(date.at(-1), data) : null; const lunga = (n) => n >= p('rientro.giorni');
  if (pausa == null || lunga(pausa)) return { pausa, rientro: pausa == null ? 0 : 1, dal: null };
  for (let i = date.length - 1; i > 0; i--) if (lunga(daysBetween(date[i - 1], date[i]))) {
    const n = daysBetween(weekStart(date[i]), weekStart(data)) / SETTE + 1;
    return n === 1 || n === SECONDA ? { pausa: daysBetween(date[i - 1], date[i]), rientro: n, dal: date[i] } : { pausa, rientro: 0, dal: null };
  }
  return { pausa, rientro: 0, dal: null };
}
const SECONDA = 1 + 1;
// Prima settimana: i lavori principali tengono una serie in più degli altri. Seconda: quasi tutto.
const serieRientro = (pe, n, exMap) => {
  if (n === SECONDA) return Math.max(1, Math.round((pe.sets * p('rientro.serieDopoPct')) / 100));
  const x = (pe.sets * p('rientro.seriePct')) / 100;
  return Math.min(pe.sets, Math.max(1, (pe.ruolo || ruoloDi(exMap.get(pe.exerciseId))) === 'principale' ? Math.round(x) : Math.floor(x)));
};

// Che cosa c'è intorno a quei giorni: serve a proporre la settimana leggera e a spiegare i giorni. `pausa`: giorni dall'ultima seduta.
export function contestoSettimana({ date, eventi = [], workouts = [] }) {
  const g = gare(eventi);
  const torneo = g.find((e) => (e.type === 'torneo' || e.priority === 'A') && date.some((d) => { const n = daysBetween(d, e.date); return n >= 0 && n <= SETTE; }));
  const { pausa, rientro } = statoRientro(workouts, date[0]);
  // una gara qualunque in questi giorni o poco dopo: i salti si dimezzano anche se il resto della settimana non cambia
  const gara = g.find((e) => date.some((d) => { const n = daysBetween(d, e.date); return n >= 0 && n <= p('fase.giorniSettimanaGara'); })) || null;
  return {
    gara, leggera: !!torneo, pausa, rientro, // 1 o 2: prima o seconda settimana dopo una pausa
    perche: torneo ? `«${eventTitle(torneo)}» è vicino: di solito si riducono le serie e si tengono i carichi.` : '',
  };
}

function permutazioni(xs) { return xs.length <= 1 ? [xs] : xs.flatMap((x, i) => permutazioni(xs.toSpliced(i, 1)).map((r) => [x, ...r])); }
function combinazioni(xs, k) { return !k ? [[]] : xs.flatMap((x, i) => combinazioni(xs.slice(i + 1), k - 1).map((r) => [x, ...r])); }
const minore = (a, b) => { const i = a.findIndex((v, j) => v !== b[j]); return i >= 0 && a[i] < b[i]; };

// Sceglie quali sedute tenere: quelle i cui lavori principali coprono più famiglie (gambe, spinta, tirata) e più movimenti; a parità le prime della scheda.
function sceltaSedute(sedute, k) {
  const copre = (scelte) => new Set(scelte.flatMap((s) => s.voci.filter((x) => ruolo(x) === 'principale').map((x) => chiave(x.ex)))).size;
  const fam = (scelte, tutte) => new Set(scelte.flatMap((s) => s.voci.filter((x) => tutte || ruolo(x) === 'principale').map((x) => famiglia(x.ex)).filter(Boolean))).size;
  let migliore = null;
  for (const c of combinazioni(sedute, k)) {
    const costo = [-fam(c), -copre(c), -fam(c, true)];
    if (!migliore || minore(costo, migliore.costo)) migliore = { costo, c };
  }
  return migliore.c;
}

// Date: gambe pesanti e salti lontani dalle gare (48 ore prima, 72 dopo un torneo) e dal campo, non in giorni consecutivi; poi il
// giorno previsto dalla scheda, l'ordine della scheda e sedute distanziate. `conflitto`: con quei giorni non si poteva fare meglio.
function assegnaDate(sedute, date, { eventi, campo, exMap, principiante }) {
  const vicini = new Set(date.filter((d) => vicinoAGara(eventi, d, principiante)));
  const vicinoGara = (d) => vicini.has(d);
  const campoIl = (d) => campo.includes(isoWeekday(d));
  const imp = sedute.map((s) => impegnoGambe(s.exercises, exMap));
  let migliore = null;
  for (const combo of combinazioni(date, sedute.length)) {
    for (const ordine of permutazioni(sedute.map((_, i) => i))) {
      let c1 = 0; let c2 = 0; let c3 = 0; let c4 = 0; let c5 = 0;
      ordine.forEach((si, i) => {
        const d = combo[i];
        const duro = imp[si].gambe || imp[si].esplosiva;
        if (duro && vicinoGara(d)) c1++;
        if ((duro && campoIl(d)) || (imp[si].gambe && campoIl(addDays(d, 1)))) c2++;
        if (i && imp[si].gambe && imp[ordine[i - 1]].gambe && daysBetween(combo[i - 1], d) === 1) c3++;
        if (!(sedute[si].weekdays || []).includes(isoWeekday(d))) c4++;
        if (i && si < ordine[i - 1]) c5++;
      });
      const gap = combo.length > 1 ? Math.min(...combo.slice(1).map((d, i) => daysBetween(combo[i], d))) : 0;
      const costo = [c1, c2, c3, c4, c5, -gap];
      if (!migliore || minore(costo, migliore.costo)) migliore = { costo, giorni: new Map(ordine.map((si, i) => [si, combo[i]])) };
    }
  }
  return { giorni: migliore.giorni, conflitto: migliore.costo[0] > 0 };
}

// Fa stare la seduta nei minuti: superset tra complementari, meno serie complementari, meno complementari, poi meno serie principali.
// Prevenzione e un esercizio per ogni famiglia restano. Restituisce che cosa ha fatto, da raccontare.
function accorcia(exercises, exMap, minuti, ritmo) {
  let xs = exercises;
  const fatto = { superset: 0, serie: 0, tolti: [] };
  const lunga = () => minutiDi(xs, exMap, ritmo) > minuti;
  const r = (pe) => pe.ruolo || ruoloDi(exMap.get(pe.exerciseId));
  const prova = (nuovi) => { if (minutiDi(nuovi, exMap, ritmo) >= minutiDi(xs, exMap, ritmo)) return false; xs = nuovi; return true; };
  const minime = p('volume.serieMinPrincipale');
  for (let i = 1; lunga() && i < xs.length; i++) {
    const [a, b] = [xs[i - 1], xs[i]];
    if (a.abbinato || b.abbinato || xs[i + 1]?.abbinato || ![a, b].every((pe) => ['complementare', 'prevenzione'].includes(r(pe)))) continue;
    if (compatibili(exMap.get(a.exerciseId), a, exMap.get(b.exerciseId), b).ok && prova(xs.with(i, { ...b, abbinato: true }))) fatto.superset++;
  }
  const togliSerie = (ruoli, min) => {
    for (let giro = true; giro && lunga();) {
      giro = false;
      for (let i = xs.length - 1; i >= 0 && lunga(); i--) {
        if (!ruoli.includes(r(xs[i])) || xs[i].sets <= min) continue;
        if (prova(xs.with(i, conSerie(xs[i], xs[i].sets - 1)))) { fatto.serie++; giro = true; }
      }
    }
  };
  const togliEsercizi = (ruoli) => {
    for (let i = xs.length - 1; i >= 0 && lunga(); i--) {
      const fam = famiglia(exMap.get(xs[i].exerciseId));
      if (!ruoli.includes(r(xs[i])) || (fam && !xs.some((y, j) => j !== i && famiglia(exMap.get(y.exerciseId)) === fam))) continue;
      const tolto = xs[i];
      if (prova(normalizza(xs.toSpliced(i, 1), exMap).exercises)) fatto.tolti.push(tolto);
    }
  };
  togliSerie(['complementare', 'mobilita'], minime);
  togliEsercizi(['mobilita', 'complementare']);
  togliSerie(['principale', 'potenza', 'complementare'], minime);
  togliEsercizi(['potenza']);
  togliSerie(['principale', 'potenza', 'complementare', 'prevenzione'], 1);
  return { exercises: xs, fatto, oltre: lunga() };
}

const NOMI = 4; // quanti nomi si leggono in una frase
const elenco = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

// `date`: i giorni in cui ci si può allenare (ordinati); `escluse`: sedute già svolte o saltate questa settimana; `minuti`: null = come
// sempre; `leggera`: circa metà delle serie. Restituisce {sessions, cambi: [frasi], uguale, giorni}.
export function pianificaSettimana({ version, exMap, date, escluse = [], minuti = null, leggera = false, eventi = [], workouts = [], gioca = false, campo = [], principiante = false, ritmo = 1 }) {
  const sedute = version.sessions.filter((s) => !escluse.includes(s.id) && (s.exercises || []).length)
    .map((s) => ({ ...s, voci: s.exercises.map((pe) => ({ pe, ex: exMap.get(pe.exerciseId) })).filter((x) => x.ex) }));
  const giorniUtili = [...new Set(date)].sort();
  if (!sedute.length || !giorniUtili.length) return { sessions: [], cambi: [], uguale: true };
  const cambi = [];
  const k = Math.min(sedute.length, giorniUtili.length);
  const tetto = minuti || Math.max(...sedute.map((s) => minutiDi(s.exercises, exMap, ritmo)));
  const nome = (pe) => exMap.get(pe.exerciseId).name;

  // 1) quali sedute restano e che cosa si porta dalle altre
  const tenute = k < sedute.length ? sceltaSedute(sedute, k) : sedute;
  const perse = sedute.filter((s) => !tenute.includes(s));
  const lista = tenute.map((s) => ({ ...s, exercises: [...s.exercises] }));
  const portati = [];
  if (perse.length) {
    const presenti = () => lista.flatMap((s) => s.exercises.map((pe) => ({ pe, ex: exMap.get(pe.exerciseId) })).filter((x) => x.ex));
    const porta = (x, daSeduta) => {
      if (presenti().some((y) => y.ex.id === x.ex.id)) return;
      const dove = lista.reduce((a, b) => (minutiDi(b.exercises, exMap, ritmo) < minutiDi(a.exercises, exMap, ritmo) ? b : a));
      const { abbinato, ...pe } = x.pe;
      const ultimoPrincipale = dove.exercises.findLastIndex((y) => ['principale', 'potenza'].includes(ruolo({ pe: y, ex: exMap.get(y.exerciseId) })));
      const id = dove.exercises.some((y) => y.id === pe.id) ? `${daSeduta}-${pe.id}` : pe.id;
      dove.exercises.splice(ruolo(x) === 'principale' ? ultimoPrincipale + 1 : dove.exercises.length, 0, { ...pe, id, daSeduta });
      portati.push({ nome: x.ex.name, dove: dove.name });
    };
    const voci = perse.flatMap((s) => s.voci.map((x) => ({ x, da: s.id })));
    // con una seduta sola basta un lavoro per famiglia; con due o più si tengono tutti i movimenti principali
    const copre = (a, b) => (k === 1 && famiglia(b) ? famiglia(a) === famiglia(b) : chiave(a) === chiave(b));
    for (const { x, da } of voci) if (ruolo(x) === 'principale' && !presenti().some((y) => copre(y.ex, x.ex) && (ruolo(y) === 'principale' || k === 1))) porta(x, da);
    for (const { x, da } of voci) if (famiglia(x.ex) && !presenti().some((y) => famiglia(y.ex) === famiglia(x.ex))) porta(x, da);
    if (gioca) for (const { x, da } of voci) if (ruolo(x) === 'prevenzione' && !presenti().some((y) => ruolo(y) === 'prevenzione')) porta(x, da);
    if (!gioca) for (const { x, da } of voci) if (ruolo(x) === 'potenza' && !presenti().some((y) => ruolo(y) === 'potenza')) porta(x, da);
  }

  // 2) meno serie: settimana leggera, oppure rientro dopo una pausa
  const ctx = contestoSettimana({ date: giorniUtili, eventi, workouts });
  let ridotte = lista.map((s) => ({ ...s, exercises: normalizza(s.exercises, exMap).exercises }));
  if (leggera) ridotte = ridotte.map((s) => sedutaAlleggerita(s, exMap));
  let pochiSalti = false;
  if (!leggera && ctx.gara) {
    const prima = ridotte;
    ridotte = ridotte.map((s) => sedutaPochiSalti(s, exMap));
    pochiSalti = ridotte.some((s, i) => s.exercises.some((pe, j) => pe.sets < prima[i].exercises[j].sets));
  }
  if (!leggera && ctx.rientro) ridotte = ridotte.map((s) => ({ ...s, exercises: s.exercises.map((pe) => { const n = serieRientro(pe, ctx.rientro, exMap); return n < pe.sets ? conSerie(pe, n) : pe; }) }));

  // 3) il tempo
  const somma = { superset: 0, serie: 0, tolti: [] };
  const oltre = [];
  const strette = ridotte.map((s) => {
    const r = accorcia(s.exercises, exMap, tetto, ritmo);
    somma.superset += r.fatto.superset; somma.serie += r.fatto.serie; somma.tolti.push(...r.fatto.tolti);
    if (r.oltre) oltre.push(s.name);
    return { ...s, exercises: r.exercises, ...(r.oltre ? { oltre: true } : {}) };
  });

  // 4) i giorni
  const { giorni, conflitto } = assegnaDate(strette, giorniUtili, { eventi, campo, exMap, principiante });
  const sessions = strette.map((s, i) => { const { voci, ...resto } = s; return { ...resto, weekdays: [isoWeekday(giorni.get(i))], data: giorni.get(i) }; }).sort((a, b) => a.data.localeCompare(b.data));

  // 5) che cosa cambia, in frasi brevi
  if (perse.length) {
    cambi.push(`${k === 1 ? 'Una seduta' : `${k} sedute`} invece di ${sedute.length}: ${elenco(perse.map((s) => `«${s.name}»`))} non si ${perse.length === 1 ? 'fa' : 'fanno'}.`);
    const rimasti = new Set(sessions.flatMap((s) => s.exercises.map((pe) => pe.exerciseId)));
    for (const s of sessions) { const suoi = portati.filter((x) => x.dove === s.name && s.exercises.some((pe) => nome(pe) === x.nome)); if (suoi.length) cambi.push(`In «${s.name}» entra${suoi.length === 1 ? '' : 'no'} anche ${elenco(suoi.map((x) => x.nome))}.`); }
    const fuori = [...new Set(perse.flatMap((s) => s.voci).filter((x) => !rimasti.has(x.ex.id)).map((x) => x.ex.name))];
    if (fuori.length) cambi.push(`Fuori per questa settimana: ${fuori.length > NOMI ? `${fuori.slice(0, NOMI).join(', ')} e altri ${fuori.length - NOMI} esercizi` : elenco(fuori)}. Non si recuperano: tornano con la scheda.`);
  }
  if (pochiSalti) cambi.push(`Salti circa dimezzati: «${eventTitle(ctx.gara)}» è in settimana. Stessa intensità: salta bene, solo meno volte.`);
  if (leggera) cambi.push(`Circa metà delle serie, stessi carichi.${ctx.perche ? ` ${ctx.perche}` : ''}`);
  else if (ctx.rientro) cambi.push(ctx.rientro === SECONDA ? 'Seconda settimana dopo la pausa: circa tre quarti delle serie.' : `Circa metà delle serie: riparti dopo ${ctx.pausa} giorni di pausa.`);
  const tagli = [somma.superset ? (somma.superset === 1 ? 'una coppia in superset' : `${somma.superset} coppie in superset`) : null, somma.serie ? (somma.serie === 1 ? 'una serie in meno' : `${somma.serie} serie in meno`) : null,
    somma.tolti.length ? `senza ${elenco([...new Set(somma.tolti.map(nome))])}` : null].filter(Boolean);
  if (tagli.length) cambi.push(`Per stare in ${Math.round(tetto)} minuti: ${elenco(tagli)}.`);
  if (oltre.length) cambi.push(`${elenco(oltre.map((n) => `«${n}»`))} dura comunque un po' di più: sotto non si scende senza togliere i lavori principali.`);
  const spostate = sessions.filter((s) => { const o = sedute.find((x) => x.id === s.id); return o.weekdays?.length && !o.weekdays.includes(s.weekdays[0]); });
  if (spostate.length) cambi.push(`Cambia giorno: ${elenco(spostate.map((s) => `«${s.name}» ${GIORNI_NOMI[s.weekdays[0] - 1]}`))}.`);
  if (conflitto) cambi.push('Con questi giorni una seduta di gambe pesanti o salti resta vicina alla gara: valuta di farla leggera.');
  return { sessions, cambi, uguale: !cambi.length };
}

// I dati per il pannello: da quando si può cambiare, quali sedute restano, i giorni proposti e gli spostamenti da assorbire.
// `items`: piano della settimana (planInRange); `svolte`: sedute fatte fuori dai giorni previsti (schede senza giorni). Le sedute non registrate dei giorni passati si possono rimettere; le saltate no.
export function baseSettimana({ version, items, today, inizio, svolte = [] }) {
  const ws = weekStart(inizio);
  const fine = addDays(ws, SETTE - 1);
  const chiusa = (o) => ['completata', 'parziale', 'in_corso', 'saltata'].includes(o.status);
  const dal = today > ws ? (items.some((o) => (o.doneOn || o.date) === today && ['completata', 'parziale', 'in_corso'].includes(o.status)) ? addDays(today, 1) : today) : ws;
  const giorni = dal > fine ? [] : eachDay(dal, fine);
  const vive = items.filter((o) => o.status !== 'spostata');
  const escluse = version.sessions.filter((s) => { const sue = vive.filter((o) => o.sessionId === s.id); return svolte.includes(s.id) || (sue.length && sue.every(chiusa)); }).map((s) => s.id);
  const aperte = vive.filter((o) => !chiusa(o));
  return {
    weekStart: ws, dal, giorni, escluse,
    proposti: [...new Set(aperte.filter((o) => o.date >= dal).map((o) => o.date))].sort(),
    perse: aperte.filter((o) => o.date < dal).map((o) => o.sessionName),
    sostituite: aperte.filter((o) => o.date >= dal && o.movedFrom).map((o) => `${o.programId}|${o.sessionId}|${o.movedFrom}`),
    rimaste: version.sessions.length - escluse.length,
  };
}
