// Tenute isometriche per scopo (0.56). Le tenute non sono intercambiabili: lo scopo decide dose e posizione, e un miglioramento in una
// posizione non si confronta con un altro (la forza isometrica dipende dall'angolo). Forza e massa: durate e tempo totale nelle
// fasce della revisione di Lum e Barbosa 2019 (docs/kit/07). Tendini: le fonti dicono «carico alto» (MB50, MB51), non quanti secondi:
// la durata è una scelta applicata, come quella del core.
// Campo facoltativo della prescrizione: `tenuta: { scopo, posizione }`. Con un dolore a un tendine l'app non prescrive tenute come
// terapia: si chiede a un professionista. Dati puri.
const LUNGHEZZA = 40;
const AFFONDO = ['In basso, muscolo allungato', 'Ginocchio a 90°', 'A metà'];
const PUNTE = ['Caviglia neutra', 'In alto, sulle punte', 'Tallone sotto il gradino'];
const FERMI = ['In basso (muscolo allungato)', 'A metà', 'Vicino alla fine'];

// Ritmo di una serie fatta di contrazioni ripetute (0.57): `n` contrazioni di `su` secondi con `giu` secondi di pausa. La serie
// dura quanto il ritmo, senza la pausa dopo l'ultima.
export const durataRitmo = (r) => r.n * r.su + (r.n - 1) * r.giu;
const conRitmo = (ritmo) => ({ durationMin: durataRitmo(ritmo), durationMax: durataRitmo(ritmo), tenutaRitmo: ritmo });

export const SCOPI_TENUTA = {
  massa: { id: 'massa', label: 'Massa', dose: { sets: 4, durationMin: 15, durationMax: 30, rpe: 8, restSec: 90 }, nota: 'Reggere un carico pesante con il muscolo allungato. È un complemento, non sostituisce il lavoro in movimento.', fonte: 'documento' },
  forza: { id: 'forza', label: 'Forza con meno fatica', dose: { sets: 6, durationMin: 3, durationMax: 5, rpe: 9, restSec: 90 }, nota: 'Poche tenute brevi e pesanti a un angolo scelto: utile nelle settimane con gare. La forza migliora soprattutto vicino a quell\'angolo.', fonte: 'documento' },
  tendine: {
    id: 'tendine', label: 'Polpaccio e tendine', dose: { sets: 5, ...conRitmo({ n: 4, su: 3, giu: 3 }), rpe: 9, restSec: 90 },
    nota: 'Contrazioni forti di 3 s, ripetute: negli studi sul tendine d\'Achille hanno dato più rigidità di quelle lunghe. Gli studi le fanno 4 volte a settimana: con 1–2 non si sa.', fonte: 'documento',
  },
  'punto-debole': {
    id: 'punto-debole', label: 'Forza in un punto debole', dose: { sets: 4, durationMin: 3, durationMax: 5, rpe: 9, restSec: 150 },
    nota: 'Spinta quasi massimale contro i fermi, all\'altezza in cui ti blocchi. La forza cresce soprattutto vicino a quell\'angolo: quanto passi al sollevamento intero è incerto.', fonte: 'documento',
  },
  'settimana-gara': {
    id: 'settimana-gara', label: 'Settimana di gara', dose: { sets: 3, durationMin: 4, durationMax: 4, rpe: 8, restSec: 120 },
    nota: 'Poche spinte brevi a metà movimento: in un piccolo studio su una sola seduta hanno lasciato meno fatica il giorno dopo rispetto al lavoro in movimento.', fonte: 'documento',
  },
  controllo: { id: 'controllo', label: 'Core e controllo', dose: { sets: 3, durationMin: 15, durationMax: 40, rpe: null, restSec: 45 }, nota: 'Posizione pulita e respiro regolare: si allunga la tenuta solo finché la posizione regge.', fonte: 'scelta' },
};

// Solo le tenute vere: trasporti, slittino, mobilità, equilibrio e condizionamento hanno altri scopi.
const PER_ESERCIZIO = {
  iso_pin_squat: { scopi: ['punto-debole', 'settimana-gara'], posizioni: FERMI },
  iso_pin_press: { scopi: ['punto-debole', 'settimana-gara'], posizioni: FERMI },
  iso_pin_pull: { scopi: ['punto-debole', 'settimana-gara'], posizioni: FERMI },
  iso_split_squat: { scopi: ['massa', 'forza'], posizioni: AFFONDO },
  iso_calf_hold: { scopi: ['tendine', 'forza'], posizioni: PUNTE },
  side_plank: { scopi: ['controllo'], posizioni: ['Ginocchia a terra', 'Gambe tese', 'Gamba sopra sollevata'] },
  copenhagen_plank: { scopi: ['controllo'], posizioni: ['Leva corta (ginocchio)', 'Leva lunga (caviglia)'] },
  plank: { scopi: ['controllo'], posizioni: ['Ginocchia a terra', 'Gambe tese', 'Gomiti avanti'] },
  hollow_hold: { scopi: ['controllo'], posizioni: ['Ginocchia piegate', 'Gambe tese'] },
};
export const eTenuta = (ex) => !!ex && Object.hasOwn(PER_ESERCIZIO, ex.id);
export const scopiPer = (ex) => (eTenuta(ex) ? PER_ESERCIZIO[ex.id].scopi.map((k) => ({ ...SCOPI_TENUTA[k], posizioni: PER_ESERCIZIO[ex.id].posizioni })) : []);
// La dose di uno scopo, pronta da copiare in una prescrizione. Il ritmo sta dentro `tenuta`: `sistemaTenuta` lo mette al posto giusto.
export const dosePerScopo = (scopo) => (SCOPI_TENUTA[scopo] ? { ...SCOPI_TENUTA[scopo].dose } : null);
export function applicaScopo(pe, scopo, posizione = pe.tenuta?.posizione) {
  const dose = dosePerScopo(scopo);
  if (!dose) return pe;
  const { tenutaRitmo, ...campi } = dose;
  Object.assign(pe, campi);
  pe.tenuta = { scopo, ...(posizione ? { posizione } : {}), ...(tenutaRitmo ? { ritmo: { ...tenutaRitmo } } : {}) };
  return pe;
}

const intero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function ritmoDi(pe) {
  const r = pe?.tenuta?.ritmo;
  return r && intero(r.n, 2, 30) && intero(r.su, 1, 30) && intero(r.giu, 1, 30) ? { n: r.n, su: r.su, giu: r.giu } : null;
}
export const testoRitmo = (r) => `${r.n} contrazioni da ${r.su} s, ${r.giu} s di pausa`;

// I campi da conservare quando una prescrizione si ricostruisce (importazione, risposta di Claude). Lo scopo può mancare quando
// c'è solo il ritmo (contrazioni senza carico).
export function campiTenuta(e) {
  const t = e?.tenuta;
  if (!t || typeof t !== 'object') return {};
  const scopo = Object.hasOwn(SCOPI_TENUTA, t.scopo) ? t.scopo : null;
  const ritmo = ritmoDi(e);
  if (!scopo && !ritmo) return {};
  const posizione = typeof t.posizione === 'string' ? t.posizione.trim().slice(0, LUNGHEZZA) : '';
  return { tenuta: { ...(scopo ? { scopo } : {}), ...(posizione ? { posizione } : {}), ...(ritmo ? { ritmo } : {}) } };
}
export const posizioneDi = (pe) => pe?.tenuta?.posizione || '';
