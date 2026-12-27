// Prestazione atletica: «sto diventando un atleta migliore per giocare a Ultimate?» — solo con ciò che l'app misura davvero.
// Si confrontano risultati dello STESSO test (stesso lato, stesso esercizio e ripetizioni, stesso protocollo) in due momenti:
// l'ultimo del periodo scelto e il precedente. Con protocolli diversi o troppo pochi dati non si dice né «meglio» né «peggio».
// Niente cause: un test migliorato e una buona costanza in palestra stanno uno accanto all'altra, ma non si dimostra che una
// abbia prodotto l'altra (MB12, MB14: il trasferimento sull'Ultimate non è direttamente stabilito). L'app non misura il gioco,
// la velocità massima (serve uno sprint lanciato, che l'utente può aggiungere come test suo) né la rapidità di decisione.
import { groupSeries, bestOf, metodoTest, stessoMetodo } from './testAtletici.js';
import { storiaStime } from './carichi.js';
import { isCounted } from './calc.js';
import { daysBetween } from './dates.js';
import { isActive, eventDays } from './eventi.js';
import { p } from './parametri.js';
import { stimaSensata } from './stimabile.js';

export const CAPACITA = {
  salto: { label: 'Salto', test: ['cmj', 'squat_jump', 'broad_jump', 'sl_broad_jump', 'rsi_dj'] },
  velocita: { label: 'Accelerazione e velocità', test: ['sprint_10', 'sprint_20', 'sprint_lanciato'] },
  direzione: { label: 'Cambio di direzione e agilità', test: ['cod_505', 'pro_agility'] },
  forza: { label: 'Forza', test: ['forza', 'max_reps'] },
  resistenza: { label: 'Resistenza intermittente', test: ['yoyo_ir1'] },
};
export const capacitaDi = (typeId) => Object.keys(CAPACITA).find((k) => CAPACITA[k].test.includes(typeId)) || 'altro';

// Soglia sotto la quale un cambiamento non si distingue dalla variabilità del test, dalle ricerche (MB26): CMJ dal coefficiente di
// variazione; sprint 10 e 20 m dalla variazione minima rilevabile con fotocellule (solo se il protocollo lo indica);
// per gli altri test una soglia di partenza non validata.
const CON_FOTOCELLULE = /^(fotocellule|photocells|timing gates|cancelletti)(?:$|[ ,:])/i;
const CON_STRUMENTO = /fotocell|photocell|timing gate|cancelletti|radar|laser|video/i;
export function sogliaCambio(typeId, protocol = '', instrument = '') {
  if (typeId === 'cmj') return { pct: p('prestazione.cmjVariabilitaPct'), fonte: 'coefficiente di variazione del CMJ (MB26)' };
  if (typeId === 'sprint_10' && (instrument ? instrument === 'fotocellule' : CON_FOTOCELLULE.test(protocol.trim()))) return { assoluta: p('prestazione.mdcSprint10'), fonte: 'variazione minima rilevabile con fotocellule (MB26)' };
  if (typeId === 'sprint_20' && (instrument ? instrument === 'fotocellule' : CON_FOTOCELLULE.test(protocol.trim()))) return { assoluta: p('prestazione.mdcSprint20'), fonte: 'variazione minima rilevabile con fotocellule (MB26)' };
  if (typeId === 'yoyo_ir1') return { pct: p('prestazione.cvYoyo'), fonte: 'coefficiente di variazione dello Yo-Yo IR1 (MB40)' };
  if (typeId === 'sprint_lanciato') return { pct: p('prestazione.cambioMinimoPct'), fonte: (['fotocellule', 'radar', 'video'].includes(instrument) || (!instrument && CON_STRUMENTO.test(protocol))) ? 'soglia di partenza, non validata (con strumenti validi la ricerca riporta una variabilità sotto il 2,5%: documento 05)' : 'soglia di partenza: indica fotocellule, radar o video, senza i quali la velocità massima non è affidabile (MB40)' };
  return { pct: p('prestazione.cambioMinimoPct'), fonte: 'soglia di partenza, non validata per questo test' };
}

