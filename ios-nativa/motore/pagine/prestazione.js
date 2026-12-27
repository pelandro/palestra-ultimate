// «Sto diventando un atleta migliore?»: solo test confrontabili e forza stimata, uno accanto all'altro e senza cause.
import { formatTestValue } from '../../../public/js/core/testAtletici.js';
import { confrontoTest, differenzaLati, forzaStimata, lettura, pesiDaStorico, CAPACITA } from '../../../public/js/core/prestazione.js';
import { adherence } from '../../../public/js/core/pianificazione.js';
import { addDays, dateStr, formatDate, formatShort, daysBetween } from '../../../public/js/core/dates.js';
import { kgFmt } from '../../../public/js/core/calc.js';
import { p } from '../../../public/js/core/parametri.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { conResto } from './progressi.js';
import { confermaMetodo } from './test.js';
import { miniatura, unisci } from '../vista/base.js';
import * as B from '../blocchi.js';

const PERIODI = [
  ['3M', '3 mesi', 91],
  ['6M', '6 mesi', 182],
  ['A', '1 anno', 365],
];
const VERSO = { migliorato: 'su', peggiorato: 'giu', stabile: 'pari' };
const ALTRO = {
  'protocollo-diverso': 'protocollo diverso',
  'metodo-mancante': 'metodo da confermare',
  'dati-insufficienti': 'un solo risultato',
  'nessun-dato-nel-periodo': 'nessun test nel periodo',
};
const num = (n, d = 1) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');
const delta = (stato, pct) => ({
  testo: `${stato === 'stabile' ? '=' : pct > 0 ? '↑' : '↓'} ${pct > 0 ? '+' : ''}${num(pct)}%`,
  verso: VERSO[stato],
  nome: { su: 'Migliorato', giu: 'Peggiorato', pari: 'Entro la variabilità' }[VERSO[stato]],
});

async function leggi(ctx, data, giorni) {
  const { repo } = ctx;
  const [tests, types, storico, profile] = await Promise.all([repo.listTests(), repo.testTypes(), repo.profileHistory(), repo.getProfile()]);
  const oggi = dateStr();
  const from = addDays(oggi, -giorni);
  const conf = confrontoTest({ tests, types, from, to: oggi, events: data.events, pesi: pesiDaStorico(storico, profile.pesoKg) });
  const c = adherence(planFor(data, from, oggi, oggi).items, from, oggi, oggi);
  const ultimo = tests.reduce((a, t) => (t.date > a ? t.date : a), '') || null;
  return {
    tests,
    types,
    oggi,
    from,
    conf,
    l: lettura(conf, { costanza: c.planned ? { previste: c.planned, svolte: c.completed + c.partial } : null, periodoGiorni: giorni }),
    ultimo,
    vecchio: ultimo && daysBetween(ultimo, oggi) > p('prestazione.testVecchioGiorni'),
  };
}

export async function rigaAtleta(ctx, data) {
  const { l, vecchio, ultimo } = await leggi(ctx, data, 91);
  return B.lista({
    id: 'atleta',
    icona: 'tendenza',
    tinta: 'gym',
    titolo: 'Sto diventando un atleta migliore?',
    sotto: l.daConfermare ? l.titolo : vecchio ? `${l.titolo} · ultimo test del ${formatDate(ultimo)}: ripetili per rispondere` : `${l.titolo} · ultimi 3 mesi`,
    azione: () => ctx.vai('#/progressi/test'),
  });
}

