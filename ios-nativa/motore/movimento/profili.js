// Che cosa c'è da sapere di ogni esercizio per misurarlo da un video. Un esercizio nuovo è una riga nuova qui: il telefono esegue
// (Nucleo/Sources/Nucleo/Movimento), le regole leggono (tecnica.js, affidabilita.js). Niente soglie qui dentro: stanno in soglie.js.
//
// Per il telefono (vedi `Profilo` in Profilo.swift):
//   attrezzo     «disco» (diametro noto: metri e m/s) o «corpo» (nessuna scala: solo conteggio, tempi, angoli)
//   viste        da dove riprendere, la più utile per prima; «lato» = piano sagittale, «fronte» = solo spostamenti laterali
//   angoli       quali angoli hanno senso di lato
//   guida        il punto del corpo che sale e scende con il peso: conta le ripetizioni quando non c'è un disco
//   parteDalBasso, inGiu (la fatica si fa scendendo), gamba, piediFermi, suSpalle, sdraiato
//   gambaTesa    a ogni ripetizione le gambe si stendono: il ginocchio si ricava anche dalla distanza tra fianco e caviglia
// Per le regole:
//   osserva      quali osservazioni sulla tecnica valgono (chiavi di OSSERVAZIONI in tecnica.js)
//   varianti     modi legittimi e diversi di fare lo stesso esercizio: tra loro non si confrontano
//   vedere       che cosa deve stare nell'immagine, detto a chi riprende
//   limiti       che cosa questa ripresa non può dire, qualunque sia la qualità
import { misurabile } from '../../../public/js/core/velocita.js';

const DI_LATO = "Telefono di lato, all'altezza dell'anca, a 3 metri circa.";
const GAMBE = ['ginocchio', 'anca', 'tronco', 'coscia', 'gamba'];

const FAMIGLIE = {
  squat: {
    viste: ['lato', 'fronte'],
    angoli: GAMBE,
    guida: 'spalla',
    piediFermi: true,
    gambaTesa: true,
    osserva: ['profondita', 'busto', 'anticipo', 'dentro', 'bacino'],
    vedere: 'Tutto il corpo, dai piedi alla testa',
  },
  stacco: {
    viste: ['lato'],
    angoli: ['ginocchio', 'anca', 'tronco'],
    guida: 'spalla',
    parteDalBasso: true,
    piediFermi: true,
    gambaTesa: true,
    osserva: ['partenza', 'busto', 'anticipo', 'chiusura'],
    vedere: 'Tutto il corpo, dai piedi alla testa',
  },
  cerniera: {
    viste: ['lato'],
    angoli: ['anca', 'ginocchio', 'tronco'],
    guida: 'spalla',
    piediFermi: true,
    osserva: ['cerniera', 'busto', 'chiusura'],
    vedere: 'Tutto il corpo, dai piedi alla testa',
  },
  ponte: {
    viste: ['lato'],
    angoli: ['anca', 'ginocchio'],
    guida: 'anca',
    parteDalBasso: true,
    piediFermi: true,
    osserva: ['chiusura'],
    vedere: 'Dalle spalle ai piedi, con la panca',
  },
  affondo: {
    viste: ['lato', 'fronte'],
    angoli: GAMBE,
    guida: 'anca',
    gamba: 'davanti',
    osserva: ['profondita', 'busto', 'dentro', 'bacino'],
    vedere: 'Tutto il corpo, con tutti e due i piedi',
  },
  sopra: {
    viste: ['lato', 'fronte'],
    angoli: ['tronco', 'gomito'],
    guida: 'polso',
    piediFermi: true,
    osserva: ['inarca', 'pari'],
    vedere: 'Il corpo intero e lo spazio sopra la testa',
  },
  panca: { viste: ['lato'], angoli: [], guida: 'polso', sdraiato: true, osserva: [], vedere: 'Il bilanciere per tutta la salita' },
  remata: {
    viste: ['lato'],
    angoli: ['tronco', 'gomito'],
    guida: 'polso',
    parteDalBasso: true,
    piediFermi: true,
    osserva: ['fermo'],
    vedere: 'Tutto il corpo, dai piedi alla testa',
  },
  braccia: {
    viste: ['lato'],
    angoli: ['tronco', 'gomito'],
    guida: 'polso',
    parteDalBasso: true,
    piediFermi: true,
    osserva: ['fermo'],
    vedere: 'Dalle ginocchia alla testa',
  },
  trazione: { viste: ['lato'], angoli: ['gomito'], guida: 'spalla', parteDalBasso: true, osserva: [], vedere: 'Dalle mani ai piedi' },
};

const PANCA_LIMITE = 'Da sdraiati il corpo si riconosce male dal video: qui si misura solo il bilanciere.';
const profilo = (famiglia, altro = {}) => ({ famiglia, attrezzo: 'corpo', ripresa: DI_LATO, ...FAMIGLIE[famiglia], ...altro });
const disco = (famiglia, altro = {}) => profilo(famiglia, { attrezzo: 'disco', ...altro });

