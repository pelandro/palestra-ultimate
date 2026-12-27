// Come si muove il bilanciere, dal video (0.75): quanto sale dritto, se le ripetizioni sono uguali, se la corsa si accorcia, se la discesa
// sfugge. Guarda SOLO il bilanciere: schiena, ginocchia e piedi non li vede, e lo dice. Non dà voti: ogni voce è «regolare» o «da
// guardare», con che cosa provare. Le soglie sono scelte del progetto (parametri `esecuzione.*`): negli studi non c'è un numero di
// centimetri «giusto», e la strada del bilanciere cambia da persona a persona (docs/PROGRAMMAZIONE.md, «Come si muove il bilanciere»).
// Dati puri.
import { p } from './parametri.js';
import { eBalistico } from './stimabile.js';
import { stessoModo } from './velocita.js';

// Dove il bilanciere dovrebbe salire quasi in verticale, sopra la metà del piede.
const VERTICALI = new Set(['back_squat', 'front_squat', 'deadlift', 'sumo_deadlift', 'trap_bar_deadlift', 'trap_bar_jump', 'rdl', 'shrug']);
// Dove una curva è normale: perché, in due parole.
const CURVE = {
  barbell_bench_press: 'nella panca il bilanciere sale curvando verso le spalle',
  close_grip_bench: 'nella panca il bilanciere sale curvando verso le spalle',
  overhead_press: 'sopra la testa il bilanciere deve girare attorno al viso',
  push_press: 'sopra la testa il bilanciere deve girare attorno al viso',
  hang_power_clean: 'nella girata il bilanciere si avvicina al corpo e poi si allontana',
};
// La discesa non è lavoro controllato: il peso si riappoggia o si lascia.
const SENZA_DISCESA = new Set(['deadlift', 'sumo_deadlift', 'trap_bar_deadlift', 'shrug']);

const cm = (m) => (Math.round(m * 100) ? `${Math.round(m * 100)} cm` : '< 1 cm');
const circa = (m) => (Math.round(m * 100) ? `circa ${cm(m)}` : 'meno di 1 cm');
const max = (v) => Math.max(...v);
const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)];
const quali = (n) => (n.length === 1 ? `nella ${n[0]}ª ripetizione` : `nelle ripetizioni ${n.slice(0, -1).join(', ')} e ${n.at(-1)}`);

// Di quanto deve accorciarsi la corsa perché conti: una parte del movimento e comunque più di ciò che la misura può sbagliare.
const accorciata = (prima, ora) => prima - ora >= Math.max(prima * (p('esecuzione.corsaPct') / 100), p('esecuzione.corsaCm') / 100);

// La corsa di solito: la mediana dei giorni prima, qualunque carico. Null se non ce n'è abbastanza.
function corsaSolita(m, misure) {
  const giorni = new Map();
  for (const x of misure) {
    if (!stessoModo(x, m) || x.deletedAt || x.qualita === 'scarsa' || !(x.date < m.date)) continue;
    const c = x.ripetizioni.filter((r) => r.certa).map((r) => r.corsa);
    if (c.length) giorni.set(x.date, max([giorni.get(x.date) || 0, mediana(c)]));
  }
  const ultime = [...giorni].sort(([a], [b]) => a.localeCompare(b)).slice(-p('velocita.giorniSolito')).map(([, c]) => c);
  return ultime.length >= p('velocita.giorniMin') ? mediana(ultime) : null;
}

