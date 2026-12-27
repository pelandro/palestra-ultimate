// Attività fuori palestra e tornei: modulo, dettaglio, registrazione. Niente si stima.
import {
  TIPI_EVENTO,
  eventTitle,
  eventLoad,
  eventDays,
  eventDayRows,
  eventTotals,
  normalizeEvent,
  normalizzaGiornata,
  validateEvent,
} from '../../../public/js/core/eventi.js';
import { dateStr, formatDate, formatRange, capitalize, daysBetween, addDays } from '../../../public/js/core/dates.js';
import { kgFmt, numeroIt } from '../../../public/js/core/calc.js';
import { passoSecKm, passoTesto, kmTesto, misureOrologio } from '../../../public/js/core/garmin.js';
import { stato, unisci } from '../vista/base.js';
import { sezioneGara } from './orizzonte.js';
import * as B from '../blocchi.js';

const PRIORITA = [
  ['A', 'Principale'],
  ['B', 'Importante'],
  ['C', 'Secondaria'],
];
const GARE = ['torneo', 'partita'];
const intensita = (tipo, a) =>
  ['torneo', 'partita', 'ultimate'].includes(tipo)
    ? B.scelta(
        'Sprint o cambi intensi',
        [
          [undefined, 'Non indicato'],
          [true, 'Sì'],
          [false, 'No'],
        ],
        a.azioniIntense,
        (v) => {
          a.azioniIntense = v;
        },
      )
    : null;
const durata = (ctx, t, a, k, misurati, max = 6000) =>
  B.numero(t, { valore: a[k], passo: 5, min: 5, max, nome: 'Durata in minuti' }, (v) => {
    a[k] = v;
    if (misurati) a.fonteDurata = 'manuale';
  });
const usaOrologio = (ctx, minuti, a, k) =>
  minuti > 0 && a[k] !== minuti
    ? B.bottone(
        `Usa ${minuti} min dell'orologio`,
        () => {
          a[k] = minuti;
          a.fonteDurata = 'orologio';
          ctx.render();
        },
        { icona: 'polso' },
      )
    : null;
const partite = (a, max = 60, t = 'Partite giocate') =>
  B.numero(t, { valore: a.games, max }, (v) => {
    a.games = v;
  });

