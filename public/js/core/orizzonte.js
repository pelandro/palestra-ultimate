// Le prossime settimane viste insieme (0.65): gare, campo e palestra. Tre domande: come sistemare i giorni quando c'è una gara, che cosa resta
// scoperto saltando una seduta, in quale giorno conviene spostarne una. La scheda non si tocca: si propone, al massimo, una «settimana diversa»
// (core/settimana.js). Criteri in ordine, mai punteggi. Dati puri.
import { p } from './parametri.js';
import { ruoloDi } from './catalog.js';
import { durataSeduta } from './durata.js';
import { planInRange, sedutaPrevista } from './pianificazione.js';
import { pianificaSettimana, baseSettimana, impegnoGambe, vicinoAGara } from './settimana.js';
import { muscoliDi, muscoliSvolti, contaMuscoli, volumeFrazionario, MUSCOLI } from './muscoli.js';
import { contesto, volumeRiferimento, sportDiCampo, SPORT_DA_TESTO } from './obiettivi.js';
import { livelloAtleta } from './prescrizione.js';
import { conSerie } from './serieDiverse.js';
import { dopoSpostamento, normalizza } from './superset.js';
import { elenca } from './priorita.js';
import { isActive, eventTitle, eventDays } from './eventi.js';
import { addDays, daysBetween, isoWeekday, weekStart, eachDay, GIORNI_NOMI, capitalize, formatDate } from './dates.js';

const SETTE = GIORNI_NOMI.length;
const grande = (e) => e.type === 'torneo' || e.priority === 'A';
const fineDi = (e) => e.endDate || e.date;
const gareVere = (events) => events.filter((e) => isActive(e) && ['torneo', 'partita'].includes(e.type) && e.priority !== 'C' && e.status === 'programmato');
const SVOLTE = ['completata', 'parziale', 'in_corso'];
export const versioneAttiva = (program) => program.versions.find((v) => v.id === program.activeVersionId) || program.versions[program.versions.length - 1];
export const quandoDire = (d, oggi) => (d === oggi ? 'oggi' : d === addDays(oggi, 1) ? 'domani' : GIORNI_NOMI[isoWeekday(d) - 1]);

export const schedaAttuale = (programs) => programs.find((x) => x.isCurrent && !x.archived) || null;
export const argomenti = (data, exMap, oggi) => ({ program: schedaAttuale(data.programs), programs: data.programs, workouts: data.workouts, events: data.events, profilo: data.profile || {}, exMap, oggi, tempi: data.tempi });

// I dati di una settimana per il pannello «Questa settimana è diversa». Si riparte sempre dalla scheda, non dalla modifica già fatta: rifarla due
// volte non toglie il doppio.
export function basePerSettimana({ program, programs, workouts = [], oggi, inizio }) {
  const ws = weekStart(inizio);
  const senza = programs.map((x) => (x.id === program.id ? { ...x, settimane: (x.settimane || []).filter((s) => s.weekStart < weekStart(oggi)) } : x));
  return baseSettimana({ version: versioneAttiva(program), today: oggi, inizio,
    items: planInRange(senza, workouts, ws, addDays(ws, SETTE - 1), oggi).items.filter((o) => o.programId === program.id),
    svolte: workouts.filter((w) => w.source?.programId === program.id && SVOLTE.includes(w.status) && weekStart(w.date) === ws).map((w) => w.source.sessionId) });
}

export const opzioniSettimana = (profilo = {}, tempi = {}) => ({ principiante: livelloAtleta(profilo) === 'principiante', gioca: sportDiCampo(SPORT_DA_TESTO[profilo.sport]), campo: profilo.giorniCampo || [], ritmo: tempi.ritmo || 1 });

