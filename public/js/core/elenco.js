// Elenco degli esercizi: preferiti, recenti, attrezzatura e filtri. Logica pura, usata dal catalogo e dal selettore.
//
// - I preferiti sono un elenco di ID nelle impostazioni (`preferiti`): vanno nel backup e non toccano il catalogo.
// - I recenti NON si salvano: si ricavano dalle sedute (gli esercizi usati più di recente, senza duplicati).
// - L'attrezzatura è un aiuto per trovare esercizi fattibili, mai un divieto: un esercizio si nasconde solo se
//   nessuna delle attrezzature che richiede è tra quelle indicate nel profilo, e non si nasconde mai se il profilo è vuoto
//   o se l'esercizio richiede attrezzature che il profilo non permette di indicare (dato incompleto).
import { ATTREZZI, searchExercises } from './catalog.js';

export const LIMITE_RECENTI = 12;
export const LIMITE_PREFERITI = 200;

// ---- Preferiti
export const preferitiValidi = (lista) => [...new Set((Array.isArray(lista) ? lista : []).filter((x) => typeof x === 'string' && x))].slice(0, LIMITE_PREFERITI);

// Aggiunge o toglie un ID: restituisce un elenco nuovo (l'originale non cambia).
export function conPreferito(lista, id, attivo) {
  const base = preferitiValidi(lista).filter((x) => x !== id);
  return attivo ? [...base, id].slice(-LIMITE_PREFERITI) : base;
}

// ---- Recenti: dagli ultimi esercizi davvero usati nelle sedute (non annullate, non saltati), dal più recente.
export function esercizioRecenti(workouts, { limite = LIMITE_RECENTI } = {}) {
  const ord = [...(workouts || [])].filter((w) => w && w.status !== 'annullata' && !w.deletedAt)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const visti = new Set();
  const out = [];
  for (const w of ord) {
    // dentro la stessa seduta: l'ultimo esercizio aggiunto è il più recente
    for (const e of [...(w.entries || [])].reverse()) {
      if (e.skipped || !e.exerciseId || visti.has(e.exerciseId)) continue;
      if (!(e.sets || []).some((s) => !s.deletedAt)) continue; // nessuna serie: non è stato usato
      visti.add(e.exerciseId);
      out.push(e.exerciseId);
      if (out.length >= limite) return out;
    }
  }
  return out;
}

// ---- Attrezzatura
// 'completa'     : tutto ciò che serve è nel profilo (o basta il corpo libero)
// 'parziale'     : qualcosa c'è e qualcosa no (l'elenco può indicare alternative: «manubri o kettlebell»)
// 'manca'        : niente di ciò che serve è nel profilo
// 'sconosciuta'  : profilo senza attrezzatura indicata, oppure l'esercizio richiede attrezzi non indicabili nel profilo
export function statoAttrezzatura(ex, profilo) {
  const mia = new Set(Array.isArray(profilo) ? profilo : []);
  if (!mia.size) return 'sconosciuta';
  const serve = (ex?.equipment || []).filter(Boolean);
  if (!serve.length || serve.includes('corpo-libero')) return 'completa';
  const indicabili = serve.filter((k) => k in ATTREZZI);
  if (!indicabili.length) return 'sconosciuta';
  const presenti = indicabili.filter((k) => mia.has(k));
  if (presenti.length === serve.length) return 'completa';
  if (presenti.length) return 'parziale';
  return serve.length > indicabili.length ? 'sconosciuta' : 'manca';
}

// Ogni gruppo indica una configurazione utilizzabile. Gli altri elenchi
// richiedono gli attrezzi insieme, salvo le varianti con solo peso corporeo.
const CONFIGURAZIONI_ATTREZZI = {
  inverted_row: [['sbarra'], ['rack', 'bilanciere']],
  preacher_curl: [['macchina'], ['panca', 'bilanciere']],
  skull_crusher: [['panca', 'bilanciere'], ['panca', 'manubri']],
  triceps_kickback: [['manubri', 'panca'], ['cavo']],
  bench_dips: [['panca']],
  incline_push_up: [['panca'], ['box']],
  lateral_step_up: [['box']],
  step_up: [['box']],
};
const ATTREZZI_ALTERNATIVI = new Set([
  'goblet_squat', 'rdl', 'single_leg_rdl', 'staggered_rdl', 'lat_pulldown',
  'face_pull', 'pallof_press', 'suitcase_carry', 'farmer_carry', 'cable_chop',
  'seated_cable_row', 'shrug', 'back_extension', 'reverse_curl',
  'overhead_triceps_ext', 'reverse_fly', 'seated_calf_raise', 'pike_push_up',
]);

export function attrezzaturaPerScheda(ex, profilo) {
  if (!profilo?.length) return 'sconosciuta';
  const equip = ex?.equipment || [];
  const configurazioni = CONFIGURAZIONI_ATTREZZI[ex?.id] || (equip.includes('corpo-libero') || ATTREZZI_ALTERNATIVI.has(ex?.id)
    ? equip.map((q) => [q])
    : [equip]);
  if (configurazioni.some((gruppo) => gruppo.every((q) => q === 'corpo-libero' || profilo.includes(q)))) return 'completa';
  return configurazioni.some((gruppo) => gruppo.every((q) => !(q in ATTREZZI) || profilo.includes(q))) ? 'sconosciuta' : 'manca';
}

