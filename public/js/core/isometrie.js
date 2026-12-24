// Tenute isometriche per scopo (0.56). Le tenute non sono intercambiabili: lo scopo decide dose e posizione, e un miglioramento in una
// posizione non si confronta con un altro (la forza isometrica dipende dall'angolo). Forza e massa: durate e tempo totale nelle
// fasce della revisione di Lum e Barbosa 2019 (docs/kit/07). Tendini: le fonti dicono «carico alto» (MB50, MB51), non quanti secondi:
// la durata è una scelta applicata, come quella del core.
// Campo facoltativo della prescrizione: `tenuta: { scopo, posizione }`. Con un dolore a un tendine l'app non prescrive tenute come
// terapia: si chiede a un professionista. Dati puri.
const LUNGHEZZA = 40;
const AFFONDO = ['In basso, muscolo allungato', 'Ginocchio a 90°', 'A metà'];
const PUNTE = ['Caviglia neutra', 'In alto, sulle punte', 'Tallone sotto il gradino'];

export const SCOPI_TENUTA = {
  massa: { id: 'massa', label: 'Massa', dose: { sets: 4, durationMin: 15, durationMax: 30, rpe: 8, restSec: 90 }, nota: 'Reggere un carico pesante con il muscolo allungato. È un complemento, non sostituisce il lavoro in movimento.', fonte: 'documento' },
  forza: { id: 'forza', label: 'Forza con meno fatica', dose: { sets: 6, durationMin: 3, durationMax: 5, rpe: 9, restSec: 90 }, nota: 'Poche tenute brevi e pesanti a un angolo scelto: utile nelle settimane con gare. La forza migliora soprattutto vicino a quell\'angolo.', fonte: 'documento' },
  tendine: { id: 'tendine', label: 'Polpaccio e tendine', dose: { sets: 4, durationMin: 30, durationMax: 45, rpe: 8, restSec: 90 }, nota: 'Tenute lunghe e pesanti per chi corre e salta: conta soprattutto quanto è alto il carico, i secondi sono una scelta pratica. Con dolore al tendine non è una terapia.', fonte: 'scelta' },
  controllo: { id: 'controllo', label: 'Core e controllo', dose: { sets: 3, durationMin: 15, durationMax: 40, rpe: null, restSec: 45 }, nota: 'Posizione pulita e respiro regolare: si allunga la tenuta solo finché la posizione regge.', fonte: 'scelta' },
};

// Solo le tenute vere: trasporti, slittino, mobilità, equilibrio e condizionamento hanno altri scopi.
const PER_ESERCIZIO = {
  iso_split_squat: { scopi: ['massa', 'forza'], posizioni: AFFONDO },
  iso_calf_hold: { scopi: ['tendine', 'forza'], posizioni: PUNTE },
  side_plank: { scopi: ['controllo'], posizioni: ['Ginocchia a terra', 'Gambe tese', 'Gamba sopra sollevata'] },
  copenhagen_plank: { scopi: ['controllo'], posizioni: ['Leva corta (ginocchio)', 'Leva lunga (caviglia)'] },
  plank: { scopi: ['controllo'], posizioni: ['Ginocchia a terra', 'Gambe tese', 'Gomiti avanti'] },
  hollow_hold: { scopi: ['controllo'], posizioni: ['Ginocchia piegate', 'Gambe tese'] },
};
export const eTenuta = (ex) => !!ex && Object.hasOwn(PER_ESERCIZIO, ex.id);
export const scopiPer = (ex) => (eTenuta(ex) ? PER_ESERCIZIO[ex.id].scopi.map((k) => ({ ...SCOPI_TENUTA[k], posizioni: PER_ESERCIZIO[ex.id].posizioni })) : []);
export const dosePerScopo = (scopo) => (SCOPI_TENUTA[scopo] ? { ...SCOPI_TENUTA[scopo].dose } : null);

// I campi da conservare quando una prescrizione si ricostruisce (importazione, risposta di Claude).
export function campiTenuta(e) {
  const t = e?.tenuta;
  if (!t || typeof t !== 'object' || !Object.hasOwn(SCOPI_TENUTA, t.scopo)) return {};
  const posizione = typeof t.posizione === 'string' ? t.posizione.trim().slice(0, LUNGHEZZA) : '';
  return { tenuta: { scopo: t.scopo, ...(posizione ? { posizione } : {}) } };
}
export const posizioneDi = (pe) => pe?.tenuta?.posizione || '';
