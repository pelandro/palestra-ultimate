// Promemoria: file di calendario (.ics) per l'app Calendario del telefono. Niente notifiche dell'app (limiti delle PWA su iOS).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs, fold, escapeText, promemoriaEventi } from '../public/js/core/promemoria.js';
import { newEvent } from '../public/js/core/eventi.js';

const NOW = '2026-11-23T08:30:15.000Z';

test('ics: struttura, fine di tutto il giorno esclusiva, avviso e ripetizione', () => {
  const ics = buildIcs([
    { uid: 'a1', title: 'Torneo: DDT', date: '2026-12-05', endDate: '2026-12-06', alarm: 'prima', description: 'Luogo: Roma, Italia' },
    { uid: 'b2', title: 'Fai il backup', date: '2026-11-24', alarm: 'giorno', repeat: { freq: 'WEEKLY', interval: 2 } },
  ], NOW);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'solo CRLF');
  assert.ok(ics.includes('UID:a1@palestra-ultimate'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261205\r\nDTEND;VALUE=DATE:20261207'), 'il 6 dicembre è incluso: la fine è il 7');
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261125'), 'un giorno solo: fine il giorno dopo');
  assert.ok(ics.includes('DESCRIPTION:Luogo: Roma\\, Italia'), 'le virgole si proteggono');
  assert.ok(ics.includes('TRIGGER:-PT6H'));
  assert.ok(ics.includes('TRIGGER:PT8H'));
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;INTERVAL=2'));
  assert.ok(ics.includes('DTSTAMP:20261123T083015Z'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
});

test('ics: testo protetto e righe lunghe spezzate a 75 byte senza rompere i caratteri', () => {
  assert.equal(escapeText('a;b,c\\d\ne'), 'a\;b\\,c\\\\d\\ne');
  const lunga = `SUMMARY:${'àèìòù€'.repeat(30)}`;
  const f = fold(lunga);
  const righe = f.split('\r\n');
  assert.ok(righe.length > 1);
  assert.ok(righe.every((r, i) => new TextEncoder().encode(r).length <= 75 + (i ? 0 : 0)));
  assert.equal(righe.map((r, i) => (i ? r.slice(1) : r)).join(''), lunga, 'rimettendo insieme le righe si riottiene il testo');
});

test('promemoria: sedute previste, attività in programma, test e backup; niente di passato né di annullato', () => {
  const plan = { items: [
    { key: 'p|s|2026-11-24', date: '2026-11-24', sessionName: 'Seduta A', programName: 'Fuori stagione', status: 'programmata' },
    { key: 'p|s|2026-11-26', date: '2026-11-26', sessionName: 'Seduta B', status: 'completata' },
    { key: 'p|s|2027-02-01', date: '2027-02-01', sessionName: 'Troppo lontana', status: 'programmata' },
  ] };
  const events = [
    { ...newEvent({ type: 'torneo', date: '2026-12-05', endDate: '2026-12-06', title: 'DDT', location: 'Roma' }, NOW) },
    { ...newEvent({ type: 'ultimate', date: '2026-11-01', title: 'passato' }, NOW) },
    { ...newEvent({ type: 'ultimate', date: '2026-12-01', title: 'annullato' }, NOW), status: 'annullato' },
    { ...newEvent({ type: 'riposo', date: '2026-11-30' }, NOW) },
  ];
  const tutto = promemoriaEventi({ plan, events, settings: { backupReminderDays: 14 }, today: '2026-11-23', opzioni: { sedute: true, attivita: true, test: true, backup: true } });
  assert.deepEqual(tutto.map((e) => e.title), ['Palestra: Seduta A', 'Torneo: DDT', 'Ripeti i test atletici', 'Fai il backup di Palestra Ultimate']);
  assert.equal(tutto.find((e) => e.uid.startsWith('attivita-')).endDate, '2026-12-06');
  assert.deepEqual(tutto.find((e) => e.uid === 'backup-dati').repeat, { freq: 'DAILY', interval: 14 });
  assert.equal(promemoriaEventi({ plan, events, settings: {}, today: '2026-11-23', opzioni: {} }).length, 0, 'senza scelte non si crea nulla');
  // gli identificativi sono stabili: esportando di nuovo il calendario aggiorna gli eventi invece di duplicarli
  const di_nuovo = promemoriaEventi({ plan, events, settings: { backupReminderDays: 14 }, today: '2026-11-23', opzioni: { sedute: true, attivita: true } });
  assert.deepEqual(di_nuovo.map((e) => e.uid), tutto.slice(0, 2).map((e) => e.uid));
  // niente dati personali: solo nomi di sedute e attività, date e frasi fisse
  const ics = buildIcs(tutto, NOW);
  assert.ok(!/@|http|\+39/i.test(ics.replace(/@palestra-ultimate/g, '')), 'nessun indirizzo, link o recapito');
});