export async function modulo(ctx, { id, q = {} }) {
  const { repo, stato: st } = ctx;
  if (!st.d) {
    const e = id ? await repo.getEvent(id) : null;
    if (id && !e) return { titolo: 'Attività', blocchi: [B.vuoto('info', 'Attività non trovata', 'Forse è stata eliminata.')] };
    st.mod = !!e;
    st.d = e
      ? { ...e }
      : {
          type: TIPI_EVENTO[q.tipo] ? q.tipo : 'ultimate',
          date: q.data || dateStr(),
          endDate: '',
          time: '',
          title: '',
          plannedMin: null,
          gamesPlanned: null,
          location: '',
          priority: '',
          note: '',
          status: 'programmato',
        };
    st.oro = !e && /^\d+(,\d+)*$/.test(q.garmin || '');
    if (st.oro) {
      st.d.garminIds = q.garmin.split(',');
      const m = parseInt(q.min, 10);
      if (m > 0) {
        st.min = st.d.plannedMin = m;
        st.d.fonteDurata = 'orologio';
      }
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(q.ora || '')) st.d.time = q.ora;
    }
    st.a = { rpe: null, games: null, azioniIntense: undefined };
    st.svolta = null;
  }
  const { d, a } = st;
  const t = TIPI_EVENTO[d.type];
  const registra = !st.mod && d.type !== 'test' && !!d.date && d.date <= dateStr() && !(t.piuGiorni && d.endDate && d.endDate > d.date);
  if (st.svolta === null) st.svolta = registra && d.type !== 'torneo';
  const set = (k) => (v) => {
    d[k] = v;
    st.toccata = true;
  };
  const salva = async () => {
    const subito = registra && st.svolta;
    const { fonteDurata, ...dati } = d;
    const actual =
      subito && d.type !== 'riposo'
        ? {
            durationMin: d.plannedMin,
            ...(st.oro ? { fonteDurata: fonteDurata || 'manuale' } : {}),
            rpe: a.rpe,
            games: a.games ?? (d.type === 'partita' ? 1 : (d.gamesPlanned ?? null)),
            note: '',
            azioniIntense: a.azioniIntense,
          }
        : (d.actual ?? null);
    const rec = normalizeEvent({ ...dati, status: subito ? 'svolto' : d.status || 'programmato', actual });
    if (st.oro && rec.garminIds?.length) {
      const att = (await repo.listGarminGiorni()).flatMap((g) => g.attivita || []).filter((x) => rec.garminIds.includes(x.id));
      const m = att.length === rec.garminIds.length ? misureOrologio(att) : null;
      if (m) {
        rec.orologio = m;
        rec.origine = 'orologio';
      }
    }
    const errs = validateEvent(rec);
    if (errs.length) {
      st.err = errs.join(' ');
      return ctx.render();
    }
    const s = await repo.saveEvent(rec);
    ctx.avviso(st.mod ? 'Attività aggiornata' : 'Attività aggiunta');
    return st.mod ? ctx.indietro() : ctx.vai(`#/attivita/${s.id}${st.oro && !subito && s.date <= dateStr() ? '?registra=1' : ''}`, { sostituisci: true });
  };
  const dett = [
    B.lista(
      B.campo('Nome', d.title, set('title'), { segnaposto: d.type === 'torneo' ? 'Per esempio: Campionato regionale' : t.label }),
      d.type !== 'riposo' ? B.campo('Luogo', d.location, set('location'), { segnaposto: 'Facoltativo' }) : null,
      GARE.includes(d.type)
        ? B.scelta('Importanza', [['', 'Non indicata'], ...PRIORITA], d.priority || '', (v) => {
            d.priority = v;
            ctx.render();
          })
        : null,
    ),
    B.nota(d.note, set('note'), { segnaposto: 'Note: obiettivi, avversari, sensazioni', righe: 2, nome: 'Note' }),
  ];
  return {
    titolo: st.mod ? 'Modifica attività' : 'Nuova attività',
    compatto: true,
    annulla: 'Annulla',
    guardia: true,
    toccata: st.toccata || null,
    fatto: { etichetta: 'Salva', azione: salva },
    tono: d.type,
    blocchi: [
      B.errore(st.err),
      B.sezione(
        'Tipo',
        {},
        B.chips(
          Object.entries(TIPI_EVENTO).map(([k, v]) => [k, v.breve, v.icona]),
          d.type,
          (k) => {
            d.type = k;
            st.svolta = null;
            st.toccata = true;
            ctx.render();
          },
          'Tipo di attività',
          { forma: 'griglia' },
        ),
      ),
      B.lista(
        B.data(t.piuGiorni ? 'Dal' : 'Giorno', d.date, (v) => {
          const p = d.date;
          d.date = v;
          if (d.endDate && p && v) d.endDate = addDays(v, Math.max(0, daysBetween(p, d.endDate)));
          st.svolta = null;
          st.toccata = true;
          ctx.render();
        }),
        t.piuGiorni
          ? B.data(
              'Al',
              d.endDate && d.endDate !== d.date ? d.endDate : '',
              (v) => {
                d.endDate = v;
                st.err = v && v < d.date ? "La fine non può precedere l'inizio." : null;
                ctx.render();
              },
              { min: d.date, facoltativa: true },
            )
          : B.ora('Ora', d.time, set('time')),
        d.type !== 'riposo' ? durata(ctx, d.type === 'torneo' ? 'Durata totale (min)' : 'Durata (min)', d, 'plannedMin', st.min, 1440) : null,
        d.type === 'torneo' ? B.numero('Partite previste', { valore: d.gamesPlanned, max: 60 }, set('gamesPlanned')) : null,
      ),
      d.type !== 'riposo' ? usaOrologio(ctx, st.min, d, 'plannedMin') : null,
      registra
        ? B.sezione(
            "Com'è andata",
            {},
            B.lista(
              B.interruttore(d.type === 'riposo' ? 'Riposo fatto' : 'Già svolta', st.svolta, (v) => {
                st.svolta = v;
                ctx.render();
              }),
              st.svolta ? intensita(d.type, a) : null,
              st.svolta && GARE.includes(d.type) ? partite(a) : null,
            ),
            st.svolta && d.type !== 'riposo'
              ? B.sforzo(a.rpe, (v) => {
                  a.rpe = v;
                })
              : st.svolta
                ? null
                : B.testo('Potrai confermare dal dettaglio.'),
          )
        : null,
      d.type === 'torneo'
        ? dett
        : B.apribile(
            'Altri dettagli',
            {
              sotto: d.type === 'riposo' ? 'Nome e note' : 'Nome, luogo e note',
              aperto: !!(d.title || d.location || d.note) || !!st.altri,
              onCambio: (x) => {
                st.altri = x;
              },
            },
            dett,
          ),
      d.garminIds?.length && st.oro ? B.testo("Ora e durata vengono dall'orologio. Dopo il salvataggio scrivi quanto è stato faticoso.") : null,
    ],
  };
}

