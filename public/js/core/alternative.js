// Alternative tipizzate di un esercizio: non un elenco unico di «equivalenti», ma gruppi che dicono PERCHÉ un esercizio può
// prendere il posto di un altro. Si calcolano dai metadati del catalogo (categoria, movimento, gruppo, piano, livello,
// attrezzatura) più le relazioni curate a mano (`equivalents`, `regress`, `progress`), lette nei due versi.
//
// Scelte progettuali (nessuna ricerca fornita le riguarda: sono regole dell'app, dichiarate come tali):
//  - «molto simile»  = relazione curata `equivalents` (in un verso o nell'altro) con la stessa categoria;
//  - «più facile» / «più difficile» = relazioni curate `regress` / `progress` (anche lette al contrario);
//  - «stesso schema» = stessa categoria e stesso movimento (`pattern`), ordinati per livello vicino;
//  - «stessa capacità» = stessa categoria, stessa famiglia di capacità (FAMIGLIE, sotto) e stesso piano, ma movimento diverso:
//    per esempio adduttori e abduttori NON sono la stessa capacità, anche se sono entrambi «gambe»;
//  - «con la tua attrezzatura» = solo quando l'esercizio chiede un attrezzo che non hai: le alternative dei gruppi sopra
//    che invece puoi fare (con profilo senza attrezzatura non si esclude nulla, come nel resto dell'app);
//  - «meno impegnativa» = stesso movimento o stessa capacità, livello più basso e niente salti: un aiuto se un movimento
//    non è adatto in quel momento. NON è una scelta medica: con dolore o un infortunio si chiede a un professionista.
// Dati puri: nessun accesso alla pagina.
import { statoAttrezzatura } from './elenco.js';

export const TIPI_ALTERNATIVA = {
  simile: { titolo: 'Molto simili', perche: 'Stesso stimolo e stessa funzione: si possono scambiare senza cambiare lo scopo della seduta.' },
  regressione: { titolo: 'Più facili', perche: 'Lo stesso lavoro con meno richiesta tecnica o meno carico: per imparare il movimento o tornare indietro di un passo.' },
  progressione: { titolo: 'Più difficili', perche: 'Il passo successivo quando la versione attuale è sicura e controllata.' },
  schema: { titolo: 'Stesso movimento', perche: 'Stesso schema di movimento e stessa categoria, con un attrezzo o una variante diversa.' },
  capacita: { titolo: 'Stessa capacità', perche: 'Allenano la stessa capacità sullo stesso gruppo muscolare, con un movimento diverso.' },
  attrezzatura: { titolo: 'Con la tua attrezzatura', perche: 'Questo esercizio chiede un attrezzo che non hai indicato: queste alternative si fanno con quello che hai.' },
  leggera: { titolo: 'Meno impegnative', perche: 'Stesso movimento o stessa capacità, livello più basso e senza salti. Non è un consiglio medico: con dolore o un infortunio chiedi a un professionista.' },
};

const IMPATTO = new Set(['pliometria']);

// Famiglia di capacità per movimento: più fine del gruppo muscolare (che serve a cercare, non a sostituire).
export const FAMIGLIE = {
  squat: 'forza-gambe', lunge: 'forza-gambe', hinge: 'forza-gambe',
  push: 'spinta', fly: 'spinta', pull: 'tirata', curl: 'flessori-gomito', triceps: 'estensori-gomito', forearm: 'presa',
  raise: 'spalle', shoulder: 'spalla-stabilita',
  'anti-extension': 'stabilita-tronco', 'anti-rotation': 'stabilita-tronco', 'lateral-core': 'stabilita-tronco', carry: 'stabilita-tronco',
  rotation: 'rotazione', flexion: 'flessione-tronco',
  calf: 'caviglia', tibialis: 'caviglia', hamstring: 'ischiocrurali', adductor: 'adduttori', abductor: 'abduttori', knee: 'ginocchio',
  jump: 'salti', decel: 'salti', mobility: 'mobilita', conditioning: 'condizionamento',
};
// Nella potenza conta l'intenzione esplosiva più del movimento: salti con carico, swing, derivati olimpici e push press sono
// la stessa famiglia (la rotazione resta a parte).
export const famigliaDi = (ex) => (ex?.categoria === 'potenza' && ex?.pattern !== 'rotation' ? 'potenza' : FAMIGLIE[ex?.pattern] || ex?.pattern || '');

