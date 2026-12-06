// Creazione guidata di una scheda: una BOZZA che l'utente vede, modifica nell'editor e salva solo se vuole.
// Non è una scheda definitiva né personale: parte dal profilo (esperienza, attrezzatura, priorità, giorni e minuti, esercizi da
// evitare) e da modelli di seduta, poi passa dal motore delle prescrizioni e dal controllo di qualità come ogni altra scheda.
//
// Scelte progettuali (dichiarate): i modelli seguono la sequenza della seduta del documento di partenza (MB16: potenza e
// salti, forza principale, lavoro su una gamba, core, prevenzione) e coprono le capacità complementari (MB4, MB11); il numero
// di posti per seduta, la distribuzione tra le sedute e le priorità sono scelte dell'app, non risultati di ricerca.
// Dati puri.
import { uid } from './ids.js';
import { statoAttrezzatura } from './elenco.js';
import { qualitaDi } from './qualitaAtletiche.js';
import { prescrizioneConsigliata, livelloAtleta } from './prescrizione.js';
import { durataSeduta } from './durata.js';
import { controlliProgramma } from './qualitaProgramma.js';
import { PRIORITA } from './profile.js';
import { ruoloDi } from './catalog.js';
import { p } from './parametri.js';

// Posti: che cosa serve in quel punto della seduta. `ordine` segue MB16; `facoltativo` si toglie per primo se manca il tempo.
const POSTI = {
  mobilita: { ordine: 0, titolo: 'mobilità', filtro: (e) => e.categoria === 'mobilita', facoltativo: true },
  saltoVerticale: { ordine: 1, titolo: 'salto verticale', filtro: (e) => e.categoria === 'pliometria' && e.pattern === 'jump' && (e.plane || 'sagittale') === 'sagittale' && e.laterality !== 'unilaterale' && !qualitaDi(e).has('velocita') },
  saltoOrizzontale: { ordine: 1, titolo: 'salto orizzontale', filtro: (e) => (e.categoria === 'pliometria' || e.categoria === 'potenza') && qualitaDi(e).has('velocita') && e.measure !== 'kg_time' },
  frenata: { ordine: 1, titolo: 'frenata e piano laterale', filtro: (e) => e.categoria === 'pliometria' && qualitaDi(e).has('frenata') },
  potenzaAnca: { ordine: 2, titolo: 'potenza dell\'anca', filtro: (e) => e.categoria === 'potenza' && ['hinge', 'jump'].includes(e.pattern), facoltativo: true },
  forzaGinocchio: { ordine: 3, titolo: 'forza principale (squat)', filtro: (e) => e.categoria === 'forza' && e.pattern === 'squat' && e.laterality !== 'unilaterale' && e.ambito === 'ultimate' },
  forzaAnca: { ordine: 3, titolo: 'forza principale (stacco)', filtro: (e) => e.categoria === 'forza' && e.pattern === 'hinge' && e.laterality !== 'unilaterale' && e.ambito === 'ultimate' },
  unilaterale: { ordine: 4, titolo: 'forza su una gamba', filtro: (e) => e.categoria === 'forza' && e.laterality === 'unilaterale' && ['lunge', 'hinge', 'squat'].includes(e.pattern) && (e.plane || 'sagittale') === 'sagittale' },
  laterale: { ordine: 4, titolo: 'forza nel piano laterale', filtro: (e) => e.categoria === 'forza' && e.plane === 'frontale' && ['lunge', 'squat'].includes(e.pattern) },
  spinta: { ordine: 5, titolo: 'spinta', filtro: (e) => e.categoria === 'forza' && e.pattern === 'push' },
  tirata: { ordine: 5, titolo: 'tirata', filtro: (e) => e.categoria === 'forza' && e.pattern === 'pull' && e.gruppo === 'schiena' && e.id !== 'shrug' },
  accessorio: { ordine: 6, titolo: 'accessorio (braccia e spalle)', filtro: (e) => e.categoria === 'forza' && ['curl', 'triceps', 'raise'].includes(e.pattern), facoltativo: true },
  core: { ordine: 7, titolo: 'core', filtro: (e) => e.categoria === 'core' && ['anti-rotation', 'anti-extension', 'lateral-core', 'carry'].includes(e.pattern) },
  ischio: { ordine: 8, titolo: 'prevenzione: ischiocrurali', filtro: (e) => e.pattern === 'hamstring' },
  adduttori: { ordine: 8, titolo: 'prevenzione: adduttori', filtro: (e) => e.pattern === 'adductor' },
  polpaccio: { ordine: 8, titolo: 'polpaccio e caviglia', filtro: (e) => e.pattern === 'calf', facoltativo: true },
  spalla: { ordine: 8, titolo: 'spalla', filtro: (e) => e.pattern === 'shoulder', facoltativo: true },
  sprint: { ordine: 9, titolo: 'sprint ripetuti', filtro: (e) => e.categoria === 'condizionamento' && qualitaDi(e).has('resistenza') && e.measure === 'reps', facoltativo: true },
};