// Le prossime `orizzonte.settimane` settimane: [{inizio, titolo, tipo, gara, sedute, testo, piano, conflitto, modificata}]. `piano` c'è solo dove
// cambiare i giorni o alleggerire ha un motivo (una gara): {tipo: 'settimana', date, leggera, foglio, cambi, passi, testo} oppure
// {tipo: 'sposta', occ, date, testo}.
export function orizzonte({ program, programs, workouts = [], events = [], profilo = {}, exMap, oggi, tempi = {} }) {
  const version = program && versioneAttiva(program);
  if (!version?.sessions?.length) return [];
  const opz = opzioniSettimana(profilo, tempi);
  const gare = gareVere(events).sort((a, b) => a.date.localeCompare(b.date));
  const minuti = (s) => durataSeduta(s, exMap, tempi).minuti;
  const duro = (s) => { const x = impegnoGambe(s?.exercises || [], exMap); return x.gambe || x.esplosiva; };
  const out = [];
  for (let i = 0; i < p('orizzonte.settimane'); i++) {
    const ws = addDays(weekStart(oggi), i * SETTE);
    const we = addDays(ws, SETTE - 1);
    const dal = i ? ws : oggi;
    const occs = planInRange(programs, workouts, ws, we, oggi).items.filter((o) => o.programId === program.id && o.date >= dal && o.status === 'programmata');
    const conflitti = occs.filter((o) => duro(sedutaPrevista(programs, o)) && vicinoAGara(gare, o.date, opz.principiante));
    const dentro = gare.filter((e) => fineDi(e) >= dal && e.date <= we);
    const inizioDopo = gare.find((e) => grande(e) && e.date > we && daysBetween(we, e.date) <= p('orizzonte.riposoPrima'));
    const importante = dentro.find(grande) || inizioDopo || null;
    const finito = events.filter((e) => isActive(e) && e.type === 'torneo' && ['svolto', 'programmato'].includes(e.status) && fineDi(e) < dal && daysBetween(fineDi(e), dal) <= p('fase.giorniDopoTorneo')).pop() || null;
    const futura = gare.find((e) => grande(e) && e.date > we && daysBetween(dal, e.date) <= p('fase.giorniAvvicinamento'));
    const tipo = importante ? 'gara' : finito ? 'rientro' : dentro.length ? 'partita' : futura ? 'avvicinamento' : 'normale';
    const gara = importante || finito || dentro[0] || futura || null;
    const modificata = occs.some((o) => o.settimana);
    let piano = null;
    // prima di una gara importante si guarda tutta la settimana; altrimenti, al massimo, si sposta la seduta che capita male
    if (tipo === 'gara' && occs.length && (!modificata || conflitti.length)) piano = pianoGara({ program, programs, workouts, version, events, gare, profilo, exMap, oggi, ws, opz, minuti });
    else if (conflitti.length) piano = pianoSposta({ occ: conflitti[0], we, dal, programs, workouts, events, profilo, exMap, oggi, tipo, nome: eventTitle(gara) });
    const giorni = occs.map((o) => `${quandoDire(o.date, oggi)} «${o.sessionName}»`);
    const titolo = i === 0 ? 'Questa settimana' : i === 1 ? 'La prossima' : `Dal ${formatDate(ws)}`;
    const nome = gara ? `«${eventTitle(gara)}»` : '';
    const testo = piano ? piano.testo
      : !occs.length ? (tipo === 'gara' ? `${nome}: niente palestra prima, arrivi riposato.` : 'Nessuna seduta in programma.')
        : modificata ? `Già sistemata: ${elenca(giorni)}.`
          : tipo === 'partita' ? `${nome} ${quandoDire(gara.date, oggi)}: ${conflitti.length ? `«${conflitti[0].sessionName}» resta vicina, tienila leggera.` : 'i giorni della scheda vanno bene.'}`
            : tipo === 'rientro' ? `Dopo ${nome} riparti con calma: ${conflitti.length ? `«${conflitti[0].sessionName}» leggera.` : 'i giorni vanno bene.'}`
              : tipo === 'avvicinamento' ? `Come da scheda, senza novità né aumenti: poi c'è ${nome}.` : 'Come da scheda.';
    out.push({ inizio: ws, titolo, tipo, gara: gara ? { id: gara.id, nome: eventTitle(gara), date: gara.date, tipo: gara.type } : null, sedute: occs.length, conflitto: conflitti.length > 0, modificata, testo, piano });
  }
  return out;
}