// Gruppi di alternative per `ex`, tra `esercizi` (catalogo + personali). `attrezzi`: attrezzatura del profilo (facoltativa);
// `evita`: ID da non proporre (per esempio esercizi che l'utente ha scelto di evitare). `max`: quanti per gruppo.
// Ogni esercizio compare una volta sola, nel primo gruppo in cui rientra (l'ordine è quello di TIPI_ALTERNATIVA).
export function alternativeTipizzate(ex, esercizi, { attrezzi = [], evita = [], max = 6 } = {}) {
  if (!ex) return [];
  const usabili = (esercizi || []).filter((e) => e && e.id !== ex.id && !e.archived && !e.soloSuProposta && !evita.includes(e.id));
  const byId = new Map(usabili.map((e) => [e.id, e]));
  const visti = new Set();
  const gruppi = [];
  const prendi = (tipo, lista) => {
    const scelti = [];
    for (const e of lista) {
      if (!e || visti.has(e.id) || scelti.length >= max) continue;
      visti.add(e.id); scelti.push(e);
    }
    if (scelti.length) gruppi.push({ tipo, ...TIPI_ALTERNATIVA[tipo], esercizi: scelti });
  };
  const ids = (k) => (ex[k] || []).map((id) => byId.get(id)).filter(Boolean);
  const chiInverso = (k) => usabili.filter((e) => (e[k] || []).includes(ex.id));
  const vicinoLivello = (a, b) => Math.abs((a.level || 1) - (ex.level || 1)) - Math.abs((b.level || 1) - (ex.level || 1)) || a.name.localeCompare(b.name, 'it');

  prendi('simile', [...ids('equivalents'), ...chiInverso('equivalents')].filter((e) => e.categoria === ex.categoria));
  prendi('regressione', [...ids('regress'), ...chiInverso('progress')]);
  prendi('progressione', [...ids('progress'), ...chiInverso('regress')]);
  const fam = famigliaDi(ex);
  const stessoPiano = (e) => (e.plane || 'sagittale') === (ex.plane || 'sagittale');
  // nei salti la direzione conta (verticale, orizzontale, laterale): lo stesso «movimento» chiede anche lo stesso piano
  prendi('schema', usabili.filter((e) => e.categoria === ex.categoria && e.pattern === ex.pattern && (ex.pattern !== 'jump' || stessoPiano(e))).sort(vicinoLivello));
  prendi('capacita', usabili.filter((e) => e.categoria === ex.categoria && famigliaDi(e) === fam && e.pattern !== ex.pattern && stessoPiano(e)).sort(vicinoLivello));

  // attrezzatura: solo se a questo esercizio manca qualcosa e il profilo la indica
  if (['manca', 'parziale'].includes(statoAttrezzatura(ex, attrezzi))) {
    // `equipment` a volte elenca attrezzi in alternativa (manubri o kettlebell): «parziale» resta proponibile, dopo «completa»
    const punteggio = (e) => (statoAttrezzatura(e, attrezzi) === 'completa' ? 0 : 1) + (e.pattern === ex.pattern ? 0 : 2);
    const candidati = usabili.filter((e) => e.categoria === ex.categoria && famigliaDi(e) === fam && stessoPiano(e) && ['completa', 'parziale'].includes(statoAttrezzatura(e, attrezzi)));
    // qui si può ripetere un esercizio già mostrato sopra: è un filtro, non un tipo diverso
    const scelti = candidati.sort((a, b) => punteggio(a) - punteggio(b) || vicinoLivello(a, b)).slice(0, max);
    if (scelti.length) gruppi.unshift({ tipo: 'attrezzatura', ...TIPI_ALTERNATIVA.attrezzatura, esercizi: scelti });
  }
  // meno impegnative: livello più basso, niente impatto
  const leggere = usabili.filter((e) => (e.level || 1) < (ex.level || 1) && !IMPATTO.has(e.categoria) && (e.pattern === ex.pattern || (famigliaDi(e) === fam && e.categoria === ex.categoria)));
  const giàLeggere = leggere.filter((e) => !visti.has(e.id)).sort((a, b) => (a.level || 1) - (b.level || 1) || a.name.localeCompare(b.name, 'it'));
  prendi('leggera', giàLeggere);
  return gruppi;
}

// Elenco ordinato di ID da proporre per prime quando si sostituisce un esercizio (in seduta o nell'editor):
// alternative scritte nella scheda, poi molto simili, stesso movimento, più facili, stessa capacità. Senza doppioni.
export function preferitiPerSostituzione(ex, esercizi, { alternativeScheda = [], attrezzi = [], evita = [] } = {}) {
  const gruppi = alternativeTipizzate(ex, esercizi, { attrezzi, evita, max: 8 });
  const ordine = ['attrezzatura', 'simile', 'schema', 'regressione', 'capacita', 'progressione', 'leggera'];
  const out = [...alternativeScheda];
  for (const t of ordine) for (const e of gruppi.find((g) => g.tipo === t)?.esercizi || []) out.push(e.id);
  return [...new Set(out)].filter((id) => id !== ex?.id).slice(0, 10);
}