// Modelli per numero di sedute: ogni seduta è un elenco di posti. Le sedute alternano gli stimoli (verticale e orizzontale,
// squat e stacco, spinta e tirata) e mettono la prevenzione in più sedute.
const MODELLI = {
  1: [['saltoVerticale', 'forzaGinocchio', 'unilaterale', 'tirata', 'spinta', 'core', 'ischio', 'adduttori']],
  2: [
    ['saltoVerticale', 'forzaGinocchio', 'unilaterale', 'tirata', 'core', 'adduttori', 'polpaccio'],
    ['saltoOrizzontale', 'forzaAnca', 'laterale', 'spinta', 'core', 'ischio', 'spalla'],
  ],
  3: [
    ['saltoVerticale', 'forzaGinocchio', 'tirata', 'core', 'adduttori'],
    ['frenata', 'forzaAnca', 'unilaterale', 'spinta', 'ischio', 'polpaccio'],
    ['saltoOrizzontale', 'potenzaAnca', 'laterale', 'tirata', 'core', 'spalla'],
  ],
  4: [
    ['saltoVerticale', 'forzaGinocchio', 'unilaterale', 'core', 'ischio'],
    ['spinta', 'tirata', 'spinta', 'tirata', 'spalla', 'core'],
    ['frenata', 'forzaAnca', 'laterale', 'adduttori', 'polpaccio'],
    ['saltoOrizzontale', 'tirata', 'spinta', 'accessorio', 'core'],
  ],
};

// Posti aggiunti per le priorità (nella prima seduta che non li ha già, fino a due sedute).
const PER_PRIORITA = {
  forza: ['forzaAnca', 'forzaGinocchio'], potenza: ['potenzaAnca', 'saltoOrizzontale'], velocita: ['saltoOrizzontale'], frenata: ['frenata', 'laterale'],
  resistenza: ['sprint'], prevenzione: ['ischio', 'adduttori', 'polpaccio'], massa: ['accessorio', 'spinta', 'tirata'], mobilita: ['mobilita'],
};

const LIVELLO_MAX = { principiante: 2, intermedio: 3, esperto: 3 };
const NOMI_SEDUTE = ['Seduta A', 'Seduta B', 'Seduta C', 'Seduta D'];

function scegli(posto, candidati, { usati, livelloMax, preferisciFacile }) {
  const lista = candidati.filter((e) => POSTI[posto].filtro(e) && (e.level || 1) <= livelloMax);
  const punteggio = (e) => (usati.has(e.id) ? 100 : 0) + (e.ambito === 'ultimate' ? 0 : 10) + (preferisciFacile ? (e.level || 1) : (livelloMax - (e.level || 1))) * 2 + (e.source === 'personale' ? 50 : 0);
  return lista.sort((a, b) => punteggio(a) - punteggio(b) || a.name.localeCompare(b.name, 'it'))[0] || null;
}

