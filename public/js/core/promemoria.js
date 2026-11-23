// Promemoria affidabili: un file di calendario (.ics) da aprire nell'app Calendario del telefono.
// Perché non notifiche dell'app: una PWA su iPhone può mostrare notifiche solo con un server che le invia (Web Push)
// e non può programmarle da sola (nessuna notifica locale a orario). Un server qui non c'è, per scelta (nessun dato
// lascia il telefono). Il calendario del telefono invece avvisa in modo affidabile, anche con l'app chiusa.
// Il file è una copia di un momento: non si aggiorna da solo se cambi scheda o date (si può esportare di nuovo: gli
// eventi hanno un identificativo stabile e il calendario li aggiorna invece di duplicarli).
import { addDays } from './dates.js';
import { eventTitle, isActive, TIPI_EVENTO } from './eventi.js';

const CRLF = '\r\n';
const compact = (d) => d.replaceAll('-', '');

export function escapeText(s) {
  return String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// Le righe di un file iCalendar non superano i 75 byte: le più lunghe continuano nella riga dopo, con uno spazio.
export function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join(CRLF + ' ');
}

// Avvisi: «prima» = il giorno prima alle 18; «giorno» = lo stesso giorno alle 8 (eventi di tutto il giorno).
const ALLARMI = { prima: '-PT6H', giorno: 'PT8H' };

// eventi: [{ uid, title, date, endDate?, description?, alarm?: 'prima'|'giorno', repeat?: {freq: 'WEEKLY'|'DAILY', interval} }]
// `now`: istante di creazione (ISO). Tutti eventi «di tutto il giorno».
export function buildIcs(eventi, now) {
  const stamp = `${compact(now.slice(0, 10))}T${now.slice(11, 19).replaceAll(':', '')}Z`;
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Palestra Ultimate//Promemoria//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of eventi) {
    const fine = addDays(e.endDate && e.endDate > e.date ? e.endDate : e.date, 1); // la fine di un evento di tutto il giorno è il giorno dopo
    L.push('BEGIN:VEVENT', `UID:${e.uid}@palestra-ultimate`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(fine)}`, `SUMMARY:${escapeText(e.title)}`, 'TRANSP:TRANSPARENT');
    if (e.description) L.push(`DESCRIPTION:${escapeText(e.description)}`);
    if (e.repeat) L.push(`RRULE:FREQ=${e.repeat.freq};INTERVAL=${e.repeat.interval || 1}`);
    if (e.alarm && ALLARMI[e.alarm]) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.title)}`, `TRIGGER:${ALLARMI[e.alarm]}`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join(CRLF) + CRLF;
}

// Quali promemoria creare. `plan`: sedute previste (resolvePlan); `events`: attività; `opzioni`: {sedute, attivita, test, backup}.
// Niente dati personali nel file: solo nomi di sedute e attività, date e brevi frasi fisse.
export function promemoriaEventi({ plan, events, settings, today, opzioni, giorni = 28 }) {
  const out = [];
  if (opzioni.sedute) {
    for (const o of plan.items.filter((x) => x.date >= today && x.date <= addDays(today, giorni) && ['programmata', 'in_corso'].includes(x.status))) {
      out.push({ uid: `seduta-${o.key.replace(/[^A-Za-z0-9_-]+/g, '-')}`, title: `Palestra: ${o.sessionName}`, date: o.date, alarm: 'giorno', description: o.programName ? `Scheda: ${o.programName}` : '' });
    }
  }
  if (opzioni.attivita) {
    for (const e of events.filter((x) => isActive(x) && x.status === 'programmato' && x.type !== 'riposo' && (x.endDate || x.date) >= today)) {
      out.push({ uid: `attivita-${e.id}`, title: `${TIPI_EVENTO[e.type]?.breve || 'Attività'}: ${eventTitle(e)}`, date: e.date < today ? today : e.date, endDate: e.endDate, alarm: 'prima', description: e.location ? `Luogo: ${e.location}` : '' });
    }
  }
  if (opzioni.test) out.push({ uid: 'test-atletici', title: 'Ripeti i test atletici', date: addDays(today, 42), alarm: 'giorno', repeat: { freq: 'WEEKLY', interval: 6 }, description: 'Ogni 6 settimane, con lo stesso protocollo.' });
  if (opzioni.backup) out.push({ uid: 'backup-dati', title: 'Fai il backup di Palestra Ultimate', date: addDays(today, 1), alarm: 'giorno', repeat: { freq: 'WEEKLY', interval: Math.max(1, Math.round((settings.backupReminderDays || 14) / 7)) }, description: 'Profilo → Backup e dati → Esporta.' });
  return out;
}

