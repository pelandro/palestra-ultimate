// «Che cosa vuoi cambiare?»: una richiesta a parole (o scelta da un elenco) diventa una delle proposte che l'app sa già fare
// (core/richieste.js). Qui si apre la proposta giusta: ognuna mostra che cosa cambia prima di applicarla e si annulla. Il testo resta sul telefono.
import { capisci, pronte, ESEMPI, unisciProfilo, cambiProfilo } from '../../../public/js/core/richieste.js';
import { anteprimaCambi } from '../../../public/js/core/migliora.js';
import { proponiGiorni, giorniServono, giorniUsati } from '../../../public/js/core/giorniScheda.js';
import { MOTIVI_SOSTITUZIONE } from '../../../public/js/core/sostituzione.js';
import { RUOLI, RUOLI_CONTINUI } from '../../../public/js/core/catalogoNucleo.js';
import { ruoloDi } from '../../../public/js/core/catalog.js';
import { nonProporre } from '../../../public/js/core/memoria.js';
import { orizzonte, argomenti } from '../../../public/js/core/orizzonte.js';
import { dateStr, addDays, GIORNI_BREVI, GIORNI_NOMI } from '../../../public/js/core/dates.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { settimanaDiversa, sposta, salta, inizia } from './azioni.js';
import { apriPiano } from './orizzonte.js';
import { scegliSostituto } from './esercizi.js';
import { nuovoBlocco } from './blocco.js';
import { migliora, misureScheda } from './migliora.js';
import { ricorda } from './memoria.js';
import { sonoFermo } from './fermo.js';
import { altraPalestra } from './palestre.js';
import { p } from '../../../public/js/core/parametri.js';
import * as B from '../blocchi.js';

const LIVELLO_TECNICO = 3; // i più difficili del catalogo
const LONTANO = 14; // giorni in cui si cerca la prossima seduta prevista
const nomiGiorni = (l) => (l.length ? l.map((g) => GIORNI_NOMI[g - 1]).join(' e ') : 'senza giorno');

export async function cheCosaCambiare(ctx, id = null) {
  const { repo } = ctx;
  const oggi = dateStr();
  const [data, esercizi, inCorso] = await Promise.all([loadData(repo), repo.listExercises(), repo.inProgress()]);
  const attuale = data.programs.find((x) => x.isCurrent && !x.archived);
  const prog = await repo.getProgram(id || attuale?.id);
  if (!prog?.active) return ctx.avviso('Prima serve una scheda.');
  const previste = planFor(data, oggi, addDays(oggi, LONTANO), oggi).items.filter((o) => o.programId === prog.id && o.status === 'programmata');
  const stato = {
    sessions: prog.active.sessions,
    esercizi,
    eventi: data.events,
    oggi,
    attuale: !!prog.isCurrent,
    inCorso: !!inCorso,
    previstaOggi: previste.some((o) => o.date === oggi),
    giorniPartita: data.profile.giorniPartita || [],
    attrezzatura: data.profile.attrezzatura || [],
  };
  const scelta = await ctx.foglio((c) => {
    const st = c.stato;
    const segui = (r) => {
      if (r.tipo === 'azione') return c.chiudi({ ...r, testo: st.t || '' });
      st.r = r;
      return c.render();
    };
    const chiedi = () => ((st.t || '').trim() ? segui(capisci(st.t, stato)) : c.avviso("Scrivi che cosa vuoi, oppure scegli dall'elenco."));
    const righe = (xs) =>
      B.lista(
        xs.map((x, i) => ({
          id: `${i}-${x.titolo}`,
          icona: x.icona || null,
          tinta: x.icona ? 'gym' : null,
          titolo: x.titolo,
          sotto: x.sotto || null,
          azione: () => segui(x.esito),
        })),
      );
    const r = st.r;
    return {
      ...B.barra('Che cosa vuoi cambiare?'),
      blocchi: [
        B.nota(
          st.t,
          (v) => {
            st.t = v;
          },
          { segnaposto: 'Per esempio: più quadricipiti, meno petto', righe: 2, max: 500, nome: 'La tua richiesta, a parole' },
        ),
        B.bottone('Continua', chiedi, { stile: r ? 'secondario' : 'principale' }),
        r
          ? B.sezione(
              r.capito?.length ? `Ho capito: ${r.capito.join(' · ').toLowerCase()}` : r.tipo === 'niente' ? 'Non ho capito' : 'Una domanda',
              {},
              B.testo(r.testo, 'corpo'),
              r.scelte?.length ? righe(r.scelte) : null,
              r.avviso ? B.testo(r.avviso) : null,
              B.bottone(
                "Torna all'elenco",
                () => {
                  st.r = null;
                  return c.render();
                },
                { stile: 'testo' },
              ),
            )
          : [
              B.sezione(
                'Per esempio',
                {},
                B.chips(
                  ESEMPI.map((t) => [t, t]),
                  null,
                  (t) => {
                    st.t = t;
                    return segui(capisci(t, stato));
                  },
                  'Esempi di richieste',
                ),
              ),
              B.sezione('Oppure scegli', {}, righe(pronte(stato))),
            ],
      ],
    };
  });
  return scelta ? esegui(ctx, scelta, { prog, data, esercizi, previste, inCorso, oggi }) : null;
}