export const PROFILI = {
  // ---- bilanciere e trap bar: disco per i metri, corpo per gli angoli
  back_squat: disco('squat', {
    suSpalle: true,
    varianti: [
      ['alto', 'Bilanciere alto'],
      ['basso', 'Bilanciere basso'],
    ],
  }),
  front_squat: disco('squat', { suSpalle: true }),
  trap_bar_deadlift: disco('stacco', {
    varianti: [
      ['alte', 'Maniglie alte'],
      ['basse', 'Maniglie basse'],
    ],
  }),
  deadlift: disco('stacco'),
  // di lato, a gambe larghe, le ginocchia vanno in fuori: l'angolo visto non è quello vero
  sumo_deadlift: disco('stacco', {
    angoli: ['tronco'],
    osserva: ['busto'],
    limiti: ['Nello stacco sumo le ginocchia vanno in fuori: di lato i loro angoli non si leggono.'],
  }),
  rdl: disco('cerniera'),
  staggered_rdl: disco('cerniera'),
  good_morning: disco('cerniera', { suSpalle: true }),
  hip_thrust: disco('ponte', { limiti: ["Un disco grande copre l'anca: gli angoli possono mancare."] }),
  barbell_bench_press: disco('panca', { limiti: [PANCA_LIMITE] }),
  close_grip_bench: disco('panca', { limiti: [PANCA_LIMITE] }),
  overhead_press: disco('sopra', { viste: ['lato'], osserva: ['inarca'] }),
  push_press: disco('sopra', { viste: ['lato'], osserva: [] }),
  barbell_row: disco('remata'),
  barbell_curl: disco('braccia'),
  hang_power_clean: disco('stacco', { angoli: ['tronco'], osserva: [], parteDalBasso: true }),
  trap_bar_jump: disco('stacco', { osserva: [], piediFermi: false, gambaTesa: false }),
  shrug: disco('braccia', { angoli: [], osserva: [] }),

  // ---- manubri, kettlebell, corpo libero: nessuna misura nota nell'immagine, quindi niente metri e niente velocità
  goblet_squat: profilo('squat'),
  bulgarian_split_squat: profilo('affondo', { piediFermi: true }),
  split_squat: profilo('affondo', { piediFermi: true }),
  reverse_lunge: profilo('affondo'),
  walking_lunge: profilo('affondo', { viste: ['fronte', 'lato'], limiti: ["Camminando ci si sposta dall'inquadratura: riprendi poche ripetizioni."] }),
  step_up: profilo('affondo', { parteDalBasso: true }),
  single_leg_rdl: profilo('cerniera'),
  db_shoulder_press: profilo('sopra', { osserva: ['pari', 'inarca'] }),
  arnold_press: profilo('sopra', { osserva: ['pari', 'inarca'] }),
  db_bench_press: profilo('panca', { angoli: [], limiti: ['Da sdraiati il corpo si riconosce male dal video: qui si contano solo ripetizioni e tempi.'] }),
  incline_db_press: profilo('panca', { limiti: ['Da sdraiati il corpo si riconosce male dal video: qui si contano solo ripetizioni e tempi.'] }),
  one_arm_db_row: profilo('remata', { piediFermi: false }),
  db_curl: profilo('braccia'),
  hammer_curl: profilo('braccia'),
  lateral_raise: profilo('braccia', { viste: ['fronte'], angoli: [], osserva: ['pari'] }),
  pull_up: profilo('trazione'),
  chin_up: profilo('trazione'),
  push_up: profilo('panca', { guida: 'spalla', angoli: [], vedere: 'Tutto il corpo, dai piedi alla testa' }),
  glute_bridge: profilo('ponte'),

  // ---- macchine: il corpo è appoggiato, si guarda solo l'articolazione che lavora
  leg_press: profilo('ponte', {
    angoli: ['ginocchio'],
    guida: 'caviglia',
    parteDalBasso: false,
    piediFermi: false,
    osserva: ['piegamento'],
    vedere: 'Tutta la gamba e il fianco',
  }),
  lat_pulldown: profilo('trazione', { guida: 'polso', inGiu: true, viste: ['lato', 'fronte'], osserva: ['pari'], vedere: 'Dalle mani ai fianchi' }),
};

// Un bilanciere che sale e scende si misura anche se l'esercizio è dell'utente e non ha un profilo: velocità e percorso, senza angoli.
export function profiloDi(ex) {
  const p = PROFILI[ex?.id];
  if (p) return { id: ex.id, ...p };
  return misurabile(ex)
    ? { id: ex.id, ...profilo('panca', { sdraiato: true, attrezzo: 'disco', vedere: 'Il disco per tutta la salita' }), famiglia: 'altro' }
    : null;
}

const PER_IL_TELEFONO = ['id', 'attrezzo', 'viste', 'angoli', 'parteDalBasso', 'guida', 'gamba', 'piediFermi', 'gambaTesa', 'suSpalle', 'inGiu', 'sdraiato'];
// Solo ciò che `Profilo` in Swift sa leggere, più i testi della ripresa.
export function perIlTelefono(p) {
  if (!p) return null;
  const movimento = Object.fromEntries(PER_IL_TELEFONO.filter((k) => p[k] != null).map((k) => [k, p[k]]));
  return {
    profilo: { parteDalBasso: false, ...movimento },
    varianti: (p.varianti || []).map(([id, nome]) => ({ id, nome })),
    ripresa: { testo: p.ripresa, vedere: p.vedere },
    viste: p.viste.map((id) => ({ id, nome: id === 'lato' ? 'Di lato' : 'Da davanti', dice: DICE[id](p) })),
  };
}
// Che cosa si può sapere da ogni posizione del telefono: si legge prima di riprendere.
const DICE = {
  lato: (p) =>
    [
      p.attrezzo === 'disco' ? 'Velocità, corsa e percorso del bilanciere' : 'Ripetizioni e tempi',
      p.angoli.length && !p.sdraiato
        ? `angoli di ${p.angoli.some((a) => a === 'ginocchio') ? 'ginocchio, anca e busto' : p.angoli.includes('gomito') ? 'busto e gomito' : 'busto'}`
        : null,
    ]
      .filter(Boolean)
      .join(' e '),
  fronte: (p) =>
    p.osserva.includes('dentro')
      ? 'Se bacino e ginocchia si spostano di lato. Niente velocità né profondità'
      : 'Se le due mani salgono insieme. Niente velocità né angoli',
};