// Perché quella proposta, con quali dati e quanto fidarsi: lo stesso testo in tutte le schermate.
export function percheSettimana(s) {
  const dati = 'Dati usati: gare e campo nel calendario, giorni in cui puoi, esercizi delle sedute.';
  const ore = p('qualita.orePrimaGara');
  if (s.tipo === 'gara') return { affidabilita: 'media', testo: `Prima di una gara importante di solito si fanno meno serie con gli stessi carichi, e gambe pesanti e salti restano ad almeno ${ore} ore. È la pratica più comune tra i tecnici, non una regola che vale per tutti. ${dati}` };
  if (s.tipo === 'rientro') return { affidabilita: 'bassa', testo: `Dopo un torneo l'app lascia circa ${p('settimana.oreDopoTorneo')} ore prima di gambe pesanti e salti: è una scelta prudente, le ricerche non danno un numero sicuro. Se ti senti bene, tieni i tuoi giorni. ${dati}` };
  return { affidabilita: 'media', testo: `Tra gambe pesanti e una partita conviene lasciare almeno ${ore} ore: è l'indicazione più usata dai tecnici. ${dati}` };
}

// Una partita vicina o i giorni dopo un torneo: si sposta una seduta sola, nella stessa settimana e solo se il giorno nuovo è davvero migliore.
function pianoSposta({ occ, we, dal, programs, workouts, events, profilo, exMap, oggi, tipo, nome }) {
  const g = giorniPerSpostare({ occ, programs, workouts, events, profilo, exMap, oggi, fino: we }).find((x) => x.date >= dal && x.date <= we);
  if (!g || g.vicina || g.occupato || g.faticoso) return null; // un altro problema al posto di questo non è un guadagno: meglio la seduta leggera
  const extra = (profilo.giorniDisponibili || []).length && !g.disponibile ? ' (se riesci)' : '';
  return { tipo: 'sposta', occ, date: g.date, testo: `${tipo === 'rientro' ? `Dopo «${nome}» riparti con calma: ` : `«${nome}» è vicina: `}«${occ.sessionName}» ${quandoDire(g.date, oggi)}${extra} invece di ${quandoDire(occ.date, oggi)}.${g.nota ? ` ${g.nota}.` : ''}` };
}

