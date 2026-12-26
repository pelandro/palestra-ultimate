// Strutture della settimana (0.53): modi diversi di distribuire lo stesso lavoro, scritti come dati. Il motore di creazione
// (core/generatore.js) le riempie tutte, scarta quelle con problemi importanti e ne propone una; le altre restano a un tocco.
// A parità di volume una suddivisione vale l'altra (MB42): il confronto guarda quindi cose pratiche, in ordine
// (`confrontaStrutture`). Le strutture, l'ordine dei criteri e soprattutto la «resistenza agli imprevisti» sono scelte
// applicate o ipotesi dell'app, non risultati di ricerca, e vanno dette tali.
//
// `ambiente`: 'campo' (sport con corsa, salti e cambi di direzione) o 'palestra'. `giorni`: i posti di ogni seduta (POSTI in
// core/generatore.js). `giorniMassa`: versione per chi ha la massa muscolare come obiettivo principale. `giorniInizio`: versione per chi inizia, con la
// terza seduta uguale alla prima (pochi esercizi ripetuti: scelta di buon senso). `spec`: indice della
// seduta di specializzazione (riceve prima gli esercizi obiettivo). Dati puri.
import { p } from './parametri.js';

const A = { // sedute per chi gioca (alternano verticale e orizzontale, squat e stacco; la prevenzione è in più sedute)
  gambe1: ['saltoVerticale', 'forzaGinocchio', 'unilaterale', 'core', 'ischio'],
  gambe2: ['caviglia', 'frenata', 'forzaAnca', 'laterale', 'adduttori', 'polpaccio'],
};

