// Qualità atletiche allenate da un esercizio, con le stesse chiavi delle priorità del profilo (core/profile.js, PRIORITA).
// Servono a collegare le priorità dell'utente agli esercizi (più serie e più frequenza a ciò che è prioritario), a controllare
// che una scheda copra le priorità e a riempire i posti della creazione guidata.
//
// Scelta progettuale: la classificazione viene dai metadati del catalogo (categoria, movimento, piano) più poche voci scritte
// a mano per gli esercizi del nucleo. Dice CHE COSA un esercizio allena in modo prevalente, non che migliori una prestazione
// (per esempio un lavoro di frenata in palestra prepara, ma non sostituisce frenate e tagli in campo: docs/kit/01).
// Dati puri.

const PER_ID = {
  broad_jump: ['potenza', 'velocita'], single_leg_broad_jump: ['potenza', 'velocita'], bounding: ['potenza', 'velocita'],
  sled_push: ['velocita', 'resistenza'], repeated_sprint: ['velocita', 'resistenza'], trap_bar_jump: ['potenza'], hang_power_clean: ['potenza'],
  drop_landing: ['frenata', 'prevenzione'], single_leg_hop_hold: ['frenata', 'potenza'], decel_stick: ['frenata'], lateral_bound: ['frenata', 'potenza'],
  step_down_controlled: ['frenata', 'prevenzione'], pogo_jump: ['potenza', 'prevenzione'], nordic_curl: ['prevenzione', 'velocita'],
  bulgarian_split_squat: ['forza', 'frenata'], reverse_nordic: ['prevenzione', 'frenata'],
  acceleration_sprint: ['velocita'], iso_split_squat: ['forza'],
  skater_jump: ['frenata', 'potenza'], cod_shuttle: ['frenata'], swiss_ball_leg_curl: ['prevenzione'],
};

export function qualitaDi(ex) {
  if (!ex) return new Set();
  const q = new Set(PER_ID[ex.id] || []);
  const c = ex.categoria;
  if (c === 'forza') {
    if (['squat', 'hinge', 'lunge', 'push', 'pull'].includes(ex.pattern) && (ex.ruolo === 'principale' || ex.measure === 'kg_reps')) q.add('forza');
    q.add('massa');
    if (ex.plane === 'frontale' && ['lunge', 'squat'].includes(ex.pattern)) q.add('frenata'); // forza nel piano laterale
  }
  if (c === 'potenza' || c === 'pliometria') q.add('potenza');
  if (c === 'pliometria' && ex.pattern === 'decel') q.add('frenata');
  if (c === 'prevenzione') q.add('prevenzione');
  if (c === 'condizionamento') q.add('resistenza');
  if (c === 'mobilita') q.add('mobilita');
  if (c === 'core') q.add('prevenzione'); // stabilità del tronco: robustezza
  return q;
}

export const allena = (ex, priorita) => qualitaDi(ex).has(priorita);