function pianoGara({ program, programs, workouts, version, events, gare, profilo, exMap, oggi, ws, opz, minuti }) {
  const leggera = true;
  const base = basePerSettimana({ program, programs, workouts, oggi, inizio: ws });
  const riposo = new Set(gare.filter(grande).flatMap((e) => Array.from({ length: p('orizzonte.riposoPrima') }, (_, i) => addDays(e.date, -i - 1))));
  const occupati = new Set(gare.flatMap(eventDays));
  // i giorni in cui puoi: quelli del profilo e quelli della scheda; se non li hai indicati, tutti. Se così si perde una seduta o ne resta una
  // troppo vicina alla gara, si prova anche con gli altri giorni e si dice «se riesci»
  const scelti = new Set([...(profilo.giorniDisponibili || []), ...version.sessions.flatMap((s) => s.weekdays || [])]);
  const puoi = (d) => !(profilo.giorniDisponibili || []).length || scelti.has(isoWeekday(d));
  const liberi = base.giorni.filter((d) => !occupati.has(d) && !riposo.has(d));
  if (!liberi.length || !base.rimaste) return null;
  const prova = (date) => (date.length ? pianificaSettimana({ version, exMap, date, escluse: base.escluse, leggera, eventi: events, workouts, ...opz }) : null);
  const vicina = (r) => r.sessions.some((s) => { const x = impegnoGambe(s.exercises, exMap); return (x.gambe || x.esplosiva) && vicinoAGara(gare, s.data, opz.principiante); });
  let r = prova(liberi.filter(puoi));
  if (!r || r.sessions.length < base.rimaste || vicina(r)) {
    const tutti = prova(liberi);
    if (!r || tutti.sessions.length > r.sessions.length || (tutti.sessions.length === r.sessions.length && !vicina(tutti))) r = tutti;
  }
  if (r.uguale || !r.sessions.length) return null;
  const passi = [
    ...r.sessions.map((s) => ({ data: s.data, nome: s.name, gambe: impegnoGambe(s.exercises, exMap).gambe, minuti: minuti(s), ...(puoi(s.data) ? {} : { extra: true }) })),
    ...base.giorni.filter((d) => riposo.has(d)).map((d) => ({ data: d, riposo: true })),
  ].sort((a, b) => a.data.localeCompare(b.data));
  const alcune = passi.some((x) => !x.riposo && !x.gambe); // «gambe» si dice solo se distingue una seduta dall'altra
  const frase = capitalize(elenca(passi.map((x) => (x.riposo ? `${quandoDire(x.data, oggi)} riposo` : `${quandoDire(x.data, oggi)}${x.extra ? ' (se riesci)' : ''} «${x.nome}»${x.gambe && alcune ? ' con le gambe' : ''}`))));
  const foglio = { programId: program.id, versionId: version.id, weekStart: base.weekStart, dal: base.dal, sostituite: base.sostituite, sessions: r.sessions, cambi: r.cambi, scelte: { minuti: null, leggera } };
  return { tipo: 'settimana', date: r.sessions.map((s) => s.data), leggera, foglio, cambi: r.cambi, passi, conflitto: vicina(r), testo: `${frase}. Circa metà delle serie, stessi carichi.` };
}

// Motivi di una seduta saltata: gli stessi in tutte le schermate.
export const MOTIVI_SALTO = ['Impegni', 'Stanchezza', 'Dolore o disagio', 'Partita o torneo', 'Altro'];

// ---- una seduta saltata: che cosa resta scoperto e, se serve, uno o due scambi in una seduta che c'è già. Mai lavoro in più.
const FERMI = { Stanchezza: 'Se eri stanco, recuperare lavoro sarebbe la scelta sbagliata.', 'Dolore o disagio': 'Con un fastidio non si recupera niente: se resta, parlane con un professionista.', 'Partita o torneo': 'Hai giocato: quel lavoro non si aggiunge.' };

