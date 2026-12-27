// «Migliora questa scheda» (0.64): la scheda resta quella, con le stesse sedute, gli stessi giorni e gli stessi lavori principali, e si
// cambiano al massimo `migliora.cambiMax` cose. Ogni cambio nasce da un dato (un controllo, un esercizio in calo o fermo, una seduta
// troppo lunga, un muscolo da far crescere) e si PROVA prima di mostrarlo: entra solo se risolve ciò che promette, non allunga le
// sedute oltre il tempo indicato e non apre nessun problema nuovo. Se non c'è niente da migliorare lo si dice. Sono proposte da
// accendere o spegnere: nulla si applica da solo. Dati puri.
import { contestoScheda, versioneAttiva } from './contestoDecisione.js';
import { applicaVariazioni } from './progressione.js';
import { controlliProgramma } from './qualitaProgramma.js';
import { contesto, volumeRiferimento, nomeMuscolo } from './obiettivi.js';
import { confrontoVolume, eserciziPerMuscolo } from './generatore.js';
import { durataSeduta } from './durata.js';
import { alternativePerMotivo } from './sostituzione.js';
import { ritornoAllaForza } from './stallo.js';
import { volumeFrazionario, muscoliDi, monoarticolare } from './muscoli.js';
import { qualitaDi } from './qualitaAtletiche.js';
import { ruoloDi } from './catalog.js';
import { elenca } from './priorita.js';
import { daysBetween } from './dates.js';
import { cambioStagione, cambioLivello } from './adattaFase.js';
import { p } from './parametri.js';
import { preferenzeAttive, nonProporre, chiaveCambio, chiaveDecisione, rispostaEsercizi, cheRispondono } from './memoria.js';

const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const serie = (n) => `${num(n)} serie`;
const minuti = (sec) => Math.round(sec / 60);
const CONTA = ['importante', 'avviso']; // i livelli che un cambio non può mai aggiungere

// Problemi della seconda lista che nella prima non c'erano. Il controllo dei muscoli scoperti porta i nomi nell'ID: conta solo un muscolo nuovo.
function problemiNuovi(prima, dopo) {
  const chiave = (id) => (id.startsWith('copertura-muscoli:') ? id.split(':')[1].split('+').map((m) => `muscolo:${m}`) : [id]);
  const noti = new Set(prima.flatMap((c) => chiave(c.id)));
  return dopo.filter((c) => CONTA.includes(c.livello) && chiave(c.id).some((k) => !noti.has(k)));
}

// Che cosa si sposta davvero tra due versioni: serie per muscolo e minuti, solo dove cambiano. Chi perde serie si dice sempre, anche se non
// ha un riferimento.
function effettiDi(prima, dopo, { exMap, riferimento, durata }) {
  const volume = (sessions) => volumeFrazionario({ sessions: sessions.map((s) => ({ ...s, weekdays: [] })) }, exMap).muscoli;
  const a = volume(prima); const b = volume(dopo); const sposta = (m) => (b[m] || 0) - (a[m] || 0); // prima chi riceve, poi chi cede
  const muscoli = Object.keys({ ...a, ...b }).filter((m) => (m in riferimento || (b[m] || 0) < (a[m] || 0)) && (a[m] || 0) !== (b[m] || 0)).sort((x, y) => (sposta(y) > 0) - (sposta(x) > 0) || Math.abs(sposta(y)) - Math.abs(sposta(x)));
  const out = muscoli.slice(0, p('migliora.cambiMax')).map((m) => `${nomeMuscolo(m)}: da ${num(a[m] || 0)} a ${serie(b[m] || 0)} a settimana`);
  for (const s of dopo) {
    const [x, y] = [minuti(durata(prima.find((k) => k.id === s.id))), minuti(durata(s))];
    if (x !== y) out.push(`${s.name}: da ${x} a ${y} minuti`);
  }
  return out;
}

// Anteprima di un cambio deciso dall'utente (togliere, aggiungere, sostituire): che cosa si sposta e quali problemi nascono, prima di
// applicarlo. Qui non si blocca nulla: decide l'utente.
export function anteprimaCambi({ program, version = versioneAttiva(program), variazioni, exMap, profilo = {}, settings = {}, oggi, misure = {} }) {
  const res = applicaVariazioni(version, variazioni, exMap, new Date(`${oggi}T12:00:00`).toISOString());
  if (!res.ok) return res;
  const recuperoPredefinito = settings.restDefaultSec;
  const durata = (s) => durataSeduta(s, exMap, { recuperoPredefinito, ritmo: misure.ritmo || 1 }).secondi;
  const controlla = (sessions) => controlliProgramma({ version: { ...version, sessions }, exMap, profile: profilo, ignorati: program?.controlliIgnorati || [], recuperoPredefinito, sostenuto: misure.sostenuto || null, misure }).filter((c) => !c.ignorato);
  return { ...res, effetti: effettiDi(version.sessions, res.sessions, { exMap, riferimento: volumeRiferimento(contesto(profilo, {}, { oggi, ...misure })), durata }), nuovi: problemiNuovi(controlla(version.sessions), controlla(res.sessions)) };
}