function esegui(ctx, a, x) {
  const { prog, data, previste, oggi, inCorso } = x;
  const { profile: profilo } = data;
  const prevista = () => (a.data ? previste.find((o) => o.date === a.data) : previste[0]);
  const conPrevista = (fn) => {
    const o = prevista();
    return o
      ? fn(ctx, o).then(() => ctx.render())
      : ctx.avviso(a.data ? "In quel giorno non c'è una seduta prevista." : 'Non ci sono sedute previste nei prossimi giorni.');
  };
  // le variazioni precise su un esercizio: in ogni seduta in cui compare, tranne lo spostamento
  const dove = () =>
    prog.active.sessions
      .flatMap((s) => s.exercises.map((pe) => ({ s, pe, ex: x.esercizi.find((e) => e.id === pe.exerciseId) })))
      .filter((v) => (a.exId ? v.pe.exerciseId === a.exId : !a.principali || (v.pe.ruolo || ruoloDi(v.ex)) === 'principale'));
  const nomeDi = (id) => x.esercizi.find((e) => e.id === id)?.name || 'Esercizio';
  const mia = { motivoId: 'esigenze', motivo: 'Richiesta tua' };
  const guida = (patch) => ctx.vai(`#/schede/guidata${Object.keys(patch).length ? `?da=${encodeURIComponent(JSON.stringify(patch))}` : ''}`);
  const fai = {
    migliora: () => migliora(ctx, prog.id, { patch: a.patch || null, solo: a.solo || null, ...(a.solo?.momento ? { titolo: 'Adatta la scheda' } : {}) }),
    crescere: () =>
      migliora(ctx, prog.id, {
        titolo: a.muscoli.length ? 'Far crescere' : 'Basta mantenere',
        patch: { ...(a.muscoli.length ? { muscoliCrescere: a.muscoli } : {}), ...(a.mantenere.length ? { muscoliMantenere: a.mantenere } : {}) },
        solo: { cresce: a.muscoli, cala: a.mantenere },
      }),
    tempoSempre: () =>
      migliora(ctx, prog.id, {
        titolo: `Sedute da ${a.minuti} minuti`,
        patch: { minutiSeduta: a.minuti },
        solo: !Number(profilo.minutiSeduta) || a.minuti < Number(profilo.minutiSeduta) ? { durata: true } : null,
      }),
    esercizio: () => cambiaEsercizio(ctx, a, x),
    aggiungi: () =>
      anteprima(ctx, x, {
        titolo: 'Aggiungi un esercizio',
        variazioni: [{ tipo: 'aggiungi', aSessionId: a.sessionId, aExerciseId: a.exId, motivoId: 'esigenze', motivo: 'Richiesta tua' }],
      }),
    giorniScheda: () => giorniScheda(ctx, a, x),
    fermo: () => sonoFermo(ctx, { motivo: a.motivo, al: a.al }),
    carico: () => ctx.vai(`#/progressi/esercizio/${a.exId}`),
    palestra: () => {
      const o = previste[0];
      return o ? altraPalestra(ctx, o, { attrezzi: a.attrezzi, senza: a.senza }) : ctx.avviso('Non ci sono sedute previste nei prossimi giorni.');
    },
    scambia: () => {
      const nuovo = x.esercizi.find((e) => e.id === a.aExId);
      return anteprima(ctx, x, {
        titolo: `${nomeDi(a.exId)} → ${nuovo.name}`,
        avviso:
          nuovo.level === LIVELLO_TECNICO
            ? `${nuovo.name} è un esercizio tecnico: se non lo conosci, imparalo con carichi leggeri e, se puoi, con qualcuno che ti guardi.`
            : null,
        variazioni: dove().map(({ pe }) => ({ tipo: 'sostituisci', peId: pe.id, aExerciseId: a.aExId, ...mia })),
      });
    },
    serie: () =>
      anteprima(ctx, x, {
        titolo: `${nomeDi(a.exId)}: una serie in ${a.delta > 0 ? 'più' : 'meno'}`,
        variazioni: dove()
          .slice(0, a.delta > 0 ? 1 : undefined)
          .map(({ pe }) => ({ tipo: 'serie', peId: pe.id, delta: a.delta, ...mia })),
      }),
    schema: () =>
      anteprima(ctx, x, {
        titolo: `${nomeDi(a.exId)}: ${a.sets} × ${a.repsMin === a.repsMax ? a.repsMin : `${a.repsMin}–${a.repsMax}`}`,
        variazioni: dove().flatMap(({ pe }) => [
          { tipo: 'ripetizioni', peId: pe.id, repsMin: a.repsMin, repsMax: a.repsMax, ...mia },
          { tipo: 'serie', peId: pe.id, delta: a.sets - pe.sets, ...mia },
        ]),
      }),
    recuperi: () => {
      const passo = p('variazione.passoRecuperoSec') * a.verso;
      return anteprima(ctx, x, {
        titolo: a.verso > 0 ? 'Più recupero' : 'Meno recupero',
        variazioni: dove()
          .filter(({ pe }) => pe.restSec > 0)
          .map(({ pe }) => ({
            tipo: 'recupero',
            peId: pe.id,
            restSec: Math.max(p('variazione.passoRecuperoSec'), Math.min(p('variazione.recuperoMaxSec'), pe.restSec + passo)),
            ...mia,
          })),
      });
    },
    spostaEsercizio: () =>
      anteprima(ctx, x, {
        titolo: `Sposta ${nomeDi(a.exId)}`,
        variazioni: dove()
          .slice(0, 1)
          .map(({ pe }) => ({ tipo: 'sposta', peId: pe.id, aSessionId: a.aSessionId, ...mia })),
      }),
    settimana: () => settimanaDiversa(ctx, { leggera: !!a.leggera, minuti: a.minuti ?? null, giorni: a.giorni || [], prossima: !!a.prossima }),
    tempoOggi: async () => {
      if (inCorso) return ctx.vai(`#/seduta/${inCorso.id}?minuti=${a.minuti || ''}`);
      const o = previste.find((k) => k.date === oggi);
      if (!o) return ctx.avviso("Oggi non c'è una seduta prevista.");
      return (await ctx.chiedi({
        titolo: `Iniziare «${o.sessionName}»?`,
        testo: 'Appena parte ti propongo che cosa lasciare per stare nel tempo.',
        ok: 'Inizia',
      }))
        ? inizia(ctx, o, oggi, { minuti: a.minuti || '' })
        : null;
    },
    gara: () => {
      const s = orizzonte(argomenti(data, new Map(x.esercizi.map((e) => [e.id, e])), oggi)).find((k) => k.piano && k.gara?.id === a.eventoId);
      return s ? apriPiano(ctx, s) : ctx.vai(`#/attivita/${a.eventoId}`);
    },
    nuovoEvento: () => ctx.vai(`#/attivita/nuova?tipo=${a.evento}${a.data ? `&data=${a.data}` : ''}`),
    sposta: () => conPrevista(sposta),
    salta: () => conPrevista(salta),
    progressione: () => ctx.vai(`#/schede/${prog.id}/progressione`),
    blocco: () => nuovoBlocco(ctx, prog.id),
    guidata: () => guida(a.patch),
    profilo: () => segna(ctx, profilo, a.patch, x.esercizi),
    claude: async () => {
      const { assistente } = await ctx.repo.getSettings();
      if (a.testo.trim()) await ctx.repo.saveSettings({ assistente: { ...(assistente || {}), richiestaUtente: a.testo.trim() } });
      return ctx.vai('#/schede/claude');
    },
  }[a.azione];
  if (!fai) throw new Error(`Richiesta sconosciuta: ${a.azione}`);
  return fai();
}

