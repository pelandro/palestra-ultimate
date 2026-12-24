// Che cosa la persona riesce davvero a fare (0.53): serie per muscolo e sedute delle ultime settimane complete. Si calcola
// sempre dalle sedute svolte e non si salva mai. Serve a non far saltare di colpo il volume di una scheda nuova e a proporre 5
// o 6 sedute solo a chi ne sostiene già 4. È una descrizione del passato, non un limite di sicurezza né una capacità di recupero.
// Dati puri.
import { muscoliSvolti } from './muscoli.js';
import { volumeSvolto } from './volume.js';
import { addDays, weekStart } from './dates.js';
import { p } from './parametri.js';

export const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return !s.length ? 0 : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (n) => Math.round(n * 10) / 10;

// {settimane, sedute, serie, muscoli} oppure null se le settimane con lavoro svolto sono troppo poche per concludere.
// `sedute`, `serie` e `muscoli` sono mediane sulle ultime `sostenuto.settimane` settimane complete (la settimana in corso non
// conta). Per le sedute contano anche le settimane vuote: la costanza è fatta anche di quelle.
export function volumeSostenuto(workouts, exMap, today) {
  const corrente = weekStart(today);
  const n = p('sostenuto.settimane');
  const settimane = Array.from({ length: n }, (_, i) => {
    const from = addDays(corrente, -7 * (n - i));
    const v = volumeSvolto(workouts, exMap, from);
    return { sedute: v.sedute, serie: v.serie, muscoli: muscoliSvolti(workouts, exMap, from, addDays(from, 6)).muscoli };
  });
  const attive = settimane.filter((s) => s.sedute > 0);
  if (attive.length < p('sostenuto.minSettimane')) return null;
  const chiavi = [...new Set(attive.flatMap((s) => Object.keys(s.muscoli)))];
  return {
    settimane: attive.length,
    sedute: mediana(settimane.map((s) => s.sedute)),
    serie: r1(mediana(attive.map((s) => s.serie))),
    muscoli: Object.fromEntries(chiavi.map((m) => [m, r1(mediana(attive.map((s) => s.muscoli[m] || 0)))])),
  };
}
