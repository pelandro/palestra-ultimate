// Come proporre gli esercizi del nucleo (quelli scelti dai documenti di partenza) e quale ruolo hanno in una scheda.
// Dati puri, nello stesso formato di catalogoGenerale.js, così tutto il catalogo ha le stesse informazioni.
//
// PROPOSTA: valori di PARTENZA, orientativi e modificabili; non sono la prescrizione personale (quella dipende da profilo,
// storico, fase e calendario). `fonte` dice da dove viene il numero:
//   'documento'   cade dentro una fascia riportata da docs/kit/01 (punto MB indicato nella nota)
//   'orientativo' scelta prudente dell'app dove il documento non dà fasce: da verificare con chi segue l'atleta
// Per gli esercizi unilaterali le serie sono PER LATO. RPE assente dove non ha senso: salti e lanci si fanno con la massima
// intenzione e senza cedimento (il documento non chiede di misurare la velocità: l'app non finge di farlo), mobilità e tenute
// di pura qualità non hanno uno sforzo da graduare.
//
// RUOLO (continuità della scheda):
//   principale   esercizi fondamentali di forza: restano stabili tra le settimane, si cambiano solo per un motivo documentato
//   potenza      salti, lanci e derivati olimpici: stabili, si progrediscono per fasi (da semplice a complesso)
//   prevenzione  robustezza e prevenzione degli infortuni: servono con costanza, non per varietà
//   complementare  accessori, varianti, core, condizionamento: possono variare di più, sempre con un motivo
//   mobilita     preparazione e mobilità: libera

const P = (sets, repsMin, repsMax, rpe, restSec, fonte, nota) => ({ sets, repsMin, repsMax, rpe, restSec, fonte, nota });
const T = (sets, durationMin, durationMax, rpe, restSec, fonte, nota) => ({ sets, durationMin, durationMax, rpe, restSec, fonte, nota });
const DOC = 'documento';
const ORI = 'orientativo';

