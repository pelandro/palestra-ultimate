// Test atletici: registrazione, storico, confronto solo tra risultati omogenei, giornata dei test.
import {
  testInsolito,
  senzaMetodo,
  groupSeries,
  seriesKey,
  seriesOf,
  bestOf,
  lastChange,
  formatTestValue,
  STRUMENTI_TEST,
  metodoTest,
  nomeMetodo,
  stessoMetodo,
} from '../../../public/js/core/testAtletici.js';
import { formatDate, formatShort, dateStr } from '../../../public/js/core/dates.js';
import { p } from '../../../public/js/core/parametri.js';
import { pesiDaStorico, CAPACITA, capacitaDi } from '../../../public/js/core/prestazione.js';
import { unisci } from '../vista/base.js';
import { schedeProgressi } from './progressi.js';
import { analisi } from './prestazione.js';
import { scegliEsercizio } from './esercizi.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

const titoloSerie = (r, t, exMap) =>
  unisci(
    t?.breve || t?.label || r.typeId,
    r.exerciseId ? `${exMap.get(r.exerciseId)?.name || r.exerciseId}${r.reps ? ` × ${r.reps}` : ''}` : null,
    r.side ? `gamba ${r.side === 'dx' ? 'destra' : 'sinistra'}` : null,
  );