export async function analisi(ctx, q = {}) {
  const st = ctx.stato;
  st.per ??= PERIODI.some(([k]) => k === q.p) ? q.p : '3M';
  const data = await loadData(ctx.repo);
  const { tests, types, oggi, from, conf, l, ultimo, vecchio } = await leggi(ctx, data, PERIODI.find(([k]) => k === st.per)[2]);
  const exMap = new Map((await ctx.repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const righe = Object.keys(CAPACITA)
    .flatMap((cap) => conf.filter((c) => c.capacita === cap))
    .map((c) => {
      const t = types.find((x) => x.id === c.typeId);
      const ok = VERSO[c.stato] && c.base && c.pct != null;
      return {
        id: c.key,
        titolo: c.exerciseId
          ? `${exMap.get(c.exerciseId)?.name || c.exerciseId}${c.reps ? ` × ${c.reps}` : ''}`
          : `${c.label}${c.side ? ` (${c.side === 'dx' ? 'destra' : 'sinistra'})` : ''}`,
        sotto: unisci(
          c.exerciseId ? c.label : null,
          !c.ultimo ? null : ok ? `da ${formatTestValue(c.base.value, t)} (${formatShort(c.base.date)})` : formatShort(c.ultimo.date),
          ok ? null : ALTRO[c.stato] || 'entro la variabilità',
          c.relativa
            ? `rispetto al peso: ${num(c.relativa.da, 2)} → ${num(c.relativa.a, 2)} volte il peso corporeo (${c.relativa.pct > 0 ? '+' : ''}${num(c.relativa.pct)}%)`
            : null,
          ok ? c.note?.join(' ') : null,
        ),
        valore: c.ultimo ? formatTestValue(c.ultimo.value, t) : null,
        delta: ok ? delta(c.stato, c.pct) : null,
        azione: () => ctx.vai(`#/progressi/test/${encodeURIComponent(c.key)}`),
      };
    });
  const lati = differenzaLati(tests, types, { from, to: oggi });
  const fs = forzaStimata({ workouts: data.workouts, exMap, from, to: oggi, today: oggi }).slice(0, 8);
  const stessa = fs.every((x) => x.affidabilita === fs[0].affidabilita);
  return [
    B.periodo(PERIODI, st.per, (v) => {
      st.per = v;
      ctx.render();
    }),
    B.scheda(
      B.testata('tendenza', l.titolo, { tinta: 'gym' }),
      B.testo(l.testo, 'corpo'),
      l.daConfermare ? B.principale('Conferma il metodo', () => confermaMetodo(ctx)) : null,
      l.limiti.map((x) => B.testo(x)),
    ),
    !tests.length
      ? B.vuoto(
          'cronometro',
          'Nessun test registrato',
          'Registra salti, sprint, cambi di direzione e prove di forza, sempre con lo stesso metodo: così si possono confrontare nel tempo.',
        )
      : null,
    righe.length && tests.length
      ? B.sezione(
          'I tuoi test',
          {
            info: [
              "Si confronta l'ultimo risultato del periodo con quello precedente, solo se sono lo stesso test, lo stesso lato e lo stesso metodo di misura.",
              'La freccia dice se il numero sale o scende; il verde che è un passo avanti (negli sprint un tempo più basso).',
              "Sprint di 10 e 20 m misurano l'accelerazione. La velocità massima richiede uno sprint lanciato.",
            ],
          },
          B.lista(righe),
        )
      : null,
    lati.length
      ? B.sezione(
          'Differenza tra i lati',
          {},
          B.lista(
            lati.map((x) => ({
              titolo: x.label,
              sotto: `Destra ${num(x.dx, x.dec)} ${x.unit} · Sinistra ${num(x.sx, x.dec)} ${x.unit} · ${formatDate(x.date)}`,
              valore: `${num(x.diffPct)}%`,
            })),
          ),
          B.testo("È una descrizione: l'app non dice se la differenza è un problema. Se hai dolore o dubbi, parlane con un professionista sanitario."),
        )
      : null,
    fs.length
      ? B.sezione(
          'Forza stimata dalle sedute',
          {},
          conResto(
            ctx,
            'forza',
            fs.map((x) => ({
              id: x.exerciseId,
              mini: miniatura(exMap.get(x.exerciseId)),
              titolo: x.nome,
              sotto: `da ${kgFmt(x.da)} kg · ${x.n} ${x.n === 1 ? 'seduta' : 'sedute'}${stessa ? '' : ` · affidabilità ${x.affidabilita}`}`,
              valore: `${kgFmt(x.a)} kg`,
              delta: x.pct == null || !VERSO[x.stato] ? null : delta(x.stato, x.pct),
              azione: () => ctx.vai(`#/progressi/esercizio/${x.exerciseId}`),
            })),
            'Tutti',
          ),
          B.testo(`Stima dalle serie normali, non un massimale misurato.${stessa ? ` Affidabilità ${fs[0].affidabilita}.` : ''}`),
        )
      : null,
    vecchio && tests.length ? B.avviso('info', `L'ultimo test è del ${formatDate(ultimo)}: per rispondere serve ripeterli di tanto in tanto.`) : null,
  ];
}
