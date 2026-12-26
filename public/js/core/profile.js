// Profilo atleta: campi predisposti ma VUOTI. Nessun valore inventato né predefinito.
// 0.19.0: campi strutturati facoltativi (priorità, giorni di campo e di partita, esercizi da evitare) che il motore delle
// prescrizioni, il controllo della scheda e la creazione guidata possono leggere; i testi liberi restano.
// I profili salvati prima non li hanno: valgono come vuoti (nessun cambio di formato).
import { ATTREZZI } from './catalog.js';
import { p } from './parametri.js';

// Priorità di allenamento che l'app sa usare (al massimo PRIORITA_MAX). Sono capacità complementari, non alternative:
// sceglierne alcune dice dove mettere più serie e più frequenza, non che le altre spariscano.
export const PRIORITA = {
  forza: 'Forza',
  potenza: 'Salti e potenza',
  velocita: 'Accelerazione e velocità',
  frenata: 'Frenate e cambi di direzione',
  resistenza: 'Resistenza nel gioco (sprint ripetuti)',
  prevenzione: 'Robustezza e prevenzione',
  massa: 'Massa muscolare',
  mobilita: 'Mobilità',
};
export const PRIORITA_MAX = 3;

// 0.24.0: lavori che l'atleta fa già altrove (sprint in campo, mobilità e riscaldamento per conto suo). Non si propongono né
// nella creazione guidata né nella richiesta a Claude, e non contano come «priorità non allenata». È una dichiarazione
// dell'utente, mai dedotta: senza di essa l'app propone tutto come prima.
export const FATTO_ALTROVE = {
  sprint: 'Sprint e sprint ripetuti (li faccio già in campo)',
  mobilita: 'Mobilità e riscaldamento (li faccio già per conto mio)',
};
// Priorità che, se il lavoro è fatto altrove, non cercano più esercizi in palestra.
export const PRIORITA_ALTROVE = { sprint: ['velocita', 'resistenza'], mobilita: ['mobilita'] };
const chiaviAltrove = (profilo) => (Array.isArray(profilo?.fattoAltrove) ? profilo.fattoAltrove : []).filter((k) => k in FATTO_ALTROVE);
// L'esercizio è tra quelli che l'atleta dice di fare già altrove? (sprint: accelerazione e sprint ripetuti; mobilità: la categoria)
export function giaFattoAltrove(esercizio, chiavi = []) {
  const c = Array.isArray(chiavi) ? chiavi : chiaviAltrove(chiavi);
  if (!esercizio || !c.length) return false;
  if (c.includes('sprint') && (esercizio.pattern === 'sprint' || esercizio.id === 'repeated_sprint')) return true;
  return c.includes('mobilita') && esercizio.categoria === 'mobilita';
}
// Priorità già servite altrove (per non segnalarle come «non allenate» in palestra).
export const prioritaAltrove = (profilo) => new Set(chiaviAltrove(profilo).flatMap((k) => PRIORITA_ALTROVE[k] || []));
export const EVITATI_MAX = 40;

// 0.20.0: obiettivi (uno primario e fino a due secondari), sport praticato, familiarità con RPE/RIR, giorni disponibili e
// zone delicate. Ognuno cambia una decisione del motore di creazione (core/obiettivi.js, core/generatore.js); ciò che non
// cambierebbe nulla non si chiede (per esempio il sesso: con lo stesso programma gli adattamenti sono simili, MB48).
// Le scelte a tendina salvano il testo mostrato (come l'esperienza); gli elenchi salvano le chiavi.
export const OBIETTIVI_SECONDARI = {
  forza: 'Forza', massa: 'Massa muscolare', atletismo: 'Potenza e velocità', sport: 'Prestazione nello sport', forma: 'Forma fisica generale',
};
export const SECONDARI_MAX = 2;
export const ESERCIZI_OBIETTIVO_MAX = p('dose.eserciziObiettivo');
export const ZONE_DELICATE = {
  spalla: 'Spalla', gomito: 'Gomito o polso', schiena: 'Schiena bassa', anca: 'Anca o inguine', ginocchio: 'Ginocchio', caviglia: 'Caviglia o piede',
};

// 0.64: muscoli da far crescere (più serie) e da mantenere (meno, a parità di carico). Solo quelli che il motore sa allenare a parte.
export const MUSCOLI_CRESCITA = {
  quadricipiti: 'Quadricipiti', glutei: 'Glutei', ischiocrurali: 'Ischiocrurali', polpacci: 'Polpacci', petto: 'Petto', dorsali: 'Dorsali', spalle: 'Spalle', bicipiti: 'Bicipiti', tricipiti: 'Tricipiti',
};
export const MUSCOLI_MAX = p('priorita.muscoliMax');

