// Le azioni comuni: sedute previste, allenamenti di campo, il «+», la settimana diversa. Stesse regole e stessi testi della PWA.
import { dateStr, addDays, formatDate, weekStart, isoWeekday, GIORNI_BREVI, GIORNI_NOMI, capitalize } from '../../../public/js/core/dates.js';
import { startFromProgram, startFree } from '../../../public/js/data/sessione.js';
import { suggestStatus, finishWorkout } from '../../../public/js/core/workout.js';
import { ultimiMinutiCampo } from '../../../public/js/core/campo.js';
import { sedutaPrevista, settimanaDel } from '../../../public/js/core/pianificazione.js';
import { pianificaSettimana, baseSettimana, contestoSettimana } from '../../../public/js/core/settimana.js';
import { durataSeduta } from '../../../public/js/core/durata.js';
import { livelloAtleta } from '../../../public/js/core/prescrizione.js';
import { sportDiCampo, SPORT_DA_TESTO } from '../../../public/js/core/obiettivi.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { variantiDiOggi, testoObiettivo } from '../../../public/js/ui/sedutaPrevista.js';
import { anteprimaObiettivi } from '../../../public/js/data/sessione.js';
import { describePlan } from '../../../public/js/core/programs.js';
import { etichetteSuperset } from '../../../public/js/ui/comuni.js';
import { miniatura, unisci } from '../vista/base.js';
import { allineaSalute } from './salute.js';
import { infoEsercizio } from './esercizi.js';
import { apriPiano, dopoSalto } from './orizzonte.js';
import { sonoFermo } from './fermo.js';
import { altraPalestra } from './palestre.js';
import { giornata } from '../vista/oggi.js';
import { sedutaMenoUna } from '../../../public/js/core/giornata.js';
import { giorniPerSpostare, MOTIVI_SALTO as MOTIVI, argomenti } from '../../../public/js/core/orizzonte.js';
import { p } from '../../../public/js/core/parametri.js';
import * as B from '../blocchi.js';

const ESITO = { completata: 'completata', parziale: 'parziale', saltata: 'non svolta' };

export async function conControllo(ctx, avvia) {
  const w = await ctx.repo.inProgress();
  if (!w) return avvia();
  const esito = suggestStatus(w);
  return ctx.scegli(
    'Hai già una seduta in corso',
    [
      { etichetta: 'Riprendi quella', icona: 'play', fn: () => ctx.vai(`#/seduta/${w.id}`) },
      {
        etichetta: `Chiudi quella (${ESITO[esito]}) e inizia`,
        icona: 'spunta',
        fn: async () => {
          await ctx.repo.saveWorkout(finishWorkout(w, esito, new Date().toISOString()));
          allineaSalute(ctx, w.id);
          ctx.segnala('seduta', { blocco: {}, avviso: {} });
          ctx.avviso(`«${w.name}» chiusa come ${ESITO[esito]}`);
          return avvia();
        },
      },
      { etichetta: 'Tienile aperte tutte e due', icona: 'piu', fn: avvia },
    ],
    `«${w.name}» del ${formatDate(w.date)} non è ancora chiusa.`,
  );
}

export const inizia = (ctx, occ, date, { alleggerita = false, adattamento = null, minuti = null } = {}) =>
  conControllo(ctx, async () => {
    const w = await startFromProgram(ctx.repo, occ.programId, occ.versionId, occ.sessionId, {
      date,
      plannedDate: occ.planned || occ.date,
      alleggerita,
      adattamento,
      settimana: occ.settimana,
    });
    ctx.vai(`#/seduta/${w.id}${minuti == null ? '' : `?minuti=${minuti}`}`);
  });

export async function faiOggi(ctx, occ) {
  const oggi = dateStr();
  const stessa = planFor(await loadData(ctx.repo), oggi, oggi, oggi).items.find(
    (o) => o.programId === occ.programId && o.sessionId === occ.sessionId && ['programmata', 'non_registrata'].includes(o.status),
  );
  if (stessa) return inizia(ctx, stessa, oggi);
  return conControllo(ctx, async () => {
    await ctx.repo.moveOccurrence(occ, oggi);
    const w = await startFromProgram(ctx.repo, occ.programId, occ.versionId, occ.sessionId, {
      date: oggi,
      plannedDate: occ.planned || occ.date,
      settimana: occ.settimana,
    });
    ctx.vai(`#/seduta/${w.id}`);
  });
}

