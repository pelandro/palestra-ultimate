// Carico registrato (session RPE × minuti): descrittivo, solo con dati inseriti dall'utente.
// Nessuna soglia, nessun allarme: le fonti non definiscono limiti validi per tutti.
import { weekStart, addDays } from './dates.js';
import { isCounted } from './calc.js';
import { loadByDay, eventDayRows, recordingMode, isActive, eventDays, eventTitle } from './eventi.js';
import { p } from './parametri.js';

export function workoutLoad(w) {
  if (!isCounted(w) || !(w.sessionRpe > 0) || !(w.durationMin > 0)) return null;
  return Math.round(w.sessionRpe * w.durationMin);
}

export function weeklyLoad(workouts, events, from, to) {
  const weeks = [];
  for (let wk = weekStart(from); wk <= to; wk = addDays(wk, 7)) weeks.push({ week: wk, gym: 0, sport: 0, gymMissing: 0, sportMissing: 0, sportStimato: false });
  const find = (d) => weeks.find((w) => d >= w.week && d <= addDays(w.week, 6));
  for (const w of workouts) {
    if (!isCounted(w) || w.date < weeks[0]?.week || w.date > to) continue;
    const row = find(w.date);
    if (!row) continue;
    const l = workoutLoad(w);
    if (l == null) row.gymMissing += 1; else row.gym += l;
  }
  for (const e of events) {
    if (!isActive(e) || e.status !== 'svolto' || e.type === 'riposo') continue;
    // il carico di ogni giorno va nella sua settimana: con la registrazione giornaliera è il dato reale di quel giorno;
    // un blocco complessivo su più giorni è ripartito in parti uguali e la settimana è segnata come «stimata»
    const parti = loadByDay(e);
    for (const x of parti) {
      if (x.date < (weeks[0]?.week || from) || x.date > to) continue;
      const row = find(x.date);
      if (!row) continue;
      row.sport += x.load;
      if (x.stimato) row.sportStimato = true;
    }
    // senza carico (o con giornate senza durata o RPE) si segnala che manca, una volta per evento, nella prima settimana interessata
    const giorni = recordingMode(e) === 'giornaliera' ? eventDayRows(e).filter((r) => r.load == null) : parti.length ? [] : eventDayRows(e).slice(0, 1);
    const primo = giorni.map((r) => r.date).find((d) => d >= (weeks[0]?.week || from) && d <= to);
    if (primo) { const row = find(primo); if (row) row.sportMissing += 1; }
  }
  return weeks;
}

// ---------------------------------------------------------------- carico recente e confronto con il «solito» dell'atleta
// Tutto descrittivo e basato sul registrato: i dati mancanti non si stimano e non penalizzano (si contano a parte), il confronto
// è con le settimane dell'atleta stesso e usa i due parametri già descritti in docs/PROGRAMMAZIONE.md (mai una soglia universale).

// Carico (RPE × minuti) tra due date incluse, per fonte: palestra, campo (Ultimate, partite, tornei), e la parte di campo che è stimata.
export function sommaCarico(workouts, events, from, to) {
  let gym = 0; let sport = 0; let stimato = 0; let gymMancanti = 0; let sportMancanti = 0;
  for (const w of workouts) {
    if (!isCounted(w) || w.date < from || w.date > to) continue;
    const l = workoutLoad(w);
    if (l == null) gymMancanti += 1; else gym += l;
  }
  for (const e of events) {
    if (!isActive(e) || e.status !== 'svolto' || e.type === 'riposo') continue;
    const parti = loadByDay(e).filter((x) => x.date >= from && x.date <= to);
    for (const x of parti) { sport += x.load; if (x.stimato) stimato += x.load; }
    if (!parti.length && eventDays(e).some((d) => d >= from && d <= to)) sportMancanti += 1; // svolto nell'intervallo, ma senza durata o sforzo
  }
  return { gym, sport, totale: gym + sport, stimato, gymMancanti, sportMancanti };
}

// Gli ultimi giorni (finestra mobile, non la settimana di calendario) e le finestre uguali che li precedono.
// `mediaSport` e `mediaTotale` ci sono solo con abbastanza periodi precedenti con carico registrato: altrimenti `null` (dato insufficiente).
export function caricoMobile({ workouts, events, today }) {
  const giorni = p('carico.giorniFinestra');
  const quante = p('carico.finestrePrecedenti');
  const ultima = { from: addDays(today, -(giorni - 1)), to: today };
  Object.assign(ultima, sommaCarico(workouts, events, ultima.from, ultima.to));
  const precedenti = [];
  for (let i = 1; i <= quante; i++) {
    const to = addDays(today, -giorni * i);
    const from = addDays(to, -(giorni - 1));
    precedenti.push({ from, to, ...sommaCarico(workouts, events, from, to) });
  }
  const media = (chiave) => {
    const v = precedenti.map((x) => x[chiave]).filter((x) => x > 0);
    return v.length >= p('fase.settimaneMinime') ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  return { ultima, precedenti, mediaSport: media('sport'), mediaTotale: media('totale') };
}

// Ogni settimana del periodo confrontata con le settimane che la precedono (palestra + campo). `piuAltaDelSolito` è un confronto
// con le settimane dell'atleta, non un limite di sicurezza. Servono abbastanza settimane precedenti con carico registrato.
export function confrontoSettimane(settimane) {
  const quante = p('carico.finestrePrecedenti');
  const minimo = p('fase.settimaneMinime');
  const fattore = p('fase.saltoCarico');
  return settimane.map((s, i) => {
    const prec = settimane.slice(Math.max(0, i - quante), i).map((x) => x.gym + x.sport).filter((v) => v > 0);
    const totale = s.gym + s.sport;
    const media = prec.length >= minimo ? prec.reduce((a, b) => a + b, 0) / prec.length : null;
    return { ...s, totale, media: media != null ? Math.round(media) : null, settimanePrecedenti: prec.length, piuAltaDelSolito: !!(media && totale > media * fattore) };
  });
}

// Le settimane di un periodo, già confrontate. Si leggono anche le settimane prima del periodo, solo come riferimento.
export function settimaneConfrontate(workouts, events, from, to) {
  const base = addDays(weekStart(from), -7 * p('carico.finestrePrecedenti'));
  return confrontoSettimane(weeklyLoad(workouts, events, base, to)).filter((s) => addDays(s.week, 6) >= from);
}

// Partite e tornei (non saltati) con almeno un giorno nella settimana che inizia il `week`: la vicinanza alle gare che conta per il carico.
export function gareDellaSettimana(events, week) {
  const fine = addDays(week, 6);
  return events.filter((e) => isActive(e) && ['partita', 'torneo'].includes(e.type) && !['saltato', 'annullato'].includes(e.status) && eventDays(e).some((d) => d >= week && d <= fine)).map((e) => eventTitle(e));
}