export const PROPOSTE_NUCLEO = {
  // ---- forza degli arti inferiori
  back_squat: P(4, 3, 6, 8, 180, DOC, 'Forza principale: dopo salti e potenza, prima del lavoro su una gamba. Il documento riporta 3–5 serie da 3–6 ripetizioni (MB6); RPE 8 = circa 2 ripetizioni in riserva.'),
  front_squat: P(3, 3, 6, 8, 180, DOC, 'Alternativa o variante del back squat, con la stessa fascia (MB6). Chiede più mobilità: parti leggero.'),
  goblet_squat: P(3, 8, 12, 7, 90, ORI, 'Versione base per imparare lo squat e arrivare ai carichi pesanti. Il documento non dà una fascia per questa variante: valore orientativo.'),
  trap_bar_deadlift: P(4, 3, 5, 8, 180, DOC, 'Forza principale di anca e gambe, in alternativa o in aggiunta allo squat (MB6: catena posteriore 3–5 × 3–6).'),
  deadlift: P(3, 3, 5, 8, 180, DOC, 'Forza principale per chi ha già la tecnica: poche serie, mai a cedimento (MB6: catena posteriore 3–5 × 3–6).'),
  rdl: P(3, 5, 6, 7, 120, DOC, 'Catena posteriore dopo la forza principale; con RPE 7 resta una riserva di circa 3 ripetizioni (MB6: catena posteriore 3–5 × 3–6).'),
  hip_thrust: P(3, 6, 10, 8, 120, ORI, 'Complemento per i glutei, non sostituisce squat e stacchi (MB5). Il documento non dà una fascia: valore orientativo.'),
  bulgarian_split_squat: P(3, 5, 8, 8, 120, DOC, 'Forza su una gamba, dopo la forza principale. Serie per lato (MB6: 3–4 serie da 5–8 ripetizioni per gamba).'),
  walking_lunge: P(3, 6, 10, 7, 90, ORI, 'Forza e controllo su una gamba con più ripetizioni. Serie per lato; il documento non dà una fascia per questa variante.'),
  reverse_lunge: P(3, 6, 10, 7, 90, ORI, 'Affondo semplice per chi comincia il lavoro su una gamba. Serie per lato; valore orientativo.'),
  lateral_step_up: P(3, 6, 10, 7, 90, DOC, 'Forza nel piano laterale, serie per lato (MB6: lavoro laterale circa 3 × 6–10).'),
  single_leg_rdl: P(3, 6, 10, 7, 90, DOC, 'Controllo dell\'anca e catena posteriore su una gamba, serie per lato (MB6: circa 3 × 6–10).'),
  lateral_lunge: P(3, 6, 10, 7, 90, DOC, 'Forza nel piano laterale, serie per lato (MB6: lavoro laterale circa 3 × 6–10).'),
  cossack_squat: P(3, 6, 10, 7, 90, DOC, 'Forza e mobilità laterali, serie per lato (MB6: lavoro laterale circa 3 × 6–10). Parti a corpo libero.'),
  standing_calf_raise: P(3, 8, 15, 8, 60, DOC, 'Polpacci a fine seduta, dopo i lavori principali (MB6: circa 3 × 8–15).'),
  single_leg_calf_raise: P(3, 8, 15, 8, 60, DOC, 'Polpaccio su una gamba, serie per lato (MB6: circa 3 × 8–15). Utile per la robustezza del piede e della caviglia.'),
  // ---- spinta e tirata
  db_bench_press: P(3, 6, 10, 8, 120, ORI, 'Spinta orizzontale per la parte alta del corpo, dopo la potenza. Il documento non dà una fascia: valore orientativo.'),
  push_up: P(3, 8, 15, 8, 90, ORI, 'Spinta a corpo libero: si fa fermandosi con 2 ripetizioni in riserva. Valore orientativo.'),
  landmine_press: P(3, 6, 10, 7, 90, ORI, 'Spinta inclinata, serie per lato, buona per la spalla se tollerata (MB15). Valore orientativo.'),
  db_shoulder_press: P(3, 6, 10, 8, 120, ORI, 'Spinta verticale con manubri, solo se la spalla la tollera. Valore orientativo.'),
  pull_up: P(3, 4, 8, 8, 150, ORI, 'Tirata verticale principale per la parte alta del corpo. Se non arrivi a 4 ripetizioni usa una versione assistita. Valore orientativo.'),
  lat_pulldown: P(3, 8, 12, 7, 90, ORI, 'Tirata verticale guidata, alternativa alle trazioni. Valore orientativo.'),
  chest_supported_row: P(3, 6, 10, 8, 120, ORI, 'Tirata orizzontale con il petto appoggiato: protegge la schiena. Valore orientativo.'),
  one_arm_db_row: P(3, 8, 10, 7, 90, ORI, 'Tirata orizzontale a un braccio, serie per lato. Valore orientativo.'),
  face_pull: P(3, 12, 20, 7, 60, DOC, 'Spalla e scapole a fine seduta, con carico leggero (MB15: circa 3 × 12–20).'),
  // ---- salti e pliometria (poche ripetizioni, massima qualità)
  cmj: P(3, 3, 3, null, 120, DOC, 'Salto verticale: dopo il riscaldamento e prima del lavoro pesante, con la massima intenzione. Il documento riporta 3–5 serie da 2–4 salti (MB8): parti dal basso.'),
  squat_jump: P(3, 3, 3, null, 120, DOC, 'Salto partendo da fermo in squat: qualità prima del lavoro pesante (MB8: 3–5 serie da 2–4 salti).'),
  box_jump: P(3, 3, 3, null, 120, DOC, 'Salto su cassone per la potenza verticale, con atterraggio morbido (MB8: 3–5 serie da 2–4 salti). Scendi sempre con un passo.'),
  broad_jump: P(3, 3, 3, null, 120, DOC, 'Salto orizzontale: la direzione dell\'accelerazione. Prima del lavoro pesante (MB8: 3–5 serie da 2–4 salti).'),
  lateral_bound: P(3, 3, 5, null, 120, DOC, 'Balzo laterale con atterraggio stabile, serie per lato (MB8: 3–4 serie da 3–5 per lato).'),
  single_leg_hop_hold: P(3, 3, 5, null, 90, DOC, 'Salto e atterraggio su una gamba con tenuta, serie per lato. Allena frenata e controllo (MB8).'),
  depth_jump: P(3, 2, 3, null, 180, DOC, 'Esercizio avanzato: solo con una base di forza e buoni atterraggi. Pochissimi contatti (MB8: poca pliometria ad alta intensità).'),
  // ---- potenza
  trap_bar_jump: P(3, 3, 3, null, 150, DOC, 'Potenza dell\'anca con carico leggero: massima velocità, nessun cedimento (MB8: 3–5 serie da 2–4 ripetizioni).'),
  kb_swing: P(3, 5, 8, 7, 90, ORI, 'Potenza dell\'anca con kettlebell, anche per iniziare. Fermati quando cala la velocità. Al massimo 24 ripetizioni in tutto, come per la potenza nella position stand ACSM 2026 (MB32). Valore orientativo.'),
  medball_rotational_throw: P(3, 3, 6, null, 90, DOC, 'Potenza rotazionale, serie per lato: lanci veloci con poche ripetizioni (MB11: rotazione 3–5 serie da 3–6 per lato).'),
  medball_scoop_toss: P(3, 3, 5, null, 90, DOC, 'Lancio dal basso verso l\'alto e in avanti, serie per lato: potenza dell\'anca e del tronco (MB8).'),
  hang_power_clean: P(4, 2, 3, 7, 150, ORI, 'Derivato olimpico: serve una buona tecnica e non è indispensabile (MB5). Poche ripetizioni, mai a cedimento.'),
  // ---- core
  pallof_press: P(3, 8, 12, 7, 60, DOC, 'Anti-rotazione del tronco, serie per lato (MB11: 3 serie da 8–12 per lato).'),
  dead_bug: P(3, 6, 12, null, 60, DOC, 'Anti-estensione: movimento lento e controllato, schiena aderente al pavimento (MB11: 3 serie da 6–12).'),
  bird_dog: P(3, 6, 10, null, 45, ORI, 'Anti-rotazione a corpo libero: stabilità prima della forza. Valore orientativo.'),
  side_plank: T(3, 20, 40, null, 45, DOC, 'Anti-flessione laterale, serie per lato (MB11: 3 serie da 20–45 secondi).'),
  ab_rollout: P(3, 6, 10, 8, 90, DOC, 'Anti-estensione avanzata: ferma la serie quando la zona lombare cede (MB11: 3 serie da 6–12).'),
  suitcase_carry: T(3, 20, 40, 7, 60, DOC, 'Trasporto con un peso solo, serie per lato: anti-flessione laterale (MB11: 3 serie da 20–45 secondi).'),
  farmer_carry: T(3, 20, 40, 7, 60, DOC, 'Trasporto con due pesi: presa, spalle e tronco (MB11). Cammina eretto, passi corti.'),
  cable_chop: P(3, 8, 12, 7, 60, ORI, 'Rotazione controllata del tronco, serie per lato. Valore orientativo.'),
  landmine_rotation: P(3, 6, 10, 7, 60, ORI, 'Rotazione del tronco con il landmine, serie per lato. Valore orientativo.'),
  hanging_knee_raise: P(3, 8, 12, 8, 60, ORI, 'Controllo del tronco appeso alla sbarra: niente slancio. Valore orientativo.'),
  // ---- prevenzione e robustezza
  nordic_curl: P(3, 4, 8, 8, 120, DOC, 'Robustezza degli ischiocrurali: scendi lentamente e fermati se senti dolore (MB13: 3 serie da 4–8). Parti da poche ripetizioni.'),
  leg_curl: P(3, 8, 12, 8, 90, ORI, 'Ischiocrurali alla macchina: alternativa o preparazione al nordic curl. Valore orientativo.'),
  copenhagen_plank: T(3, 20, 40, null, 60, DOC, 'Adduttori in isometria, serie per lato (MB15: 3 serie da 20–40 secondi). Parti con la leva corta.'),
  copenhagen_adduction: P(2, 8, 15, 7, 60, DOC, 'Adduttori con movimento, serie per lato (MB15: 2–3 serie da 8–15).'),
  band_external_rotation: P(2, 12, 20, 7, 45, DOC, 'Cuffia dei rotatori con elastico, serie per lato (MB15: 2–3 serie da 12–20). Carico leggero.'),
  prone_ytw: P(2, 10, 15, null, 45, DOC, 'Stabilità della spalla e delle scapole a corpo libero (MB11: 2–3 serie da 10–15).'),
  serratus_wall_slide: P(2, 10, 15, null, 45, DOC, 'Stabilità scapolare contro il muro (MB11: 2–3 serie da 10–15).'),
  pushup_plus: P(2, 10, 15, 7, 45, DOC, 'Stabilità scapolare nel piegamento con spinta finale (MB11: 2–3 serie da 10–15).'),
  step_down_controlled: P(3, 6, 10, 7, 60, ORI, 'Controllo del ginocchio in discesa da un gradino, serie per lato. Valore orientativo.'),
  // ---- mobilità e condizionamento
  hip_9090: P(2, 6, 8, null, 30, ORI, 'Mobilità dell\'anca da fare nel riscaldamento (MB15). Senza sforzo: muoviti nel range comodo.'),
  deep_squat_hold: T(2, 30, 60, null, 30, ORI, 'Mobilità in squat profondo nel riscaldamento (MB15). Se senti dolore al ginocchio esci dalla posizione.'),
  sled_push: T(4, 10, 20, 8, 90, ORI, 'Condizionamento: solo se serve e senza sostituire forza e potenza (MB16). Valore orientativo.'),
};