export const PROFILE_FIELDS = [
  { group: 'Dati di base', items: [
    { key: 'nome', label: 'Nome o soprannome', type: 'text' },
    { key: 'eta', label: 'Età', type: 'number', unit: 'anni', min: 10, max: 99, int: true },
    { key: 'altezzaCm', label: 'Altezza', type: 'number', unit: 'cm', min: 100, max: 230, int: true },
    { key: 'pesoKg', label: 'Peso corporeo', type: 'number', unit: 'kg', min: 30, max: 250, step: 0.1, dec: 1 },
  ] },
  { group: 'Esperienza', items: [
    { key: 'esperienzaPalestra', label: 'Esperienza in palestra', type: 'select', options: ['', 'Nessuna o quasi', 'Meno di 1 anno', '1–3 anni', 'Più di 3 anni'] },
    { key: 'familiaritaRpe', label: 'Usi RPE o ripetizioni in riserva?', type: 'select', options: ['', 'Sì, abitualmente', 'Un po\'', 'No'], hint: 'RPE: quanto è stata dura una serie da 1 a 10; ripetizioni in riserva: quante ne avresti fatte ancora. Se non li usi, la scheda si regola sulle ripetizioni.' },
    { key: 'livelloTecnico', label: 'Livello tecnico degli esercizi', type: 'textarea', hint: 'Quali esercizi sai eseguire bene, quali vuoi imparare.' },
  ] },
  { group: 'Sport', items: [
    { key: 'sport', label: 'Sport praticato', type: 'select', options: ['', 'Ultimate', 'Altro sport con corsa, salti e cambi di direzione', 'Sport senza corsa né salti', 'Nessuno sport'], hint: 'Decide se la scheda comprende salti, frenate, sprint e la prevenzione per chi corre.' },
    { key: 'ruoli', label: 'Ruolo o ruoli', type: 'text', hint: 'Per esempio handler, cutter, difesa.' },
    { key: 'caratteristiche', label: 'Caratteristiche di gioco', type: 'textarea' },
    { key: 'fattoAltrove', label: 'Lavori che fai già altrove', type: 'multi', options: FATTO_ALTROVE, hint: 'Facoltativo: sprint in campo, mobilità e riscaldamento per conto tuo. La scheda non li inserisce e non li conta nel tempo.' },
    { key: 'faseStagione', label: 'Fase della stagione', type: 'select', options: ['', 'Fuori stagione', 'Preparazione', 'In stagione', 'Pausa o recupero'] },
    { key: 'mesiStagione', label: 'Mesi in cui giochi le gare', type: 'months', hint: 'Facoltativo: i mesi di campionato e tornei. Se non indichi la fase, l\'app la stima da qui (e prima dalle gare in calendario).' },
  ] },
  { group: 'Obiettivi e disponibilità', items: [
    { key: 'obiettivoPrimario', label: 'Obiettivo principale', type: 'select', options: ['', 'Forza', 'Massa muscolare', 'Potenza e velocità', 'Prestazione nello sport', 'Forma fisica generale'], hint: 'Decide volume, ripetizioni, sforzo e recuperi della scheda.' },
    { key: 'obiettiviSecondari', label: 'Obiettivi secondari (fino a 2)', type: 'multi', options: OBIETTIVI_SECONDARI, max: SECONDARI_MAX },
    { key: 'priorita', label: 'Priorità (fino a 3)', type: 'priorities', hint: 'Dove mettere più lavoro. Le altre capacità restano, con meno serie.' },
    { key: 'muscoliCrescere', label: `Muscoli da far crescere (fino a ${MUSCOLI_MAX})`, type: 'multi', options: MUSCOLI_CRESCITA, max: MUSCOLI_MAX, hint: 'Facoltativo: ricevono più serie, anche in stagione se ci stanno. Il tempo viene dagli altri muscoli: la bozza dice quanto.' },
    { key: 'muscoliMantenere', label: 'Muscoli che basta mantenere', type: 'multi', options: MUSCOLI_CRESCITA, hint: 'Facoltativo: poche serie, con carichi che restano alti. Sono i primi a cedere tempo.' },
    { key: 'eserciziObiettivo', label: 'Esercizi obiettivo (fino a 2)', type: 'exercises', max: ESERCIZI_OBIETTIVO_MAX, togliDa: 'dagli esercizi obiettivo', titoloScelta: 'Esercizio obiettivo', hint: 'Facoltativo: gli esercizi in cui vuoi migliorare di più (per esempio la panca). La creazione guidata li mette per primi e in due sedute.' },
    { key: 'obiettivi', label: 'Obiettivi in parole', type: 'textarea' },
    { key: 'giorniSettimana', label: 'Giorni di palestra a settimana', type: 'number', min: 0, max: 7, int: true },
    { key: 'minutiSeduta', label: 'Durata massima di una seduta', type: 'number', unit: 'min', min: 10, max: 240, int: true },
    { key: 'giorniDisponibili', label: 'Giorni in cui puoi andare in palestra', type: 'weekdays' },
    { key: 'attrezzatura', label: 'Attrezzatura disponibile', type: 'equipment' },
    { key: 'giorniCampo', label: 'Giorni di allenamento di Ultimate', type: 'weekdays', hint: 'Allenamenti in campo abituali: servono a non mettere gambe pesanti o salti il giorno prima.' },
    { key: 'giorniPartita', label: 'Giorni di partita abituali', type: 'weekdays', hint: 'Partite di campionato o amichevoli ricorrenti. Tornei e partite singole si segnano nel calendario.' },
  ] },
  { group: 'Limitazioni (facoltativo)', items: [
    { key: 'limitazioni', label: 'Limitazioni, esercizi non tollerati, infortuni passati', type: 'textarea', hint: 'Solo se vuoi inserirli. L\'app non fa diagnosi né propone riabilitazione.' },
    { key: 'zoneDelicate', label: 'Zone delicate', type: 'multi', options: ZONE_DELICATE, hint: 'Facoltativo e senza diagnosi: la creazione guidata segnala gli esercizi della bozza che caricano molto quelle zone, così decidi tu (anche con chi ti segue).' },
    { key: 'eserciziEvitati', label: 'Esercizi da evitare', type: 'exercises', hint: 'Non verranno proposti dalla creazione guidata né tra le alternative. Restano nel catalogo e puoi sempre usarli a mano.' },
  ] },
  { group: 'Note', items: [
    { key: 'note', label: 'Note libere', type: 'textarea' },
  ] },
];