export function conseguenzeSalto({ occ, program, programs, workouts = [], events = [], profilo = {}, exMap, oggi, motivo = '', tempi = {} }) {
  const vuoto = { scoperti: [], scambi: [], foglio: null, testo: '' };
  const persa = sedutaPrevista(programs, occ);
  if (!persa?.exercises?.length || !program) return vuoto;
  const ws = weekStart(occ.date);
  const we = addDays(ws, SETTE - 1);
  if (we < oggi) return vuoto; // una settimana passata non si aggiusta
  const items = planInRange(programs, workouts, ws, we, oggi).items.filter((o) => o.programId === program.id && o.status !== 'spostata');
  const rimaste = items.filter((o) => o.status === 'programmata' && o.date >= oggi && o.key !== occ.key);
  const vol = (sessioni) => volumeFrazionario({ sessions: sessioni.map((s) => ({ ...s, weekdays: [] })) }, exMap).muscoli;
  const somma = (...xs) => { const t = {}; for (const x of xs) for (const [m, v] of Object.entries(x)) t[m] = (t[m] || 0) + v; return t; };
  const fatto = muscoliSvolti(workouts, exMap, ws, we).muscoli;
  const perso = vol([persa]);
  const sedute = rimaste.map((o) => ({ o, s: sedutaPrevista(programs, o) })).filter((x) => x.s);
  const resta = (lista) => somma(fatto, vol(lista.map((x) => x.s)));
  const importanti = Object.keys(volumeRiferimento(contesto(profilo, {}, { oggi })));
  const prima = resta(sedute);
  const poco = (r, m) => (r[m] || 0) < ((prima[m] || 0) + (perso[m] || 0)) * p('orizzonte.quotaScoperto') && (r[m] || 0) < p('dose.mantenimentoSerie');
  const scoperti = importanti.filter((m) => perso[m] >= 1 && poco(prima, m)).sort((a, b) => perso[b] - perso[a]);
  if (!scoperti.length) return { ...vuoto, testo: 'Il resto della settimana copre comunque i muscoli principali: non c\'è niente da recuperare.' };
  const nomi = elenca(scoperti.map((m) => MUSCOLI[m].toLowerCase()));
  const testo = `Questa settimana resta poco lavoro per ${nomi}.`;
  const chiave = Object.keys(FERMI).find((k) => motivo.startsWith(k));
  if (chiave) return { ...vuoto, scoperti, testo: `${testo} Va bene così. ${FERMI[chiave]}` };
  const niente = { ...vuoto, scoperti, testo: `${testo} Va bene così: torna con la prossima seduta, senza recuperi.` };
  // il foglio della settimana regge solo casi semplici: ogni seduta una volta sola e nient'altro di già deciso dopo
  const target = sedute.filter((x) => !gareVere(events).some((e) => grande(e) && daysBetween(x.o.date, e.date) >= 0 && daysBetween(x.o.date, e.date) <= p('fase.giorniSettimanaGara')));
  if (!target.length || new Set(rimaste.map((o) => o.sessionId)).size < rimaste.length) return niente;

  const opz = opzioniSettimana(profilo, tempi);
  const ruolo = (pe) => pe.ruolo || ruoloDi(exMap.get(pe.exerciseId));
  const durata = (exercises) => durataSeduta({ exercises }, exMap, tempi).secondi;
  const tetto = (profilo.minutiSeduta || 0) * 60;
  let stato = sedute.map((x) => ({ ...x }));
  const scambi = [];
  const entranti = persa.exercises.filter((pe) => ['principale', 'complementare'].includes(ruolo(pe))).sort((a, b) => (ruolo(b) === 'principale') - (ruolo(a) === 'principale'));
  for (const pe of entranti) {
    if (scambi.length >= p('orizzonte.scambiMax')) break;
    const ex = exMap.get(pe.exerciseId);
    const r = resta(stato);
    if (!ex || !muscoliDi(ex).diretti.some((m) => scoperti.includes(m) && poco(r, m))) continue;
    const gambe = impegnoGambe([pe], exMap).gambe;
    const x = migliorScambio({ pe, ex, gambe, target: stato.filter((y) => target.some((t) => t.o.key === y.o.key)), r, poco, scoperti, importanti, exMap, ruolo, durata, tetto, events, opz });
    if (!x) continue;
    stato = stato.map((y) => (y.o.key === x.o.key ? { ...y, s: { ...y.s, exercises: x.exercises } } : y));
    scambi.push({ entra: ex.name, esce: x.esce, sets: x.sets, seduta: x.o.sessionName, date: x.o.date });
  }
  if (!scambi.length) return niente;
  const foglio = foglioScambi({ program, occ, items, stato, scambi, ws, workouts });
  if (!foglio) return niente;
  const dopo = resta(stato);
  return { scoperti, restano: scoperti.filter((m) => poco(dopo, m)), scambi, foglio, testo };
}