// Restituisce il record salvato, oppure null.
export const moduloTest = (ctx, o = {}) =>
  ctx.foglio(async (c) => {
    const { repo } = c;
    const st = c.stato;
    const types = await repo.testTypes();
    const all = await repo.listTests();
    const nomi = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e.name]));
    if (!st.d) {
      st.d = {
        typeId: o.typeId || types[0].id,
        date: o.date || dateStr(),
        value: null,
        protocol: '',
        instrument: '',
        note: '',
        side: o.side || null,
        exerciseId: o.exerciseId || null,
        reps: o.reps ?? null,
        ...(o.edit || {}),
      };
      const prima = o.riusaMetodo && all.find((r) => seriesKey(r) === seriesKey(st.d) && metodoTest(r));
      if (prima) {
        st.d.protocol ||= prima.protocol || '';
        st.d.instrument ||= prima.instrument || '';
      }
    }
    const d = st.d;
    const t = types.find((x) => x.id === d.typeId);
    const prev = all.find((r) => r.id !== d.id && seriesKey(r) === seriesKey(d) && metodoTest(r));
    const nuovoTipo = () =>
      c
        .foglio(
          (f) => {
            const n = f.stato;
            n.better ??= 'higher';
            return {
              ...B.barra('Nuovo tipo di test', {
                etichetta: 'Crea',
                salva: async () => {
                  if (!n.label?.trim() || !n.unit?.trim()) {
                    n.err = 'Servono nome e unità.';
                    return f.render();
                  }
                  return f.chiudi(await repo.saveCustomTestType({ label: n.label, unit: n.unit, better: n.better, sided: !!n.sided }));
                },
              }),
              blocchi: [
                B.lista(
                  B.campo(
                    'Nome',
                    n.label,
                    (v) => {
                      n.label = v;
                    },
                    { segnaposto: 'Per esempio: Yo-yo test' },
                  ),
                  B.campo(
                    'Unità',
                    n.unit,
                    (v) => {
                      n.unit = v;
                    },
                    { segnaposto: 'cm, s, m, kg, livello…' },
                  ),
                  B.scelta(
                    'È migliore quando è',
                    [
                      ['higher', 'Più alto'],
                      ['lower', 'Più basso'],
                    ],
                    n.better,
                    (v) => {
                      n.better = v;
                      f.render();
                    },
                  ),
                  B.interruttore('Si misura per lato (Dx/Sx)', n.sided, (v) => {
                    n.sided = v;
                  }),
                ),
                B.errore(n.err),
              ],
            };
          },
          {},
          { misura: 'media' },
        )
        .then((x) => {
          if (x) {
            Object.assign(d, { typeId: x.id, side: null, exerciseId: null, reps: null, protocol: '', instrument: '' });
          }
          c.render();
        });
    return {
      ...B.barra(o.edit ? 'Modifica risultato' : 'Nuovo risultato', {
        guardia: true,
        salva: async () => {
          const strano = d.value > 0 && !(o.edit && o.edit.value === d.value) ? testInsolito(d, t, all) : null;
          if (strano && !(await c.chiedi({ ...strano, ok: 'È giusto', annulla: 'Correggo' }))) return null;
          try {
            const r = await repo.saveTest({ ...d, protocol: (d.protocol || '').trim(), note: (d.note || '').trim() });
            c.chiudi(r);
            ctx.avviso(o.edit ? 'Risultato aggiornato' : 'Risultato salvato');
            return null;
          } catch (e) {
            st.err = (e.errors || [e.message]).join(' ');
            return c.render();
          }
        },
      }),
      blocchi: [
        B.errore(st.err),
        B.lista(
          B.scelta('Test', [...types.map((x) => [x.id, x.label]), ['+', 'Nuovo tipo di test…']], d.typeId, (v) => {
            if (v === '+') return nuovoTipo();
            Object.assign(d, { typeId: v, side: null, exerciseId: null, reps: null, protocol: '', instrument: '' });
            return c.render();
          }),
          B.data(
            'Data',
            d.date,
            (v) => {
              d.date = v;
            },
            { max: dateStr() },
          ),
          B.numero(
            `Risultato (${t.unit})`,
            { valore: d.value, min: -9999, dec: 2, passo: t.unit === 's' ? 0.01 : 0.5, nome: `Risultato in ${t.unit}` },
            (v) => {
              d.value = v;
            },
          ),
          t.sided
            ? B.scelta(
                'Lato',
                [
                  [null, 'Scegli'],
                  ['dx', 'Destra'],
                  ['sx', 'Sinistra'],
                ],
                d.side,
                (v) => {
                  d.side = v;
                  c.render();
                },
              )
            : null,
          t.needsExercise
            ? {
                titolo: 'Esercizio',
                valore: nomi.get(d.exerciseId) || 'Scegli…',
                azione: async () => {
                  const e = await scegliEsercizio(c, { titolo: 'Esercizio della prova' });
                  if (e) {
                    d.exerciseId = e.id;
                    d.protocol = '';
                    d.instrument = '';
                  }
                  c.render();
                },
              }
            : null,
          t.needsReps
            ? B.numero('Ripetizioni', { valore: d.reps, min: 1, max: 100 }, (v) => {
                d.reps = v;
              })
            : null,
          t.unit === 's' || t.id === 'cmj'
            ? B.scelta('Strumento', [['', 'Non indicato'], ...Object.entries(STRUMENTI_TEST)], d.instrument, (v) => {
                d.instrument = v;
                c.render();
              })
            : null,
        ),
        B.sezione(
          "Come l'hai misurato",
          {},
          B.nota(
            d.protocol,
            (v) => {
              d.protocol = v;
            },
            { segnaposto: 'Per esempio: 3 prove, stessa linea di partenza', nome: 'Protocollo' },
          ),
          B.testo(t.hint || 'Si confrontano bene solo risultati misurati nello stesso modo.'),
          prev
            ? B.bottone(
                'Riusa il metodo precedente',
                () => {
                  d.protocol = prev.protocol || '';
                  d.instrument = prev.instrument || '';
                  c.render();
                },
                { piccolo: true },
              )
            : null,
        ),
        B.nota(
          d.note,
          (v) => {
            d.note = v;
          },
          { segnaposto: 'Note: condizioni, superficie, sensazioni', nome: 'Note' },
        ),
      ],
    };
  });