const registra = (ctx, e) =>
  ctx
    .foglio((c) => {
      const st = c.stato;
      const mis = e.orologio?.durataMin;
      const a = (st.a ??= {
        azioniIntense: e.actual?.azioniIntense,
        durationMin: e.actual?.durationMin ?? e.plannedMin ?? null,
        fonteDurata: e.actual?.fonteDurata,
        rpe: e.actual?.rpe ?? null,
        games: e.actual?.games ?? (e.type === 'partita' ? 1 : (e.gamesPlanned ?? null)),
        note: e.actual?.note || '',
      });
      return {
        ...B.barra("Com'è andata?", {
          guardia: true,
          salva: async () => {
            await c.repo.saveEvent({ id: e.id, status: 'svolto', actual: a });
            ctx.avviso('Registrata');
            c.chiudi(true);
          },
        }),
        blocchi: [
          B.sforzo(
            a.rpe,
            (v) => {
              a.rpe = v;
            },
            e.type === 'torneo' ? { titolo: 'Quanto è stato duro, in media?' } : {},
          ),
          B.lista(
            durata(c, e.type === 'torneo' ? 'Minuti giocati in totale' : 'Durata (min)', a, 'durationMin', mis),
            GARE.includes(e.type) ? partite(a) : null,
            intensita(e.type, a),
          ),
          usaOrologio(c, mis, a, 'durationMin'),
          B.nota(a.note, (v) => {
            a.note = v;
          }),
        ],
      };
    })
    .then(() => ctx.render());

const giornata = (ctx, e, r, mis) =>
  ctx
    .foglio((c) => {
      const cur = e.dailyActual?.[r.date] || {};
      const a = (c.stato.a ??= { ...cur, games: cur.games ?? null, durationMin: cur.durationMin ?? null, rpe: cur.rpe ?? null, note: cur.note || '' });
      const scrivi = async (daily, t) => {
        await c.repo.saveEvent({
          id: e.id,
          dailyActual: daily,
          status: e.status === 'annullato' ? 'annullato' : Object.keys(daily).length || e.actual ? 'svolto' : 'programmato',
        });
        ctx.avviso(t);
        c.chiudi(true);
      };
      return {
        ...B.barra(capitalize(formatDate(r.date, { weekday: true })), {
          guardia: true,
          salva: () => {
            const n = normalizzaGiornata(a);
            const daily = { ...(e.dailyActual || {}) };
            if (n.games == null && n.durationMin == null && n.rpe == null && !n.note && n.azioniIntense == null) delete daily[r.date];
            else daily[r.date] = n;
            return scrivi(daily, 'Giornata registrata');
          },
        }),
        blocchi: [
          B.sforzo(
            a.rpe,
            (v) => {
              a.rpe = v;
            },
            { titolo: 'Quanto è stata dura, in media?', nome: 'Sforzo medio della giornata da 1 a 10' },
          ),
          B.lista(partite(a, 30), durata(c, 'Minuti di gioco', a, 'durationMin', mis, 1440), e.type === 'torneo' ? intensita(e.type, a) : null),
          usaOrologio(c, mis, a, 'durationMin'),
          B.nota(a.note, (v) => {
            a.note = v;
          }),
          r.registrata
            ? B.bottone(
                'Togli i dati di questa giornata',
                async () => {
                  if (
                    !(await c.chiedi({
                      titolo: 'Togliere i dati di questa giornata?',
                      testo: 'La giornata torna «da registrare»: non conta più nel carico del torneo.',
                      ok: 'Togli',
                      pericolo: true,
                    }))
                  )
                    return;
                  const daily = { ...(e.dailyActual || {}) };
                  delete daily[r.date];
                  await scrivi(daily, 'Dati della giornata tolti');
                },
                { stile: 'pericolo' },
              )
            : null,
        ],
      };
    })
    .then(() => ctx.render());

