// Gli 8 profili di prova del progetto del motore (docs/PROGRAMMAZIONE.md, «Creazione guidata»). Persone inventate.
import { emptyProfile } from '../../public/js/core/profile.js';

const P = (x) => ({ ...emptyProfile(), ...x });
export const PROFILI = {
  'principiante massa': P({ esperienzaPalestra: 'Nessuna o quasi', obiettivoPrimario: 'Massa muscolare', sport: 'Nessuno sport', giorniSettimana: 3, minutiSeduta: 60 }),
  'intermedio forza e massa': P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Forza', obiettiviSecondari: ['massa'], sport: 'Nessuno sport', giorniSettimana: 4, minutiSeduta: 75, familiaritaRpe: 'Sì, abitualmente' }),
  ultimate: P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Prestazione nello sport', obiettiviSecondari: ['forza'], priorita: ['velocita', 'potenza', 'forza'], sport: 'Ultimate', faseStagione: 'Preparazione', giorniSettimana: 3, minutiSeduta: 70, giorniCampo: [2, 4], giorniPartita: [7] }),
  'poco tempo': P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Forma fisica generale', sport: 'Nessuno sport', giorniSettimana: 2, minutiSeduta: 35 }),
  avanzato: P({ esperienzaPalestra: 'Più di 3 anni', obiettivoPrimario: 'Forza', sport: 'Nessuno sport', giorniSettimana: 5, minutiSeduta: 90, familiaritaRpe: 'Sì, abitualmente' }),
  'massa in stallo': P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Massa muscolare', sport: 'Nessuno sport', giorniSettimana: 3, minutiSeduta: 60 }),
  'settimane variabili': P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', faseStagione: 'Preparazione', giorniSettimana: 3, minutiSeduta: 60, giorniCampo: [2, 4] }),
  'mantenimento con gare': P({ esperienzaPalestra: 'Più di 3 anni', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', faseStagione: 'In stagione', giorniSettimana: 2, minutiSeduta: 45, giorniCampo: [2, 4], giorniPartita: [6, 7] }),
};