// Più prove di seguito, con il metodo dell'ultima volta e un recupero tra l'una e l'altra.
export async function giornata(ctx) {
  const [types, tests] = await Promise.all([ctx.repo.testTypes(), ctx.repo.listTests()]);
  const ult = new Map();
  for (const t of tests) if (!(ult.get(t.typeId) > t.date)) ult.set(t.typeId, t.date);
  const ord = [...types].sort((a, b) => (ult.get(b.id) || '').localeCompare(ult.get(a.id) || '') || a.label.localeCompare(b.label, 'it'));
  const coda = await ctx.foglio((c) => {
    c.stato.s ??= ord
      .filter((t) => ult.has(t.id))
      .slice(0, 4)
      .map((t) => t.id);
    const s = c.stato.s;
    return {
      ...B.barra('Giornata dei test', {
        etichetta: 'Inizia',
        salva: () => (s.length ? c.chiudi(ord.filter((t) => s.includes(t.id)).map((t) => t.id)) : ctx.avviso('Scegli almeno un test')),
      }),
      blocchi: [
        B.testo("Scegli i test da fare oggi: li registri uno dopo l'altro, con lo stesso metodo dell'ultima volta e un recupero tra le prove.", 'secondario'),
        B.lista(
          ord.map((t) => ({
            id: t.id,
            titolo: t.label,
            sotto: ult.has(t.id) ? `Ultima volta ${formatDate(ult.get(t.id))}` : 'Mai registrato',
            spunta: s.includes(t.id),
            azione: () => {
              c.stato.s = s.includes(t.id) ? s.filter((x) => x !== t.id) : [...s, t.id];
              c.render();
            },
          })),
        ),
      ],
    };
  });
  if (!coda) return;
  for (let i = 0; i < coda.length; i++) {
    if (i) {
      const fine = Date.now() + p('test.recuperoTraProveSec') * 1000;
      const nome = types.find((t) => t.id === coda[i])?.label;
      const avanti = await ctx.foglio(
        (c) => ({
          ...B.barra('Recupera'),
          blocchi: [
            { tipo: 'conto', inizio: Date.now(), fine, nome: 'Recupero tra i test' },
            B.testo(`Prossimo test: ${nome}. Il recupero giusto cambia da test a test: quando sei pronto, vai.`, 'secondario'),
            B.principale('Pronto', () => c.chiudi(true)),
            B.bottone('Fermati qui', () => c.chiudi(false), { stile: 'testo' }),
          ],
        }),
        {},
        { misura: 'media' },
      );
      if (!avanti) break;
    }
    if (!(await moduloTest(ctx, { typeId: coda[i], riusaMetodo: true }))) break;
    if (i === coda.length - 1) ctx.avviso('Giornata dei test completata');
  }
  ctx.render();
}

// «Erano fatti tutti allo stesso modo»: scrive il metodo solo dove manca, e si può annullare.
export const confermaMetodo = (ctx) =>
  ctx.foglio(async (c) => {
    const { repo } = c;
    const st = c.stato;
    const [tests, types, ess] = await Promise.all([repo.listTests(), repo.testTypes(), repo.listExercises({ withArchived: true })]);
    const exMap = new Map(ess.map((e) => [e.id, e]));
    const voci = senzaMetodo(tests);
    st.si ??= voci.map((v) => v.chiave);
    st.come ??= '';
    return {
      ...B.barra('Come li hai misurati?', {
        etichetta: 'Conferma',
        salva: async () => {
          const scelti = voci.filter((v) => st.si.includes(v.chiave));
          if (!scelti.length) return c.chiudi(false);
          const prima = scelti.flatMap((v) => v.mancanti.map((r) => ({ id: r.id, protocol: r.protocol || '' })));
          for (const v of scelti) {
            const noto = tests.find((r) => seriesKey(r) === v.chiave && metodoTest(r));
            for (const r of v.mancanti)
              await repo.saveTest({
                id: r.id,
                protocol: st.come.trim() || noto?.protocol || 'Sempre allo stesso modo',
                ...(!st.come.trim() && noto?.instrument && !r.instrument ? { instrument: noto.instrument } : {}),
              });
          }
          const strumenti = new Map(tests.map((r) => [r.id, r.instrument || '']));
          c.chiudi(true);
          ctx.avviso('Metodo confermato: ora si confrontano', {
            fn: async () => {
              for (const x of prima) await repo.saveTest({ ...x, instrument: strumenti.get(x.id) });
              return ctx.render();
            },
          });
          return ctx.render();
        },
      }),
      blocchi: [
        B.testo(
          'Conferma solo i test che hai fatto sempre nello stesso modo: stesso strumento, stessa partenza, stesse condizioni. Gli altri lasciali fuori: confrontarli non direbbe nulla.',
          'secondario',
        ),
        B.lista(
          voci.map((v) => ({
            id: v.chiave,
            titolo: titoloSerie(
              v.ultimo,
              types.find((t) => t.id === v.ultimo.typeId),
              exMap,
            ),
            sotto: `${v.misure} misure, ${v.mancanti.length} senza metodo`,
            spunta: st.si.includes(v.chiave),
            azione: () => {
              st.si = st.si.includes(v.chiave) ? st.si.filter((x) => x !== v.chiave) : [...st.si, v.chiave];
              c.render();
            },
          })),
        ),
        B.sezione(
          'Il metodo, se vuoi scriverlo',
          {},
          B.nota(
            st.come,
            (v) => {
              st.come = v;
            },
            { segnaposto: 'Per esempio: app MyJump, mani sui fianchi', nome: 'Metodo' },
          ),
          B.testo('Dalla prossima volta «Riusa il metodo precedente» lo riscrive per te.'),
        ),
      ],
    };
  });

