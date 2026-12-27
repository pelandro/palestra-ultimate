// Che cosa fare del peso dopo aver misurato una serie (0.75): un consiglio solo, con il perché, da applicare con un tocco e solo per le
// serie rimaste di oggi. Mette insieme quattro indizi e decide solo quando non si contraddicono:
//   1. le ripetizioni e la fatica della serie (le regole che ci sono già: correzioneSerie.js);
//   2. la velocità rispetto al PROPRIO solito con lo stesso peso: è l'indizio che vale di più;
//   3. la velocità rispetto alla fascia media per lo scopo della serie (forza, massa, esplosività): solo un orientamento, da sola non basta
//      mai, perché tra persone cambia parecchio (velocitaRiferimento.js);
//   4. come si è mosso il bilanciere (esecuzione.js): se la corsa si accorcia o la strada cambia, il peso non sale.
// Mai un massimale dalla velocità, mai le ripetizioni «rimaste» indovinate dalla velocità, mai un salto più grande di un passo.
// Fonti e soglie: docs/PROGRAMMAZIONE.md, «Il consiglio dalla velocità». Dati puri.
import { visibleSets } from './workout.js';
import { rpeSerie } from './calc.js';
import { eBalistico } from './stimabile.js';
import { correzioneOggi, previste } from './correzioneSerie.js';
import { grandezza, riassuntoVelocita, confrontoVelocita } from './velocita.js';
import { riferimentoVelocita, velocitaAttesa } from './velocitaRiferimento.js';
import { esecuzione } from './esecuzione.js';
import { formatShort } from './dates.js';
import { p } from './parametri.js';

const kg = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const ms = (n) => n.toFixed(2).replace('.', ',');
const cento = (n) => `${Math.round(n * 100)}%`;

export const SCOPI = { potenza: 'esplosività', forza: 'forza', misto: 'forza e massa', massa: 'massa muscolare' };
// A che cosa serve la serie, dalla prescrizione: le stesse fasce della creazione guidata.
export function scopoSerie(ex, plan) {
  if (eBalistico(ex)) return 'potenza';
  const max = plan?.repsMax || plan?.repsMin;
  if (!(max > 0)) return null;
  return max <= p('scopo.forzaRepsMax') ? 'forza' : max <= p('scopo.moderataRepsMax') ? 'misto' : 'massa';
}

// La velocità media attesa per quella prescrizione: dalle ripetizioni e dallo sforzo alla percentuale del massimale (inverso di Epley, la
// formula delle stime), dalla percentuale alla velocità (valori pubblicati). Null se per l'esercizio non ci sono valori affidabili.
export function fasciaVelocita(ex, plan) {
  const rif = riferimentoVelocita(ex?.id);
  if (!rif) return null;
  const min = plan?.repsMin || plan?.repsMax; const max = plan?.repsMax || plan?.repsMin;
  let pct;
  if (rif.misura === 'picco') pct = [p('velocita.potenzaPctMax'), p('velocita.potenzaPctMin')];
  else if (min > 0) {
    const riserva = 10 - (plan.rpe > 0 ? plan.rpe : p('scopo.forzaRpe'));
    pct = [min, max].map((r) => (r + riserva <= 1 ? 100 : 100 / (1 + (r + riserva) / 30)));
  } else return null;
  return { da: velocitaAttesa(rif, pct[0]), a: velocitaAttesa(rif, pct[1]), margine: p(rif.misura === 'picco' ? 'velocita.marginePicco' : 'velocita.margineGenerale'), fonte: rif.fonte };
}
const rispettoAllaFascia = (v, f) => (!f ? null : v > f.a + f.margine ? 'sopra' : v < f.da - f.margine ? 'sotto' : 'dentro');

// ---- il calo dentro la serie, letto per lo scopo: un consiglio sulle ripetizioni, mai un obbligo
function suggerimentoCalo(scopo, r, { min, max, reps, sforzo }) {
  if (r.calo == null || r.quante < p('velocita.caloRipetizioni')) return null;
  const perde = `Dalla più veloce all'ultima hai perso il ${cento(r.calo)}`;
  const una = reps > min ? ' Prova a fare una ripetizione in meno per serie.' : ' Recupera di più tra una serie e l\'altra.';
  if (scopo === 'potenza') return r.calo > p('velocita.caloPotenza') / 100 ? { id: 'calo', testo: `${perde}: per l'esplosività contano solo le ripetizioni veloci.${una}` } : null;
  if (scopo === 'forza') return r.calo > p('velocita.caloForza') / 100 ? { id: 'calo', testo: `${perde}: per la forza non serve arrivare così in fondo.${una}` } : null;
  if (scopo === 'massa' && r.calo < p('velocita.caloMassa') / 100 && reps < max && sforzo !== 'duro') return { id: 'margine', testo: `${perde}: per far crescere il muscolo puoi avvicinarti di più al limite. Prova una ripetizione in più.` };
  return null;
}