export const attrezzaturaPresente = (profilo) => Array.isArray(profilo) && profilo.length > 0;

// ---- Movimenti: l'indice del catalogo. Ogni movimento del catalogo (`pattern`) sta in un solo gruppo.
export const MOVIMENTI = [
  { id: 'squat', nome: 'Squat', pattern: ['squat', 'knee'] },
  { id: 'affondo', nome: 'Affondi e una gamba', pattern: ['lunge', 'balance'] },
  { id: 'anca', nome: 'Anca e ischiocrurali', pattern: ['hinge', 'hamstring'] },
  { id: 'spinta', nome: 'Spinta', pattern: ['push', 'fly'] },
  { id: 'tirata', nome: 'Tirata', pattern: ['pull'] },
  { id: 'spalle', nome: 'Spalle', pattern: ['shoulder', 'raise'] },
  { id: 'braccia', nome: 'Braccia e avambracci', pattern: ['curl', 'triceps', 'forearm'] },
  { id: 'core', nome: 'Core e trasporti', pattern: ['rotation', 'anti-rotation', 'anti-extension', 'lateral-core', 'flexion', 'carry'] },
  { id: 'salti', nome: 'Salti, frenate e sprint', pattern: ['jump', 'decel', 'sprint'] },
  { id: 'piccoli', nome: 'Polpacci, caviglie e anche', pattern: ['calf', 'tibialis', 'adductor', 'abductor'] },
  { id: 'mobilita', nome: 'Mobilità', pattern: ['mobility'] },
  { id: 'condizionamento', nome: 'Condizionamento', pattern: ['conditioning'] },
];
export const nelMovimento = (ex, id) => !!MOVIMENTI.find((m) => m.id === id)?.pattern.includes(ex.pattern);

// Gruppi con il numero di esercizi e qualche esempio (prima quelli del nucleo Ultimate, poi gli altri, in ordine alfabetico).
export function indiceMovimenti(all, esempi = 3) {
  return MOVIMENTI.map((m) => {
    const voci = all.filter((e) => m.pattern.includes(e.pattern))
      .sort((a, b) => (a.ambito === 'ultimate' ? 0 : 1) - (b.ambito === 'ultimate' ? 0 : 1) || a.name.localeCompare(b.name, 'it'));
    return { ...m, n: voci.length, esempi: voci.slice(0, esempi).map((e) => e.name) };
  }).filter((m) => m.n);
}

// ---- Filtri
export const FILTRI_VUOTI = Object.freeze({ query: '', vista: 'tutti', ambito: '', gruppo: '', categoria: '', attrezzatura: false });

// Applica ricerca e filtri. `vista`: tutti | preferiti | recenti. Restituisce anche quanti esercizi sono stati
// nascosti solo dal filtro attrezzatura, così la schermata può dirlo (nessun esercizio sparisce senza spiegazione).
// La ricerca per testo vale sempre su tutti gli esercizi (la vista «preferiti» o «recenti» non la restringe).
export function applicaFiltri(all, f, { preferiti = [], recenti = [], profilo = [] } = {}) {
  const fav = new Set(preferiti);
  let base = all;
  // Chi cerca per nome vuole trovare l'esercizio, ovunque sia: con un testo nella ricerca la vista (preferiti o recenti) non restringe
  const vista = f.query && f.query.trim() ? 'tutti' : f.vista;
  if (vista === 'preferiti') base = all.filter((e) => fav.has(e.id));
  else if (vista === 'recenti') {
    const byId = new Map(all.map((e) => [e.id, e]));
    base = recenti.map((id) => byId.get(id)).filter(Boolean); // l'ordine è quello d'uso
  }
  let items = searchExercises(base, f.query || '');
  if (f.ambito) items = items.filter((e) => e.ambito === f.ambito);
  if (f.gruppo) items = items.filter((e) => e.gruppo === f.gruppo);
  if (f.categoria && f.ambito !== 'generale') items = items.filter((e) => e.categoria === f.categoria);
  let nascostiAttrezzatura = 0;
  if (f.attrezzatura && attrezzaturaPresente(profilo)) {
    const visibili = items.filter((e) => statoAttrezzatura(e, profilo) !== 'manca');
    nascostiAttrezzatura = items.length - visibili.length;
    items = visibili;
  }
  return { items, nascostiAttrezzatura };
}

// Quanti filtri «secondari» (quelli nel pannello) sono attivi: la ricerca e la vista hanno il loro posto in vista.
export function filtriAttivi(f, { profilo = [], etichette = {} } = {}) {
  const out = [];
  if (f.ambito) out.push({ chiave: 'ambito', testo: etichette.ambito?.[f.ambito] || f.ambito });
  if (f.gruppo) out.push({ chiave: 'gruppo', testo: etichette.gruppo?.[f.gruppo] || f.gruppo });
  if (f.categoria && f.ambito !== 'generale') out.push({ chiave: 'categoria', testo: etichette.categoria?.[f.categoria] || f.categoria });
  if (f.attrezzatura && attrezzaturaPresente(profilo)) out.push({ chiave: 'attrezzatura', testo: 'Con la mia attrezzatura' });
  return out;
}