export const STRUTTURE = [
  // ---- sport di campo
  { id: 'campo-1', ambiente: 'campo', nome: 'Corpo intero essenziale', giorni: [['saltoVerticale', 'forzaGinocchio', 'unilaterale', 'tirataVerticale', 'spintaOrizzontale', 'core', 'ischio', 'adduttori']] },
  { id: 'campo-2', ambiente: 'campo', nome: 'Corpo intero A e B', giorni: [
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'unilaterale', 'tirataVerticale', 'core', 'adduttori'],
    ['saltoOrizzontale', 'forzaAnca', 'laterale', 'spintaOrizzontale', 'core', 'ischio', 'spalla', 'polpaccio'],
  ] },
  { id: 'campo-3', ambiente: 'campo', nome: 'Tre sedute di corpo intero', giorni: [
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'tirataVerticale', 'core', 'adduttori'],
    ['frenata', 'forzaAnca', 'unilaterale', 'spintaOrizzontale', 'ischio', 'polpaccio'],
    ['saltoOrizzontale', 'potenzaAnca', 'laterale', 'spintaVerticale', 'tirataOrizzontale', 'core', 'spalla'],
  ], giorniInizio: [
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'spintaOrizzontale', 'tirataVerticale', 'core', 'adduttori'],
    ['frenata', 'forzaAnca', 'unilaterale', 'spintaOrizzontale', 'tirataOrizzontale', 'ischio'],
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'spintaOrizzontale', 'tirataVerticale', 'core', 'adduttori'],
  ] },
  { id: 'campo-3-misto', ambiente: 'campo', nome: 'Gambe, parte alta, corpo intero', giorni: [
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'unilaterale', 'ischio', 'core'],
    ['spintaOrizzontale', 'tirataVerticale', 'spintaVerticale', 'tirataOrizzontale', 'spalla', 'core'],
    ['saltoOrizzontale', 'frenata', 'forzaAnca', 'laterale', 'tirataOrizzontale', 'adduttori', 'polpaccio'],
  ] },
  { id: 'campo-4', ambiente: 'campo', nome: 'Gambe e parte alta, due volte', giorni: [
    A.gambe1,
    ['spintaOrizzontale', 'tirataVerticale', 'spintaVerticale', 'tirataOrizzontale', 'spalla', 'core'],
    A.gambe2,
    ['saltoOrizzontale', 'tirataVerticale', 'spintaOrizzontale', 'accessorio', 'core'],
  ] },
  { id: 'campo-4-intero', ambiente: 'campo', nome: 'Tre sedute complete e una breve', giorni: [
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'tirataVerticale', 'core', 'adduttori'],
    ['frenata', 'forzaAnca', 'unilaterale', 'spintaOrizzontale', 'ischio', 'polpaccio'],
    ['saltoOrizzontale', 'laterale', 'spintaVerticale', 'tirataOrizzontale', 'core', 'ischio'],
    ['spintaOrizzontale', 'tirataOrizzontale', 'accessorio', 'spalla'],
  ] },
  // ---- palestra
  { id: 'intero-1', ambiente: 'palestra', nome: 'Corpo intero essenziale', giorni: [['forzaGinocchio', 'forzaAnca', 'spintaOrizzontale', 'tirataVerticale', 'core']],
    giorniMassa: [['forzaGinocchio', 'forzaAnca', 'spintaOrizzontale', 'tirataVerticale', 'alzate', 'curl', 'tricipiti']] },
  { id: 'intero-2', ambiente: 'palestra', nome: 'Corpo intero A e B', giorni: [
    ['forzaGinocchio', 'unilaterale', 'spintaOrizzontale', 'tirataVerticale', 'core'],
    ['forzaAnca', 'spintaVerticale', 'tirataOrizzontale', 'gambeIsolamento', 'core', 'spalla'],
  ], giorniMassa: [
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataOrizzontale', 'ischio', 'tricipiti', 'alzate'],
    ['forzaAnca', 'spintaInclinata', 'tirataVerticale', 'unilaterale', 'curl', 'alzate'],
  ] },
  { id: 'sopra-sotto-2', ambiente: 'palestra', nome: 'Parte alta e parte bassa', giorni: [
    ['forzaGinocchio', 'forzaAnca', 'unilaterale', 'polpaccio', 'core'],
    ['spintaOrizzontale', 'tirataVerticale', 'spintaVerticale', 'tirataOrizzontale', 'spalla'],
  ], giorniMassa: [
    ['forzaGinocchio', 'forzaAnca', 'unilaterale', 'ischio', 'polpaccio'],
    ['spintaOrizzontale', 'tirataVerticale', 'spintaInclinata', 'tirataOrizzontale', 'alzate', 'curl', 'tricipiti'],
  ] },
  { id: 'intero-3', ambiente: 'palestra', nome: 'Corpo intero A, B e C', giorni: [
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataVerticale', 'core'],
    ['forzaAnca', 'unilaterale', 'spintaVerticale', 'tirataOrizzontale'],
    ['forzaGinocchio', 'laterale', 'spintaInclinata', 'tirataVerticale', 'core'],
  ], giorniInizio: [
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataVerticale', 'core'],
    ['forzaAnca', 'unilaterale', 'spintaVerticale', 'tirataOrizzontale', 'core'],
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataVerticale', 'core'],
  ], giorniMassa: [
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataOrizzontale', 'ischio', 'tricipiti'],
    ['forzaAnca', 'spintaInclinata', 'tirataVerticale', 'unilaterale', 'curl', 'alzate'],
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataOrizzontale', 'ischio', 'alzate', 'tricipiti'],
  ] },
  { id: 'misto-3', ambiente: 'palestra', nome: 'Parte alta, parte bassa, corpo intero', giorni: [
    ['spintaOrizzontale', 'tirataVerticale', 'spintaVerticale', 'tirataOrizzontale', 'alzate'],
    ['forzaGinocchio', 'forzaAnca', 'unilaterale', 'ischio', 'core'],
    ['forzaGinocchio', 'spintaInclinata', 'tirataOrizzontale', 'laterale', 'core'],
  ], giorniMassa: [
    ['spintaOrizzontale', 'tirataVerticale', 'spintaInclinata', 'tirataOrizzontale', 'curl', 'tricipiti'],
    ['forzaGinocchio', 'forzaAnca', 'unilaterale', 'ischio', 'polpaccio'],
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataVerticale', 'ischio', 'alzate', 'tricipiti'],
  ] },
  { id: 'sopra-sotto-4', ambiente: 'palestra', nome: 'Parte alta e parte bassa, due volte', giorni: [
    ['forzaGinocchio', 'unilaterale', 'gambeIsolamento', 'polpaccio', 'core'],
    ['spintaOrizzontale', 'tirataVerticale', 'spintaVerticale', 'tirataOrizzontale', 'alzate'],
    ['forzaAnca', 'laterale', 'ischio', 'core'],
    ['spintaInclinata', 'tirataOrizzontale', 'tirataVerticale', 'curl', 'tricipiti'],
  ] },
  { id: 'intero-4', ambiente: 'palestra', nome: 'Tre sedute complete e una breve', giorni: [
    ['forzaGinocchio', 'spintaOrizzontale', 'tirataVerticale', 'core'],
    ['forzaAnca', 'unilaterale', 'spintaVerticale', 'tirataOrizzontale'],
    ['forzaGinocchio', 'spintaInclinata', 'tirataVerticale', 'ischio', 'core'],
    ['spintaOrizzontale', 'tirataOrizzontale', 'curl', 'tricipiti', 'alzate'],
  ] },
  { id: 'sopra-sotto-5', ambiente: 'palestra', nome: 'Parte alta e parte bassa, più una seduta mirata', spec: 4, giorni: [
    ['forzaGinocchio', 'unilaterale', 'ischio', 'polpaccio', 'core'],
    ['spintaOrizzontale', 'tirataVerticale', 'spintaVerticale', 'tirataOrizzontale', 'tricipiti'],
    ['forzaAnca', 'laterale', 'gambeIsolamento', 'core'],
    ['spintaInclinata', 'tirataOrizzontale', 'tirataVerticale', 'curl', 'alzate'],
    ['spintaOrizzontale', 'tirataVerticale', 'curl', 'tricipiti', 'alzate'],
  ] },
  { id: 'spinta-tirata-gambe-5', ambiente: 'palestra', nome: 'Spinta, tirata, gambe, più alta e bassa', giorni: [
    ['spintaOrizzontale', 'spintaVerticale', 'petto', 'alzate', 'tricipiti'],
    ['tirataVerticale', 'tirataOrizzontale', 'spalla', 'curl'],
    ['forzaGinocchio', 'unilaterale', 'ischio', 'polpaccio', 'core'],
    ['spintaInclinata', 'tirataOrizzontale', 'tirataVerticale', 'alzate'],
    ['forzaAnca', 'laterale', 'gambeIsolamento', 'core'],
  ] },
  { id: 'spinta-tirata-gambe-6', ambiente: 'palestra', nome: 'Spinta, tirata, gambe, due volte', giorni: [
    ['spintaOrizzontale', 'spintaVerticale', 'alzate', 'tricipiti'],
    ['tirataVerticale', 'tirataOrizzontale', 'spalla', 'curl'],
    ['forzaGinocchio', 'unilaterale', 'ischio', 'polpaccio', 'core'],
    ['spintaInclinata', 'petto', 'alzate', 'tricipiti'],
    ['tirataOrizzontale', 'tirataVerticale', 'curl', 'spalla'],
    ['forzaAnca', 'laterale', 'gambeIsolamento', 'core'],
  ] },
  { id: 'sopra-sotto-6', ambiente: 'palestra', nome: 'Parte alta e parte bassa, tre volte', spec: 5, giorni: [
    ['forzaGinocchio', 'unilaterale', 'polpaccio', 'core'],
    ['spintaOrizzontale', 'tirataVerticale', 'spintaVerticale', 'tirataOrizzontale'],
    ['forzaAnca', 'ischio', 'core'],
    ['spintaInclinata', 'tirataOrizzontale', 'curl', 'tricipiti'],
    ['laterale', 'gambeIsolamento', 'polpaccio', 'core'],
    ['spintaOrizzontale', 'tirataVerticale', 'alzate', 'curl', 'tricipiti'],
  ] },
];