// `entry`: l'esercizio nella seduta; `m`: la misura della serie; `misure`: tutte; `passo`: salto dell'attrezzo.
// Restituisce {tipo, kg, da, reps, titolo, motivo, dati, scopo, fascia, valore, unita, calo, consigli, esecuzione, applica, serve}:
//   tipo: 'aumenta' | 'riduci' | 'tieni' | 'fatto' (già applicato) | 'finito' (nessuna serie rimasta, o `superata`: ne ha già fatta un'altra)
//     | 'niente' (non si può dire, `motivo` spiega perché)
//   applica: l'obiettivo per le serie rimaste (forma di obiettivoSerie.js, `torna: true` per tornare al peso di prima) o null
//   serve: 'sforzo' se segnare la fatica renderebbe il consiglio più sicuro
export function consiglioVelocita({ m, misure = [], ex, entry = null, passo = 0 }) {
  if (!m || !ex) return null;
  const campo = grandezza(ex);
  const r = riassuntoVelocita(m, campo);
  const plan = entry?.plan || null;
  const serie = entry && m.serie ? visibleSets(entry).find((s) => s.id === m.serie) || null : null;
  const scopo = serie?.warmup || serie?.leggera ? null : scopoSerie(ex, plan);
  const base = { scopo, unita: 'm/s', campo, valore: r?.migliore ?? null, fascia: null, confronto: null, calo: r?.calo ?? null, consigli: [], esecuzione: null, applica: null, serve: null, dati: [] };
  const niente = (motivo, altro = {}) => ({ ...base, tipo: 'niente', titolo: 'Nessun consiglio sul peso', motivo, ...altro });
  if (!r) return niente('In nessuna ripetizione il disco si è visto per intero: metti il telefono di lato, più indietro, e riprova.');
  if (m.qualita === 'scarsa') return niente('La ripresa non è abbastanza precisa per decidere un peso. Appoggia il telefono fermo, di lato, a 2–3 metri.');
  const come = esecuzione(m, ex, misure);
  base.esecuzione = come;
  if (!m.kg) return niente('Scrivi il carico: senza, la velocità non si può confrontare.');
  const cfr = confrontoVelocita(m, misure, campo);
  base.confronto = cfr;
  const solito = cfr && (cfr.via === 'stesso' ? `Il tuo solito con ${kg(m.kg)} kg: ${ms(cfr.attesa)} m/s (${cfr.giorni === 1 ? `il ${formatShort(cfr.dal)}` : `ultimi ${cfr.giorni} giorni`}).` : `Dalle tue misure con altri carichi, a ${kg(m.kg)} kg ci si aspetta ${ms(cfr.attesa)} m/s.`);
  base.dati = [`La più veloce: ${ms(r.migliore)} m/s con ${kg(m.kg)} kg${campo === 'picco' ? ' (velocità massima)' : ''}.`, solito].filter(Boolean);
  const verso = { su: 'Oggi vai più veloce del solito', giu: 'Oggi vai più piano del solito', pari: 'Oggi vai come al solito' }[cfr?.verso];
  if (!serie || !scopo) {
    const perche = serie?.warmup ? 'È una serie di riscaldamento: qui la velocità serve a confrontarti con le altre volte.' : serie?.leggera ? 'È una serie più leggera: il peso si decide su quelle pesanti.' : 'Per un consiglio sul peso filma una serie dalla seduta: servono ripetizioni e fatica.';
    return niente(verso ? `${verso}. ${perche}` : perche);
  }

  // ---- la serie: ciò che l'utente ha segnato vale più di ciò che ha contato il video
  const righe = serie.coppia ? visibleSets(entry).filter((s) => s.coppia === serie.coppia) : [serie];
  const fatta = righe.every((s) => s.done);
  // una serie ancora vuota non è un carico diverso: vale quello della misura
  if (serie.load !== m.kg && (fatta || serie.load > 0)) return niente(`Nella serie c'è scritto ${serie.load > 0 ? `${kg(serie.load)} kg` : 'nessun carico'}, nella misura ${kg(m.kg)}: correggi quello sbagliato.`);
  const min = plan.repsMin || plan.repsMax; const max = plan.repsMax || plan.repsMin;
  const reps = fatta ? Math.min(...righe.map((s) => s.reps || 0)) : m.ripetizioni.length;
  const sforzi = righe.map(rpeSerie).filter((x) => x != null);
  const rpe = sforzi.length ? Math.max(...sforzi) : null;
  const mira = plan.rpe > 0 ? plan.rpe : null;
  const scarto = p('velocita.sforzoScarto');
  const sforzo = rpe == null || mira == null ? null : rpe <= mira - scarto ? 'facile' : rpe >= mira + scarto ? 'duro' : 'giusto';
  const f = fasciaVelocita(ex, plan);
  const posto = rispettoAllaFascia(r.migliore, f);
  if (f) base.fascia = { da: f.da, a: f.a, posto };
  const potenza = scopo === 'potenza';
  const calata = potenza && r.calo != null && r.calo > p('velocita.caloPotenza') / 100;
  base.dati = [
    `Questa serie: ${kg(m.kg)} kg × ${reps}${fatta ? '' : ' (contate dal video)'}${rpe != null ? `, RPE ${kg(rpe)}` : ', fatica non segnata'}. Obiettivo: ${min === max ? min : `${min}–${max}`} ripetizioni${mira ? ` a RPE ${kg(mira)}` : ''}.`,
    ...base.dati,
    f ? `Per ${SCOPI[scopo]}, in media: ${ms(f.da)}–${ms(f.a)} m/s${campo === 'picco' ? ' di massima' : ''}. Sono valori di altre persone: i tuoi possono essere diversi.` : `Per ${ex.name.toLowerCase()} non ci sono valori medi affidabili: il confronto è solo con te.`,
    r.calo != null ? `Calo nella serie: ${cento(r.calo)}.` : null,
  ].filter(Boolean);
  const calo = suggerimentoCalo(scopo, r, { min, max, reps, sforzo });
  if (calo) base.consigli.push(calo.testo);

  // ---- le serie rimaste a questo peso
  const pesanti = visibleSets(entry).filter((s) => !s.warmup && !s.leggera);
  const dopo = pesanti.slice(pesanti.indexOf(righe.at(-1)) + 1);
  const resto = pesanti.filter((s) => !s.done && !righe.includes(s));
  const superata = dopo.some((s) => s.done);
  const su = Math.round((m.kg + passo) * 100) / 100; const giu = Math.round((m.kg - passo) * 100) / 100;
  const riserva = mira != null ? 10 - mira : 0;
  const possibili = reps + (rpe != null ? 10 - rpe : riserva);
  const repsA = (a) => Math.min(max, Math.max(min, previste(possibili, m.kg, a, riserva)));

  // ---- gli indizi
  const c = fatta ? correzioneOggi(entry, ex, passo) : null;
  const sicuro = !!cfr?.sicuro;
  const pianoAncora = cfr?.verso === 'giu' && cfr.altreOggi > 0;
  const troppePoche = reps < min && sforzo !== 'facile' && (fatta || rpe != null);

  // [tipo, perché]
  const verdetto = () => {
    if (righe.some((s) => s.flag)) return ['tieni', 'Hai segnato un fastidio: oggi il peso non sale. Se peggiora, fermati.'];
    if (troppePoche && !potenza) return ['riduci', `Ti sei fermato a ${reps} ripetizioni, sotto la fascia (${min === max ? min : `${min}–${max}`}).`];
    if (c?.tipo === 'riduci') return ['riduci', c.motivo.split(' Vale solo')[0]];
    if (cfr?.verso === 'giu') {
      if (sforzo === 'facile') return ['tieni', 'La velocità dice che oggi pesa di più, la fatica che era facile: con due segnali opposti il peso non si tocca.'];
      if (sforzo === 'duro' || pianoAncora || (potenza && calata)) return ['riduci', `${verso} (${ms(Math.abs(cfr.differenza))} m/s in meno)${pianoAncora ? ' per la seconda serie' : sforzo === 'duro' ? ' e la fatica lo conferma' : ' e perdi velocità nella serie'}.`];
      return ['aspetta', `${verso} (${ms(Math.abs(cfr.differenza))} m/s in meno). Recupera ${p('velocita.recuperoExtraSec')} secondi in più e misura la prossima: se resta lenta, scendi a ${kg(giu)} kg.`];
    }
    if (posto === 'sotto' && (sforzo === 'duro' || calata)) return ['riduci', `Vai più piano di quanto serve di solito per ${SCOPI[scopo]}, e ${sforzo === 'duro' ? 'la fatica lo conferma' : 'perdi velocità già dentro la serie'}.`];
    if (cfr?.verso === 'su' && sforzo === 'duro') return ['tieni', 'Vai più veloce del solito, ma la fatica era alta: con due segnali opposti il peso non si tocca.'];
    if (cfr?.verso === 'su' && !calata && (sicuro || sforzo === 'facile' || (potenza && posto === 'sopra'))) return ['aumenta', `${verso} con lo stesso peso (${ms(cfr.differenza)} m/s in più)${sforzo === 'facile' ? ' e la fatica lo conferma' : ''}.`];
    if (posto === 'sopra' && !calata && (sforzo === 'facile' || (potenza && sforzo !== 'duro'))) return ['aumenta', potenza ? 'Il bilanciere va molto più veloce di quanto serve: c\'è spazio per un po\' di peso.' : `Vai più veloce di quanto serve per ${SCOPI[scopo]}, e la fatica lo conferma.`];
    if (c?.tipo === 'aumenta') return ['aumenta', c.motivo.split(' Vale solo')[0]];
    if (cfr?.verso === 'su') return ['tieni', `${verso}, ma il confronto è con un giorno solo: se si ripete, si sale.`];
    if (posto === 'sopra' || posto === 'sotto') {
      const dove = posto === 'sopra' ? 'più veloce' : 'più piano';
      if (sforzo == null) return ['tieni', `Vai ${dove} della media per ${SCOPI[scopo]}, ma i valori medi da soli non bastano${mira ? ': segna la fatica' : ''}.`, 'sforzo'];
      return ['tieni', `Vai ${dove} della media per ${SCOPI[scopo]}, ma ripetizioni e fatica dicono che il peso è giusto: conta quello.`];
    }
    if (cfr?.stanco) return ['tieni', `Questa serie è più lenta della migliore di oggi: è la stanchezza, non il peso. Recupera ${p('velocita.recuperoExtraSec')} secondi in più.`];
    if (calata) return ['tieni', 'Il peso va bene per la prima ripetizione, ma perdi velocità nelle altre.'];
    return ['tieni', cfr ? `${verso}: il peso è giusto.` : posto === 'dentro' ? `Sei nella fascia per ${SCOPI[scopo]}.` : 'È la prima misura con questo peso: le prossime si confrontano con questa.'];
  };
  const fatto = entry.correzione;
  if (fatto && fatto.da === m.kg && fatto.a !== m.kg && resto.length && resto.every((s) => s.load === fatto.a)) {
    return { ...base, tipo: 'fatto', kg: fatto.a, da: m.kg, reps: null, titolo: `Prossime serie a ${kg(fatto.a)} kg`, motivo: 'Già scritto nelle serie rimaste. Vale solo per oggi: la scheda non cambia.' };
  }
  let [tipo, perche, serve = null] = verdetto();
  if (rpe == null && mira != null && ['tieni', 'aspetta'].includes(tipo)) serve = 'sforzo';

  // ---- ciò che può fermare un cambio. Le ripetizioni previste al peso dopo sono una stima: se la velocità dice con sicurezza che oggi sei più
  // forte del solito, una in meno non basta a fermare l'aumento
  const tolte = sicuro && cfr.verso === 'su' ? p('correzione.scartoReps') : 0;
  if (tipo === 'aumenta') {
    const ferma = entry.caricoProposto?.fermaAumenti ? 'Con una gara vicina o al rientro da una pausa, però, oggi il peso non sale.'
      : come?.frena ? `Prima però sistema questo: ${come.frena.titolo[0].toLowerCase()}${come.frena.titolo.slice(1)}. ${come.frena.testo}`
        : !(passo > 0) || passo > m.kg * (p('progressione.passoGrandePct') / 100) || (!potenza && previste(possibili, m.kg, su, riserva) < min - tolte) ? (reps < max ? `Il passo dopo (${kg(su)} kg) è troppo per restare in fascia: tieni il peso e prova una ripetizione in più.` : `Il passo dopo (${kg(su)} kg) è un salto grande: tieni ancora questo peso.`)
          : null;
    if (ferma) { tipo = 'tieni'; perche = `${perche} ${ferma}`; serve = null; }
  }
  if (tipo === 'riduci' && !(giu > 0 && passo > 0)) tipo = 'tieni';

  const a = tipo === 'aumenta' ? su : tipo === 'riduci' ? giu : m.kg;
  // oggi si è già cambiato peso una volta: si può solo tornare indietro da un aumento che si è rivelato troppo
  if (fatto && tipo !== 'tieni' && tipo !== 'aspetta') {
    const torna = tipo === 'riduci' && fatto.a > fatto.da && m.kg === fatto.a && resto.some((s) => s.load === fatto.a);
    if (torna) return { ...base, tipo: 'riduci', kg: fatto.da, da: m.kg, reps: null, titolo: `Torna a ${kg(fatto.da)} kg`, motivo: `${perche} L'aumento di oggi era troppo.`, applica: superata ? null : { torna: true, kg: fatto.da, da: m.kg } };
    if (resto.length) return { ...base, tipo: 'tieni', kg: m.kg, da: m.kg, reps: null, titolo: `Tieni ${kg(m.kg)} kg`, motivo: `${perche} Oggi però hai già cambiato peso una volta: un passo al giorno basta.` };
  }
  if (!resto.length || superata) {
    const poi = tipo === 'aumenta' ? ' Se si ripete la prossima volta, il peso sale.' : tipo === 'riduci' ? ' Se si ripete la prossima volta, il peso scende.' : '';
    return { ...base, tipo: 'finito', kg: m.kg, da: m.kg, reps: null, superata, titolo: superata ? 'Serie già superata' : 'Serie finite', motivo: `${perche.replace(/ Recupera \d+ secondi.*$/, '')}${poi}`, serve: tipo === 'tieni' ? serve : null };
  }
  const manuali = resto.some((s) => s.load > 0 && s.load !== m.kg);
  if (tipo === 'aumenta' || tipo === 'riduci') {
    if (manuali) return { ...base, tipo: 'tieni', kg: m.kg, da: m.kg, reps: null, titolo: 'Carichi già scelti da te', motivo: `${perche} Per le serie dopo hai già scritto altri pesi: restano quelli.` };
    const nuove = potenza ? null : repsA(a);
    // un peso scritto a mano resta: il consiglio si legge, cambiarlo tocca a chi l'ha scritto
    const mano = resto.every((s) => s.caricoManuale && s.load > 0);
    const motivo = mano ? `${perche} Il peso delle prossime serie lo hai scritto tu: se ti convince, cambialo lì.` : `${perche} Vale solo per le serie rimaste di oggi: la scheda non cambia.`;
    return { ...base, tipo, kg: a, da: m.kg, reps: nuove, titolo: `${tipo === 'aumenta' ? 'Prova' : 'Scendi a'} ${kg(a)} kg`, motivo, applica: mano ? null : { tipo, correzione: true, kg: a, da: m.kg, reps: nuove, motivo, dati: base.dati } };
  }
  return { ...base, tipo: 'tieni', aspetta: tipo === 'aspetta', kg: m.kg, da: m.kg, reps: null, titolo: `Tieni ${kg(m.kg)} kg`, motivo: perche, serve };
}

// La misura che conta adesso per un esercizio della seduta: quella dell'ultima serie pesante filmata.
export const misuraDellaSeduta = (misure, entry, workoutId) => {
  const ids = visibleSets(entry).filter((s) => !s.warmup && !s.leggera).map((s) => s.id);
  return misure.filter((x) => x.workoutId === workoutId && x.exerciseId === entry.exerciseId && !x.deletedAt && ids.includes(x.serie)).sort((a, b) => a.ripresa - b.ripresa).at(-1) || null;
};

export const NOTA_VELOCITA = 'La velocità dice qualcosa solo se spingi sempre con la massima intenzione. Il confronto che vale di più è con te stesso, a parità di peso: i valori medi degli studi cambiano molto da persona a persona.';