// Al posto di quale complementare, e in quale seduta: prima dove non scopre altri muscoli, poi la seduta più vicina.
function migliorScambio({ pe, ex, gambe, target, r, poco, scoperti, importanti, exMap, ruolo, durata, tetto, events, opz }) {
  const minime = p('volume.serieMinPrincipale');
  for (const { o, s } of target) {
    const xs = s.exercises;
    if (xs.some((y) => y.exerciseId === pe.exerciseId || y.id === pe.id)) continue;
    const giaGambe = impegnoGambe(xs, exMap).gambe;
    if (gambe && (vicinoAGara(events, o.date, opz.principiante) || (!giaGambe && [o.date, addDays(o.date, 1)].some((d) => opz.campo.includes(isoWeekday(d)))))) continue;
    const regge = (ys) => { const v = {}; for (const y of ys) contaMuscoli(v, exMap.get(y.exerciseId), y.sets); return !importanti.some((m) => v[m] && poco({ ...r, [m]: (r[m] || 0) - v[m] }, m)); };
    const contorno = (y) => !muscoliDi(exMap.get(y.exerciseId)).diretti.some((m) => importanti.includes(m));
    const uscenti = xs.filter((y) => !y.daSeduta && ruolo(y) === 'complementare' && exMap.has(y.exerciseId) && !muscoliDi(exMap.get(y.exerciseId)).diretti.some((m) => scoperti.includes(m)))
      .filter((y) => regge([y]))
      .sort((a, b) => contorno(b) - contorno(a));
    // uno al posto di uno; se un lavoro pesante non ci sta, al posto di due leggeri
    for (const via of [...uscenti.map((y) => [y]), ...uscenti.flatMap((y, i) => uscenti.slice(i + 1).map((z) => [y, z]))]) {
      if (via.length > 1 && !regge(via)) continue;
      const { abbinato, daSeduta, ...base } = pe;
      // mai più serie di quelle che escono: è uno scambio, non un'aggiunta
      for (let sets = Math.min(pe.sets, via.reduce((n, y) => n + y.sets, 0)); sets >= Math.min(minime, pe.sets); sets--) {
        const nuovo = { ...(sets === pe.sets ? base : conSerie(base, sets)), daSeduta: daSeduta || 'saltata' };
        const senza = xs.filter((y) => !via.includes(y));
        const posto = ruolo(pe) === 'principale' ? senza.findLastIndex((y) => ['principale', 'potenza'].includes(ruolo(y))) + 1 : xs.indexOf(via[0]);
        const exercises = normalizza(dopoSpostamento(xs, senza.toSpliced(posto, 0, nuovo)).exercises, exMap).exercises;
        if (durata(exercises) <= Math.max(durata(xs), tetto)) return { o, exercises, esce: elenca(via.map((y) => exMap.get(y.exerciseId).name)), sets };
      }
    }
  }
  return null;
}

// Il foglio della settimana con gli scambi. Se la settimana era già modificata si ritocca quello, senza cambiarne l'età (le altre decisioni prese
// dopo restano valide). `null` se qualcosa di già deciso andrebbe perso.
function foglioScambi({ program, occ, items, stato, scambi, ws, workouts }) {
  const salto = `${occ.programId}|${occ.sessionId}|${occ.planned || occ.date}`; // togliendo l'esito «saltata» gli scambi si annullano (repo.cancelWorkout)
  const toccate = new Map(stato.filter((x) => scambi.some((s) => s.date === x.o.date && s.seduta === x.o.sessionName)).map((x) => [x.o.sessionId, x.s.exercises]));
  const frasi = scambi.map((s) => `${capitalize(GIORNI_NOMI[isoWeekday(s.date) - 1])}, «${s.seduta}»: ${s.entra} al posto di ${s.esce}.`);
  const vecchio = (program.settimane || []).find((x) => !x.annullata && x.weekStart === ws);
  if (vecchio) {
    if (stato.some((x) => toccate.has(x.o.sessionId) && x.o.settimana !== vecchio.id)) return null;
    return { ...vecchio, sessions: vecchio.sessions.map((s) => (toccate.has(s.id) ? { ...s, exercises: toccate.get(s.id) } : s)), cambi: [...(vecchio.cambi || []), ...frasi], scelte: { salto, precedente: { sessions: vecchio.sessions, cambi: vecchio.cambi || [], scelte: vecchio.scelte || {} } }, now: vecchio.createdAt };
  }
  const dal = scambi.map((s) => s.date).sort()[0];
  const vive = items.filter((o) => o.date >= dal);
  if (vive.some((o) => SVOLTE.includes(o.status) || (o.status === 'saltata' && o.key !== occ.key))) return null;
  if (new Set(vive.map((o) => o.sessionId)).size < vive.length) return null;
  const version = versioneAttiva(program);
  const sessions = vive.map((o) => { const s = stato.find((x) => x.o.key === o.key)?.s || version.sessions.find((y) => y.id === o.sessionId); return { ...s, weekdays: [isoWeekday(o.date)], data: o.date }; });
  return { programId: program.id, versionId: version.id, weekStart: ws, dal, sostituite: vive.filter((o) => o.movedFrom).map((o) => `${o.programId}|${o.sessionId}|${o.movedFrom}`), sessions, cambi: frasi, scelte: { salto },
    // la settimana nuova nasce con il salto: se fosse più giovane, la seduta saltata tornerebbe in programma (resolvePlan)
    now: workouts.find((w) => w.status === 'saltata' && w.source?.sessionId === occ.sessionId && (w.plannedDate || w.date) === (occ.planned || occ.date))?.createdAt };
}