// Restituisce {voci: [{id, stato: 'regolare'|'guarda'|'info'|'no', titolo, valore, testo, fare}], daGuardare, frena}, oppure null se la ripresa non basta.
// `frena`: perché per ora non conviene aggiungere peso (null se niente lo sconsiglia).
export function esecuzione(m, ex, misure = []) {
  if (!m || m.qualita === 'scarsa') return null;
  const tutte = m.ripetizioni.map((r, i) => ({ ...r, n: i + 1 }));
  const rip = tutte.filter((r) => r.certa);
  if (!rip.length) return null;
  const voci = [];
  const voce = (id, stato, titolo, valore, testo, fare = null) => voci.push({ id, stato, titolo, valore, testo, fare });
  const difetti = m.difetti || [];
  const diLato = !difetti.some((d) => ['sbieco', 'profondita', 'mosso'].includes(d));

  // ---- quanto sale dritto
  const lati = rip.filter((r) => r.lato != null);
  if (lati.length) {
    const tipico = mediana(lati.map((r) => r.lato));
    if (CURVE[ex.id] || !VERTICALI.has(ex.id)) {
      if (diLato) voce('dritto', 'info', 'Traiettoria', cm(tipico), CURVE[ex.id] ? `Si sposta di ${circa(tipico)} in orizzontale. Qui dritto non è l'obiettivo: ${CURVE[ex.id]}.` : `Si sposta di ${circa(tipico)} in orizzontale.`);
    } else if (!diLato || !m.verticale) {
      voce('dritto', 'no', 'Traiettoria', '–', diLato ? 'Per dire se sale dritto serve una ripresa fatta con questa app: così il telefono sa dov\'è la verticale.' : 'Il telefono non era di lato o si è mosso: quanto sale dritto non si può dire.', 'Appoggialo fermo, di lato, all\'altezza del disco.');
    } else {
      const limite = (r) => Math.max(r.corsa * (p('esecuzione.scartoPct') / 100), p('esecuzione.scartoCm') / 100);
      const storte = lati.filter((r) => r.lato > limite(r));
      const guarda = storte.length >= Math.ceil(lati.length / p('esecuzione.unaOgni'));
      const peggiore = lati.reduce((a, r) => (r.lato > a.lato ? r : a));
      voce('dritto', guarda ? 'guarda' : 'regolare', guarda ? 'Non sale dritto' : 'Sale dritto', cm(guarda ? peggiore.lato : tipico),
        guarda ? `Si sposta fino a ${cm(peggiore.lato)} in orizzontale ${quali(storte.map((r) => r.n))}.` : storte.length ? `Di solito si sposta di ${circa(tipico)} in orizzontale; ${quali(storte.map((r) => r.n))} fino a ${cm(peggiore.lato)}.` : `Si sposta di ${circa(tipico)} in orizzontale: resta quasi in verticale.`,
        guarda ? 'Guarda il percorso qui sotto e tieni il bilanciere sopra la metà del piede per tutta la salita.' : null);
    }
  }

  // ---- ripetizioni uguali tra loro
  const forme = rip.filter((r) => r.diversa != null);
  if (diLato && forme.length >= p('esecuzione.ripetizioniMin')) {
    const altre = forme.filter((r) => r.diversa > p('esecuzione.formaCm') / 100);
    voce('uguali', altre.length ? 'guarda' : 'regolare', altre.length ? 'Ripetizioni diverse' : 'Ripetizioni uguali', cm(max(forme.map((r) => r.diversa))),
      altre.length ? `Il bilanciere fa un'altra strada ${quali(altre.map((r) => r.n))}, fino a ${cm(max(altre.map((r) => r.diversa)))} di differenza.` : 'Il bilanciere fa quasi sempre la stessa strada.',
      altre.length ? 'Se succede solo nelle ultime, spesso è la fatica: prova a fermarti una ripetizione prima.' : null);
  }

  // ---- corsa: si accorcia nella serie, o è più corta del solito
  const piena = max(rip.map((r) => r.corsa));
  const corte = rip.filter((r) => accorciata(piena, r.corsa));
  const solita = corsaSolita(m, misure);
  const oggi = mediana(rip.map((r) => r.corsa));
  const menoDelSolito = solita != null && accorciata(solita, oggi);
  if (menoDelSolito) voce('corsa', 'guarda', 'Corsa più corta del solito', cm(oggi), `Oggi il bilanciere fa ${cm(oggi)}, di solito ${cm(solita)}: con meno strada sembra più facile di quello che è.`, 'Torna alla corsa di sempre prima di pensare al peso.');
  else if (corte.length) voce('corsa', 'guarda', 'La corsa si accorcia', cm(piena - Math.min(...corte.map((r) => r.corsa))), `Fino a ${cm(piena - Math.min(...corte.map((r) => r.corsa)))} in meno ${quali(corte.map((r) => r.n))}.`, 'Fai solo le ripetizioni che riesci a completare per intero.');
  else if (rip.length > 1) voce('corsa', 'regolare', 'Corsa completa', cm(oggi), `Circa ${cm(oggi)} in tutte le ripetizioni.`);

  // ---- la discesa che sfugge con la fatica
  const scese = rip.filter((r) => r.discesa != null);
  if (!eBalistico(ex) && !SENZA_DISCESA.has(ex.id) && scese.length >= p('esecuzione.ripetizioniMin')) {
    const [prima, ultima] = [mediana(scese.slice(0, -1).map((r) => r.discesa)), scese.at(-1).discesa];
    const scappa = ultima <= prima * (1 - p('esecuzione.discesaPct') / 100);
    const sec = (x) => `${x.toFixed(1).replace('.', ',')} s`;
    const solita = mediana(scese.map((r) => r.discesa)); // un numero solo: quello scritto a destra e quello nella frase
    voce('discesa', scappa ? 'guarda' : 'regolare', scappa ? 'Discesa che sfugge' : 'Discesa controllata', sec(scappa ? ultima : solita), scappa ? `L'ultima discesa dura ${sec(ultima)}, le altre circa ${sec(prima)}.` : `Circa ${sec(solita)} ogni volta.`, scappa ? 'Scendi con lo stesso ritmo fino alla fine: se non riesci, la serie è finita.' : null);
  }

  // ---- il punto più duro: solo un'informazione
  const dura = rip.filter((r) => r.quota != null && r.lenta != null).at(-1);
  if (dura && !eBalistico(ex)) voce('duro', 'info', 'Punto più duro', `${Math.round(dura.quota * 100)}%`, `Nella ${dura.n}ª ripetizione rallenta a circa ${Math.round(dura.quota * 100)}% della salita. Un tratto più lento è normale.`);

  const daGuardare = voci.filter((v) => v.stato === 'guarda');
  const frena = daGuardare.find((v) => v.id === 'corsa') || daGuardare.find((v) => v.id === 'dritto') || null;
  return { voci, daGuardare: daGuardare.length, frena };
}

export const LIMITE_ESECUZIONE = 'L\'app guarda solo il bilanciere. Schiena, ginocchia e piedi non li misura: per quelli guarda i fotogrammi, o chiedi a chi ti segue.';