function giornate(ctx, e, minuti) {
  const oggi = dateStr();
  const tot = eventTotals(e);
  const x = e.actual;
  return B.sezione(
    'Giornate',
    {},
    B.lista(
      eventDayRows(e).map((r) => {
        const m = minuti.get(r.date);
        const futura = r.date > oggi && !r.registrata;
        return {
          id: r.date,
          icona: r.registrata ? 'spunta' : 'orologio',
          tinta: r.registrata ? 'gym' : null,
          titolo: capitalize(formatDate(r.date, { weekday: true })),
          sotto: r.registrata
            ? unisci(
                r.games != null ? `${r.games} ${r.games === 1 ? 'partita' : 'partite'}` : null,
                r.durationMin ? `${r.durationMin} min` : null,
                r.rpe ? `RPE ${numeroIt(r.rpe)}` : null,
                r.azioniIntense === true ? 'sprint o cambi intensi' : null,
                r.load ? `carico ${kgFmt(r.load)}` : 'carico non calcolabile (servono durata e RPE)',
              )
            : futura
              ? 'In programma'
              : m
                ? `${m} min dall'orologio da confermare`
                : 'Da registrare',
          stato: futura ? null : stato(r.registrata ? 'svolto' : 'non_registrata', r.registrata ? null : 'Da registrare'),
          azione: futura ? null : () => giornata(ctx, e, r, m),
        };
      }),
    ),
    tot.mode === 'giornaliera'
      ? [
          B.misure(
            B.misura('Carico del torneo', tot.load != null ? kgFmt(tot.load) : null, null, 'sforzo'),
            tot.games != null ? B.misura('Partite', tot.games) : null,
            tot.durationMin ? B.misura('Gioco', tot.durationMin, 'min', 'tempo') : null,
          ),
          tot.conCarico < tot.giorni
            ? B.testo(
                `${tot.registrate} ${tot.registrate === 1 ? 'giornata registrata' : 'giornate registrate'} su ${tot.giorni}. ${tot.load != null ? 'Il totale conta solo le giornate con durata e sforzo.' : 'Per il carico servono durata e sforzo.'}`,
              )
            : null,
        ]
      : null,
    tot.mode === 'complessiva'
      ? B.avviso(
          'info',
          `Registrazione complessiva: ${x?.durationMin ? `${x.durationMin} min` : 'durata non indicata'}${x?.rpe ? `, RPE ${numeroIt(x.rpe)}` : ''}${x?.games != null ? `, ${x.games} partite` : ''}. Il carico è ripartito in parti uguali tra i giorni: è una stima, non un dato per giornata. Registra le giornate una per una per avere il carico reale.`,
          { tono: 'attenzione', bottoni: [B.bottone('Modifica il blocco complessivo', () => registra(ctx, e), { piccolo: true })] },
        )
      : null,
  );
}
function orologio(e) {
  const o = e.orologio;
  const passo = e.type === 'corsa' ? passoSecKm(o.distanzaM, o.durataMin) : null;
  const n = e.garminIds?.length || o.n || 1;
  const salute = e.origine === 'salute' && !e.garminIds?.length;
  return B.sezione(
    salute ? 'Da Apple Salute' : "Dall'orologio",
    {
      info: `${salute ? 'Misure di Apple Salute' : `${n === 1 ? "Un'attività" : `${n} attività`} di Garmin: misure dell'orologio`}${passo ? '; il passo è calcolato da durata e distanza' : ''}${n > 1 && o.fcMedia ? '; il battito medio è pesato sui minuti' : ''}.`,
    },
    B.misure(
      o.distanzaM ? B.misura('Distanza', kmTesto(o.distanzaM).replace(' km', ''), 'km', e.type) : null,
      passo ? B.misura('Passo medio', passoTesto(passo).replace(' /km', ''), '/km', 'tempo') : null,
      o.fcMedia ? B.misura('Battito medio', o.fcMedia, 'bpm', 'cuore') : null,
      o.fcMax ? B.misura('Battito massimo', o.fcMax, 'bpm', 'cuore') : null,
      e.status !== 'svolto' || e.actual?.durationMin !== o.durataMin ? B.misura('Durata misurata', o.durataMin, 'min', 'tempo') : null,
    ),
  );
}