const togliEsito = async (ctx, occ, t) => {
  await ctx.repo.cancelWorkout(occ.recordId);
  ctx.avviso(t);
  ctx.render();
};

export async function apriPrevista(ctx, occ) {
  if (occ.workoutId) return ctx.vai(`#/seduta/${occ.workoutId}`);
  if (occ.status === 'saltata')
    return ctx.scegli(
      `${occ.sessionName} · ${formatDate(occ.date)}`,
      [
        { etichetta: "Non era saltata: togli l'esito", icona: 'ripristina', fn: () => togliEsito(ctx, occ, 'Esito tolto') },
        {
          etichetta: 'Registra la seduta svolta',
          icona: 'matita',
          fn: async () => {
            await ctx.repo.cancelWorkout(occ.recordId);
            return inizia(ctx, occ, occ.date);
          },
        },
      ],
      occ.reason ? `Segnata come saltata. Motivo: ${occ.reason}` : 'Segnata come saltata.',
    );
  if (occ.status === 'spostata')
    return ctx.scegli(
      `${occ.sessionName} · ${formatDate(occ.date)}`,
      [{ etichetta: 'Annulla lo spostamento', icona: 'ripristina', fn: () => togliEsito(ctx, occ, 'Spostamento annullato') }],
      `Spostata al ${formatDate(occ.movedTo)}.`,
    );
  if (occ.date > dateStr())
    return ctx.scegli(`Seduta prevista ${formatDate(occ.date, { weekday: true })}`, [
      { etichetta: 'Falla oggi (la sposto a oggi)', icona: 'play', fn: () => faiOggi(ctx, occ) },
      { etichetta: 'Sposta a un altro giorno', icona: 'sposta', fn: () => sposta(ctx, occ) },
    ]);
  return inizia(ctx, occ, occ.date);
}

// Con un esito già scritto restano le azioni sull'esito; altrimenti un pannello solo con esercizi e comandi.
export const menuPrevista = (ctx, occ) =>
  occ.workoutId || ['saltata', 'spostata'].includes(occ.status) ? apriPrevista(ctx, occ) : ctx.foglio(foglioPrevista, { occ }).then((f) => f?.(ctx));