const nuovo = (ctx, o) => () => moduloTest(ctx, o).then(ctx.render);
export async function elenco(ctx, { q = {} }) {
  const { repo } = ctx;
  const [tests, types, exercises, storico, profilo] = await Promise.all([
    repo.listTests(),
    repo.testTypes(),
    repo.listExercises({ withArchived: true }),
    repo.profileHistory(),
    repo.getProfile(),
  ]);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const tipi = new Map(types.map((t) => [t.id, t]));
  const altri = [...groupSeries(tests)]
    .filter(([, s]) => !(capacitaDi(s[0].typeId) in CAPACITA))
    .sort((a, b) => b[1][b[1].length - 1].date.localeCompare(a[1][a[1].length - 1].date));
  const pesi = pesiDaStorico(storico, profilo.pesoKg).punti;
  const pp = pesi.filter((x, i) => pesi.findIndex((y) => y.date === x.date) === i).map((x) => ({ data: x.date, etichetta: formatShort(x.date), y: x.kg }));
  const ultimo = pp[pp.length - 1];
  const peso = G.linea(pp, {
    unita: 'kg',
    tinta: 'test',
    nome: 'Peso corporeo',
    sommario: ultimo ? { nome: 'Ultimo', valore: String(ultimo.y).replace('.', ','), unita: 'kg', sotto: formatDate(ultimo.data) } : null,
  });
  if (q.nuovo && !ctx.stato.aperto) {
    ctx.stato.aperto = true;
    Promise.resolve().then(nuovo(ctx, { date: q.data }));
  }
  return {
    titolo: 'Progressi',
    tono: 'test',
    schede: schedeProgressi(2),
    azioni: [{ icona: 'piu', nome: 'Registra un risultato', azione: nuovo(ctx, {}) }],
    blocchi: [
      tests.length
        ? B.sezione('Sto diventando un atleta migliore?', {}, await analisi(ctx, q))
        : B.scheda(
            B.testo("Registra i tuoi test per seguirne l'andamento nel tempo: salti, sprint, cambi di direzione, prove di forza.", 'corpo'),
            B.testo('Indica sempre come li misuri: risultati raccolti in modi diversi non si confrontano.'),
            B.principale('Registra un risultato', nuovo(ctx, {}), { icona: 'piu' }),
          ),
      altri.length
        ? B.sezione(
            'Altri test',
            { info: "La variazione confronta l'ultimo risultato con il precedente. «≠» indica un protocollo diverso: confronto poco affidabile." },
            B.lista(
              altri.map(([key, s]) => {
                const t = tipi.get(s[0].typeId);
                const last = s[s.length - 1];
                const ch = lastChange(s, t?.better);
                return {
                  id: key,
                  icona: 'cronometro',
                  tinta: 'test',
                  titolo: titoloSerie(last, t, exMap),
                  sotto: unisci(formatTestValue(last.value, t), formatDate(last.date), `${s.length} ${s.length === 1 ? 'misura' : 'misure'}`),
                  delta: !ch
                    ? null
                    : ch.protocolDiffers
                      ? { testo: ch.metodoMancante ? 'Metodo da confermare' : 'Metodo diverso', verso: 'pari' }
                      : {
                          testo: `${ch.delta > 0 ? '+' : ''}${formatTestValue(ch.delta, t).replace(/^-/, '−')}`,
                          verso: ch.improved == null ? 'pari' : ch.improved ? 'su' : 'giu',
                        },
                  azione: () => ctx.vai(`#/progressi/test/${encodeURIComponent(key)}`),
                };
              }),
            ),
          )
        : null,
      peso
        ? B.sezione(
            'Peso corporeo',
            { info: 'I valori che scrivi nel Profilo, con la data in cui li hai cambiati. Servono a leggere i test rispetto al peso.' },
            B.scheda(peso),
          )
        : null,
      B.lista({ icona: 'cronometro', tinta: 'test', titolo: 'Giornata dei test', sotto: 'Più prove di seguito, con il recupero', azione: () => giornata(ctx) }),
      B.apribile(
        'Test disponibili',
        { icona: 'lista', sotto: 'Tocca un test per registrarlo', valore: String(types.length) },
        B.lista(
          types.map((t) => ({
            id: t.id,
            titolo: t.label,
            sotto: unisci(t.unit, t.better === 'lower' ? 'meno è meglio' : 'più è meglio', t.sided ? 'per lato' : null, t.custom ? 'tuo' : null),
            azione: nuovo(ctx, { typeId: t.id }),
          })),
        ),
      ),
    ],
  };
}