export async function dettaglio(ctx, { id, q = {} }) {
  const { repo, stato: st } = ctx;
  const e = await repo.getEvent(id);
  if (!e) return { titolo: 'Attività', blocchi: [B.vuoto('info', 'Attività non trovata', 'Forse è stata eliminata.')] };
  const t = TIPI_EVENTO[e.type];
  const oggi = dateStr();
  const days = eventDays(e);
  const load = eventLoad(e);
  const dd = daysBetween(oggi, e.date);
  const daReg = e.status === 'programmato' && e.date < oggi;
  const a = e.actual;
  const salva = async (x, m, fn) => {
    await repo.saveEvent({ id: e.id, ...x });
    if (m) ctx.avviso(m, fn ? { fn } : {});
    ctx.render();
  };
  const menu = () =>
    ctx.scegli(eventTitle(e), [
      ['saltato', 'svolto'].includes(e.status)
        ? { etichetta: 'Segna come non registrata', icona: 'ripristina', fn: () => salva({ status: 'programmato', actual: null }, 'Esito tolto') }
        : null,
      e.status !== 'annullato'
        ? {
            etichetta: "Annulla l'attività",
            icona: 'salta',
            fn: () => salva({ status: 'annullato' }, 'Attività annullata', () => repo.saveEvent({ id: e.id, status: e.status })),
          }
        : { etichetta: 'Ripristina (in programma)', icona: 'ripristina', fn: () => salva({ status: 'programmato' }) },
      e.deletedAt
        ? null
        : {
            etichetta: 'Elimina',
            icona: 'cestino',
            pericolo: true,
            fn: async () => {
              if (
                !(await ctx.chiedi({
                  titolo: "Eliminare l'attività?",
                  testo: 'Sparirà dal calendario e dal carico. Potrai annullare subito dopo.',
                  ok: 'Elimina',
                  pericolo: true,
                }))
              )
                return;
              await repo.deleteEvent(e.id);
              ctx.indietro();
              ctx.avviso('Attività eliminata', { fn: () => repo.restoreEvent(e.id) });
            },
          },
    ]);
  const minuti = new Map();
  if (days.length > 1 && e.garminIds?.length)
    for (const g of await repo.listGarminGiorni()) {
      const m = misureOrologio((g.attivita || []).filter((x) => e.garminIds.includes(x.id)));
      if (m) minuti.set(g.date, m.durataMin);
    }
  if (q.registra === '1' && !st.aperto) {
    st.aperto = true;
    if ((e.status === 'programmato' || (e.status === 'svolto' && !a?.rpe)) && e.type !== 'riposo' && days.length === 1 && !e.deletedAt && e.date <= oggi)
      Promise.resolve().then(() => registra(ctx, e));
  }
  const uno = e.type !== 'riposo' && days.length === 1;
  // una gara nelle prossime settimane: come sistemare la palestra, se serve
  const palestra = GARE.includes(e.type) && !e.deletedAt ? await sezioneGara(ctx, e) : null;
  return {
    titolo: eventTitle(e),
    sotto: unisci(
      days.length > 1 ? formatRange(e.date, e.endDate) : capitalize(formatDate(e.date, { weekday: true })),
      e.status === 'programmato' && dd >= 0 ? (dd === 0 ? 'oggi' : dd === 1 ? 'domani' : `tra ${dd} giorni`) : null,
    ),
    tono: e.type,
    azioni: [
      { testo: 'Modifica', azione: () => ctx.vai(`#/attivita/${e.id}/modifica`) },
      { icona: 'menu', nome: 'Altre azioni', azione: menu },
    ],
    blocchi: [
      e.deletedAt
        ? B.avviso('attenzione', 'Questa attività è stata eliminata.', {
            tono: 'attenzione',
            bottoni: [
              B.bottone(
                'Ripristina',
                async () => {
                  await repo.restoreEvent(e.id);
                  ctx.render();
                },
                { piccolo: true },
              ),
            ],
          })
        : null,
      B.lista(
        {
          icona: t.icona,
          tinta: e.type,
          titolo: e.title ? t.label : 'Stato',
          stato: stato(daReg ? 'non_registrata' : e.status, daReg ? 'Da registrare' : null),
        },
        e.time ? { icona: 'orologio', tinta: 'tempo', titolo: 'Ora', valore: e.time } : null,
        e.plannedMin && !(e.garminIds?.length && e.status === 'svolto')
          ? { icona: 'cronometro', titolo: e.garminIds?.length ? 'Durata misurata' : 'Durata prevista', valore: `${e.plannedMin} min` }
          : null,
        e.garminIds?.length && !e.orologio ? { icona: 'polso', titolo: "Dall'orologio", valore: `${e.garminIds.length} attività Garmin` } : null,
        e.gamesPlanned != null ? { icona: 'partita', tinta: 'torneo', titolo: 'Partite previste', valore: String(e.gamesPlanned) } : null,
        e.location ? { icona: 'luogo', tinta: 'cuore', titolo: 'Luogo', valore: e.location } : null,
        e.priority ? { icona: 'stella', tinta: 'tempo', titolo: 'Importanza', valore: PRIORITA.find(([k]) => k === e.priority)?.[1] } : null,
      ),
      e.type === 'riposo' && !e.deletedAt && e.status === 'programmato' && e.date <= oggi
        ? B.principale('Conferma il riposo', () => salva({ status: 'svolto' }, 'Riposo registrato'))
        : null,
      e.type === 'test' && !e.deletedAt
        ? B.bottone('Registra i risultati dei test', () => ctx.vai(`#/progressi/test?nuovo=1&data=${e.date}`), { icona: 'cronometro' })
        : null,
      uno && ['programmato', 'saltato'].includes(e.status) && !e.deletedAt && e.date <= oggi
        ? [
            B.principale("Registra com'è andata", () => registra(ctx, e), { icona: 'matita' }),
            e.status === 'programmato'
              ? B.bottone("Non l'ho fatta", () =>
                  salva({ status: 'saltato' }, 'Segnata come saltata', () => repo.saveEvent({ id: e.id, status: 'programmato' })),
                )
              : null,
          ]
        : null,
      e.type !== 'riposo' && days.length > 1 ? giornate(ctx, e, minuti) : null,
      uno && e.status === 'svolto'
        ? B.sezione(
            "Com'è andata",
            { azione: { etichetta: 'Correggi', azione: () => registra(ctx, e) } },
            B.misure(
              B.misura('Durata', a?.durationMin || null, 'min', 'tempo'),
              B.misura('Sforzo', a?.rpe ? numeroIt(a.rpe) : null, '/10', 'sforzo'),
              a?.games != null ? B.misura('Partite', a.games) : null,
              B.misura('Carico', load ? kgFmt(load) : null, null, e.type),
            ),
            !load ? B.testo('Per il carico servono durata e sforzo: non viene stimato.') : null,
            a?.azioniIntense === true ? B.testo('Con sprint o cambi di direzione intensi.') : null,
            B.testo(a?.note, 'corpo'),
            a?.rpe ? null : B.principale('Scrivi la fatica', () => registra(ctx, e)),
          )
        : null,
      e.orologio ? orologio(e) : null,
      e.note ? B.sezione('Note', {}, B.scheda(B.testo(e.note, 'corpo'))) : null,
      palestra,
    ],
  };
}