async function segna(ctx, prima, patch, esercizi) {
  const dopo = unisciProfilo(prima, patch);
  const cambi = cambiProfilo(prima, dopo, new Map(esercizi.map((e) => [e.id, e])));
  if (!cambi.length) return ctx.avviso("Nel profilo c'è già.");
  const campi = cambi.map((c) => c.campo);
  await ctx.repo.saveProfile(Object.fromEntries(campi.map((k) => [k, dopo[k]])));
  return ctx.avviso(`Nel profilo: ${cambi.map((c) => c.titolo.toLowerCase()).join(', ')}`, {
    fn: () => ctx.repo.saveProfile(Object.fromEntries(campi.map((k) => [k, prima[k]]))),
  });
}

// Un esercizio si cambia ovunque compaia, con lo stesso: altrimenti le due sedute racconterebbero storie diverse.
async function cambiaEsercizio(ctx, a, x) {
  const { prog, data, esercizi } = x;
  const ex = esercizi.find((e) => e.id === a.exId) || (await ctx.repo.getExercise(a.exId));
  const dove = prog.active.sessions.flatMap((s) => s.exercises.filter((pe) => pe.exerciseId === a.exId).map((pe) => ({ s, pe })));
  const ruolo = dove[0]?.pe.ruolo || ruoloDi(ex);
  const avviso = RUOLI_CONTINUI.includes(ruolo)
    ? `«${ex.name}» è un esercizio ${RUOLI[ruolo].toLowerCase()}: tenerlo a lungo aiuta a vedere i progressi. Cambialo se hai un motivo concreto.`
    : null;
  if (a.togli)
    return anteprima(ctx, x, {
      titolo: `Togli ${ex.name}`,
      avviso,
      variazioni: dove.map(({ pe }) => ({ tipo: 'togli', peId: pe.id, motivoId: 'esigenze', motivo: 'Richiesta tua' })),
    });
  const settings = await ctx.repo.getSettings();
  const presenti = prog.active.sessions.flatMap((s) => s.exercises.map((pe) => pe.exerciseId));
  const s = await scegliSostituto(ctx, {
    ex,
    esercizi,
    profilo: data.profile,
    presenti,
    preferiti: settings.preferiti || [],
    nonProposti: nonProporre(settings),
    motivo: a.motivo,
    conOccupato: false,
  });
  if (!s) return null;
  const m = MOTIVI_SOSTITUZIONE.find((k) => k.id === s.motivo);
  return anteprima(ctx, x, {
    titolo: `${ex.name} → ${s.ex.name}`,
    avviso: s.motivo === 'disagio' ? null : avviso,
    nonPiace: s.motivo === 'non-piace' ? ex.id : null,
    variazioni: dove.map(({ pe }) => ({ tipo: 'sostituisci', peId: pe.id, aExerciseId: s.ex.id, motivoId: m.motivoId, motivo: m.label })),
  });
}

