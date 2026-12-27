// «Chiedi a Claude»: richiesta da copiare, lettura della risposta, revisione e approvazione. Nessuna chiamata di rete.
import { fornitore } from '../../../public/js/core/assistente.js';
import {
  buildSummary,
  riassuntoContenuto,
  confrontaConAttuale,
  controlliApp,
  sostituisciInProposta,
  OPZIONI_PREDEFINITE,
} from '../../../public/js/core/proposteAI.js';
import { BASE, baseById, EVIDENZE } from '../../../public/js/core/baseMetodologica.js';
import { LIVELLI_CONTROLLO } from '../../../public/js/core/qualitaProgramma.js';
import { describePlan } from '../../../public/js/core/programs.js';
import { formatDate, dateStr } from '../../../public/js/core/dates.js';
import { nonProporre } from '../../../public/js/core/memoria.js';
import { VERSIONE_APP } from '../../../public/js/core/versione.js';
import { alternativePerMotivo } from '../../../public/js/core/sostituzione.js';
import { scegliAlPosto, infoEsercizio } from './esercizi.js';
import { etichetteSuperset } from '../../../public/js/ui/comuni.js';
import { giorniTesto as gt } from './schede.js';
import { unisci, miniatura } from '../vista/base.js';
import * as B from '../blocchi.js';

const STATI = { in_revisione: ['Da rivedere', 'torneo'], approvata: ['Approvata', 'gym'], rifiutata: ['Rifiutata', 'altro'] };
const giorniTesto = (wd) => gt(wd) || 'giorni non indicati';
const COME = [
  "L'app prepara un riepilogo dei tuoi dati: vedi esattamente cosa contiene.",
  '«Copia e apri Claude»: lo incolli in una conversazione.',
  "Copi la sua risposta e torni qui: con un tocco l'app la legge e la controlla.",
  'Rivedi il confronto con la scheda attuale e, solo se vuoi, approvi.',
];
const VOCI = [
  ['profilo', 'Dati atleta', 'Esperienza, disponibilità, attrezzatura, obiettivi (senza nome)'],
  ['limitazioni', 'Limitazioni, infortuni e zone delicate', 'Solo se li hai scritti nel profilo: servono a evitare esercizi'],
  ['note', 'Note libere del profilo', 'Di solito non servono'],
  ['testoLibero', 'Testi delle registrazioni', 'Titoli di attività, motivi di assenza e testo dei protocolli'],
  ['storico', 'Sedute recenti', 'Nel periodo scelto: carichi, serie, sforzo, sedute saltate'],
  ['resoconto', "Com'è andata la scheda attuale", 'Sedute fatte e previste, volume, sforzo, carichi, test: un riassunto, non i dati grezzi'],
  ['recupero', 'Recupero e orologio', "Sensazioni scritte da te e numeri dell'orologio confrontati con la tua media: solo numeri, nessuna nota"],
  ['eventi', 'Tornei e attività', 'Calendario di gare e allenamenti di Ultimate'],
  ['test', 'Test atletici', 'Risultati con protocollo e lato'],
];
const METODO = [
  ['generali', 'Anche esercizi generali', "Schiena, braccia, petto, spalle: di norma no, così la scheda resta specifica per l'Ultimate"],
  [
    'base',
    'Base metodologica',
    `${BASE.length} punti dalle tue ricerche (Consensus e Perplexity) e da fonti verificate su PubMed, con il livello di evidenza di ciascuno`,
  ],
];

