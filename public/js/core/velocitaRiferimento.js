// Quanto è veloce di solito un bilanciere a ogni percentuale del massimale: valori medi pubblicati, uno per esercizio, con la fonte.
// Servono SOLO da orientamento finché non ci sono le proprie misure: tra una persona e l'altra la velocità cambia parecchio (Thompson 2021
// sconsiglia le zone uguali per tutti), quindi da soli non decidono mai un cambio di peso (core/consiglioVelocita.js).
// Dove non esistono valori affidabili l'esercizio non è in tabella e il confronto è solo con sé stessi. Dati puri.

// `punti`: [percentuale del massimale, metri al secondo] della ripetizione più veloce. `misura`: velocità media, o massima nelle girate.
const TABELLE = {
  squat: { misura: 'media', fonte: 'Thompson 2025', punti: [[40, 1.03], [50, 0.92], [60, 0.81], [65, 0.74], [70, 0.68], [75, 0.6], [80, 0.53], [85, 0.46], [90, 0.37], [95, 0.29], [100, 0.24]] },
  // media delle due colonne dello studio
  stacco: { misura: 'media', fonte: 'Thompson 2025', punti: [[40, 1.02], [50, 0.91], [60, 0.79], [65, 0.73], [70, 0.67], [75, 0.61], [80, 0.55], [85, 0.48], [90, 0.42], [95, 0.36], [100, 0.29]] },
  // lo stacco sumo è più lento di circa 0,05 m/s fino al 90%, uguale al massimale
  sumo: { misura: 'media', fonte: 'Thompson 2025, corretto con Kasovic 2019', punti: [[60, 0.74], [65, 0.68], [70, 0.62], [75, 0.56], [80, 0.5], [85, 0.43], [90, 0.38], [95, 0.34], [100, 0.29]] },
  trapBar: { misura: 'media', fonte: 'Gantois 2023', punti: [[60, 0.86], [65, 0.78], [70, 0.71], [75, 0.64], [80, 0.57], [85, 0.5], [90, 0.43], [95, 0.36], [100, 0.29]] },
  // media delle tre colonne dello studio
  panca: { misura: 'media', fonte: 'Thompson 2025', punti: [[40, 1.08], [50, 0.93], [60, 0.77], [65, 0.7], [70, 0.62], [75, 0.55], [80, 0.47], [85, 0.39], [90, 0.31], [95, 0.24], [100, 0.16]] },
  spalle: { misura: 'media', fonte: 'Thompson 2025', punti: [[40, 1.15], [50, 0.98], [60, 0.82], [65, 0.74], [70, 0.66], [75, 0.58], [80, 0.5], [85, 0.43], [90, 0.35], [95, 0.27], [100, 0.19]] },
  rematore: { misura: 'media', fonte: 'Thompson 2025', punti: [[40, 1.28], [50, 1.22], [60, 1.08], [70, 0.97], [80, 0.83], [90, 0.74], [100, 0.63]] },
  girata: { misura: 'picco', fonte: 'Weakley 2026', punti: [[20, 2.35], [40, 2.2], [60, 2.03], [80, 1.8], [90, 1.69]] },
};
const DI = {
  back_squat: 'squat', front_squat: 'squat', deadlift: 'stacco', sumo_deadlift: 'sumo', trap_bar_deadlift: 'trapBar', barbell_bench_press: 'panca',
  overhead_press: 'spalle', barbell_row: 'rematore', hang_power_clean: 'girata',
};

export const riferimentoVelocita = (exerciseId) => TABELLE[DI[exerciseId]] || null;
export const ESERCIZI_CON_RIFERIMENTO = Object.keys(DI);

// La velocità media pubblicata a una percentuale del massimale; fuori dalla tabella vale il punto più vicino.
export function velocitaAttesa(rif, pct) {
  const t = rif.punti;
  if (pct <= t[0][0]) return t[0][1];
  const i = t.findIndex(([x]) => x >= pct);
  if (i < 0) return t.at(-1)[1];
  const [[x0, y0], [x1, y1]] = [t[i - 1], t[i]];
  return y0 + ((y1 - y0) * (pct - x0)) / (x1 - x0);
}