const round1 = (n) => Math.round(n * 10) / 10;
export function variazioneTest(prima, dopo, better, soglia) {
  const delta = Number((dopo - prima).toFixed(9));
  const pct = delta / prima * 100;
  const piccolo = soglia.assoluta != null ? Math.abs(delta) < soglia.assoluta : Math.abs(pct) + 1e-9 < soglia.pct;
  const meglio = better === 'lower' ? delta < 0 : delta > 0;
  return { delta, pct: round1(pct), stato: piccolo || delta === 0 ? 'stabile' : meglio ? 'migliorato' : 'peggiorato' };
}

// Peso corporeo a una data, dalla cronologia del profilo (le variazioni di «pesoKg») e dal valore attuale.
export function pesiDaStorico(history, pesoAttuale = null) {
  const out = [];
  for (const h of history || []) for (const c of h.changes || []) if (c.field === 'pesoKg' && Number(c.to) > 0) out.push({ date: String(h.at).slice(0, 10), kg: Number(c.to) });
  out.sort((a, b) => a.date.localeCompare(b.date));
  // senza cronologia (o prima della prima variazione) si conosce solo il peso di oggi: non si inventa il passato
  return { punti: out, attuale: Number(pesoAttuale) > 0 ? Number(pesoAttuale) : null };
}

export function pesoAl(pesi, date) {
  const prima = (pesi?.punti || []).filter((x) => x.date <= date);
  if (prima.length) return prima[prima.length - 1].kg;
  return pesi?.punti?.length ? null : pesi?.attuale ?? null; // senza cronologia vale il peso attuale, che si dichiara come tale
}

// Forza rispetto al peso: ogni valore (kg) diviso per il peso scritto più vicino prima di quel giorno. I giorni senza un peso noto
// restano fuori: il passato non si riempie con il peso di oggi. Restituisce [{date, y}] (y = volte il peso corporeo, due decimali).
export function forzaRelativa(valori, pesi) {
  if (!pesi?.punti?.length) return [];
  return valori.map((x) => ({ date: x.date, kg: pesoAl(pesi, x.date), v: x.v })).filter((x) => x.kg > 0 && x.v > 0)
    .map((x) => ({ date: x.date, y: Math.round((x.v / x.kg) * 100) / 100, kg: x.kg }));
}

// Test vicini a una gara (±2 giorni): il confronto è meno affidabile.
const vicinoAGara = (date, events) => events.some((e) => isActive(e) && ['torneo', 'partita'].includes(e.type) && e.status !== 'saltato' && eventDays(e).some((d) => Math.abs(daysBetween(date, d)) <= p('prestazione.giorniDaGara')));