// opzioni: {sedute (1–4), minuti, priorita, giorni (1–7), nome}. Valori mancanti presi dal profilo.
// Restituisce {draft: {name, goal, sessions}, spiegazione: [testi], vuoti: [posti non riempiti], controlli, perche: {peId: prescrizione consigliata}}.
export function generaBozza({ profilo = {}, esercizi = [], opzioni = {} }) {
  const n = Math.min(4, Math.max(1, Number(opzioni.sedute ?? profilo.giorniSettimana) || 2));
  const minuti = Number(opzioni.minuti ?? profilo.minutiSeduta) || null;
  const priorita = (opzioni.priorita ?? profilo.priorita ?? []).filter((k) => k in PRIORITA);
  const evitati = new Set(profilo.eserciziEvitati || []);
  const liv = livelloAtleta(profilo);
  const livelloMax = LIVELLO_MAX[liv] || 2;
  const preferisciFacile = liv === 'principiante' || !liv;
  const candidati = esercizi.filter((e) => !e.archived && !evitati.has(e.id) && statoAttrezzatura(e, profilo.attrezzatura) !== 'manca');
  const spiegazione = [
    `${n} ${n === 1 ? 'seduta' : 'sedute'} a settimana, con l'ordine del documento di partenza: salti e potenza da freschi, poi forza principale, lavoro su una gamba, parte alta, core e prevenzione (MB16).`,
    liv ? `Esperienza «${profilo.esperienzaPalestra}»: esercizi fino al livello ${livelloMax}${preferisciFacile ? ', scegliendo i più semplici' : ''}.` : 'Esperienza non indicata: esercizi di livello base e intermedio.',
    (profilo.attrezzatura || []).length ? 'Solo esercizi che puoi fare con l\'attrezzatura indicata.' : 'Attrezzatura non indicata: nessun esercizio escluso per questo, controlla tu che cosa hai.',
  ];
  if (evitati.size) spiegazione.push(`Esclusi ${evitati.size} esercizi che hai scelto di evitare.`);

  // posti per seduta, con le priorità
  const piano = MODELLI[n].map((posti) => [...posti]);
  for (const k of priorita) {
    const extra = PER_PRIORITA[k] || [];
    let aggiunti = 0;
    for (const s of piano) {
      if (aggiunti >= Math.min(2, n)) break;
      const posto = extra.find((x) => !s.includes(x)) || null;
      if (posto) { s.push(posto); aggiunti++; }
    }
    if (aggiunti) spiegazione.push(`Priorità «${PRIORITA[k]}»: ${aggiunti === 1 ? 'un posto in più' : `un posto in più in ${aggiunti} sedute`}, e una serie in più negli esercizi che la allenano.`);
  }

  const usati = new Set();
  const vuoti = [];
  const perche = {};
  const sessions = piano.map((posti, i) => {
    const ordinati = [...posti].sort((a, b) => POSTI[a].ordine - POSTI[b].ordine);
    const esercizi = [];
    for (const posto of ordinati) {
      const e = scegli(posto, candidati, { usati, livelloMax, preferisciFacile });
      if (!e || esercizi.some((x) => x.ex.id === e.id)) { if (!e) vuoti.push(POSTI[posto].titolo); continue; }
      usati.add(e.id);
      const c = prescrizioneConsigliata(e, { profilo, ruolo: null });
      perche[c.pe.id] = c;
      esercizi.push({ ex: e, posto, pe: { ...c.pe, rationale: `${POSTI[posto].titolo[0].toUpperCase()}${POSTI[posto].titolo.slice(1)} (creazione guidata).` } });
    }
    return { id: uid('ses'), name: NOMI_SEDUTE[i], order: i, weekdays: [], esercizi };
  });

  // tempo disponibile: si tolgono prima i posti facoltativi che non allenano una priorità, poi le serie dei complementari
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const tolti = [];
  if (minuti) {
    for (const s of sessions) {
      const dur = () => durataSeduta({ exercises: s.esercizi.map((x) => x.pe) }, exMap).minuti;
      const togliibili = () => s.esercizi.filter((x) => POSTI[x.posto].facoltativo && !priorita.some((k) => qualitaDi(x.ex).has(k)));
      while (dur() > minuti && togliibili().length) { const x = togliibili().pop(); s.esercizi.splice(s.esercizi.indexOf(x), 1); tolti.push(`${s.name}: ${x.ex.name}`); }
      const complementari = () => s.esercizi.filter((x) => ruoloDi(x.ex) === 'complementare' && x.pe.sets > 2 && !priorita.some((k) => qualitaDi(x.ex).has(k)));
      while (dur() > minuti && complementari().length) { const x = complementari()[0]; x.pe.sets -= 1; tolti.push(`${s.name}: ${x.ex.name} con una serie in meno`); }
      const principali = () => s.esercizi.filter((x) => ruoloDi(x.ex) === 'principale' && x.pe.sets > p('volume.serieMinPrincipale'));
      while (dur() > minuti && principali().length) { const x = principali().sort((a, b) => b.pe.sets - a.pe.sets)[0]; x.pe.sets -= 1; tolti.push(`${s.name}: ${x.ex.name} con una serie in meno`); }
    }
    if (tolti.length) spiegazione.push(`Per stare nei ${minuti} minuti: ${tolti.join('; ')}.`);
    const lunghe = sessions.filter((s) => durataSeduta({ exercises: s.esercizi.map((x) => x.pe) }, exMap).minuti > minuti);
    spiegazione.push(lunghe.length ? `${lunghe.map((s) => s.name).join(', ')}: ancora oltre i ${minuti} minuti senza togliere lavoro principale o di prevenzione; scegli tu che cosa accorciare (vedi i controlli).` : `Ogni seduta è stimata entro i ${minuti} minuti disponibili.`);
  }

  // giorni: quelli scelti, evitando i giorni di partita e il giorno prima
  const partite = new Set(profilo.giorniPartita || []);
  const giorni = (opzioni.giorni || []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
  if (giorni.length) {
    const ok = giorni.filter((d) => !partite.has(d) && !partite.has((d % 7) + 1));
    const scelti = (ok.length >= n ? ok : giorni).slice(0, n).sort((a, b) => a - b);
    sessions.forEach((s, i) => { if (scelti[i]) s.weekdays = [scelti[i]]; });
    if (ok.length < giorni.length) spiegazione.push('Evitati, dove possibile, i giorni di partita e quelli che li precedono.');
  }

  const draft = {
    name: opzioni.nome || 'Scheda guidata',
    goal: priorita.length ? `Priorità: ${priorita.map((k) => PRIORITA[k].toLowerCase()).join(', ')}` : 'Preparazione fisica per l\'Ultimate',
    sessions: sessions.map(({ esercizi: es, ...s }) => ({ ...s, exercises: es.map((x) => x.pe) })),
  };
  if (vuoti.length) spiegazione.push(`Posti non riempiti (nessun esercizio adatto con i filtri attuali): ${[...new Set(vuoti)].join(', ')}.`);
  const controlli = controlliProgramma({ version: draft, exMap, profile: { ...profilo, minutiSeduta: minuti ?? profilo.minutiSeduta } });
  return { draft, spiegazione, vuoti: [...new Set(vuoti)], controlli, perche };
}