export async function hub(ctx) {
  const { repo, stato: st } = ctx;
  const prov = fornitore('manuale');
  const settings = await repo.getSettings();
  const opz = (st.opz ??= { ...OPZIONI_PREDEFINITE, ...(settings.assistente || {}) });
  if (st.visto === undefined) {
    st.visto = !!settings.claudeComeVisto;
    if (!st.visto) await repo.saveSettings({ claudeComeVisto: true }).catch(() => {});
  }
  const [profile, programs, workouts, events, tests, testTypes, exercises, recovery, garmin, tempi, proposte] = await Promise.all([
    repo.getProfile(),
    repo.listProgramsFull(),
    repo.listWorkouts(),
    repo.listEvents(),
    repo.listTests(),
    repo.testTypes(),
    repo.listExercises(),
    repo.listRecovery(),
    repo.listGarminGiorni(),
    repo.tempi(),
    repo.listProposals(),
  ]);
  const input = {
    today: dateStr(),
    nonProporre: nonProporre(settings),
    profile,
    programs,
    workouts,
    events,
    tests,
    testTypes,
    exercises,
    recovery,
    garmin,
    versioneApp: VERSIONE_APP,
  };
  const summary = buildSummary(input, opz);
  const { testo } = prov.preparaRichiesta(summary, { base: opz.base });
  const ri = riassuntoContenuto(summary, testo, { base: opz.base });
  const salva = async () => {
    await repo.saveSettings({ assistente: { ...opz } });
    return ctx.render();
  };
  const TUTTE = [...VOCI, ...METODO];
  const includi = () =>
    ctx
      .foglio((c) => {
        const sw = ([k, t, spiega]) =>
          B.interruttore(
            t,
            opz[k],
            async (v) => {
              opz[k] = v;
              await repo.saveSettings({ assistente: { ...opz } });
              c.render();
            },
            { spiega },
          );
        return {
          ...B.barra('Cosa includere'),
          blocchi: [
            B.sezione('Dati', {}, B.lista(VOCI.map(sw))),
            B.sezione('Metodo', {}, B.lista(METODO.map(sw))),
            B.testo(
              "Meno dati invii, meno precisa sarà la proposta. La base metodologica non contiene dati personali: senza, Claude si affida solo alle sue conoscenze generali. Le informazioni di salute non vengono mai interpretate dall'app.",
            ),
          ],
        };
      })
      .then(() => ctx.render());
  const controlla = async () => {
    st.esito = null;
    const cur = programs.find((x) => x.isCurrent && !x.archived);
    const attuale = cur ? cur.versions.find((v) => v.id === cur.activeVersionId) || cur.versions[cur.versions.length - 1] : null;
    const r = prov.leggiRisposta(st.risposta || '', {
      ritmo: tempi.ritmo,
      knownIds: new Set((summary.allowedExercises || exercises).map((e) => e.id)),
      profile,
      esercizi: new Map(exercises.map((e) => [e.id, e])),
      attuale,
    });
    if (r.ok && r.tipo === 'plan') {
      const rec = await repo.createProposal({
        proposal: r.proposta,
        controlli: r.controlli,
        meta: {
          base: !!opz.base,
          richiesta: { caratteri: testo.length, schemaVersion: summary.schemaVersion, generatedOn: summary.generatedOn },
          fornitore: prov.id,
        },
      });
      st.risposta = '';
      ctx.avviso('Proposta letta: controllala prima di decidere');
      return ctx.vai(`#/schede/claude/proposta/${rec.id}`);
    }
    st.esito = r;
    return ctx.render();
  };
  const pronta = !!(st.risposta || '').trim();
  const e = st.esito;
  // al ritorno da Claude: se dopo la copia gli appunti sono cambiati si propone di leggerli. Il contenuto si legge solo al tocco.
  const app = settings.claudeCopiato != null ? await ctx.nativo('appunti') : null;
  const tornata = !!(app?.testo && app.conto !== settings.claudeCopiato) && !pronta && !e;
  const copia = async () => {
    const r = await ctx.nativo('copia', { testo });
    await repo.saveSettings({ claudeCopiato: r?.conto ?? null });
    st.copiato = true;
  };
  const leggi = async () => {
    const t = await ctx.nativo('incolla');
    await repo.saveSettings({ claudeCopiato: null });
    if (typeof t !== 'string' || !t.trim()) return ctx.avviso("Negli appunti non c'è testo");
    st.risposta = t;
    return controlla();
  };
  return {
    titolo: 'Chiedi a Claude',
    sotto: 'Una scheda proposta, che approvi tu',
    tono: 'ultimate',
    blocchi: [
      tornata
        ? B.scheda(
            B.testata('lampadina', 'Hai copiato la risposta di Claude?', { tinta: 'ultimate' }),
            B.testo('Ho visto un testo nuovo negli appunti. Lo leggo solo se tocchi qui.', 'secondario'),
            B.principale('Leggi la risposta copiata', leggi, { icona: 'incolla' }),
          )
        : null,
      proposte.length
        ? B.sezione(
            'Le tue proposte',
            {},
            B.lista(
              [...proposte]
                .sort((a, b) => (b.status === 'in_revisione') - (a.status === 'in_revisione'))
                .map((x) => ({
                  id: x.id,
                  icona: 'lampadina',
                  tinta: 'ultimate',
                  titolo: x.proposal.name,
                  sotto: unisci(formatDate(x.createdAt.slice(0, 10)), x.result ? `versione ${x.result.versionNumber}` : null),
                  etichetta: STATI[x.status][0],
                  tintaEtichetta: STATI[x.status][1],
                  azione: () => ctx.vai(`#/schede/claude/proposta/${x.id}`),
                })),
            ),
          )
        : null,
      st.visto
        ? null
        : B.scheda(
            B.testata('lampadina', 'Come funziona', { tinta: 'ultimate' }),
            { ...B.punti(COME), numerati: true },
            B.testo(`${prov.nota} Nulla viene inviato da questa app.`),
          ),
      B.sezione(
        '1. Prepara la richiesta',
        { info: st.visto ? [...COME.map((x, i) => `${i + 1}. ${x}`), `${prov.nota} Nulla viene inviato da questa app.`] : null },
        B.nota(
          opz.richiestaUtente,
          async (v) => {
            opz.richiestaUtente = v;
            await repo.saveSettings({ assistente: { ...opz } });
          },
          { segnaposto: 'Per esempio: più potenza in vista dei Nazionali', righe: 2, max: 500, nome: 'Che cosa vuoi? (facoltativo)' },
        ),
        {
          ...B.testo('Periodo da analizzare', 'titoletto'),
          titolo: 'Periodo da analizzare',
          info: ['Sedute, volume e resoconto riguardano questo periodo. «Dalla scheda» parte da quando segui la scheda attuale (da 4 settimane a un anno).'],
        },
        B.segmenti(
          [
            [28, '4 sett.'],
            [56, '8 sett.'],
            [84, '12 sett.'],
            ['scheda', 'Dalla scheda'],
          ],
          opz.periodoScheda ? 'scheda' : Number(opz.periodoGiorni),
          (v) => {
            opz.periodoScheda = v === 'scheda';
            if (v !== 'scheda') opz.periodoGiorni = v;
            return salva();
          },
          'Periodo da analizzare',
        ),
        B.lista({
          titolo: 'Cosa includi',
          sotto: 'Dati e base metodologica',
          valore: `${TUTTE.filter(([k]) => opz[k]).length} di ${TUTTE.length}`,
          azione: includi,
        }),
        summary.criticalMissing?.length
          ? B.avviso(
              'attenzione',
              `Nel profilo mancano dati importanti (${summary.criticalMissing.join(', ')}). Claude ti farà delle domande invece di inventarli.`,
              { tono: 'attenzione', bottoni: [B.bottone('Compila il profilo', () => ctx.vai('#/profilo/dati'), { piccolo: true })] },
            )
          : null,
        B.apribile(
          'Cosa viene copiato',
          {
            icona: 'lista',
            sotto: 'Mai il tuo nome',
            aperto: !!st.dett,
            onCambio: (x) => {
              st.dett = x;
            },
          },
          B.testo(ri.righe.join('\n')),
          B.testo(`${ri.caratteri.toLocaleString('it-IT')} caratteri, circa ${ri.tokenApprossimati.toLocaleString('it-IT')} token.`),
          B.bottone('Mostra il testo completo', () => ctx.foglio(() => ({ ...B.barra('Testo della richiesta'), blocchi: [B.testo(testo, 'codice')] }))),
        ),
        B.bottone(
          'Copia e apri Claude',
          async () => {
            await copia();
            ctx.avviso('Copiato: incollalo in Claude');
            await ctx.nativo('apri', { url: 'https://claude.ai/new' });
            ctx.render();
          },
          { icona: 'copia', stile: pronta || tornata || e ? 'secondario' : 'principale' },
        ),
        B.bottoni(
          B.bottone(
            'Copia',
            async () => {
              await copia();
              ctx.avviso('Copiato: incollalo in Claude');
              ctx.render();
            },
            { nome: 'Copia la richiesta', piccolo: true },
          ),
          B.bottone('Condividi…', () => ctx.nativo('condividi', { testo, titolo: 'Richiesta di scheda' }), { icona: 'carica', piccolo: true }),
        ),
      ),
      B.sezione(
        '2. Leggi la risposta di Claude',
        {},
        B.bottone('Incolla e controlla', leggi, { icona: 'incolla' }),
        B.nota(
          st.risposta,
          (v) => {
            const prima = !!(st.risposta || '').trim();
            st.risposta = v;
            if (prima !== !!v.trim()) ctx.render();
          },
          { segnaposto: 'Oppure scrivila o incollala qui', righe: pronta ? 5 : 2, nome: 'Risposta di Claude' },
        ),
        pronta ? B.principale('Controlla la proposta', controlla) : null,
        e?.ok
          ? B.scheda(
              B.testata('lampadina', 'Claude ha bisogno di chiarimenti', { tinta: 'ultimate' }),
              { ...B.punti(e.domande), numerati: true },
              B.testo('Rispondi in Claude, nella stessa conversazione. Quando ti propone la scheda, copia la risposta e incollala qui.'),
            )
          : e
            ? B.scheda(
                B.testata('attenzione', 'Non posso usare questa risposta', { tinta: 'pericolo' }),
                B.punti(e.errors),
                e.erroriTotali > e.errors.length ? B.testo(`…e altri ${e.erroriTotali - e.errors.length} errori.`) : null,
                B.testo('Nulla è stato importato. Puoi chiedere a Claude di correggere questi punti e incollare di nuovo la risposta.'),
              )
            : null,
      ),
    ],
  };
}

