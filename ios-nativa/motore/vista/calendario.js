// Calendario: mese, settimana, giorno ed elenco di ciò che è successo.
import {
  dateStr,
  parseDate,
  nomeMese,
  formatDate,
  formatRange,
  weekStart,
  addDays,
  monthKey,
  capitalize,
  GIORNI_NOMI,
  isoWeekday,
  daysBetween,
} from '../../../public/js/core/dates.js';
import { TIPI_EVENTO, eventTitle, eventLoad } from '../../../public/js/core/eventi.js';
import { adherence } from '../../../public/js/core/pianificazione.js';
import { isCounted, kgFmt } from '../../../public/js/core/calc.js';
import { conteggioSeduta } from '../../../public/js/core/lati.js';
import { sommaCarico } from '../../../public/js/core/carico.js';
import { orizzonte, argomenti } from '../../../public/js/core/orizzonte.js';
import { dataChiusura } from '../../../public/js/core/blocco.js';
import { loadData, planFor, dayAgenda } from '../../../public/js/ui/azioni.js';
import { rigaAgenda, giornoCalendario, settimanaCalendario, dettaglioGiorno, righeGiorno } from './agenda.js';
import { gareVicine, rigaSettimanaModificata, traGiorni } from './oggi.js';
import { stato, unisci, vai } from './base.js';

// `dopo`: solo ciò che viene dopo questo giorno (nella vista Settimana i giorni sono già tutti in pagina)
function inArrivo(data, today, { massimo = 4, dopo = today } = {}) {
  const fine = addDays(today, 14);
  const plan = planFor(data, addDays(today, 1), fine, today);
  const righe = [];
  for (let i = 1; i <= 14; i++) {
    const d = addDays(today, i);
    for (const it of dayAgenda(data, plan, d))
      if (it.kind !== 'campo' && !(it.kind === 'plan' && it.occ.status === 'spostata')) righe.push({ d, riga: rigaAgenda(it, { conData: true }) });
  }
  for (const e of gareVicine(data, today))
    if (e.date > fine)
      righe.push({
        d: e.date,
        riga: {
          id: e.id,
          icona: TIPI_EVENTO[e.type].icona,
          tinta: e.type,
          titolo: eventTitle(e),
          sotto: `${formatDate(e.date, { weekday: true })}${e.endDate && e.endDate !== e.date ? ` – ${formatDate(e.endDate)}` : ''}`,
          valore: traGiorni(daysBetween(today, e.date)),
          azione: vai(`#/attivita/${e.id}`),
        },
      });
  const attuale = data.programs.find((x) => x.isCurrent && !x.archived);
  const chiude = attuale ? dataChiusura(attuale) : null;
  if (chiude && chiude > today && chiude <= fine)
    righe.push({
      d: chiude,
      riga: {
        id: 'chiusura',
        icona: 'schede',
        tinta: 'grigio',
        titolo: 'Ultimo giorno della scheda',
        sotto: `${formatDate(chiude, { weekday: true })} · ${attuale.name}`,
        azione: vai(`#/schede/${attuale.id}`),
      },
    });
  return righe
    .filter((x) => x.d > dopo)
    .sort((x, y) => x.d.localeCompare(y.d))
    .slice(0, massimo)
    .map((r) => r.riga);
}

const prossime = async (repo, data, today) =>
  orizzonte(argomenti(data, new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e])), today));

// `mese`: AAAA-MM. Il dettaglio di ogni giorno è già dentro: scegliere un giorno non aspetta nulla.
export async function mese(repo, { mese: chiesto = null } = {}) {
  const today = dateStr();
  const month = /^\d{4}-\d{2}$/.test(chiesto || '') ? chiesto : monthKey(today);
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const start = weekStart(first);
  const data = await loadData(repo);
  const plan = planFor(data, start, addDays(start, 41), today);
  const next = monthKey(addDays(first, 32));
  const giorni = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i >= 35 && monthKey(d) !== month) break;
    giorni.push({ ...giornoCalendario(data, plan, d), nelMese: monthKey(d) === month, dettaglio: dettaglioGiorno(data, plan, d) });
  }
  const c = adherence(plan.items, first, addDays(`${next}-01`, -1), today);
  return {
    mese: month,
    titolo: `${capitalize(nomeMese(m - 1))} ${y}`,
    attuale: month === monthKey(today),
    precedente: monthKey(addDays(first, -1)),
    successivo: next,
    giorni,
    sedute: data.workouts.filter((w) => isCounted(w) && monthKey(w.date) === month).length,
    attivita: data.events.filter((e) => e.status === 'svolto' && monthKey(e.date) === month).length,
    costanza: c.planned ? c.pct : null,
    inArrivo: month === monthKey(today) ? inArrivo(data, today) : [],
    settimane: month === monthKey(today) ? await prossime(repo, data, today) : [],
  };
}