export const PROFILE_KEYS = PROFILE_FIELDS.flatMap((g) => g.items.map((i) => i.key));
const ARRAY_TYPES = new Set(['equipment', 'priorities', 'weekdays', 'months', 'exercises', 'multi']);
const ARRAY_KEYS = new Set(PROFILE_FIELDS.flatMap((g) => g.items.filter((i) => ARRAY_TYPES.has(i.type)).map((i) => i.key)));

export function emptyProfile() {
  const f = {};
  for (const k of PROFILE_KEYS) f[k] = ARRAY_KEYS.has(k) ? [] : '';
  return f;
}

export function diffProfile(before, after) {
  const changes = [];
  for (const k of PROFILE_KEYS) {
    const a = JSON.stringify(before[k] ?? '');
    const b = JSON.stringify(after[k] ?? '');
    if (a !== b) changes.push({ field: k, from: before[k] ?? '', to: after[k] ?? '' });
  }
  return changes;
}

export function isProfileEmpty(f) {
  return PROFILE_KEYS.every((k) => (Array.isArray(f[k]) ? f[k].length === 0 : f[k] === '' || f[k] == null));
}

// ---- Validazione (nel core: vale per qualunque schermata, importazione o strumento, non solo per i campi della pagina)
export const LIMITE_TESTO = 200; // campi di una riga
export const LIMITE_TESTO_LUNGO = 4000; // campi di più righe

const NUMERO_RE = /^\d+([.,]\d+)?$/; // niente segno, niente esponente, niente separatori delle migliaia
const fmtLimite = (f) => `da ${f.min} a ${f.max}${f.unit ? ` ${f.unit}` : ''}`;

// Un numero scritto dall'utente: «76,5», «76.5» e «76» valgono; «-5», «1e3», «abc», «76 kg» no.
// Restituisce {value} (numero o '' se vuoto) oppure {error}.
export function parseNumeroProfilo(raw, f) {
  if (raw == null || raw === '') return { value: '' };
  let v;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { error: `${f.label}: numero non valido.` };
    v = raw;
  } else {
    const t = String(raw).trim();
    if (t === '') return { value: '' };
    if (!NUMERO_RE.test(t)) return { error: `${f.label}: scrivi solo un numero${f.int ? ' intero' : ''} (per esempio ${f.int ? f.min : '76,5'}).` };
    v = Number(t.replace(',', '.'));
  }
  if (f.int && !Number.isInteger(v)) return { error: `${f.label}: serve un numero intero.` };
  if (!(v >= f.min && v <= f.max)) return { error: `${f.label}: ${fmtLimite(f)}.` };
  const dec = f.dec ?? 0;
  return { value: dec ? Math.round(v * 10 ** dec) / 10 ** dec : v };
}