const ICO = {
  ok: ['spunta', 'gym'],
  suggerimento: ['info', 'ultimate'],
  info: ['info', 'ultimate'],
  avviso: ['attenzione', 'torneo'],
  attenzione: ['attenzione', 'pericolo'],
  importante: ['attenzione', 'pericolo'],
};
const dettaglioEs = (ctx, pe, ex, exMap, { era = null, cambia = null } = {}) =>
  ctx
    .foglio((c) => {
      const s = (t, v) => (v ? B.sezione(t, {}, B.scheda(B.testo(v, 'corpo'))) : null);
      const basi = (pe.basis || []).map(baseById).filter(Boolean);
      return {
        ...B.barra(ex?.name || pe.exerciseId),
        blocchi: [
          B.testo(describePlan(pe, ex?.measure), 'forte'),
          era ? B.testo(era) : null,
          B.bottoni(
            cambia ? B.bottone('Cambia esercizio', () => c.chiudi(cambia), { icona: 'scambia', piccolo: true }) : null,
            ex ? B.bottone('Come si fa', () => infoEsercizio(c, ex), { icona: 'info', piccolo: true }) : null,
          ),
          s('Perché questo esercizio', pe.rationale),
          s('Esecuzione', pe.intent),
          s('Come scegliere il carico', pe.loadCriterion),
          s('Progressione', pe.progression),
          s('Note', pe.note),
          basi.length ? B.sezione('Base metodologica', {}, B.lista(basi.map((x) => ({ titolo: x.tema, sotto: `${x.fonte} · ${EVIDENZE[x.ev]}` })))) : null,
          s('Alternative', pe.alternatives?.map((a) => exMap.get(a)?.name || a).join(', ')),
        ],
      };
    })
    .then((f) => f?.());

