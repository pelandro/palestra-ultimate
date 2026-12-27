// Andamento di un esercizio nel tempo (0.62): sale, è fermo, cala o non si capisce ancora. È l'UNICA definizione dell'app: la usano
// progressione, stallo, suggerimenti, nuovo blocco e grafici, così due schermate non danno giudizi diversi sugli stessi dati.
// - Si guarda la pendenza (regressione lineare sul logaritmo, quindi in % a settimana) delle ultime settimane, con il suo margine.
//   Contare le sedute non basta: con due allenamenti a settimana quattro sedute sono due settimane, meno del tempo che serve per
//   guadagnare una ripetizione, e chi migliora davvero sembrerebbe fermo.
// - «Fermo» si dice solo se anche la previsione più ottimista è sotto una crescita minima, per due sedute di seguito.
// - Se il margine è troppo largo si dice «incerto»: è una risposta, non un errore.
// Finestra, soglia e conferme sono scelte applicate, tarate su atleti simulati (docs/PROGRAMMAZIONE.md, «Andamento»): non esiste una
// definizione di stallo condivisa. Dati puri.
import { daysBetween, addDays } from './dates.js';
import { p } from './parametri.js';
import { riserva } from './calc.js';

// Valori della t di Student per un intervallo al 90% (due code), per gradi di libertà.
const T90 = [0, 6.31, 2.92, 2.35, 2.13, 2.02, 1.94, 1.89, 1.86, 1.83, 1.81, 1.8, 1.78, 1.77, 1.76, 1.75, 1.75, 1.74, 1.73, 1.73, 1.72];
const T90_GRANDI = 1.68;
const t90 = (gradi) => T90[gradi] || T90_GRANDI;
const GIORNI_SETTIMANA = 7;

// Pendenza in % a settimana di [{date, v}] (v > 0), con l'intervallo al 90%. `passo`: di quanto cambia la misura al minimo (una
// ripetizione, un secondo): sotto metà passo la misura non può vedere differenze. `da` e `a`: la retta all'inizio e alla fine.
// null con meno di 3 punti o tutti lo stesso giorno.
export function pendenza(punti, { passo = 0 } = {}) {
  const pts = (punti || []).filter((x) => x.v > 0);
  const n = pts.length;
  if (!(n - 2 > 0)) return null; // servono gradi di libertà per il margine
  const x = pts.map((q) => daysBetween(pts[0].date, q.date) / GIORNI_SETTIMANA);
  const y = pts.map((q) => Math.log(q.v));
  const media = (v) => v.reduce((a, b) => a + b, 0) / n;
  const mx = media(x); const my = media(y);
  const sxx = x.reduce((a, c) => a + (c - mx) ** 2, 0);
  if (!(sxx > 0)) return null;
  const m = x.reduce((a, c, i) => a + (c - mx) * (y[i] - my), 0) / sxx;
  const scarto = Math.sqrt(y.reduce((a, v, i) => a + (v - my - m * (x[i] - mx)) ** 2, 0) / (n - 2));
  const s = Math.max(p('andamento.rumoreMinPct') / 100, passo / 2 / media(pts.map((q) => q.v)), scarto);
  const e = t90(n - 2) * s / Math.sqrt(sxx);
  return { pct: m * 100, lo: (m - e) * 100, hi: (m + e) * 100, da: Math.exp(my + m * (x[0] - mx)), a: Math.exp(my + m * (x[n - 1] - mx)), sedute: n, giorni: daysBetween(pts[0].date, pts[n - 1].date) };
}

// Giudizio su una serie di punti qualunque (grafici): 'sale' | 'cala' | 'fermo' | 'incerto'.
export function giudizio(r) {
  if (!r) return 'incerto';
  if (r.lo > 0) return 'sale';
  if (r.hi < 0) return 'cala';
  return Math.max(Math.abs(r.lo), Math.abs(r.hi)) <= p('andamento.margineStabilePct') ? 'fermo' : 'incerto';
}

// Indice di forza di una serie: carico × (1 + ripetizioni possibili / 30), la stessa formula delle stime, usato SOLO per confrontare
// un esercizio con sé stesso: non è un massimale e non si mostra. Per questo vale anche oltre le 10 ripetizioni. A corpo libero il
// carico è 1. Le serie con troppa riserva restano fuori: di quelle non si sa quanto mancava al limite.
export function indiceSerie(s) {
  const { rir } = riserva(s);
  if (!(s.reps > 0) || rir > p('stima.maxRiserva')) return null;
  return (s.load > 0 ? s.load : 1) * (1 + (s.reps + rir) / 30);
}

const entroFinestra = (punti) => {
  const fine = punti[punti.length - 1].date;
  const corta = punti.filter((q) => q.date >= addDays(fine, -p('andamento.giorni')));
  return corta.length >= p('andamento.sedutePiene') ? corta : punti.filter((q) => q.date >= addDays(fine, -p('andamento.giorniRadi')));
};

function leggi(punti) {
  if (punti.length < p('andamento.minSedute')) return { kind: 'dati' };
  const w = entroFinestra(punti);
  const r = pendenza(w);
  if (!r || r.sedute < p('andamento.minSedute') || r.giorni < p('andamento.minGiorni')) return { kind: 'dati' };
  return { ...r, dal: w[0].date, kind: r.lo > 0 ? 'sale' : r.hi < 0 && r.pct <= -p('andamento.caloMinPct') ? 'cala' : r.hi < p('andamento.crescitaMinPct') ? 'fermo' : 'incerto' };
}

// Andamento di un esercizio dalle sue sedute ({date, indice}). «Fermo» e «cala» valgono solo se lo dicono le ultime
// `andamento.conferme` sedute: un giorno solo non basta. Restituisce {kind, pct, lo, hi, sedute, giorni, dal}.
//   kind: 'sale' | 'fermo' | 'cala' | 'incerto' (il margine è troppo largo) | 'dati' (troppo pochi)
export function andamentoEsercizio(sedute) {
  const punti = (sedute || []).filter((s) => s.indice > 0).map((s) => ({ date: s.date, v: s.indice }));
  const ora = leggi(punti);
  if (!['fermo', 'cala'].includes(ora.kind)) return ora;
  for (let i = 1; i < p('andamento.conferme'); i++) {
    const prima = leggi(punti.slice(0, punti.length - i)).kind;
    if (prima !== 'cala' && (ora.kind === 'cala' || prima !== 'fermo')) return { ...ora, kind: 'incerto' };
  }
  return ora;
}