// Controlla e normalizza un profilo. `errors` ha una voce per ogni campo non valido (chiave → messaggio);
// `fields` contiene i valori ripuliti (numeri veri, testi senza spazi inutili) solo se `ok`.
export function validaProfilo(fields) {
  const errors = {};
  const out = { ...emptyProfile() };
  for (const g of PROFILE_FIELDS) {
    for (const f of g.items) {
      const raw = fields[f.key];
      if (f.type === 'number') {
        const r = parseNumeroProfilo(raw, f);
        if (r.error) errors[f.key] = r.error; else out[f.key] = r.value;
      } else if (f.type === 'select') {
        const v = raw ?? '';
        if (!f.options.includes(v)) errors[f.key] = `${f.label}: scelta non valida.`; else out[f.key] = v;
      } else if (f.type === 'equipment') {
        const arr = Array.isArray(raw) ? raw : [];
        const sconosciuti = arr.filter((k) => !(k in ATTREZZI));
        if (!Array.isArray(raw) && raw != null && raw !== '') errors[f.key] = `${f.label}: elenco non valido.`;
        else if (sconosciuti.length) errors[f.key] = `${f.label}: voce non riconosciuta (${sconosciuti[0]}).`;
        else out[f.key] = [...new Set(arr)];
      } else if (f.type === 'multi') {
        const arr = raw == null || raw === '' ? [] : raw;
        if (!Array.isArray(arr)) { errors[f.key] = `${f.label}: elenco non valido.`; continue; }
        const unici = [...new Set(arr)];
        const x = unici.find((k) => !(k in f.options));
        if (x != null) errors[f.key] = `${f.label}: voce non riconosciuta (${x}).`;
        else if (f.max && unici.length > f.max) errors[f.key] = `${f.label}: al massimo ${f.max}.`;
        else out[f.key] = unici;
      } else if (f.type === 'priorities' || f.type === 'weekdays' || f.type === 'months' || f.type === 'exercises') {
        const arr = raw == null || raw === '' ? [] : raw;
        if (!Array.isArray(arr)) { errors[f.key] = `${f.label}: elenco non valido.`; continue; }
        const unici = [...new Set(arr)];
        if (f.type === 'priorities') {
          const x = unici.find((k) => !(k in PRIORITA));
          if (x != null) errors[f.key] = `${f.label}: voce non riconosciuta (${x}).`;
          else if (unici.length > PRIORITA_MAX) errors[f.key] = `${f.label}: al massimo ${PRIORITA_MAX}.`;
          else out[f.key] = unici;
        } else if (f.type === 'weekdays') {
          if (unici.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) errors[f.key] = `${f.label}: giorni da 1 (lunedì) a 7 (domenica).`;
          else out[f.key] = unici.sort((a, b) => a - b);
        } else if (f.type === 'months') {
          if (unici.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) errors[f.key] = `${f.label}: mesi da 1 (gennaio) a 12 (dicembre).`;
          else out[f.key] = unici.sort((a, b) => a - b);
        } else {
          if (unici.some((id) => typeof id !== 'string' || !id.trim() || id.length > 80)) errors[f.key] = `${f.label}: elenco non valido.`;
          else if (unici.length > (f.max || EVITATI_MAX)) errors[f.key] = `${f.label}: al massimo ${f.max || EVITATI_MAX}.`;
          else out[f.key] = unici;
        }
      } else {
        const t = String(raw ?? '').trim();
        const max = f.type === 'textarea' ? LIMITE_TESTO_LUNGO : LIMITE_TESTO;
        if (t.length > max) errors[f.key] = `${f.label}: al massimo ${max} caratteri (ora ${t.length}).`; else out[f.key] = t;
      }
    }
  }
  // lo stesso muscolo non può crescere e restare com'è: vince la crescita
  if (Array.isArray(out.muscoliMantenere)) out.muscoliMantenere = out.muscoliMantenere.filter((m) => !(out.muscoliCrescere || []).includes(m));
  const ok = Object.keys(errors).length === 0;
  return { ok, errors, fields: ok ? out : null };
}