// Una voce per ogni serie di risultati confrontabili.
export function confrontoTest({ tests, types, from, to, events = [], pesi = null }) {
  const out = [];
  for (const [key, serie] of groupSeries(tests)) {
    const t = types.find((x) => x.id === serie[0].typeId);
    if (!t) continue;
    const nelPeriodo = serie.filter((r) => r.date >= from && r.date <= to);
    const prima = serie.filter((r) => r.date < from);
    const voce = { key, typeId: t.id, capacita: capacitaDi(t.id), label: t.breve || t.label, side: serie[0].side || null, exerciseId: serie[0].exerciseId || null, reps: serie[0].reps || null, unit: t.unit, better: t.better, dec: t.dec, totale: serie.length, nelPeriodo: nelPeriodo.length, valori: serie.map((r) => ({ date: r.date, value: r.value })) };
    if (!nelPeriodo.length) { out.push({ ...voce, stato: 'nessun-dato-nel-periodo', ultimo: serie[serie.length - 1] }); continue; }
    const ultimo = nelPeriodo[nelPeriodo.length - 1];
    const stesso = (r) => stessoMetodo(r, ultimo);
    const disponibili = [...prima, ...nelPeriodo.slice(0, -1)].filter((r) => r.date !== ultimo.date);
    const base = prima.filter(stesso).at(-1) || disponibili.find(stesso);
    const note = [];
    if (!base) {
      const altro = disponibili.at(-1);
      const stato = !metodoTest(ultimo) || (altro && !metodoTest(altro)) ? 'metodo-mancante' : altro ? 'protocollo-diverso' : 'dati-insufficienti';
      const testo = {
        'metodo-mancante': 'Conferma il metodo di misura prima di confrontare.',
        'protocollo-diverso': 'I test disponibili sono stati misurati con protocolli diversi.',
        'dati-insufficienti': 'Serve un secondo risultato in un giorno diverso, con lo stesso metodo.',
      }[stato];
      out.push({ ...voce, stato, ultimo, base: altro || null, note: [testo] });
      continue;
    }
    if (vicinoAGara(ultimo.date, events) || vicinoAGara(base.date, events)) note.push('Uno dei due test è vicino a una gara: il confronto può essere meno affidabile.');
    const soglia = sogliaCambio(t.id, ultimo.protocol, ultimo.instrument);
    const cambio = variazioneTest(base.value, ultimo.value, t.better, soglia);
    const giorniTra = daysBetween(base.date, ultimo.date);
    if (giorniTra < p('prestazione.giorniMinimiTest')) note.push('Le misure sono a ' + giorniTra + ' giorni di distanza. Negli studi la finestra più usata è di ' + p('prestazione.giorniMinimiTest') + ' giorni.');
    const v = { ...voce, valori: voce.valori.filter((_, i) => stesso(serie[i])), ...cambio, ultimo, base, giorni: giorniTra, soglia, note, migliore: bestOf(serie.filter((r) => r.date <= to && stesso(r)), t.better) };
    // forza relativa (carico ÷ peso corporeo): solo per le prove di forza e solo se si conosce il peso
    if (t.id === 'forza' && pesi) {
      const p1 = pesoAl(pesi, ultimo.date); const p0 = pesoAl(pesi, base.date);
      if (p1 > 0 && p0 > 0) {
        const r1 = ultimo.value / p1; const r0 = base.value / p0;
        v.relativa = { da: Math.round(r0 * 100) / 100, a: Math.round(r1 * 100) / 100, pct: round1(((r1 - r0) / r0) * 100), pesoDa: p0, pesoA: p1 };
      }
    }
    out.push(v);
  }
  const ordine = { migliorato: 0, peggiorato: 1, stabile: 2, 'protocollo-diverso': 3, 'metodo-mancante': 4, 'dati-insufficienti': 5, 'nessun-dato-nel-periodo': 6 };
  return out.sort((a, b) => (ordine[a.stato] - ordine[b.stato]) || a.label.localeCompare(b.label));
}

// Differenza tra i lati (Dx e Sx) negli ultimi risultati dello stesso test: descrittiva, mai una diagnosi.
export function differenzaLati(tests, types, { from = '', to = '9999-12-31' } = {}) {
  const out = [];
  for (const t of types.filter((x) => x.sided)) {
    const ultimo = (lato) => tests.filter((r) => !r.deletedAt && r.date >= from && r.date <= to && r.typeId === t.id && r.side === lato).sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt)).pop();
    const dx = ultimo('dx'); const sx = ultimo('sx');
    if (!dx || !sx || !stessoMetodo(dx, sx) || dx.exerciseId !== sx.exerciseId || dx.reps !== sx.reps || Math.abs(daysBetween(dx.date, sx.date)) > p('prestazione.giorniLatiVicini')) continue;
    const alto = Math.max(dx.value, sx.value); const basso = Math.min(dx.value, sx.value);
    out.push({ typeId: t.id, label: t.breve || t.label, dx: dx.value, sx: sx.value, unit: t.unit, diffPct: round1(((alto - basso) / alto) * 100), dec: t.dec, date: dx.date > sx.date ? dx.date : sx.date });
  }
  return out;
}