// Restituisce {cambi: [{id, titolo, perche, dati, affidabilita, effetti, variazioni, rifiuto}], altri, nota}. `rifiuto`: la chiave da
// ricordare se l'utente spegne quel cambio (core/memoria.js); assente per cali, tempo e attrezzi. `altri`: quanti cambi utili restano
// fuori dal limite. `misure`: {ritmo, sostenuto, gare, oggi}, come per i controlli della scheda, e `velocita`. `solo`: una richiesta precisa dell'utente
// ({ cresce: [muscoli], cala: [muscoli] }, { durata: true } oppure { momento: true }, il passaggio di stagione o di esperienza): si propone solo quello, il resto della scheda non si tocca (0.67).
// `storico`: { profilo, modifiche }, il profilo salvato e le sue modifiche: serve a sapere per quale fase è nata la scheda (core/adattaFase.js).
export function miglioraScheda({ program, version = versioneAttiva(program), exMap, workouts = [], profilo = {}, events = [], settings = {}, oggi, misure = {}, solo = null, storico = null }) {
  const stato = contestoScheda({ program, version, exMap, workouts, events, settings, oggi, profilo, ritmo: misure.ritmo || 1, velocita: misure.velocita || [] });
  const ctx = contesto(profilo, {}, { oggi, ...misure });
  const riferimento = volumeRiferimento(ctx);
  const esercizi = [...exMap.values()];
  const evita = [...new Set([...(profilo.eserciziEvitati || []), ...nonProporre(settings), ...esercizi.filter((e) => e.archived).map((e) => e.id)])];
  const preferiti = settings.preferiti || [];
  const no = preferenzeAttive(settings); // cambi già rifiutati più volte (core/memoria.js)
  const rispondono = cheRispondono(rispostaEsercizi({ workouts, exMap, oggi }), 'bene');
  const decisione = new Map(stato.decisioni.map((d) => [d.peId, d]));
  const recuperoPredefinito = settings.restDefaultSec;
  const durata = (s) => durataSeduta(s, exMap, { recuperoPredefinito, ritmo: misure.ritmo || 1 }).secondi;
  const volume = (sessions) => volumeFrazionario({ sessions: sessions.map((s) => ({ ...s, weekdays: [] })) }, exMap).muscoli;
  const controlla = (sessions) => controlliProgramma({ version: { ...version, sessions }, exMap, profile: profilo, ignorati: program?.controlliIgnorati || [], recuperoPredefinito, sostenuto: misure.sostenuto || null, misure }).filter((c) => !c.ignorato);
  const limite = (s) => (ctx.minuti ? Math.max(ctx.minuti * 60, durata(s)) : Infinity);
  const tetti = new Map(version.sessions.map((s) => [s.id, limite(s)])); // chi è già oltre il tempo non si allunga, e non si nasconde
  const aumenti = stato.fase?.consentiAumenti !== false;

  const cambi = [];
  let altri = 0;
  let accettate = [];
  let sessioni = version.sessions;
  let problemi = controlla(sessioni);
  const toccate = new Set(); // un esercizio cambia una volta sola

  // Prova un cambio sopra quelli già accettati. `riesce(sessioni nuove, problemi nuovi)`: risolve davvero ciò che promette?
  const prova = (variazioni, riesce) => {
    const res = applicaVariazioni(version, [...accettate, ...variazioni], exMap, oggi);
    if (!res.ok || res.supersetSciolti.length) return null;
    if (res.sessions.some((s) => durata(s) > tetti.get(s.id) && durata(s) > durata(sessioni.find((x) => x.id === s.id)))) return null;
    const dopo = controlla(res.sessions);
    if (problemiNuovi(problemi, dopo).length || !riesce(res.sessions, dopo)) return null;
    return { sessions: res.sessions, problemi: dopo };
  };
  const accetta = (c, esito) => {
    if (cambi.length >= p('migliora.cambiMax')) { altri++; return true; }
    const effetti = effettiDi(sessioni, esito.sessions, { exMap, riferimento, durata });
    accettate = [...accettate, ...c.variazioni];
    for (const v of c.variazioni) if (v.peId) toccate.add(v.peId);
    sessioni = esito.sessions; problemi = esito.problemi;
    cambi.push({ ...c, effetti });
    return true;
  };
  const tentativo = (c, riesce) => { if (c.rifiuto && no.has(c.rifiuto)) return false; const esito = prova(c.variazioni, riesce); return esito ? accetta(c, esito) : false; };
  const voci = () => sessioni.flatMap((s) => s.exercises.map((pe) => ({ s, pe, ex: exMap.get(pe.exerciseId), ruolo: pe.ruolo || ruoloDi(exMap.get(pe.exerciseId)) }))).filter((x) => x.ex);
  const presenti = () => sessioni.flatMap((s) => s.exercises.map((x) => x.exerciseId));
  const nomePe = (id) => exMap.get(voci().find((x) => x.pe.id === id)?.pe.exerciseId)?.name || '';
  const libera = (pe) => !toccate.has(pe.id);

  // 0) la stagione è cambiata, o i primi mesi sono passati: un cambio solo per tutta la scheda. Ogni ritocco si prova e resta fuori se
  //    allunga la seduta, apre un problema o (togliendo) porta un muscolo sotto il suo riferimento
  const momento = (m) => {
    if (!m) return;
    const tenute = []; let esito = null; const v0 = volume(sessioni);
    for (const g of m.gruppi) {
      if (g[0].tipo === 'aggiungi' && tenute.some((x) => x.tipo === 'aggiungi' && x.aExerciseId === g[0].aExerciseId)) continue; // la seconda seduta di prevenzione è una
      const togli = g.every((x) => x.tipo === 'serie' && x.delta < 0);
      const e = prova([...tenute, ...g], (dopo) => { if (!togli) return true; const v = volume(dopo); return Object.keys(riferimento).every((k) => (v[k] || 0) >= riferimento[k].min || (v[k] || 0) >= (v0[k] || 0)); });
      if (e) { tenute.push(...g); esito = e; }
    }
    if (esito) accetta({ id: m.id, titolo: m.titolo, perche: m.perche, dati: m.dati, affidabilita: m.affidabilita, variazioni: tenute, ...(m.profilo ? { profilo: m.profilo } : {}) }, esito);
  };
  if (!solo || solo.momento) {
    const dati = { program, interventi: stato.interventi, exMap, profilo, storico, events, workouts, ctx, oggi, misure };
    momento(cambioStagione({ ...dati, sessions: sessioni }));
    momento(cambioLivello({ ...dati, sessions: sessioni }));
  }

  // 1) ciò che non si può fare o che hai detto di evitare: un altro esercizio con lo stesso scopo
  const daCambiare = new Map(); // un esercizio che torna in più sedute si cambia ovunque con lo stesso
  for (const c of solo ? [] : problemi.filter((x) => /^(attrezzi|evitato):/.test(x.id))) { const [tipo, , exId] = c.id.split(':'); if (daCambiare.get(exId) !== 'attrezzi') daCambiare.set(exId, tipo); }
  for (const [exId, tipo] of daCambiare) {
    const dove = voci().filter((x) => x.pe.exerciseId === exId && libera(x.pe));
    if (!dove.length) continue;
    const { ex } = dove[0];
    const manca = tipo === 'attrezzi';
    const elenco = alternativePerMotivo({ ex, esercizi, motivo: manca ? 'occupato' : 'non-piace', attrezzi: profilo.attrezzatura || [], evita, presenti: presenti(), preferiti });
    elenco.some((n) => tentativo({
      id: `cambia:${exId}`, titolo: `${ex.name} → ${n.ex.name}`, perche: `${manca ? 'Nel profilo manca l\'attrezzatura per farlo.' : 'È tra gli esercizi che hai scelto di evitare.'} ${n.confronto}.`,
      dati: manca ? 'Attrezzatura del profilo' : 'Esercizi da evitare del profilo', affidabilita: 'alta',
      variazioni: dove.map((v) => ({ tipo: 'sostituisci', peId: v.pe.id, aExerciseId: n.ex.id, motivoId: manca ? 'attrezzatura' : 'esigenze', motivo: manca ? 'Attrezzatura non disponibile' : 'Esercizio da evitare' })),
    }, (_, dopo) => !dopo.some((c) => /^(attrezzi|evitato):/.test(c.id) && c.id.endsWith(`:${exId}`))));
  }

  // 2) in calo da settimane: meno lavoro, mai di più
  for (const { pe, ex } of solo ? [] : voci()) {
    const d = decisione.get(pe.id);
    if (d?.azione !== 'cala' || !libera(pe)) continue;
    const comune = { id: `cala:${pe.id}`, perche: d.motivo, dati: `Ultime ${d.sedute} sedute di ${ex.name}`, affidabilita: d.sicurezza || 'media' };
    if (d.proposta?.tipo === 'indietro') { tentativo({ ...comune, titolo: `${ex.name}: com'era prima`, variazioni: [{ ...d.proposta.variazione, motivoId: 'stallo', motivo: 'In calo dopo la modifica' }] }, () => true); continue; }
    if (d.proposta?.tipo !== 'serie' || pe.sets + d.proposta.delta < 1) continue;
    tentativo({ ...comune, titolo: `${ex.name}: da ${pe.sets} a ${pe.sets + d.proposta.delta} serie`,
      variazioni: [{ tipo: 'serie', peId: pe.id, delta: d.proposta.delta, motivoId: 'stallo', motivo: 'In calo da settimane' }] }, () => true);
  }

  // 3) sedute più lunghe del tempo che hai: una serie alla volta dai complementari, poi un complementare intero, prima dove il muscolo
  //    resta coperto. Mai salti, potenza, prevenzione e muscoli da far crescere; un principale non scende sotto il minimo
  const resta = (x, sess, tolte) => { const v = volume(sess); return muscoliDi(x.ex).diretti.every((m) => !riferimento[m] || (v[m] || 0) - tolte >= riferimento[m].min); };
  const intoccabile = (x) => !libera(x.pe) || ctx.bersagli.includes(x.ex.id) || ctx.priorita.some((k) => qualitaDi(x.ex).has(k)) || muscoliDi(x.ex).diretti.some((m) => ctx.crescere.includes(m));
  const vociDi = (s) => s.exercises.map((pe) => ({ pe, ex: exMap.get(pe.exerciseId), ruolo: pe.ruolo || ruoloDi(exMap.get(pe.exerciseId)) })).filter((x) => x.ex);
  const unico = (x, sess) => ['push', 'pull'].includes(x.ex.pattern) && sess.flatMap((s) => vociDi(s)).filter((y) => y.ex.pattern === x.ex.pattern && y.ex.categoria === 'forza').length === 1;
  for (const s of solo && !solo.durata ? [] : sessioni.filter((x) => ctx.minuti && durata(x) > ctx.minuti * 60)) {
    const motivo = { motivoId: 'esigenze', motivo: `«${s.name}» supera il tempo disponibile` };
    const meno = new Map(); const via = new Set();
    let ora = sessioni;
    const scrivi = () => [...[...meno].filter(([id]) => !via.has(id)).map(([peId, delta]) => ({ tipo: 'serie', peId, delta, ...motivo })), ...[...via].map((peId) => ({ tipo: 'togli', peId, ...motivo }))];
    for (;;) {
      const qui = ora.find((x) => x.id === s.id);
      if (durata(qui) <= ctx.minuti * 60) break;
      const xs = vociDi(qui).filter((x) => !intoccabile(x) && (x.ex.categoria === 'forza' || x.ex.categoria === 'core'));
      const minime = p('volume.serieMinPrincipale');
      const accorcia = xs.filter((x) => x.ruolo === 'complementare' && x.pe.sets > minime).sort((a, b) => b.pe.sets - a.pe.sets);
      const togli = xs.filter((x) => x.ruolo === 'complementare' && !unico(x, ora)).reverse();
      const serieIn = accorcia.find((x) => resta(x, ora, 1)); const tuttoIn = togli.find((x) => resta(x, ora, x.pe.sets));
      const principali = xs.filter((x) => x.ruolo === 'principale' && x.pe.sets > minime).sort((a, b) => b.pe.sets - a.pe.sets);
      const x = serieIn || tuttoIn || accorcia[0] || togli[0] || principali[0];
      if (!x) break;
      if (x === serieIn || (!tuttoIn && (x === accorcia[0] || (!togli.length && x === principali[0])))) meno.set(x.pe.id, (meno.get(x.pe.id) || 0) - 1); else via.add(x.pe.id);
      const res = applicaVariazioni(version, [...accettate, ...scrivi()], exMap, oggi);
      if (!res.ok) break;
      ora = res.sessions;
    }
    const variazioni = scrivi();
    if (!variazioni.length) continue;
    const nomeDi = (id) => exMap.get(s.exercises.find((y) => y.id === id).exerciseId).name;
    const parti = [...(via.size ? [`via ${elenca([...via].map(nomeDi))}`] : []), ...inMeno([...meno].filter(([id]) => !via.has(id)).map(([id, d]) => [nomeDi(id), d]))];
    tentativo({ id: `durata:${s.id}`, titolo: `«${s.name}» più corta`, perche: `Dura circa ${minuti(durata(s))} minuti e ne hai ${ctx.minuti}. ${maiuscola(parti.join(', '))}.`, dati: misure.ritmo && misure.ritmo !== 1 ? 'Durata stimata con i tuoi tempi' : 'Durata stimata con tempi medi', affidabilita: 'media', variazioni },
      (dopo) => durata(dopo.find((x) => x.id === s.id)) <= ctx.minuti * 60);
  }

  // 4) muscoli da far crescere sotto il riferimento, poi quelli dell'obiettivo quasi scoperti: poche serie in più per volta. Se il
  //    tempo è pieno le serie arrivano da chi, nella stessa seduta, resta comunque al proprio riferimento
  const PATTERN_CONTORNO = ['calf', 'shoulder']; // prevenzione che può lasciare il posto: mai ischiocrurali, adduttori e caviglia
  const mantenibile = (x, sess) => x.ruolo !== 'principale' && !intoccabile(x) && ['forza', 'core', 'prevenzione'].includes(x.ex.categoria) && x.pe.sets > p('volume.serieMinPrincipale') && resta(x, sess, 1);
  const scambiabile = (x, sess) => x.ruolo !== 'principale' && !intoccabile(x) && resta(x, sess, x.pe.sets) && !unico(x, sess)
    && (x.ex.categoria === 'forza' || (x.ex.categoria === 'prevenzione' && PATTERN_CONTORNO.includes(x.ex.pattern)) || (x.ex.categoria === 'core' && sess.filter((s) => vociDi(s).some((y) => y.ex.categoria === 'core')).length > 1));
  const crescita = (m) => {
    const vol = volume(sessioni);
    const obiettivo = riferimento[m].min;
    const scelto = ctx.crescere.includes(m);
    const passo = Math.min(p('migliora.serieCrescita'), Math.ceil(obiettivo - (vol[m] || 0)));
    const motivo = scelto ? `Far crescere ${nomeMuscolo(m).toLowerCase()}` : `Più lavoro per ${nomeMuscolo(m).toLowerCase()}`;
    const variazione = (x) => ({ motivoId: scelto ? 'nuova-capacita' : 'esigenze', motivo, ...x });
    const riesce = (sess) => (volume(sess)[m] || 0) > (vol[m] || 0);
    // se il tempo è pieno: una serie in meno a chi può cederla o, se non basta, il posto di un solo esercizio di contorno
    const conSpazio = (aggiunte, sid, scambio) => {
      const fatto = (altre) => { const variazioni = [...aggiunte, ...altre]; const res = applicaVariazioni(version, [...accettate, ...variazioni], exMap, oggi); return res.ok ? { variazioni, sess: res.sessions, entra: durata(res.sessions.find((x) => x.id === sid)) <= tetti.get(sid) } : null; };
      const fa = { motivo: `Fa posto a ${nomeMuscolo(m).toLowerCase()}` };
      const altrui = (sess) => vociDi(sess.find((x) => x.id === sid)).filter((y) => !aggiunte.some((a) => a.peId === y.pe.id || a.aExerciseId === y.pe.exerciseId));
      const cedute = new Map();
      let r = fatto([]);
      const prima = r;
      while (r && !r.entra) {
        const x = altrui(r.sess).filter((y) => mantenibile(y, r.sess)).sort((a, b) => b.pe.sets - a.pe.sets)[0];
        if (!x) break;
        cedute.set(x.pe.id, (cedute.get(x.pe.id) || 0) - 1);
        r = fatto([...cedute].map(([peId, delta]) => variazione({ tipo: 'serie', peId, delta, ...fa })));
      }
      if (r?.entra) return { variazioni: r.variazioni, via: inMeno([...cedute].map(([id, d]) => [nomePe(id), d])) };
      const contorno = (x) => monoarticolare(x.ex) || x.ex.categoria !== 'forza';
      for (const x of prima && scambio ? altrui(prima.sess).filter((y) => scambiabile(y, prima.sess)).sort((a, b) => contorno(b) - contorno(a) || a.pe.sets - b.pe.sets) : []) {
        const t = fatto([variazione({ tipo: 'togli', peId: x.pe.id, ...fa })]);
        if (t?.entra) return { variazioni: t.variazioni, via: [`via ${x.ex.name}`] };
      }
      return null;
    };
    const chiaveDi = (v) => chiaveCambio(v, voci().find((x) => x.pe.id === v.peId)?.pe.exerciseId);
    const proponi = (titolo, aggiunte, sid, scambio) => {
      if (no.has(chiaveDi(aggiunte[0]))) return false;
      const r = conSpazio(aggiunte, sid, scambio);
      if (!r) return false;
      return tentativo({ id: `cresce:${m}`, titolo, rifiuto: chiaveDi(aggiunte[0]), perche: `${scelto ? 'Lo hai scelto tra i muscoli da far crescere' : 'È un muscolo del tuo obiettivo quasi scoperto'}: ora ha ${serie(vol[m] || 0)} a settimana, il riferimento è ${num(obiettivo)}.${r.via.length ? ` Il tempo resta lo stesso: in cambio ${r.via.join(', ')}.` : ''}`,
        dati: `Serie previste nella scheda${misure.sostenuto ? ' e volume delle tue ultime settimane' : ''}`, affidabilita: 'media', variazioni: r.variazioni }, riesce);
    };
    // prima le serie in più dove l'esercizio c'è già e non è in calo, partendo dai complementari con meno serie
    const giaDentro = voci().filter((x) => muscoliDi(x.ex).diretti.includes(m) && x.ex.categoria !== 'pliometria' && libera(x.pe) && !['cala', 'chiedi', 'rientro'].includes(decisione.get(x.pe.id)?.azione)
      && !decisione.get(x.pe.id)?.calo && x.pe.sets < (x.ruolo === 'principale' ? p('volume.serieMaxPrincipale') : p('dose.serieMaxComplementare'))
      && (volume([x.s])[m] || 0) + 1 <= p('dose.serieMaxMuscoloSeduta')).sort((a, b) => (a.ruolo === 'principale') - (b.ruolo === 'principale') || a.pe.sets - b.pe.sets);
    const piuSerie = (delta, scambio) => giaDentro.some((x) => x.pe.sets + delta <= (x.ruolo === 'principale' ? p('volume.serieMaxPrincipale') : p('dose.serieMaxComplementare'))
      && proponi(`${x.ex.name}: da ${x.pe.sets} a ${x.pe.sets + delta} serie`, [variazione({ tipo: 'serie', peId: x.pe.id, delta })], x.s.id, scambio));
    // un esercizio in più va nella seduta dove quel muscolo lavora meno
    const sedute = [...sessioni].sort((a, b) => (volume([a])[m] || 0) - (volume([b])[m] || 0) || durata(a) - durata(b));
    const usati = new Set(presenti());
    const nuovi = eserciziPerMuscolo(m, { profilo, esercizi: esercizi.filter((e) => !evita.includes(e.id)), ctx, usati, preferiti: new Set(preferiti) }).filter((e) => !usati.has(e.id)).slice(0, p('motore.alternativePosto'));
    const unoInPiu = (scambio) => nuovi.some((ex) => sedute.some((s) => proponi(`Aggiungi ${ex.name} in «${s.name}»`, [variazione({ tipo: 'aggiungi', aSessionId: s.id, aExerciseId: ex.id, sets: Math.max(passo, p('volume.serieMinPrincipale')) })], s.id, scambio)));
    // si sposta il meno possibile: il posto di un altro esercizio si chiede solo se nient'altro entra
    return piuSerie(passo, false) || unoInPiu(false) || (passo > 1 && piuSerie(1, false)) || piuSerie(passo, true) || unoInPiu(true);
  };
  // una crescita già decisa da poco si lascia lavorare prima di aggiungerne un'altra
  const recente = (m) => stato.interventi.some((c) => c.at && daysBetween(c.at.slice(0, 10), oggi) < p('migliora.attesaGiorni') && c.motivoId === 'nuova-capacita' && c.motivo?.toLowerCase().includes(nomeMuscolo(m).toLowerCase()));
  let inAttesa = false;
  const pieni = []; // muscoli scelti per cui non entra altro
  if (aumenti && ctx.stagione !== 'pausa' && !solo?.durata && !solo?.momento) {
    const righe = confrontoVolume({ sessions: sessioni }, exMap, riferimento).filter((v) => v.mancano > 0 && (!solo || solo.cresce?.includes(v.muscolo)));
    const scoperto = (v) => !ctx.mantenere.includes(v.muscolo) && v.previsto < v.obiettivo * p('qualita.coperturaPct') / 100;
    for (const v of [...righe.filter((x) => x.crescere), ...righe.filter((x) => !x.crescere && scoperto(x))]) {
      if (recente(v.muscolo)) { inAttesa = true; continue; }
      if (!crescita(v.muscolo) && v.crescere) pieni.push(v.nome.toLowerCase());
    }
  }

  // chiesto dall'utente: a chi basta mantenere si toglie qualche serie dei complementari, senza scendere sotto il mantenimento
  for (const m of solo?.cala || []) {
    const ora = volume(sessioni)[m] || 0; const minimo = riferimento[m]?.min || 0; const meno = new Map();
    const conMeno = () => { const res = applicaVariazioni(version, [...accettate, ...[...meno].map(([peId, delta]) => ({ tipo: 'serie', peId, delta, motivoId: 'esigenze', motivo: `Basta mantenere ${nomeMuscolo(m).toLowerCase()}` }))], exMap, oggi); return res.ok ? res.sessions : sessioni; };
    for (;;) {
      const qui = conMeno();
      const x = qui.flatMap(vociDi).filter((y) => y.ruolo === 'complementare' && libera(y.pe) && !ctx.bersagli.includes(y.ex.id) && muscoliDi(y.ex).diretti.includes(m) && !muscoliDi(y.ex).diretti.some((k) => ctx.crescere.includes(k)) && y.pe.sets > p('volume.serieMinPrincipale')).sort((a, b) => b.pe.sets - a.pe.sets)[0];
      if (!x || (volume(qui)[m] || 0) - 1 < minimo) break;
      meno.set(x.pe.id, (meno.get(x.pe.id) || 0) - 1);
    }
    if (meno.size) tentativo({ id: `mantiene:${m}`, titolo: `Meno serie per ${nomeMuscolo(m).toLowerCase()}`, perche: `Hai detto che basta mantenerlo: ora ha ${serie(ora)} a settimana. ${maiuscola(inMeno([...meno].map(([id, d]) => [nomePe(id), d])).join(', '))}.`, dati: 'Serie previste nella scheda', affidabilita: 'media',
      variazioni: [...meno].map(([peId, delta]) => ({ tipo: 'serie', peId, delta, motivoId: 'esigenze', motivo: `Basta mantenere ${nomeMuscolo(m).toLowerCase()}` })) }, (sess) => (volume(sess)[m] || 0) < ora);
  }

  // 4b) un esercizio di forza portato a ripetizioni più alte contro uno stallo torna alla sua fascia dopo un blocco (core/stallo.js)
  if (aumenti && !solo) for (const { pe, ex } of voci()) {
    const torna = libera(pe) && decisione.get(pe.id)?.azione !== 'cala' ? ritornoAllaForza({ pe, interventi: stato.interventi, oggi }) : null;
    if (torna) tentativo({ id: `forza:${pe.id}`, rifiuto: `fascia:${pe.exerciseId}`, titolo: `${ex.name}: di nuovo ${torna.repsMin}–${torna.repsMax} ripetizioni`, perche: `Da ${torna.settimane} settimane lavora a ripetizioni più alte per cambiare stimolo. La forza cresce soprattutto con carichi alti.`, dati: 'Modifiche della scheda', affidabilita: 'media', variazioni: [{ tipo: 'ripetizioni', peId: pe.id, repsMin: torna.repsMin, repsMax: torna.repsMax, motivoId: 'stallo', motivo: 'Torna alla fascia di forza' }] }, () => true);
  }

  // 5) fermi da settimane: il passo proposto dalla diagnosi dello stallo (una serie, poi la fascia, poi una variante)
  if (aumenti && !solo) for (const { pe, ex, ruolo } of voci()) {
    const d = decisione.get(pe.id);
    if (d?.azione !== 'varia' || !d.stallo || !libera(pe)) continue;
    const base = { rifiuto: chiaveDecisione(d), id: `fermo:${pe.id}`, perche: d.motivo, dati: `Ultime ${d.sedute} sedute di ${ex.name}`, affidabilita: d.sicurezza || 'bassa' };
    const v = (x) => ({ peId: pe.id, motivoId: 'stallo', motivo: 'Fermo da settimane', ...x });
    if (d.proposta?.tipo === 'serie') tentativo({ ...base, titolo: `${ex.name}: da ${pe.sets} a ${pe.sets + d.proposta.delta} serie`, variazioni: [v({ tipo: 'serie', delta: d.proposta.delta })] }, () => !stato.postoPer(pe, sessioni));
    else if (d.proposta?.tipo === 'ripetizioni') tentativo({ ...base, titolo: `${ex.name}: ${d.proposta.repsMin}–${d.proposta.repsMax} ripetizioni`, variazioni: [v({ tipo: 'ripetizioni', repsMin: d.proposta.repsMin, repsMax: d.proposta.repsMax })] }, () => true);
    else if (d.proposta?.tipo === 'sostituisci' && ruolo === 'complementare') {
      alternativePerMotivo({ ex, esercizi, motivo: 'fermo', attrezzi: profilo.attrezzatura || [], evita: [...evita, ...stato.interventi.filter((c) => c.tipo === 'sostituisci').map((c) => c.daId)], presenti: presenti(), preferiti, rispondono })
        .some((n) => tentativo({ ...base, titolo: `${ex.name} → ${n.ex.name}`, perche: `${d.motivo} ${n.confronto}.`, variazioni: [v({ tipo: 'sostituisci', aExerciseId: n.ex.id })] }, () => true));
    }
  }

  // 6) previsto ma quasi mai fatto così: la scheda segue ciò che fai davvero
  for (const { pe, ex } of solo ? [] : voci()) {
    const d = decisione.get(pe.id)?.domanda;
    if (!d || !libera(pe)) continue;
    const comune = { id: `domanda:${pe.id}`, perche: decisione.get(pe.id).motivo, dati: 'Sedute svolte di recente', affidabilita: 'media' };
    if (d.tipo === 'non-finito' && d.solite >= 1 && d.solite < pe.sets) tentativo({ ...comune, rifiuto: `serie-meno:${pe.exerciseId}`, titolo: `${ex.name}: da ${pe.sets} a ${d.solite} serie`, variazioni: [{ tipo: 'serie', peId: pe.id, delta: d.solite - pe.sets, motivoId: 'esigenze', motivo: 'Di solito non le finisco' }] }, () => true);
    else if (d.tipo === 'sostituito' && exMap.has(d.con) && !evita.includes(d.con)) tentativo({ ...comune, rifiuto: `cambia:${pe.exerciseId}`, titolo: `${ex.name} → ${exMap.get(d.con).name}`, variazioni: [{ tipo: 'sostituisci', peId: pe.id, aExerciseId: d.con, motivoId: 'esigenze', motivo: 'È quello che faccio di solito' }] }, () => true);
  }

  const stretto = pieni.length ? `Per ${elenca(pieni)} non entra altro lavoro${ctx.minuti ? ` in ${ctx.sedute} ${ctx.sedute === 1 ? 'seduta' : 'sedute'} da ${ctx.minuti} minuti` : ' senza troppe serie nella stessa seduta'}: servirebbe ${ctx.minuti ? 'più tempo o una seduta in più' : 'una seduta in più'}.` : null;
  const lunghe = ctx.minuti ? sessioni.filter((s) => durata(s) > ctx.minuti * 60).map((s) => `«${s.name}»`) : [];
  const oltre = lunghe.length ? `${elenca(lunghe)} ${lunghe.length === 1 ? 'resta' : 'restano'} oltre i ${ctx.minuti} minuti: accorciarla${lunghe.length === 1 ? '' : 'e'} di più toglierebbe lavoro che serve. Se il tempo è quello, conviene una scheda nuova pensata per ${ctx.minuti} minuti.`.replace('accorciarlae', 'accorciarle') : null;
  const ferma = `${stato.fase.etichetta || 'In questo periodo'}: non è il momento di aggiungere lavoro. La scheda può restare com'è.`;
  const recenteTesto = 'L\'ultima modifica è recente: lasciala lavorare qualche settimana prima di cambiare ancora.';
  // una richiesta precisa: ogni muscolo nominato ha la sua risposta, anche quando non cambia nulla
  const risposta = () => {
    const nomi = (l) => elenca(l.map((m) => nomeMuscolo(m).toLowerCase()));
    const ora = volume(sessioni); const senza = (l, k) => (l || []).filter((m) => !cambi.some((c) => c.id === `${k}:${m}`));
    const cresce = senza(solo.cresce, 'cresce'); const cala = senza(solo.cala, 'mantiene');
    const inPari = cresce.filter((m) => !riferimento[m] || (ora[m] || 0) >= riferimento[m].min);
    const sopra = cala.filter((m) => (ora[m] || 0) - 1 >= (riferimento[m]?.min || 0)); const pochi = cala.filter((m) => !sopra.includes(m));
    return [cresce.length && ctx.stagione === 'pausa' ? 'Durante una pausa o un recupero non si aggiunge lavoro.' : cresce.length > inPari.length ? (!aumenti ? ferma : stretto || (inAttesa ? recenteTesto : null)) : null,
      inPari.length && ctx.stagione !== 'pausa' ? `Per ${nomi(inPari)} la scheda ha già le serie di riferimento per crescere: ora contano di più lo sforzo, i carichi che salgono e la costanza.` : null,
      pochi.length ? `Per ${nomi(pochi)} la scheda ha già poche serie: vale per le prossime proposte.` : null,
      sopra.length ? `Per ${nomi(sopra)} le serie arrivano da esercizi principali o già ridotti al minimo, che restano: vale per le prossime proposte.` : null].filter(Boolean).join(' ') || null;
  };
  const nota = solo?.momento ? (cambi.length ? null : 'La scheda va già bene così per questa fase: resta com\'è.')
    : solo && !solo.durata ? risposta()
    : cambi.length || oltre ? [oltre, stretto].filter(Boolean).join(' ') || null
      : solo?.durata ? `Le sedute stanno già in ${ctx.minuti} minuti: non c'è niente da togliere.`
        : !aumenti ? ferma
          : stretto || (inAttesa ? recenteTesto : 'Nessun cambio la migliorerebbe con i dati di oggi: tienila così.');
  return { cambi, altri, nota };
}

// «una serie in meno di Panca e Curl, 2 serie in meno di Stacco»
const inMeno = (voci) => {
  const per = new Map();
  for (const [nome, d] of voci) per.set(-d, [...(per.get(-d) || []), nome]);
  return [...per].sort((a, b) => a[0] - b[0]).map(([n, nomi]) => `${n === 1 ? 'una' : n} serie in meno di ${elenca(nomi)}`);
};
const maiuscola = (t) => t.replace(/^./, (x) => x.toUpperCase());