async function foglioPrevista(ctx, { occ }) {
  const oggi = dateStr();
  const [dati, esercizi, ob] = await Promise.all([
    loadData(ctx.repo),
    ctx.repo.listExercises({ withArchived: true }),
    anteprimaObiettivi(ctx.repo, {
      programId: occ.programId,
      versionId: occ.versionId,
      sessionId: occ.sessionId,
      settimana: occ.settimana,
      quanti: Infinity,
    }).catch(() => []),
  ]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const intera = sedutaPrevista(dati.programs, occ);
  const g = giornata(dati, occ, intera, exMap, oggi);
  const meno = g?.scelta === 'si';
  const seduta = meno ? g.session : intera;
  const exs = seduta?.exercises || [];
  const sup = etichetteSuperset(exs);
  const per = new Map(ob.map((x) => [x.plan.id, testoObiettivo(x)]));
  const { varianti, nota } = variantiDiOggi({ occ, seduta: intera, data: dati, exMap, today: oggi });
  const futura = occ.date > oggi;
  // il pannello si chiude e l'azione continua dalla schermata sotto
  const poi = (f) => () => ctx.chiudi(f);
  return {
    ...B.barra(occ.sessionName),
    blocchi: [
      B.testo(
        unisci(
          capitalize(formatDate(occ.date, { weekday: true })),
          exs.length ? `${exs.length} ${exs.length === 1 ? 'esercizio' : 'esercizi'}` : null,
          exs.length ? `≈\u00a0${durataSeduta(seduta, exMap, dati.tempi).minuti}\u00a0min` : null,
        ),
        'secondario',
      ),
      B.testo(meno ? 'Una serie in meno negli esercizi secondari, solo oggi.' : nota),
      B.principale(
        futura ? 'Falla oggi' : occ.date < oggi ? 'Registra la seduta svolta' : 'Inizia la seduta',
        poi((c) => (futura ? faiOggi(c, occ) : meno ? inizia(c, occ, oggi, { alleggerita: sedutaMenoUna }) : apriPrevista(c, occ))),
        { icona: 'play' },
      ),
      meno
        ? B.lista({
            icona: 'ripristina',
            titolo: 'Torna alla seduta intera',
            azione: async () => {
              await ctx.repo.saveSettings({ sceltaGiornata: { ...dati.settings.sceltaGiornata, scelta: 'no' } });
              ctx.render();
            },
          })
        : g
          ? B.lista({
              icona: 'cuore',
              titolo: 'Una serie in meno agli esercizi secondari',
              sotto: 'Oggi stai peggio del solito: i principali restano uguali',
              azione: poi((c) => inizia(c, occ, oggi, { alleggerita: sedutaMenoUna })),
            })
          : null,
      B.lista(
        varianti.map((x) => ({ icona: x.icona, titolo: x.titolo, sotto: x.testo, azione: poi((c) => inizia(c, occ, oggi, { alleggerita: x.alleggerita })) })),
      ),
      B.bottoni(
        B.bottone(
          'Sposta',
          poi((c) => sposta(c, occ)),
          { icona: 'sposta', nome: 'Sposta a un altro giorno' },
        ),
        B.bottone(
          'Salta',
          poi((c) => salta(c, occ)),
          { icona: 'salta', nome: 'Salta questa seduta' },
        ),
      ),
      B.lista(
        exs.map((pe, i) => {
          const ex = exMap.get(pe.exerciseId);
          return {
            id: pe.id,
            mini: miniatura(ex),
            titolo: ex?.name || pe.exerciseId,
            sotto: unisci(sup[i]?.etichetta, describePlan({ ...pe, abbinato: false, rpe: null, restSec: null }, ex?.measure)),
            valore: per.get(pe.id) || null,
            posto: sup[i]?.posto,
            azione: ex ? () => infoEsercizio(ctx, ex) : null,
          };
        }),
      ),
      B.lista(
        futura || !exs.length
          ? null
          : {
              icona: 'scambia',
              titolo: "Sono in un'altra palestra",
              sotto: 'Cambia solo ciò che lì non puoi fare, per oggi',
              azione: poi((c) => altraPalestra(c, occ)),
            },
        { icona: 'calendario', titolo: 'Questa settimana è diversa…', sotto: 'Meno giorni, meno tempo o una gara', azione: poi((c) => settimanaDiversa(c)) },
      ),
    ],
  };
}

// ---- sposta e salta
// I giorni migliori sono già scelti (core/orizzonte.js), con ciò che c'è intorno; qualunque altra data resta possibile.
export async function sposta(ctx, occ) {
  const oggi = dateStr();
  const [dati, esercizi] = await Promise.all([loadData(ctx.repo), ctx.repo.listExercises({ withArchived: true })]);
  const giorni = giorniPerSpostare({ ...argomenti(dati, new Map(esercizi.map((e) => [e.id, e])), oggi), occ });
  const proposti = giorni.slice(0, p('orizzonte.giorniProposti'));
  return ctx.foglio(
    (c) => {
      const st = c.stato;
      st.d ??= proposti[0]?.date || addDays(occ.date < oggi ? oggi : occ.date, 1);
      const scelto = giorni.find((x) => x.date === st.d);
      return {
        ...B.barra('Sposta seduta', {
          etichetta: 'Sposta',
          salva: async () => {
            if (!st.d || st.d === occ.date) {
              st.err = 'Scegli un giorno diverso.';
              return c.render();
            }
            const rec = await c.repo.moveOccurrence(occ, st.d);
            c.chiudi(rec);
            ctx.avviso(`Spostata a ${formatDate(st.d)}`, { fn: () => ctx.repo.cancelWorkout(rec.id) });
            return null;
          },
        }),
        blocchi: [
          B.testo(`${occ.sessionName}, prevista ${formatDate(occ.date, { weekday: true })}`, 'secondario'),
          proposti.length
            ? B.sezione(
                'Giorni consigliati',
                {},
                B.chips(
                  proposti.map((x) => [x.date, formatDate(x.date, { weekday: true })]),
                  st.d,
                  (d) => {
                    st.d = d;
                    c.render();
                  },
                  'Giorni consigliati',
                ),
                scelto ? B.testo(scelto.nota ? `${scelto.nota}.` : 'Niente intorno che dia fastidio.') : null,
              )
            : null,
          B.lista(
            B.data(
              'Oppure un altro giorno',
              st.d,
              (v) => {
                st.d = v;
                c.render();
              },
              { min: oggi },
            ),
          ),
          B.errore(st.err),
        ],
      };
    },
    {},
    { misura: 'media' },
  );
}

export const salta = (ctx, occ) =>
  ctx
    .foglio(
      (c) => {
        const st = c.stato;
        return {
          ...B.barra('Segna come saltata', {
            salva: async () => {
              const rec = await c.repo.skipOccurrence(occ, [st.motivo, (st.nota || '').trim()].filter(Boolean).join(' — '));
              c.chiudi(rec);
              return dopoSalto(ctx, occ, rec, st.motivo);
            },
          }),
          blocchi: [
            B.testo(`${occ.sessionName} · ${formatDate(occ.date, { weekday: true })}`, 'secondario'),
            B.sezione(
              'Motivo (facoltativo)',
              {},
              B.chips(
                MOTIVI.map((m) => [m, m]),
                st.motivo,
                (m) => {
                  st.motivo = st.motivo === m ? '' : m;
                  c.render();
                },
                'Motivo',
              ),
            ),
            B.nota(
              st.nota,
              (v) => {
                st.nota = v;
              },
              { segnaposto: 'Nota (facoltativa)', nome: 'Nota sul motivo' },
            ),
            B.lista({
              icona: 'luna',
              titolo: 'Sono fermo per più giorni',
              sotto: 'Malattia, viaggio, infortunio',
              azione: () => c.chiudi((x) => sonoFermo(x, { motivo: st.motivo === 'Dolore o disagio' ? 'infortunio' : null })),
            }),
            B.testo(
              "Non si recupera lavoro in più. Se nella settimana resta scoperto qualcosa di importante, l'app può proporti uno scambio. Se segnali dolore, l'app non fa diagnosi: se persiste, rivolgiti a un professionista.",
            ),
          ],
        };
      },
      {},
      { misura: 'media' },
    )
    .then((r) => (typeof r === 'function' ? r(ctx) : r));

// ---- allenamenti di campo previsti (dai giorni del profilo)
export function menuCampo(ctx, date) {
  return ctx.scegli(
    `Allenamento di Ultimate · ${formatDate(date, { weekday: true })}`,
    [
      date <= dateStr() ? { etichetta: 'Fatto', icona: 'spunta', fn: () => campoFatto(ctx, date) } : null,
      {
        etichetta: "Saltato o non c'è",
        icona: 'salta',
        fn: async () => {
          const e = await ctx.repo.saveEvent({ type: 'ultimate', date, status: 'saltato' });
          ctx.avviso('Segnato come saltato', { fn: () => ctx.repo.deleteEvent(e.id) });
        },
      },
      { etichetta: 'Metti in pausa un periodo', icona: 'calendario', fn: () => campoPausa(ctx, date) },
    ],
    'Viene dai giorni di campo del profilo: finché non lo confermi non conta.',
  );
}
const campoFatto = (ctx, date) =>
  ctx.foglio(
    async (c) => {
      const st = c.stato;
      if (st.min === undefined) st.min = ultimiMinutiCampo(await c.repo.listEvents()) ?? null;
      return {
        ...B.barra('Allenamento fatto', {
          salva: async () => {
            const e = await c.repo.saveEvent({
              type: 'ultimate',
              date,
              status: 'svolto',
              actual: { durationMin: st.min > 0 ? st.min : null, rpe: st.rpe ?? null },
            });
            c.chiudi(e);
            ctx.avviso('Allenamento registrato', { fn: () => ctx.repo.deleteEvent(e.id) });
          },
        }),
        blocchi: [
          B.testo(formatDate(date, { weekday: true }), 'secondario'),
          B.sforzo(st.rpe, (v) => {
            st.rpe = v;
          }),
          B.lista(
            B.numero('Durata (min)', { valore: st.min, passo: 5, min: 5, max: 600, nome: 'Minuti di allenamento' }, (v) => {
              st.min = v;
            }),
          ),
        ],
      };
    },
    {},
    { misura: 'media' },
  );
export const campoPausa = (ctx, date) =>
  ctx.foglio(
    (c) => {
      const st = c.stato;
      st.dal ??= date;
      return {
        ...B.barra('Pausa dagli allenamenti', {
          salva: async () => {
            if (!st.dal) {
              st.err = "Serve l'inizio.";
              return c.render();
            }
            if (st.al && st.al < st.dal) {
              st.err = "La fine non può precedere l'inizio.";
              return c.render();
            }
            const prima = (await c.repo.getSettings()).campoPause || [];
            await c.repo.saveSettings({ campoPause: [...prima, { dal: st.dal, al: st.al || '' }] });
            c.chiudi(true);
            ctx.avviso('Pausa salvata', { fn: () => ctx.repo.saveSettings({ campoPause: prima }) });
            return null;
          },
        }),
        blocchi: [
          B.testo(
            'In questo periodo il calendario non mostra allenamenti previsti. Senza fine, resta in pausa finché non la togli in Profilo → Impostazioni.',
            'secondario',
          ),
          B.lista(
            B.data('Dal', st.dal, (v) => {
              st.dal = v;
            }),
            B.data(
              'Al (facoltativo)',
              st.al,
              (v) => {
                st.al = v;
              },
              { facoltativa: true },
            ),
          ),
          B.errore(st.err),
        ],
      };
    },
    {},
    { misura: 'media' },
  );

export async function attivaCampo(ctx) {
  await ctx.repo.saveSettings({ campoInCalendario: true, campoDal: dateStr() });
  ctx.avviso('Allenamenti di campo aggiunti al calendario');
}

// ---- «+»: lo stesso menu in Oggi e nel Calendario, con il giorno che si sta guardando
export const menuAggiungi = (ctx, date = dateStr()) => {
  const oggi = dateStr();
  const nuova = (tipo) => () => ctx.vai(`#/attivita/nuova?data=${date}${tipo ? `&tipo=${tipo}` : ''}`);
  return ctx.scegli(date === oggi ? 'Aggiungi' : `Aggiungi · ${formatDate(date, { weekday: true })}`, [
    date <= oggi
      ? {
          etichetta: 'Seduta libera in palestra',
          icona: 'schede',
          fn: () =>
            conControllo(ctx, async () => {
              const w = await startFree(ctx.repo, date === oggi ? {} : { date });
              ctx.vai(`#/seduta/${w.id}`);
            }),
        }
      : null,
    { etichetta: 'Allenamento di Ultimate', icona: 'disco', fn: nuova('ultimate') },
    { etichetta: 'Corsa', icona: 'corsa', fn: nuova('corsa') },
    { etichetta: 'Torneo o partita', icona: 'trofeo', fn: nuova('torneo') },
    { etichetta: 'Risultato di un test', icona: 'cronometro', fn: () => ctx.vai(`#/progressi/test?nuovo=1${date === oggi ? '' : `&data=${date}`}`) },
    { etichetta: 'Altra attività o riposo', icona: 'calendario', fn: nuova('') },
    { etichetta: 'Mi fermo per qualche giorno', icona: 'luna', fn: () => sonoFermo(ctx) },
  ]);
};

// ---- dalla scheda: una seduta al posto di quella prevista oppure in più
export async function avviaDaScheda(ctx, programId, versionId, sessionId) {
  const oggi = dateStr();
  const cand = planFor(await loadData(ctx.repo), oggi, oggi, oggi).items.filter((o) => o.programId === programId && o.status === 'programmata');
  const esatte = cand.filter((o) => o.sessionId === sessionId);
  let occ = esatte.length === 1 ? esatte[0] : null;
  if (!occ && cand.length) {
    const v = await ctx.scegli('Come vuoi registrare la seduta?', [
      ...cand.map((o) => ({
        etichetta: `Al posto di «${o.sessionName}»${o.movedFrom ? ` (spostata dal ${formatDate(o.movedFrom)})` : ''}`,
        valore: o.key,
        icona: 'scambia',
      })),
      { etichetta: 'Come seduta extra', valore: 'extra', icona: 'piu' },
    ]);
    if (!v) return null;
    occ = cand.find((o) => o.key === v);
  }
  return conControllo(ctx, async () => {
    const w = await startFromProgram(ctx.repo, programId, versionId, sessionId, {
      date: oggi,
      plannedDate: occ?.planned || occ?.date,
      plannedSessionId: occ?.sessionId || null,
      fuoriProgramma: !occ,
      settimana: occ?.sessionId === sessionId ? occ.settimana : null,
    });
    ctx.vai(`#/seduta/${w.id}`);
  });
}

// ---- «Questa settimana è diversa»: un foglio sopra la scheda (core/settimana.js)
const attiva = (prog) => prog.versions.find((v) => v.id === prog.activeVersionId) || prog.versions[prog.versions.length - 1];
export const schedaAttuale = (d) => d.programs.find((x) => x.isCurrent && !x.archived) || null;

export async function settimanaDiversa(ctx, { leggera = false, minuti = null, giorni = [], prossima: poi7 = false } = {}) {
  const oggi = dateStr();
  const [dati, esercizi] = await Promise.all([loadData(ctx.repo), ctx.repo.listExercises({ withArchived: true })]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const prog = schedaAttuale(dati);
  if (!prog) return ctx.avviso('Serve una scheda attuale.');
  const version = attiva(prog);
  // si riparte sempre dalla scheda, non dalla modifica già fatta: rifarla due volte non toglie il doppio
  const senza = {
    ...dati,
    programs: dati.programs.map((x) => (x.id === prog.id ? { ...x, settimane: (x.settimane || []).filter((s) => s.weekStart < weekStart(oggi)) } : x)),
  };
  const base = (inizio) =>
    baseSettimana({
      version,
      items: planFor(senza, weekStart(inizio), addDays(weekStart(inizio), 6), oggi).items.filter((o) => o.programId === prog.id),
      today: oggi,
      inizio,
      svolte: dati.workouts
        .filter((w) => w.source?.programId === prog.id && ['completata', 'parziale', 'in_corso'].includes(w.status) && weekStart(w.date) === weekStart(inizio))
        .map((w) => w.source.sessionId),
    });
  const questa = base(oggi);
  const prossima = base(addDays(weekStart(oggi), 7));
  const restaQualcosa = questa.giorni.length && questa.rimaste;
  return ctx.foglio((c) => {
    const st = c.stato;
    st.quale ??= restaQualcosa && !poi7 ? 'questa' : 'prossima';
    if (st.minuti === undefined) st.minuti = minuti;
    const b = st.quale === 'questa' ? questa : prossima;
    const chiesti = b.giorni.filter((d) => giorni.includes(isoWeekday(d)));
    st.date ||= chiesti.length ? chiesti : [...b.proposti];
    const contesto = contestoSettimana({ date: st.date.length ? st.date : b.giorni, eventi: dati.events, workouts: dati.workouts });
    st.leggera ??= leggera || contesto.leggera;
    const piano = pianificaSettimana({
      version,
      exMap,
      date: st.date,
      escluse: b.escluse,
      minuti: st.minuti ?? null,
      leggera: st.leggera,
      eventi: dati.events,
      workouts: dati.workouts,
      principiante: livelloAtleta(dati.profile) === 'principiante',
      gioca: sportDiCampo(SPORT_DA_TESTO[dati.profile.sport]),
      campo: dati.profile.giorniCampo || [],
      ritmo: dati.tempi.ritmo,
    });
    const metti = (o) => {
      Object.assign(st, o);
      c.render();
    };
    return {
      ...B.barra('Settimana diversa', {
        etichetta: 'Applica',
        salva: async () => {
          if (!st.date.length) return c.avviso('Scegli almeno un giorno, oppure segna le sedute come saltate.');
          if (piano.uguale) return c.avviso("Così è uguale alla scheda: non c'è niente da cambiare.");
          const { rec, annulla } = await c.repo.applicaFoglio({
            programId: prog.id,
            versionId: version.id,
            weekStart: b.weekStart,
            dal: b.dal,
            sostituite: b.sostituite,
            sessions: piano.sessions,
            cambi: piano.cambi,
            scelte: { minuti: st.minuti ?? null, leggera: st.leggera },
          });
          c.chiudi(rec);
          return ctx.avviso(st.quale === 'questa' ? "Settimana modificata. La scheda resta com'è." : "Prossima settimana modificata. La scheda resta com'è.", {
            fn: annulla,
          });
        },
      }),
      blocchi: [
        restaQualcosa
          ? B.segmenti(
              [
                ['questa', 'Questa settimana'],
                ['prossima', 'La prossima'],
              ],
              st.quale,
              (v) => metti({ quale: v, date: null, leggera: null }),
              'Quale settimana',
            )
          : B.testo('Per questa settimana non resta niente da cambiare: vale per la prossima.', 'secondario'),
        B.sezione(
          'In quali giorni riesci?',
          {},
          B.scheda(
            B.giorni(
              b.giorni.map((d) => [d, GIORNI_BREVI[isoWeekday(d) - 1], null, formatDate(d, { weekday: true })]),
              st.date,
              (d) => metti({ date: st.date.includes(d) ? st.date.filter((x) => x !== d) : [...st.date, d].sort() }),
              'Giorni in cui puoi allenarti',
            ),
            b.perse.length ? B.testo(`Senza esito: ${b.perse.join(', ')}. Rientra solo ciò che serve, non si recupera tutto.`) : null,
          ),
        ),
        B.sezione(
          'Quanto tempo hai per seduta?',
          {},
          B.segmenti(
            [
              [null, 'Come sempre'],
              ...[...new Set([60, 45, 30, minuti])]
                .filter(Boolean)
                .sort((x, y) => y - x)
                .map((m) => [m, `${m} min`]),
            ],
            st.minuti ?? null,
            (v) => metti({ minuti: v }),
            'Minuti per seduta',
          ),
        ),
        B.sezione(
          'Quanto lavoro?',
          {
            info: 'Più leggera: circa metà delle serie, con gli stessi carichi. È utile prima di un torneo o quando più segnali dicono che sei stanco. Non è un obbligo.',
          },
          B.segmenti(
            [
              [false, 'Come sempre'],
              [true, 'Più leggera'],
            ],
            st.leggera,
            (v) => metti({ leggera: v }),
            'Quanto lavoro',
          ),
          B.testo(contesto.perche),
        ),
        st.date.length
          ? B.sezione(
              'La tua settimana',
              {},
              B.lista(
                piano.sessions.map((s) => ({
                  titolo: `${capitalize(GIORNI_NOMI[s.weekdays[0] - 1])} · ${s.name}`,
                  sotto: s.exercises.map((pe) => `${pe.abbinato ? '+ ' : ''}${exMap.get(pe.exerciseId)?.name || 'Esercizio'} ${pe.sets}×`).join(' · '),
                  valore: `${durataSeduta(s, exMap, dati.tempi).minuti} min`,
                })),
              ),
            )
          : B.avviso('info', 'Scegli almeno un giorno.'),
        st.date.length
          ? B.sezione('Che cosa cambia', {}, B.scheda(piano.uguale ? B.testo('Niente: è la tua scheda.', 'secondario') : B.punti(piano.cambi)))
          : null,
        B.testo('Vale solo per questi giorni: lunedì torna la scheda. Le sedute già fatte non cambiano.'),
      ],
    };
  });
}

// La riga che ricorda la modifica in corso; un tocco la spiega e permette di tornare alla scheda.
export function rigaSettimana(ctx, dati, date = dateStr()) {
  const prog = schedaAttuale(dati);
  const s = prog ? settimanaDel(prog, date) : null;
  if (!s) return null;
  return {
    id: 'settimana-modificata',
    icona: 'calendario',
    tinta: 'gym',
    titolo: 'Settimana modificata',
    sotto: `${s.sessions.length === 1 ? 'Una seduta' : `${s.sessions.length} sedute`}, poi torna la scheda`,
    azione: () =>
      ctx
        .foglio(
          (c) => ({
            ...B.barra('Settimana modificata'),
            blocchi: [
              B.scheda(B.punti(s.cambi)),
              B.lista(
                { icona: 'regola', titolo: 'Cambia ancora', azione: () => c.chiudi((x) => settimanaDiversa(x)) },
                {
                  icona: 'ripristina',
                  titolo: 'Torna alla scheda',
                  sotto: 'Le sedute già fatte restano',
                  azione: async () => {
                    await c.repo.annullaSettimana(s.id);
                    c.chiudi();
                    ctx.avviso('Tornata la scheda', { fn: () => ctx.repo.annullaSettimana(s.id, false) });
                  },
                },
              ),
            ],
          }),
          {},
          { misura: 'media' },
        )
        .then((f) => f?.(ctx)),
  };
}

export function azioneSuggerimento(ctx, a) {
  if (a.kind === 'nav') return ctx.vai(a.href);
  if (a.kind === 'occ-open') return apriPrevista(ctx, a.occ);
  if (a.kind === 'occ-move') return sposta(ctx, a.occ);
  if (a.kind === 'occ-skip') return salta(ctx, a.occ);
  if (a.kind === 'campo') return menuCampo(ctx, a.date);
  if (a.kind === 'piano') return apriPiano(ctx, a.piano);
  if (a.kind === 'settimana') return settimanaDiversa(ctx, { leggera: !!a.leggera });
  if (a.kind === 'attiva-campo') return attivaCampo(ctx);
  if (a.kind === 'esegui') return a.esegui(ctx);
  return null;
}