// Forza STIMATA dalle sedute normali (non misurata): com'era la stima all'inizio e alla fine del periodo.
export function forzaStimata({ workouts, exMap, from, to, today }) {
  const ids = new Set();
  for (const w of workouts.filter(isCounted)) for (const e of w.entries || []) if (!e.skipped && w.date <= to) ids.add(e.exerciseId);
  const out = [];
  for (const id of ids) {
    const ex = exMap.get(id);
    if (!ex || ex.measure !== 'kg_reps' || !stimaSensata(ex)) continue;
    const storia = storiaStime(workouts.filter((w) => w.date <= to), id);
    if (storia.length < p('prestazione.minimoMisure')) continue;
    const fine = storia[storia.length - 1];
    if (fine.date < from) continue; // nessuna seduta nel periodo
    const prima = [...storia].reverse().find((x) => x.date < from) || storia[0];
    if (prima === fine) continue;
    const pct = round1(((fine.value - prima.value) / prima.value) * 100);
    out.push({ exerciseId: id, nome: ex.name, da: prima.value, a: fine.value, dataDa: prima.date, dataA: fine.date, pct, n: fine.n, affidabilita: fine.affidabilita, stato: Math.abs(pct) < p('prestazione.cambioMinimoPct') ? 'stabile' : pct > 0 ? 'migliorato' : 'peggiorato', oggi: today });
  }
  return out.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

// Lettura d'insieme, in parole prudenti. `costanza`: {previste, svolte} del periodo, se si conoscono.
export function lettura(confronti, { costanza = null, periodoGiorni = null } = {}) {
  const conta = (s) => confronti.filter((c) => c.stato === s).length;
  const n = { migliorato: conta('migliorato'), stabile: conta('stabile'), peggiorato: conta('peggiorato') };
  const confrontabili = n.migliorato + n.stabile + n.peggiorato;
  const limiti = ['I test misurano la prestazione fisica, non il gioco: l\'Ultimate è fatto anche di decisioni, lettura e tecnica che qui non si misurano.'];
  if (!confrontabili) {
    // i risultati ci sono: manca solo scritto come sono stati misurati. Dirlo è diverso dal chiedere altri test.
    const daConfermare = conta('metodo-mancante');
    if (daConfermare) return { n, confrontabili, daConfermare, titolo: 'Manca il metodo di misura', testo: `${daConfermare === 1 ? 'Un test ripetuto non si può confrontare' : `${daConfermare} test ripetuti non si possono confrontare`}: non è scritto come li hai misurati. Se li hai fatti sempre nello stesso modo, basta confermarlo.`, limiti };
    return { n, confrontabili, titolo: 'Dati ancora insufficienti', testo: 'Per rispondere servono almeno due risultati dello stesso test, fatti con lo stesso metodo. Registra i test (salto, sprint, cambio di direzione, forza) a intervalli regolari.', limiti };
  }
  const parti = [];
  if (n.migliorato) parti.push(`${n.migliorato} migliorat${n.migliorato === 1 ? 'o' : 'i'}`);
  if (n.stabile) parti.push(`${n.stabile} stabil${n.stabile === 1 ? 'e' : 'i'}`);
  if (n.peggiorato) parti.push(`${n.peggiorato} peggiorat${n.peggiorato === 1 ? 'o' : 'i'}`);
  let testo = `Su ${confrontabili} test confrontabili: ${parti.join(', ')}.`;
  if (costanza && costanza.previste > 0) testo += ` Nello stesso periodo hai svolto ${costanza.svolte} sedute su ${costanza.previste} previste. Le due cose si affiancano, ma non dimostrano che una abbia causato l'altra.`;
  if (periodoGiorni != null && periodoGiorni < p('prestazione.periodoBreveGiorni')) limiti.push('Il periodo è breve: i risultati possono variare per errore di misura o per il giorno.');
  return { n, confrontabili, titolo: n.peggiorato > n.migliorato ? 'Alcuni segnali in calo' : n.migliorato > n.peggiorato ? 'Segnali nel complesso positivi' : n.migliorato ? 'Risultati misti' : 'Entro la variabilità', testo, limiti };
}