export async function proposta(ctx, { id }) {
  const { repo } = ctx;
  const rec = await repo.getProposal(id);
  if (!rec) return { titolo: 'Proposta', blocchi: [B.vuoto('info', 'Proposta non trovata', 'Forse è stata eliminata.')] };
  const p = rec.proposal;
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const cur = (await repo.listProgramsFull()).find((x) => x.isCurrent && !x.archived) || null;
  const vers = cur ? cur.versions.find((v) => v.id === cur.activeVersionId) || cur.versions[cur.versions.length - 1] : null;
  const conf = vers ? confrontaConAttuale(vers.sessions, p.sessions, exMap) : null;
  const r = conf?.riepilogo;
  // ---- cambiare un esercizio prima di approvare: restano posto e serie, i controlli si rifanno sulla scheda cambiata
  const aperta = rec.status === 'in_revisione' && !rec.deletedAt;
  const mie = new Map((rec.sostituzioni || []).map((x) => [x.peId, x]));
  const ctxSost = async () => ({ profile: await repo.getProfile(), esercizi: exMap, attuale: vers, ritmo: (await repo.tempi()).ritmo });
  const salva = ({ proposal, originale, sostituzioni, controlli }) => repo.modificaProposta(id, { proposal, originale, sostituzioni, controlli });
  const metti = async (pe, ex) => {
    const n = sostituisciInProposta(rec, pe.id, ex, await ctxSost());
    if (n.errore) return ctx.avviso(n.errore);
    await salva(n);
    ctx.avviso(
      n.sciolti.length ? `${ex.name}: superset sciolto, non è compatibile` : `${ex.name} al posto di ${exMap.get(pe.exerciseId)?.name || pe.exerciseId}`,
      {
        fn: async () => {
          await salva(rec);
          return ctx.render();
        },
      },
    );
    return ctx.render();
  };
  const cambia = async (seduta, pe) => {
    const ex = exMap.get(pe.exerciseId);
    const profilo = await repo.getProfile();
    const imp = await repo.getSettings();
    const presenti = seduta.exercises.map((x) => x.exerciseId);
    const era = mie.get(pe.id);
    const alt = alternativePerMotivo({
      ex,
      esercizi: [...exMap.values()],
      motivo: 'non-piace',
      attrezzi: profilo.attrezzatura || [],
      evita: [...(profilo.eserciziEvitati || []), ...nonProporre(imp)],
      presenti,
      preferiti: imp.preferiti || [],
    }).map((x) => x.ex);
    const nuovo = await scegliAlPosto(ctx, {
      ex,
      proposte: [era ? exMap.get(era.da) : null, ...(pe.alternatives || []).map((a) => exMap.get(a)), ...alt],
      escludi: presenti,
      nota: era
        ? `Claude aveva proposto ${exMap.get(era.da)?.name || era.da}: puoi rimetterlo.`
        : 'Le prime sono le alternative indicate da Claude, se ci sono.',
    });
    return nuovo ? metti(pe, nuovo) : null;
  };
  const ripristina = async () => {
    const proposal = { ...p, sessions: rec.originale };
    await salva({ proposal, originale: rec.originale, sostituzioni: [], controlli: controlliApp(proposal, await ctxSost()) });
    ctx.avviso('Tornati gli esercizi proposti da Claude', {
      fn: async () => {
        await salva(rec);
        return ctx.render();
      },
    });
    return ctx.render();
  };
  const guarda = rec.controlli.filter((c) => ['importante', 'avviso', 'attenzione'].includes(c.livello)).length;
  const nEs = p.sessions.reduce((t, x) => t + x.exercises.length, 0);
  const eliminataS = rec.status === 'approvata' && (await repo.getProgram(rec.result.programId))?.eliminata;
  const approva = () =>
    ctx
      .foglio(
        (c) => {
          const st = c.stato;
          st.modo ??= cur ? 'versione' : 'nuova';
          st.att ??= !cur;
          return {
            ...B.barra('Approvare la proposta?', {
              etichetta: 'Approva',
              salva: async () => {
                let res;
                try {
                  res = await repo.approveProposal(id, { modo: st.modo, programId: cur?.id, impostaAttuale: st.att });
                } catch (e) {
                  return ctx.avviso(e.message || 'Non sono riuscito ad approvarla');
                }
                ctx.avviso(st.modo === 'versione' ? `Creata la versione ${res.version.number}` : 'Scheda creata');
                return c.chiudi(res.program.id);
              },
            }),
            blocchi: [
              cur
                ? B.segmenti(
                    [
                      ['versione', 'Nuova versione'],
                      ['nuova', 'Scheda separata'],
                    ],
                    st.modo,
                    (v) => {
                      st.modo = v;
                      c.render();
                    },
                    'Dove salvarla',
                  )
                : null,
              B.testo(
                st.modo === 'versione'
                  ? `Diventa la versione ${cur.versions.length + 1} di «${cur.name}». La versione attuale e le sedute già registrate non cambiano.`
                  : 'Diventa una scheda nuova, accanto alle altre. Le tue schede esistenti non cambiano.',
              ),
              st.modo === 'nuova' && cur
                ? B.lista(
                    B.interruttore('Imposta come scheda attuale', st.att, (v) => {
                      st.att = v;
                    }),
                  )
                : null,
            ],
          };
        },
        {},
        { misura: 'media' },
      )
      .then((x) => x && ctx.vai(`#/schede/${x}`, { sostituisci: true }));
  const citati = new Map();
  for (const s of p.sessions) for (const pe of s.exercises) for (const b of pe.basis || []) citati.set(b, (citati.get(b) || 0) + 1);
  const voci = (t, l, icona, tinta) => (l.length ? B.sezione(t, {}, B.lista(l.map((x) => ({ icona, tinta, titolo: x })))) : null);
  const altri = p.assumptions.length + p.missingData.length + p.warnings.length;
  const riga = B.testo(
    unisci(
      ...(r
        ? [
            `${r.aggiunti} aggiunti`,
            `${r.tolti} tolti`,
            `${r.modificati} modificati`,
            r.seduteNuove ? `${r.seduteNuove} sedute nuove` : null,
            r.seduteRimosse ? `${r.seduteRimosse} sedute tolte` : null,
          ]
        : [`${p.sessions.length} sedute`, `${nEs} esercizi`]),
      `${guarda} ${guarda === 1 ? 'controllo da guardare' : 'controlli da guardare'}`,
    ),
    'secondario',
  );
  const STATO = { aggiunto: ['nuovo', 'gym'], modificato: ['cambiato', 'ultimate'] };
  const righeSeduta = (s, k) => {
    const c = conf?.sedute[k];
    const sup = etichetteSuperset(s.exercises);
    return [
      ...s.exercises.map((pe, i) => {
        const ex = exMap.get(pe.exerciseId);
        const e = c?.stato === 'nuova' ? null : c?.esercizi[i];
        const mia = mie.get(pe.id);
        const [et, tinta] = mia ? ['scelto da te', 'altro'] : STATO[e?.stato] || [];
        const era = mia ? `Al posto di ${exMap.get(mia.da)?.name || mia.da}` : e?.stato === 'modificato' ? `Prima: ${e.da}` : null;
        const cambiaQui = aperta && ex ? () => cambia(s, pe) : null;
        return {
          id: pe.id || `${pe.exerciseId}-${i}`,
          mini: miniatura(ex),
          titolo: ex?.name || pe.exerciseId,
          sotto: unisci(sup[i]?.etichetta, describePlan({ ...pe, abbinato: false }, ex?.measure)),
          nota: era,
          posto: sup[i]?.posto,
          etichetta: et,
          tintaEtichetta: tinta,
          freccia: false,
          azione: () => dettaglioEs(ctx, pe, ex, exMap, { era, cambia: cambiaQui }),
          comando2: cambiaQui ? { icona: 'scambia', nome: `Cambia ${ex.name}`, azione: cambiaQui } : null,
        };
      }),
      ...(c?.esercizi || [])
        .filter((e) => e.stato === 'tolto')
        .map((e, i) => ({ id: `tolto-${i}`, icona: 'chiudi', tinta: 'pericolo', titolo: e.nome, sotto: e.da, etichetta: 'tolto', tintaEtichetta: 'pericolo' })),
    ];
  };
  const giorni = (s, k) => {
    const g = conf?.sedute[k]?.giorni;
    return g?.da && g.a?.length && g.da.join() !== g.a.join() ? `${giorniTesto(g.da)} → ${giorniTesto(g.a)}` : giorniTesto(s.weekdays);
  };
  const nuovaSeduta = (k) => (conf?.sedute[k]?.stato === 'nuova' ? 'seduta nuova' : conf?.sedute[k]?.da ? `prima «${conf.sedute[k].da}»` : null);
  return {
    titolo: p.name,
    sotto: p.goal || null,
    tono: 'ultimate',
    fondo: aperta
      ? [
          B.bottoni(
            B.bottone('Rifiuta', async () => {
              await repo.rejectProposal(id);
              ctx.indietro();
              ctx.avviso('Proposta rifiutata', { fn: () => repo.reopenProposal(id) });
            }),
            B.principale('Approva…', approva, { icona: 'spunta' }),
          ),
        ]
      : null,
    blocchi: [
      B.testo(`${STATI[rec.status][0]} · ricevuta il ${formatDate(rec.createdAt.slice(0, 10))}`, 'secondario'),
      rec.deletedAt
        ? B.avviso('cestino', 'Proposta eliminata.', {
            tono: 'attenzione',
            bottoni: [
              B.bottone(
                'Ripristina',
                async () => {
                  await repo.restoreProposal(id);
                  ctx.render();
                },
                { piccolo: true },
              ),
            ],
          })
        : null,
      rec.status === 'approvata'
        ? B.avviso(
            'spunta',
            `Approvata il ${formatDate(rec.decidedAt.slice(0, 10))}${eliminataS ? ': la scheda è stata eliminata (le sedute svolte restano).' : '.'}`,
            eliminataS
              ? {}
              : { bottoni: [B.bottone(`Apri la versione ${rec.result.versionNumber}`, () => ctx.vai(`#/schede/${rec.result.programId}`), { piccolo: true })] },
          )
        : null,
      rec.status === 'rifiutata' ? B.avviso('info', 'Rifiutata: non ha cambiato nulla nelle tue schede.') : null,
      B.scheda(B.testata('lampadina', 'Perché questa scheda', { tinta: 'ultimate' }), B.testo(p.rationale, 'corpo'), riga),
      rec.status === 'rifiutata'
        ? B.bottone(
            'Riconsidera la proposta',
            async () => {
              await repo.reopenProposal(id);
              ctx.render();
            },
            { icona: 'ripristina' },
          )
        : null,
      aperta ? B.testo('Le due frecce cambiano un esercizio prima di approvare. Tocca una riga per sapere perché è stata scelta.', 'secondario') : null,
      p.sessions.map((s, k) => B.sezione(s.name, {}, B.testo(unisci(giorni(s, k), nuovaSeduta(k)), 'secondario'), B.lista(righeSeduta(s, k)))),
      conf
        ? conf.sedute
            .filter((s) => s.stato === 'rimossa')
            .map((s) =>
              B.sezione(`${s.nome}: seduta tolta`, {}, B.lista(s.esercizi.map((e) => ({ icona: 'chiudi', tinta: 'pericolo', titolo: e.nome, sotto: e.da })))),
            )
        : null,
      aperta && mie.size ? B.bottone('Rimetti gli esercizi di Claude', ripristina, { icona: 'ripristina', stile: 'testo' }) : null,
      p.changes.length
        ? B.apribile(
            'Perché questi cambi',
            { sotto: 'La spiegazione di Claude', valore: String(p.changes.length) },
            B.lista(p.changes.map((x) => ({ titolo: x.what, sotto: x.why }))),
          )
        : null,
      B.apribile(
        "Controlli dell'app",
        { valore: String(rec.controlli.length), aperto: rec.controlli.some((c) => ['importante', 'attenzione'].includes(c.livello)) },
        B.lista(
          rec.controlli.map((c) => {
            const [icona, tinta] = ICO[c.livello] || ICO.info;
            return {
              icona,
              tinta,
              titolo: `${LIVELLI_CONTROLLO[c.livello] ? `${LIVELLI_CONTROLLO[c.livello]} · ` : ''}${c.testo}`,
              sotto: c.soluzione ? `Cosa fare: ${c.soluzione}` : null,
            };
          }),
        ),
        B.testo('Confronto automatico con i dati del tuo profilo. Sono segnalazioni, non divieti.'),
      ),
      B.apribile(
        'Incertezze',
        { valore: String(p.uncertainties.length) },
        B.lista(p.uncertainties.map((u) => ({ titolo: u.topic, sotto: u.note || null, etichetta: u.level }))),
        B.testo("Quanto è incerta ogni scelta, secondo Claude. «Alta» significa che dipende molto da cose che l'app non può sapere."),
      ),
      altri
        ? B.apribile(
            'Ipotesi, dati mancanti e avvertenze',
            { valore: String(altri), aperto: p.warnings.length > 0 },
            voci('Avvertenze', p.warnings, 'attenzione', 'pericolo'),
            voci('Ipotesi fatte', p.assumptions, 'info'),
            voci('Dati che mancano', p.missingData, 'lista'),
          )
        : null,
      citati.size
        ? B.apribile(
            'Su cosa si appoggia',
            { valore: String(citati.size) },
            B.lista(
              [...citati].sort().map(([b, n]) => {
                const x = baseById(b);
                return x ? { titolo: x.tema, sotto: `${x.fonte} · ${EVIDENZE[x.ev]}`, valore: n > 1 ? `${n} esercizi` : null } : null;
              }),
            ),
            B.testo('Punti della base metodologica (dalle tue ricerche) citati da Claude. Il livello di evidenza dice quanto è solido ciascun punto.'),
          )
        : rec.meta?.base
          ? B.avviso(
              'info',
              'Questa proposta non cita punti della base metodologica, anche se è stata inclusa nella richiesta: chiedi a Claude da quali punti si appoggia.',
            )
          : null,
      rec.deletedAt
        ? null
        : B.lista({
            icona: 'cestino',
            titolo: 'Elimina la proposta',
            pericolo: true,
            freccia: false,
            azione: async () => {
              await repo.deleteProposal(id);
              ctx.indietro();
              ctx.avviso('Proposta eliminata', { fn: () => repo.restoreProposal(id) });
            },
          }),
    ],
  };
}