export const RUOLI_NUCLEO = {
  back_squat: 'principale', front_squat: 'principale', trap_bar_deadlift: 'principale', deadlift: 'principale', rdl: 'principale', bulgarian_split_squat: 'principale', pull_up: 'principale',
  cmj: 'potenza', squat_jump: 'potenza', box_jump: 'potenza', broad_jump: 'potenza', lateral_bound: 'potenza', single_leg_hop_hold: 'potenza', depth_jump: 'potenza',
  trap_bar_jump: 'potenza', kb_swing: 'potenza', medball_rotational_throw: 'potenza', medball_scoop_toss: 'potenza', hang_power_clean: 'potenza',
  nordic_curl: 'prevenzione', copenhagen_plank: 'prevenzione', copenhagen_adduction: 'prevenzione', band_external_rotation: 'prevenzione', face_pull: 'prevenzione',
  prone_ytw: 'prevenzione', serratus_wall_slide: 'prevenzione', pushup_plus: 'prevenzione', step_down_controlled: 'prevenzione', single_leg_calf_raise: 'prevenzione', standing_calf_raise: 'prevenzione',
  hip_9090: 'mobilita', deep_squat_hold: 'mobilita',
};

// Ruolo di un esercizio senza una voce esplicita: dalla categoria (gli esercizi generali sono complementari
// alla preparazione specifica, salvo prevenzione e mobilità).
export const ruoloPredefinito = (categoria) => (categoria === 'prevenzione' ? 'prevenzione' : categoria === 'mobilita' ? 'mobilita' : categoria === 'potenza' || categoria === 'pliometria' ? 'potenza' : 'complementare');

export const RUOLI = { principale: 'Principale', potenza: 'Potenza', prevenzione: 'Prevenzione', complementare: 'Complementare', mobilita: 'Mobilità' };
// I ruoli per cui la continuità è la regola: si cambiano solo con un motivo documentato.
export const RUOLI_CONTINUI = ['principale', 'potenza', 'prevenzione'];
