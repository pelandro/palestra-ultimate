import { righePreviste } from './calc.js';
import { statoAttrezzatura } from './elenco.js';
import { normalizza } from './superset.js';
import { controlliVolume } from './volume.js';

// Somma solo i tempi quantificabili: lavoro a tempo e recuperi espliciti tra serie.
export function tempoMinimoSeduta(seduta, exMap) {
  const { exercises } = normalizza(seduta.exercises, exMap);
  const dati = exercises.map((pe) => {
    const ex = exMap.get(pe.exerciseId);
    if (!ex) return { serie: 0, lavoro: 0, recupero: 0 };
    const righe = righePreviste(pe, ex.laterality);
    const serie = pe.perLato && ex.laterality === 'unilaterale' ? pe.sets : righe;
    const aTempo = ex.measure === 'time' || ex.measure === 'kg_time';
    return { serie, lavoro: aTempo ? righe * (pe.durationMin ?? pe.durationMax ?? 0) : 0, recupero: pe.restSec ?? 0 };
  });
  let secondi = dati.reduce((somma, x) => somma + x.lavoro, 0);
  for (let i = 0; i < dati.length; i++) {
    const a = dati[i];
    const b = exercises[i + 1]?.abbinato ? dati[i + 1] : null;
    if (!b) {
      secondi += Math.max(0, a.serie - 1) * a.recupero;
      continue;
    }
    const comuni = Math.min(a.serie, b.serie);
    const rimaste = Math.abs(a.serie - b.serie);
    const recuperiComuni = rimaste ? comuni : Math.max(0, comuni - 1);
    secondi += recuperiComuni * Math.max(a.recupero, b.recupero);
    secondi += Math.max(0, rimaste - 1) * (a.serie > b.serie ? a.recupero : b.recupero);
    i++;
  }
  return secondi;
}

export function controlliProgramma({ version, exMap, profile = {}, settimane = [] }) {
  const out = [];
  const sessions = version.sessions || [];
  const giorni = new Set(sessions.flatMap((s) => s.weekdays || []));
  const disponibili = profile.giorniSettimana === '' ? null : Number(profile.giorniSettimana ?? NaN);
  const minuti = Number(profile.minutiSeduta);
  const rotazioni = sessions.filter((s) => !s.weekdays?.length).length;
  if (Number.isInteger(disponibili) && disponibili >= 0 && giorni.size > disponibili) out.push({
    livello: 'attenzione', testo: `La scheda usa ${giorni.size} giorni diversi, ma ne hai indicati ${disponibili} a settimana.`,
    perche: 'Confronta i giorni fissati con la tua disponibilità.',
  });
  if (rotazioni) out.push({
    livello: 'info', testo: 'Alcune sedute non hanno un giorno assegnato.',
    perche: 'Puoi ruotarle liberamente. Il calendario e il confronto con la disponibilità considerano soltanto i giorni fissati.',
  });
  for (const s of sessions) {
    const visti = new Set();
    for (const pe of s.exercises) {
      const ex = exMap.get(pe.exerciseId);
      const nome = ex?.name || pe.exerciseId;
      if (visti.has(pe.exerciseId)) out.push({
        livello: 'info', testo: `«${s.name}»: ${nome} compare più volte.`, perche: 'Verifica se la ripetizione è voluta.',
      });
      visti.add(pe.exerciseId);
      if (ex && statoAttrezzatura(ex, profile.attrezzatura) === 'manca') out.push({
        livello: 'attenzione', testo: `«${s.name}»: per ${nome} manca l’attrezzatura nel profilo.`,
        perche: 'Verifica l’attrezzatura o scegli un esercizio adatto.',
      });
    }
    if (minuti > 0 && tempoMinimoSeduta(s, exMap) > minuti * 60) out.push({
      livello: 'attenzione', testo: `«${s.name}»: i tempi prescritti superano già i ${minuti} minuti disponibili.`,
      perche: 'Il calcolo comprende solo lavoro a tempo e recuperi espliciti. Serie a ripetizioni, riscaldamento e cambi di esercizio richiedono altro tempo.',
    });
  }
  return [...out, ...controlliVolume({ version, exMap, settimane })];
}