// Le strutture adatte: stesso ambiente, stesso numero di sedute. La prima è quella che si sceglie se tutto il resto è pari.
export const struttureAdatte = (ambiente, sedute) => STRUTTURE.filter((s) => s.ambiente === ambiente && s.giorni.length === sedute);

// ---------------------------------------------------------------- confronto
// Criteri in ordine (il primo che distingue decide), mai un punteggio unico. Le quote si confrontano a scalini
// (`motore.confrontoPassoPct`): una differenza più piccola non vuol dire niente.
export const CRITERI = [
  { id: 'problemi', testo: 'meno problemi e sedute nel tempo' },
  { id: 'copertura', testo: 'copre meglio i muscoli del tuo obiettivo' },
  { id: 'calendario', testo: 'convive meglio con campo e partite' },
  { id: 'continuita', testo: 'assomiglia di più alla scheda che stai facendo' },
  { id: 'imprevisti', testo: 'se salti una seduta perdi meno' },
  { id: 'semplicita', testo: 'ha meno esercizi diversi da imparare' },
];
// Gli stessi criteri detti come argomento («peggiore per…»).
export const NOMI_CRITERI = { problemi: 'problemi e tempo', copertura: 'copertura dell\'obiettivo', calendario: 'campo e partite', continuita: 'continuità con la scheda attuale', imprevisti: 'sedute saltate', semplicita: 'numero di esercizi' };
const scalino = (quota) => Math.round((quota * 100) / p('motore.confrontoPassoPct'));

// `misure`: {problemi, scoperto (0–1), calendario, persi (0–1), imprevisti (0–1), esercizi}
export const valoriConfronto = (m) => ({ problemi: m.problemi, copertura: scalino(m.scoperto), calendario: m.calendario, continuita: scalino(m.persi), imprevisti: scalino(m.imprevisti), semplicita: m.esercizi });

// Ordina le candidate ({id, valori}) e restituisce [{...candidata, criterio}] dove `criterio` dice che cosa separa la prima
// dalla candidata (null se sono pari).
export function confrontaStrutture(candidate) {
  const primo = (a, b) => CRITERI.find((c) => a.valori[c.id] !== b.valori[c.id]) || null;
  const ordinate = candidate.map((c, i) => ({ ...c, i })).sort((a, b) => { const c = primo(a, b); return c ? a.valori[c.id] - b.valori[c.id] : a.i - b.i; });
  return ordinate.map(({ i, ...c }) => ({ ...c, criterio: primo(ordinate[0], c) }));
}