// Che cosa cambia, che cosa resta e quali problemi nascerebbero: poi si applica o si lascia stare.
async function anteprima(ctx, x, { titolo, variazioni, avviso = null, nonPiace = null }) {
  const { repo } = ctx;
  const { prog, data, oggi } = x;
  const [tutti, settings] = await Promise.all([repo.listExercises({ withArchived: true }), repo.getSettings()]);
  const exMap = new Map(tutti.map((e) => [e.id, e]));
  const res = anteprimaCambi({
    program: prog,
    version: prog.active,
    variazioni,
    exMap,
    profilo: data.profile,
    settings,
    oggi,
    misure: misureScheda({ workouts: data.workouts, events: data.events, tempi: data.tempi, exMap, oggi }),
  });
  if (!res.ok) return ctx.avviso(res.errors[0]);
  if (!res.changeLog.length) return ctx.avviso('Nella scheda è già così.');
  const fatto = await ctx.foglio(
    (c) => ({
      ...B.barra(titolo, {
        etichetta: 'Applica',
        salva: async () => {
          const v = await repo.saveProgramVersion(prog.id, {
            sessions: res.sessions,
            note: 'Modifica chiesta da te',
            origin: 'progressione',
            changeLog: res.changeLog,
          });
          const { nota, annulla } = await ricorda(ctx, { version: prog.active, variazioni, nonPiace });
          ctx.avviso(`Versione ${v.number} creata${nota ? `. ${nota}` : ''}`, {
            fn: async () => {
              if (await repo.annullaVersione(prog.id, v.id, prog.active.id)) await annulla();
            },
          });
          return c.chiudi(true);
        },
      }),
      blocchi: [
        avviso ? B.avviso('info', avviso) : null,
        B.sezione(
          'Che cosa cambia',
          {},
          res.effetti.length
            ? B.lista(
                res.effetti.map((t) => {
                  const [k, v] = t.split(': ');
                  return { titolo: k, sotto: v };
                }),
              )
            : B.scheda(B.testo('Serie per muscolo e durata restano uguali.', 'secondario')),
        ),
        res.nuovi.length
          ? B.sezione(
              'Da sapere',
              {},
              res.nuovi.map((k) => B.avviso('attenzione', k.testo, { tono: 'attenzione' })),
            )
          : null,
        res.supersetSciolti?.length ? B.testo('Un superset non è più possibile: si fa un esercizio alla volta.') : null,
        B.testo("Tutto il resto della scheda resta com'è, e le sedute già svolte non cambiano."),
      ],
    }),
    {},
    { misura: 'media' },
  );
  return fatto ? ctx.render() : null;
}

