// Righe di agenda e giorni: le usano Oggi, Calendario e widget.
import { TIPI_EVENTO, eventTitle } from '../../../public/js/core/eventi.js';
import { formatDate, dateStr, addDays, parseDate, capitalize } from '../../../public/js/core/dates.js';
import { conteggioSeduta } from '../../../public/js/core/lati.js';
import { isCounted, kgFmt } from '../../../public/js/core/calc.js';
import { sommaCarico } from '../../../public/js/core/carico.js';
import { dayAgenda, segniDi } from '../../../public/js/ui/azioni.js';
import { fermoIl, MOTIVI_FERMO } from '../../../public/js/core/fermo.js';
import { rigaRecuperoGiorno } from './recupero.js';
import { stato, unisci, vai, nomeStato } from './base.js';

export function rigaAgenda(it, { conData = false } = {}) {
  const oggi = dateStr();
  const quando = (d) => (conData ? formatDate(d, { weekday: true }) : null);
  if (it.kind === 'campo') {
    return {
      id: `campo-${it.date}`,
      icona: 'disco',
      tinta: 'ultimate',
      titolo: 'Allenamento di Ultimate',
      sotto: unisci(quando(it.date), 'previsto'),
      stato: it.date < oggi ? stato('non_registrata', 'Da registrare') : null,
      azione: { tipo: 'campo', data: it.date },
    };
  }
  if (it.kind === 'event') {
    const e = it.e;
    const t = TIPI_EVENTO[e.type];
    const daRegistrare = e.status === 'programmato' && e.date < oggi;
    const sotto = unisci(
      quando(e.date),
      e.endDate && e.endDate !== e.date ? `fino al ${formatDate(e.endDate)}` : null,
      e.time,
      e.location,
      e.gamesPlanned ? `${e.gamesPlanned} partite previste` : null,
    );
    return {
      id: e.id,
      icona: t.icona,
      tinta: e.type,
      titolo: eventTitle(e),
      sotto: sotto || (e.title ? t.label : null),
      azione: vai(`#/attivita/${e.id}`),
      stato:
        conData && e.status === 'programmato' && e.date >= oggi
          ? null
          : stato(daRegistrare ? 'non_registrata' : e.status, daRegistrare ? 'Da registrare' : null),
    };
  }
  if (it.kind === 'workout') {
    const w = it.w;
    return {
      id: w.id,
      icona: 'schede',
      tinta: 'gym',
      titolo: w.name,
      azione: vai(`#/seduta/${w.id}`),
      stato: stato(w.status),
      sotto:
        unisci(
          conData ? formatDate(w.date) : null,
          isCounted(w) ? `${conteggioSeduta(w).fatte} serie` : w.status === 'spostata' ? `spostata al ${formatDate(w.movedTo)}` : null,
          w.source ? 'fuori programma' : null,
        ) || 'Palestra',
    };
  }
  const o = it.occ;
  return {
    id: o.key,
    icona: 'schede',
    tinta: 'gym',
    titolo: o.sessionName,
    azione: { tipo: 'seduta-prevista', occ: o },
    stato: conData && o.status === 'programmata' ? null : stato(o.status),
    sotto:
      unisci(
        quando(o.date),
        o.schedaAttuale ? null : o.programName,
        o.movedFrom ? `spostata dal ${formatDate(o.movedFrom)}` : null,
        o.doneOn ? `svolta il ${formatDate(o.doneOn)}` : null,
        o.status === 'spostata' ? `al ${formatDate(o.movedTo)}` : null,
        o.reason,
      ) || null,
  };
}

const aParole = (items) =>
  items
    .map((it) =>
      it.kind === 'event'
        ? `${eventTitle(it.e)} (${nomeStato(it.e.status)})`
        : it.kind === 'workout'
          ? `${it.w.name} (${nomeStato(it.w.status)})`
          : it.kind === 'campo'
            ? 'Allenamento di Ultimate (previsto)'
            : `${it.occ.sessionName} (${nomeStato(it.occ.status)})`,
    )
    .join(', ');

// Un giorno del calendario: numero, segni dell'anello, fasce degli eventi di più giorni, descrizione per VoiceOver.
// Una seduta o un allenamento passati e senza esito hanno un segno loro: non sono più «previsti».
const segni = (items, d) => segniDi(items).map((s) => ({ tipo: s.type, forma: s.shape === 'planned' && d < dateStr() ? 'aperto' : s.shape || 'pieno' }));

export function giornoCalendario(data, plan, d) {
  const items = dayAgenda(data, plan, d);
  const testo = aParole(items);
  return {
    data: d,
    numero: parseDate(d).getDate(),
    oggi: d === dateStr(),
    segni: segni(items, d),
    fasce: items
      .filter((it) => it.kind === 'event' && (it.e.endDate || it.e.date) !== it.e.date)
      .map((it) => ({ tinta: it.e.type, inizio: it.e.date === d, fine: it.e.endDate === d })),
    descrizione: `${formatDate(d, { weekday: true })}${testo ? `: ${testo}` : ''}`,
  };
}

// Un giorno in cui si è fermi (core/fermo.js): una riga lo dice, al posto delle sedute.
export function rigaFermo(data, d) {
  const x = fermoIl(data.settings?.ferme, d);
  return x
    ? {
        id: `fermo-${d}`,
        icona: 'luna',
        tinta: 'riposo',
        titolo: `In pausa: ${(MOTIVI_FERMO[x.motivo] || 'altro').toLowerCase()}`,
        sotto: x.al ? `Fino al ${formatDate(x.al)}` : 'Finché non riprendi',
        azione: { tipo: 'fermo', fermo: x },
      }
    : null;
}
export const righeGiorno = (data, plan, d) => [rigaFermo(data, d), ...dayAgenda(data, plan, d).map((it) => rigaAgenda(it))].filter(Boolean);

export const settimanaCalendario = (data, plan, ws) => Array.from({ length: 7 }, (_, i) => giornoCalendario(data, plan, addDays(ws, i)));

// Il dettaglio di un giorno: che cosa c'è, il carico registrato, le sensazioni.
export function dettaglioGiorno(data, plan, d) {
  const c = sommaCarico(data.workouts, data.events, d, d);
  return {
    data: d,
    titolo: capitalize(formatDate(d, { weekday: true })),
    righe: righeGiorno(data, plan, d),
    vuoto: d > dateStr() ? 'Niente in programma.' : 'Nessuna attività registrata.',
    carico: c.totale ? `Carico del giorno (sforzo × minuti): ${kgFmt(c.totale)}${c.stimato ? ', in parte stimato' : ''}` : null,
    recupero: d <= dateStr() ? rigaRecuperoGiorno(data, d) : null,
  };
}