// ---- spostare una seduta: i giorni migliori dei prossimi `orizzonte.giorniSposta`, con ciò che c'è di storto in ognuno
export function giorniPerSpostare({ occ, programs, workouts = [], events = [], profilo = {}, exMap, oggi, fino = null }) {
  const seduta = sedutaPrevista(programs, occ);
  const opz = opzioniSettimana(profilo);
  const x = impegnoGambe(seduta?.exercises || [], exMap);
  const duro = x.gambe || x.esplosiva;
  const ultimo = addDays(oggi, p('orizzonte.giorniSposta') - 1);
  const fine = fino && fino > ultimo ? fino : ultimo;
  const items = planInRange(programs, workouts, addDays(oggi, -1), addDays(fine, 1), oggi).items.filter((o) => !['spostata', 'saltata'].includes(o.status) && o.key !== occ.key);
  const con = (d) => items.filter((o) => (o.doneOn || o.date) === d);
  const gambeIl = (d) => con(d).some((o) => impegnoGambe(sedutaPrevista(programs, o)?.exercises || [], exMap).gambe);
  const evento = (d, tipi) => events.find((e) => isActive(e) && tipi.includes(e.type) && e.status !== 'saltato' && eventDays(e).includes(d));
  const campo = (d) => opz.campo.includes(isoWeekday(d)) || !!evento(d, ['ultimate']);
  const disponibili = profilo.giorniDisponibili || [];
  return eachDay(oggi, fine).filter((d) => d !== occ.date).map((d) => {
    const gara = vicinoAGara(events, d, opz.principiante);
    const inGara = evento(d, ['torneo', 'partita']);
    const altra = con(d)[0];
    const note = [];
    if (inGara) note.push(`c'è «${eventTitle(inGara)}»`);
    else if (duro && gara) note.push(d < gara.date ? `troppo vicina a «${eventTitle(gara)}» per gambe e salti` : `sei appena uscito da «${eventTitle(gara)}»`);
    if (altra) note.push(`c'è già «${altra.sessionName}»`);
    if (duro && campo(d)) note.push('lo stesso giorno sei in campo');
    else if (x.gambe && campo(addDays(d, 1))) note.push('il giorno dopo sei in campo');
    const difila = x.gambe && !altra && (gambeIl(addDays(d, -1)) || gambeIl(addDays(d, 1)));
    if (difila) note.push('gambe pesanti due giorni di fila');
    const vicina = !!(inGara || (duro && gara));
    const disponibile = !disponibili.length || disponibili.includes(isoWeekday(d));
    const costo = [vicina, !!altra, (duro && campo(d)) + !!difila, x.gambe && campo(addDays(d, 1)), weekStart(d) !== weekStart(occ.date), !disponibile, Math.abs(daysBetween(occ.date, d)), d < occ.date].map(Number);
    return { date: d, nota: note.length ? capitalize(elenca(note)) : '', libero: !note.length, vicina, occupato: !!altra, faticoso: difila || (duro && campo(d)), disponibile, costo };
  }).sort((a, b) => { const i = a.costo.findIndex((v, j) => v !== b.costo[j]); return i < 0 ? 0 : a.costo[i] - b.costo[i]; });
}