// Solo i giorni: le sedute restano quelle.
async function giorniScheda(ctx, a, x) {
  const { repo } = ctx;
  const { prog, data } = x;
  const { sessions } = prog.active;
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const servono = giorniServono(sessions);
  const TUTTI = GIORNI_NOMI.map((_, i) => i + 1);
  const senza = (l) => l.filter((g) => !(a.libera || []).includes(g));
  const partenza =
    a.giorni ||
    (a.lontano
      ? TUTTI
      : a.libera?.length
        ? (() => {
            const usati = senza(giorniUsati(sessions));
            return usati.length >= servono ? usati : senza(data.profile.giorniDisponibili?.length >= servono ? data.profile.giorniDisponibili : TUTTI);
          })()
        : [...giorniUsati(sessions), ...(a.anche || [])]);
  const fatto = await ctx.foglio((c) => {
    const st = c.stato;
    st.g ??= [...new Set(partenza)];
    const r = proponiGiorni({ sessions, exMap, profilo: data.profile, giorni: st.g });
    return {
      ...B.barra('Giorni della scheda', {
        etichetta: 'Applica',
        salva: async () => {
          if (!r.ok) return c.avviso(`Servono ${servono} giorni per queste sedute.`);
          if (r.uguale) return c.avviso('I giorni sono già questi.');
          const v = await repo.saveProgramVersion(prog.id, { sessions: r.sessions, note: 'Giorni cambiati', origin: 'manuale' });
          ctx.avviso('Giorni cambiati', { fn: () => repo.annullaVersione(prog.id, v.id, prog.active.id) });
          return c.chiudi(true);
        },
      }),
      blocchi: [
        B.sezione(
          'In quali giorni puoi?',
          {
            info: "Puoi indicarne più di quelli che servono: l'app sceglie i migliori. Prima guarda partite e allenamenti di campo del profilo, poi evita gambe pesanti in giorni di fila, poi sposta meno sedute possibile.",
          },
          B.scheda(
            B.giorni(
              TUTTI.map((g) => [g, GIORNI_BREVI[g - 1], null, GIORNI_NOMI[g - 1]]),
              st.g,
              (g) => {
                st.g = st.g.includes(g) ? st.g.filter((k) => k !== g) : [...st.g, g].sort((p, q) => p - q);
                c.render();
              },
              'Giorni in cui puoi allenarti',
            ),
          ),
        ),
        r.ok
          ? B.sezione(
              'Le tue sedute',
              {},
              B.lista(
                r.sessions.map((s, i) => {
                  const da = sessions[i].weekdays || [];
                  const uguale = [...da].sort().join() === [...s.weekdays].sort().join();
                  return { id: s.id, titolo: s.name, sotto: uguale ? "resta com'è" : `prima: ${nomiGiorni(da)}`, valore: nomiGiorni(s.weekdays) };
                }),
              ),
            )
          : B.avviso(
              'info',
              `Le sedute occupano ${servono} ${servono === 1 ? 'giorno' : 'giorni'}: ne ${r.mancano === 1 ? 'manca uno' : `mancano ${r.mancano}`}. Con meno giorni conviene una scheda pensata per quelli.`,
              {
                bottoni: [
                  B.bottone(
                    'Prepara una bozza',
                    () => {
                      c.chiudi(false);
                      return ctx.vai(
                        `#/schede/guidata?da=${encodeURIComponent(JSON.stringify({ giorniSettimana: Math.max(1, st.g.length), giorniDisponibili: st.g }))}`,
                      );
                    },
                    { piccolo: true },
                  ),
                ],
              },
            ),
        r.ok && r.avvisi.length
          ? B.sezione(
              'Da sapere',
              {},
              r.avvisi.map((k) => B.avviso(k.livello === 'avviso' ? 'attenzione' : 'info', k.testo, k.livello === 'avviso' ? { tono: 'attenzione' } : {})),
            )
          : null,
        B.testo("Gli esercizi non cambiano. Il calendario usa i giorni nuovi da oggi: ciò che hai già fatto resta dov'è."),
      ],
    };
  });
  return fatto ? ctx.render() : null;
}