export async function serie(ctx, { chiave }) {
  const { repo } = ctx;
  const [tests, types, exercises] = await Promise.all([repo.listTests(), repo.testTypes(), repo.listExercises({ withArchived: true })]);
  const s = seriesOf(tests, chiave);
  if (!s.length) return { titolo: 'Test', blocchi: [B.vuoto('cronometro', 'Nessun risultato', 'Questo test non ha più risultati.')] };
  const t = types.find((x) => x.id === s[0].typeId);
  const last = s[s.length - 1];
  const omogenei = s.filter((r) => stessoMetodo(r, last));
  const best = bestOf(omogenei, t?.better);
  const pts = omogenei.map((r) => ({ data: r.date, etichetta: formatShort(r.date), y: r.value, dettaglio: r.protocol || '' }));
  const menu = (r) =>
    ctx.scegli(`${formatTestValue(r.value, t)} · ${formatDate(r.date)}`, [
      { etichetta: 'Modifica', icona: 'matita', fn: nuovo(ctx, { edit: r }) },
      {
        etichetta: 'Elimina',
        icona: 'cestino',
        pericolo: true,
        fn: async () => {
          await repo.deleteTest(r.id);
          ctx.avviso('Risultato eliminato', { fn: () => repo.restoreTest(r.id).then(ctx.render) });
          return ctx.render();
        },
      },
    ]);
  return {
    titolo: titoloSerie(last, t, new Map(exercises.map((e) => [e.id, e]))),
    sotto: t?.better === 'lower' ? 'Meno è meglio' : 'Più è meglio',
    tono: 'test',
    azioni: [
      { icona: 'piu', nome: 'Nuovo risultato', azione: nuovo(ctx, { typeId: last.typeId, side: last.side, exerciseId: last.exerciseId, reps: last.reps }) },
    ],
    blocchi: [
      B.misure(
        best ? B.misura(`Migliore · ${formatShort(best.date)}`, formatTestValue(best.value, t), null, 'test') : null,
        B.misura(`Ultimo · ${formatShort(last.date)}`, formatTestValue(last.value, t)),
      ),
      omogenei.length !== s.length
        ? B.avviso('attenzione', "Il grafico e il record usano il metodo dell'ultimo test. Tutti i risultati sono nello storico qui sotto.", {
            tono: 'attenzione',
          })
        : null,
      B.sezione(
        'Andamento',
        {},
        B.scheda(
          G.linea(pts, { unita: t?.unit || '', tinta: 'test', dec: 2, sommario: G.variazione(pts, t?.unit), nome: 'Andamento' }) ||
            B.testo(`Servono almeno 3 misure in giorni diversi per mostrare un andamento (finora ${new Set(pts.map((r) => r.data)).size}).`, 'secondario'),
        ),
      ),
      B.sezione(
        'Risultati',
        {},
        B.lista(
          [...s]
            .reverse()
            .map((r) => ({ id: r.id, titolo: formatTestValue(r.value, t), sotto: unisci(formatDate(r.date), nomeMetodo(r), r.note), azione: () => menu(r) })),
        ),
      ),
    ],
  };
}