export async function settimana(repo, { data: d0 = null } = {}) {
  const today = dateStr();
  const chiesto = d0 || today;
  const ws = weekStart(chiesto);
  const we = addDays(ws, 6);
  const data = await loadData(repo);
  const plan = planFor(data, ws, we, today);
  const ev = data.events.filter((e) => e.status !== 'annullato' && e.date <= we && (e.endDate || e.date) >= ws);
  const c = sommaCarico(data.workouts, data.events, ws, we < today ? we : today);
  const questa = ws === weekStart(today);
  const modificata = rigaSettimanaModificata(data, questa ? today : we);
  return {
    inizio: ws,
    titolo: formatRange(ws, we),
    questa,
    inArrivo: questa ? inArrivo(data, today, { massimo: 3, dopo: we }) : [],
    settimane: questa ? await prossime(repo, data, today) : [],
    precedente: addDays(ws, -7),
    successiva: addDays(ws, 7),
    palestra: {
      fatte: data.workouts.filter((w) => isCounted(w) && w.date >= ws && w.date <= we).length,
      previste: plan.items.filter((o) => o.status !== 'spostata').length || null,
    },
    attivita: { fatte: ev.filter((e) => e.status === 'svolto').length, previste: ev.length || null },
    carico: c.totale ? kgFmt(c.totale) : null,
    caricoParziale: !!(c.gymMancanti || c.sportMancanti),
    caricoNota:
      c.totale && c.gym && c.sport
        ? `Palestra ${kgFmt(c.gym)} · fuori palestra ${kgFmt(c.sport)}${c.stimato ? ` (di cui stimato ${kgFmt(c.stimato)})` : ''}`
        : 'Carico = sforzo × minuti registrati',
    giorni: Array.from({ length: 7 }, (_, i) => {
      const d = addDays(ws, i);
      return {
        data: d,
        breve: GIORNI_NOMI[isoWeekday(d) - 1].slice(0, 3),
        numero: parseDate(d).getDate(),
        oggi: d === today,
        vuoto: d >= today ? 'Libero' : 'Nessuna registrazione',
        righe: righeGiorno(data, plan, d),
      };
    }),
    modificata,
    modificabile: !modificata && data.programs.some((x) => x.isCurrent && !x.archived) && we >= today && ws <= addDays(weekStart(today), 7),
  };
}

export async function giorno(repo, { data: d }) {
  const date = d || dateStr();
  const ws = weekStart(date);
  const data = await loadData(repo);
  const plan = planFor(data, addDays(date, -14), addDays(date, 14), dateStr());
  return {
    ...dettaglioGiorno(data, plan, date),
    settimana: formatRange(ws, addDays(ws, 6)),
    precedente: addDays(date, -7),
    successiva: addDays(date, 7),
    giorni: settimanaCalendario(data, plan, ws),
  };
}

const GRUPPO = { ultimate: 'ultimate', partita: 'gare', torneo: 'gare' };
export async function elenco(repo) {
  const today = dateStr();
  const [workouts, events] = await Promise.all([repo.listWorkouts(), repo.listEvents()]);
  const voci = [
    ...workouts
      .filter((w) => (w.date <= today || isCounted(w)) && !(w.status === 'annullata' && !(w.entries || []).length))
      .map((w) => ({
        ord: w.date + (w.startedAt || ''),
        date: w.date,
        filtro: 'gym',
        riga: {
          id: w.id,
          icona: 'schede',
          tinta: 'gym',
          titolo: w.name,
          sotto: `${formatDate(w.date)}${isCounted(w) ? ` · ${conteggioSeduta(w).fatte} serie` : ''}`,
          stato: stato(w.status),
          azione: vai(`#/seduta/${w.id}`),
        },
      })),
    ...events
      .filter((e) => e.date <= today || e.status !== 'programmato')
      .map((e) => {
        const l = eventLoad(e);
        const da = e.status === 'programmato';
        return {
          ord: e.date + (e.time || ''),
          date: e.date,
          filtro: GRUPPO[e.type] || 'altro',
          riga: {
            id: e.id,
            icona: TIPI_EVENTO[e.type].icona,
            tinta: e.type,
            titolo: eventTitle(e),
            sotto: unisci(formatDate(e.date), l ? `carico ${kgFmt(l)}` : null),
            stato: stato(da ? 'non_registrata' : e.status, da ? 'Da registrare' : null),
            azione: vai(`#/attivita/${e.id}`),
          },
        };
      }),
  ].sort((a, b) => b.ord.localeCompare(a.ord));
  const mesi = new Map();
  for (const v of voci) {
    const k = monthKey(v.date);
    if (!mesi.has(k)) mesi.set(k, []);
    mesi.get(k).push({ filtro: v.filtro, riga: v.riga });
  }
  return {
    mesi: [...mesi].map(([k, v]) => {
      const d = parseDate(`${k}-01`);
      return { id: k, titolo: `${capitalize(nomeMese(d.getMonth()))} ${d.getFullYear()}`, voci: v };
    }),
  };
}
