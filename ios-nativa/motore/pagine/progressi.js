// Progressi: solo dati registrati. Nessun andamento con meno di 3 misure; stime sempre dette tali; il carico non ha soglie.
import { workoutSummary, exerciseHistory, personalRecords, isCounted, kgFmt, migliaia } from '../../../public/js/core/calc.js';
import { trendsFor, recentRecords, exerciseTrend, seriesMetric, sottoTendenza } from '../../../public/js/core/tendenze.js';
import { adherence } from '../../../public/js/core/pianificazione.js';
import { sommaCarico, settimaneConfrontate, gareDellaSettimana } from '../../../public/js/core/carico.js';
import { eventTitle, dateRegistrazioni, giorniCaricoMancante, isActive, eventDays } from '../../../public/js/core/eventi.js';
import { CATEGORIE } from '../../../public/js/core/catalog.js';
import { volumeSvolto } from '../../../public/js/core/volume.js';
import { muscoliSvolti, MUSCOLI } from '../../../public/js/core/muscoli.js';
import { formatDate, formatShort, addDays, dateStr, capitalize, daysBetween } from '../../../public/js/core/dates.js';
import { setText, serieRaggruppate } from '../../../public/js/ui/comuni.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { buckets } from '../../../public/js/ui/progressi.js';
import { riferimentoCarico, istantanea, storiaStime } from '../../../public/js/core/carichi.js';
import { stimaSensata } from '../../../public/js/core/stimabile.js';
import { gradini, miniatura, unisci } from '../vista/base.js';
import { righeRecupero } from '../vista/recupero.js';
import { riferimenti, NOTA_RIFERIMENTI } from './programmazione.js';
import { forzaRelativa, pesiDaStorico } from '../../../public/js/core/prestazione.js';
import { rigaAtleta } from './prestazione.js';
import { moduloTest } from './test.js';
import { sezioniVideo } from './velocita.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

export const schedeProgressi = (attiva) => ({
  attiva,
  voci: [
    ['Riepilogo', '#/progressi'],
    ['Esercizi', '#/progressi/esercizi'],
    ['Test', '#/progressi/test'],
    ['Recupero', '#/progressi/recupero'],
  ].map(([etichetta, href]) => ({ etichetta, href })),
});
const NOMI = { S: 'questa settimana', M: 'ultimi 30 giorni', '6M': 'ultimi 6 mesi', A: 'ultimo anno' };
const MEDIA = { S: 'media al giorno', M: 'media al giorno', '6M': 'media a settimana', A: 'media al mese' };
const delta = (t) => ({
  testo: `${t.deltaPct > 0 ? '+' : ''}${String(t.deltaPct).replace('.', ',')}%`,
  verso: t.kind === 'miglioramento' ? 'su' : t.kind === 'calo' ? 'giu' : 'pari',
});
export const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

// L'elenco lungo: le prime righe subito, il resto con l'ultima riga.
export const conResto = (ctx, chiave, righe, nome, quante = 4) => {
  const st = ctx.stato;
  const tutte = st[`resto-${chiave}`] || righe.length <= quante + 1;
  return B.lista(
    tutte
      ? righe
      : [
          ...righe.slice(0, quante),
          {
            id: `resto-${chiave}`,
            titolo: `${nome} (${righe.length})`,
            comando: true,
            azione: () => {
              st[`resto-${chiave}`] = true;
              ctx.render();
            },
          },
        ],
  );
};

// Serie per muscolo: figura, gradini e numeri in tabella.
export function mappaVolume(muscoli, { unita = 'Serie a settimana', nota, tabella = true } = {}) {
  const g = gradini(muscoli);
  if (!g) return null;
  const ordinati = Object.keys(MUSCOLI)
    .filter((m) => g[m])
    .sort((a, b) => muscoli[b] - muscoli[a]);
  const senza = Object.keys(MUSCOLI).filter((m) => !g[m]);
  const nomi = (l) => l.map((m) => MUSCOLI[m]).join(', ');
  return [
    B.muscoli(g),
    { tipo: 'legenda', genere: 'scala', voci2: ['Meno serie', 'Più serie'] },
    B.testo(`Più serie: ${nomi(ordinati.slice(0, 3))}.${senza.length ? ` Senza serie: ${nomi(senza)}.` : ''}`),
    tabella
      ? B.apribile('Serie per muscolo', {}, { tipo: 'tabella', intestazioni: ['Muscolo', unita], celle: ordinati.map((m) => [MUSCOLI[m], fmt(muscoli[m])]) })
      : null,
    B.testo(nota),
  ];
}
export const NOTA_SCHEDA =
  'Ogni serie conta 1 per i muscoli che allena direttamente e metà per quelli che coinvolge. Il colore è in proporzione al muscolo con più serie: non dice se sono tante o poche. Salti, sprint, lanci e mobilità non sono contati; il riscaldamento nemmeno.';

// In cima: una frase con il numero che la sostiene e un grafico solo. Prima gli esercizi principali della scheda, poi il cambiamento più netto,
// in su o in giù: un calo di un principale non si nasconde dietro il miglioramento di un complementare.
const SETTIMANE_EVIDENZA = 8;
const VERSI = {
  miglioramento: ['in salita', "Il cambiamento è più grande delle normali differenze tra una seduta e l'altra."],
  calo: ['in calo', "Il cambiamento è più grande delle normali differenze tra una seduta e l'altra. I motivi possono essere tanti: stanchezza, pause, gare."],
  stabile: ['stabile', 'Le differenze tra le sedute sono quelle normali.'],
  incerto: ['ancora incerto', "Le sedute sono troppo diverse tra loro: ne serve qualcun'altra per dirlo."],
};
function inEvidenza(ctx, data, exercises, today) {
  const da = addDays(today, -7 * SETTIMANE_EVIDENZA);
  const prog = data.programs.find((x) => x.isCurrent && !x.archived);
  const v = prog?.versions.find((x) => x.id === prog.activeVersionId);
  const principali = new Set(
    (v?.sessions || [])
      .flatMap((s) => s.exercises)
      .filter((pe) => (pe.ruolo || exercises.find((e) => e.id === pe.exerciseId)?.ruolo) === 'principale')
      .map((pe) => pe.exerciseId),
  );
  const deciso = (t) => (['miglioramento', 'calo'].includes(t.kind) ? 0 : 1);
  const t = trendsFor(data.workouts, exercises, da, today).sort(
    (a, b) => principali.has(b.exercise.id) - principali.has(a.exercise.id) || deciso(a) - deciso(b),
  )[0];
  if (!t) return null;
  const serie = seriesMetric(
    exerciseHistory(
      data.workouts.filter((w) => w.date >= da && w.date <= today),
      t.exercise.id,
      { stima: stimaSensata(t.exercise) },
    ),
    t.exercise.measure,
  );
  const punti = serie.values.map((x) => ({ data: x.date, etichetta: formatShort(x.date), y: x.v }));
  const [verso, perche] = VERSI[t.kind];
  const d = Math.round((t.last - t.first) * 10) / 10;
  const settimane = Math.max(1, Math.round(daysBetween(punti[0].data, punti[punti.length - 1].data) / 7));
  const unita = t.unit === 'rip' ? 'ripetizioni' : t.unit;
  const grafico = G.linea(punti, {
    unita,
    sommario: {
      nome: `${t.exercise.name} ${verso}`,
      valore: t.kind === 'incerto' ? kgFmt(punti[punti.length - 1].y) : d === 0 ? '=' : `${d > 0 ? '+' : '−'}${kgFmt(Math.abs(d))}`,
      unita,
      sotto: t.kind === 'incerto' ? 'ultima seduta' : `in ${settimane === 1 ? 'una settimana' : `${settimane} settimane`}`,
    },
    nome: `${t.exercise.name}, ${t.label}`,
  });
  return grafico
    ? B.evidenza(
        grafico,
        B.testo(`${capitalize(t.label)}. ${perche}`),
        B.bottone('Tutti i dati', () => ctx.vai(`#/progressi/esercizio/${t.exercise.id}`), { piccolo: true, nome: `Tutti i dati di ${t.exercise.name}` }),
      )
    : null;
}

export async function riepilogo(ctx, { q = {} }) {
  const { repo, stato: st } = ctx;
  const today = dateStr();
  const data = await loadData(repo);
  const [exercises, tests] = await Promise.all([repo.listExercises({ withArchived: true }), repo.listTests()]);
  const base = { titolo: 'Progressi', schede: schedeProgressi(0), tono: 'gym' };
  if (!(
    data.workouts.some(isCounted) ||
    data.events.some((e) => isActive(e) && e.status === 'svolto') ||
    tests.length ||
    data.recovery.length ||
    data.garmin.length
  ))
    return {
      ...base,
      blocchi: [
        B.vuoto(
          'progressi',
          'Ancora nessun dato',
          'Dopo 3 sedute dello stesso esercizio vedrai il suo andamento. Costanza, carico e record arrivano dalla prima seduta che chiudi: solo quello che registri, niente numeri inventati.',
          B.principale('Registra un test', () => moduloTest(ctx)),
        ),
        B.testo('Un salto o uno sprint misurato adesso è il punto di partenza per capire, tra qualche settimana, se sei migliorato.', 'secondario'),
      ],
    };
  st.p ??= NOMI[q.p] ? q.p : 'M';
  const per = st.p;
  const bs = buckets(per, today);
  const from = bs[0].from;
  const to = bs[bs.length - 1].to;
  const limite = to < today ? to : today;
  const plan = planFor(data, from, to, today);
  const svolti = data.workouts.filter((w) => w.date >= from && w.date <= to && isCounted(w));
  const evs = data.events.filter((e) => isActive(e) && e.status === 'svolto' && e.type !== 'riposo' && eventDays(e).some((d) => d >= from && d <= to));
  const in_ = (b, d) => d >= b.from && d <= b.to;
  const giornate = evs.flatMap((e) => dateRegistrazioni(e).filter((d) => d >= from && d <= limite));
  const punti = bs.map((b) => {
    const g = svolti.filter((w) => in_(b, w.date)).length;
    const e = giornate.filter((d) => in_(b, d)).length;
    const p = plan.items.filter((o) => in_(b, o.date) && o.status !== 'spostata').length;
    return {
      etichetta: b.label,
      sotto: b.sub,
      palestra: g,
      fuori: e,
      previste: p,
      dettaglio: `Palestra ${g}${p ? ` (previste ${p})` : ''} · Registrazioni fuori palestra ${e}`,
    };
  });
  const adh = adherence(plan.items, from, to, today);
  const extra = plan.extra.filter(isCounted).length;
  const riposi = new Set(
    data.events
      .filter((e) => isActive(e) && e.status === 'svolto' && e.type === 'riposo')
      .flatMap(eventDays)
      .filter((d) => d >= from && d <= limite),
  ).size;
  const n = (v, uno, tanti) => (v ? `${v} ${v === 1 ? uno : tanti}` : null);
  const dett = unisci(
    n(adh.partial, 'parziale', 'parziali'),
    n(adh.skipped, 'saltata', 'saltate'),
    adh.missing ? `${adh.missing} senza esito` : null,
    extra ? `${extra} fuori programma` : null,
    n(riposi, 'giorno di riposo', 'giorni di riposo'),
  );
  const legenda = [
    ['gym', 'Palestra'],
    ['ultimate', 'Fuori'],
    plan.items.length ? ['previste', per === 'S' || per === 'M' ? 'Previste, non svolte' : 'Previste'] : null,
  ]
    .filter(Boolean)
    .map(([tinta, nome]) => ({ tinta, nome }));
  const allenamenti =
    svolti.length || giornate.length || plan.items.length || riposi
      ? B.scheda(
          B.testata('schede', 'Allenamenti', { tinta: 'gym' }),
          (per === 'S' || per === 'M' ? G.striscia : G.barre)(punti, {
            legenda,
            sommario: {
              nome: capitalize(NOMI[per]),
              valore: String(svolti.length + giornate.length),
              sotto: `${svolti.length} in palestra · ${giornate.length} fuori palestra`,
            },
            nome: `Allenamenti ${NOMI[per]}: ${svolti.length} sedute di palestra e ${giornate.length} registrazioni fuori palestra`,
          }),
          adh.planned
            ? { tipo: 'progresso', titolo: 'Presenza', valore: `${adh.pct}%`, sotto: `${adh.completed + adh.partial} su ${adh.planned}`, quota: adh.pct / 100 }
            : null,
          B.testo(dett),
        )
      : null;

  const sumVol = svolti.reduce((a, w) => a + workoutSummary(w).volume, 0);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const risc = volumeSvolto(data.workouts, exMap, from, to).riscaldamento;
  const mappa = mappaVolume(muscoliSvolti(data.workouts, exMap, from, to).muscoli, {
    unita: 'Serie nel periodo',
    nota: `Serie di lavoro svolte ${NOMI[per]}${risc ? ` (riscaldamento escluso: ${risc} serie)` : ''}. Ogni serie conta 1 per i muscoli che allena direttamente e metà per quelli che coinvolge; nei lavori unilaterali una per lato. Il colore è in proporzione al muscolo con più serie. Salti, sprint, lanci e mobilità non sono contati.`,
  });

  const c = sommaCarico(svolti, evs, from, limite);
  const mancanti = [c.gymMancanti ? `${c.gymMancanti} in palestra` : null, c.sportMancanti ? `${c.sportMancanti} fuori palestra` : null]
    .filter(Boolean)
    .join(' e ');
  const manca = evs
    .map((e) => ({ e, date: giorniCaricoMancante(e, from, limite) }))
    .filter((x) => x.date.length)
    .slice(0, 3);
  const alta = c.totale
    ? settimaneConfrontate(data.workouts, data.events, from, to)
        .filter((s) => s.piuAltaDelSolito)
        .pop()
    : null;
  const gare = alta ? gareDellaSettimana(data.events, alta.week) : [];
  const avvisoCarico = alta
    ? {
        ...B.avviso(
          'info',
          `Settimana più carica del solito · ${formatShort(alta.week)}–${formatShort(addDays(alta.week, 6))}${gare.length ? `, con ${gare.map((g) => `«${g}»`).join(' e ')}` : ''}: ${kgFmt(alta.totale)} contro ${kgFmt(alta.media)} di media`,
        ),
        titolo: 'Settimana più carica del solito',
        info: [
          `Dal ${formatDate(alta.week)} al ${formatDate(addDays(alta.week, 6))} il carico registrato (RPE × minuti) è stato ${kgFmt(alta.totale)}, contro una media di ${kgFmt(alta.media)} nelle ${alta.settimanePrecedenti} settimane precedenti.`,
          'È un confronto con le tue settimane, non un limite né un rischio: contano anche recupero e sensazioni.',
        ],
      }
    : null;
  const carico =
    svolti.length || evs.length
      ? B.apribile(
          'Carico registrato',
          {
            icona: 'fiamma',
            sotto: c.totale ? 'Sforzo × minuti, dentro e fuori dalla palestra' : 'Ancora nessun carico',
            valore: c.totale ? migliaia(c.totale) : null,
          },
          B.scheda(
            {
              ...B.testo('RPE × minuti'),
              titolo: 'Carico registrato',
              info: [
                'Sforzo (RPE da 1 a 10) × minuti di ogni allenamento, dentro e fuori dalla palestra. Descrive quanto hai fatto: non è un limite né un voto.',
                c.stimato ? 'I tornei registrati in blocco sono ripartiti in parti uguali tra le giornate: quella parte è stimata.' : null,
              ].filter(Boolean),
            },
            c.totale
              ? G.barre(
                  bs.map((b) => {
                    const x = sommaCarico(svolti, evs, b.from, b.to < today ? b.to : today);
                    return {
                      etichetta: b.label,
                      sotto: b.sub,
                      palestra: x.gym,
                      fuori: x.sport,
                      dettaglio: `Palestra ${kgFmt(x.gym)} · Fuori ${kgFmt(x.sport)}`,
                    };
                  }),
                  {
                    unita: 'RPE×min',
                    legenda: [
                      { tinta: 'gym', nome: `Palestra ${kgFmt(c.gym)}` },
                      { tinta: 'ultimate', nome: `Fuori ${kgFmt(c.sport)}` },
                    ],
                    sommario: {
                      nome: mancanti ? 'Totale parziale' : 'Totale',
                      valore: migliaia(c.totale),
                      unita: 'RPE×min',
                      sotto: c.stimato ? `di cui ${kgFmt(c.stimato)} stimati (tornei in blocco)` : null,
                    },
                    nome: `Carico registrato: ${kgFmt(c.totale)} RPE per minuti`,
                  },
                )
              : B.testo("Ancora nessun carico: inserisci sforzo (RPE) e durata quando chiudi una seduta o registri un'attività.", 'secondario'),
            mancanti ? B.testo(`Senza sforzo o durata, quindi non contati: ${mancanti}.`) : null,
            B.lista(
              manca.map(({ e, date }) => ({
                id: e.id,
                titolo: eventTitle(e),
                sotto: `${date.map((d) => formatShort(d)).join(', ')} · da completare`,
                azione: () => ctx.vai(`#/attivita/${e.id}`),
              })),
            ),
          ),
        )
      : null;

  const trends = trendsFor(data.workouts, exercises, from, to);
  const recs = recentRecords(data.workouts, from, to);
  const rec = righeRecupero(data, from, to).map((r) => ({ ...r, azione: () => ctx.vai(r.azione.href) }));
  const attuale = data.programs.find((x) => x.isCurrent && !x.archived && !x.eliminata);
  return {
    ...base,
    blocchi: [
      inEvidenza(ctx, data, exercises, today),
      B.periodo(
        [
          ['S', 'Settimana'],
          ['M', '30 giorni'],
          ['6M', '6 mesi'],
          ['A', '1 anno'],
        ],
        per,
        (v) => {
          st.p = v;
          ctx.render();
        },
      ),
      allenamenti,
      avvisoCarico,
      tests.length ? await rigaAtleta(ctx, data) : null,
      B.lista(rec),
      B.sezione(
        'Tendenze',
        {
          info: "Quanto è cambiata la misura nel periodo, guardando tutte le sedute e non solo la prima e l'ultima. È colorata solo quando il cambiamento è più grande delle normali differenze tra una seduta e l'altra; altrimenti resta grigia.",
        },
        trends.length
          ? conResto(
              ctx,
              'tend',
              trends.map((t) => ({
                id: t.exercise.id,
                mini: miniatura(t.exercise),
                titolo: t.exercise.name,
                sotto: sottoTendenza(t),
                delta: delta(t),
                azione: () => ctx.vai(`#/progressi/esercizio/${t.exercise.id}`),
              })),
              'Tutte',
            )
          : B.testo('Servono almeno 4 sedute dello stesso esercizio nel periodo per indicare una tendenza.', 'secondario'),
      ),
      recs.length
        ? B.sezione(
            'Record del periodo',
            { info: 'Carico più alto mai sollevato, misurato (non stimato).' },
            conResto(
              ctx,
              'rec',
              recs.map((r) => ({
                id: `${r.workoutId}-${r.exerciseId || r.name}`,
                icona: 'medaglia',
                tinta: 'torneo',
                titolo: r.name,
                sotto: `${formatDate(r.date)} · prima ${kgFmt(r.prev)} kg`,
                valore: `${kgFmt(r.load)} kg`,
                azione: () => ctx.vai(`#/seduta/${r.workoutId}`),
              })),
              'Tutti',
            ),
          )
        : null,
      B.sezione(
        'Altri dati',
        {},
        carico,
        mappa ? B.apribile('Muscoli allenati', { icona: 'profilo', sotto: 'Serie di lavoro svolte per muscolo' }, B.scheda(mappa)) : null,
        sumVol > 0
          ? B.apribile(
              'Volume',
              { icona: 'progressi', sotto: `${migliaia(Math.round(sumVol))} kg sollevati` },
              B.scheda(
                G.barre(
                  bs.map((b) => {
                    const v = Math.round(svolti.filter((w) => in_(b, w.date)).reduce((a, w) => a + workoutSummary(w).volume, 0));
                    return { etichetta: b.label, sotto: b.sub, palestra: v, fuori: 0, dettaglio: `${migliaia(v)} kg` };
                  }),
                  {
                    unita: 'kg',
                    media: MEDIA[per],
                    sommario: {
                      nome: 'Totale',
                      valore: migliaia(Math.round(sumVol)),
                      unita: 'kg',
                      sotto: 'Carico × ripetizioni, incluso il peso corporeo automatico',
                    },
                    nome: 'Volume',
                  },
                ),
              ),
            )
          : null,
        B.lista(
          attuale && data.workouts.some((w) => w.source?.programId === attuale.id && w.status !== 'annullata')
            ? { icona: 'tendenza', titolo: "Scheda attuale: com'è andata", sotto: attuale.name, azione: () => ctx.vai(`#/schede/${attuale.id}/resoconto`) }
            : null,
          { icona: 'regola', titolo: 'Confronta', sotto: 'Due periodi o due schede', azione: () => ctx.vai('#/progressi/confronto') },
        ),
      ),
    ],
  };
}

export async function elencoSvolti(ctx) {
  const { repo, stato: st } = ctx;
  const [workouts, exercises] = await Promise.all([repo.listWorkouts(), repo.listExercises({ withArchived: true })]);
  const base = { titolo: 'Progressi', schede: schedeProgressi(1) };
  const rows = exercises.map((e) => ({ e, hist: exerciseHistory(workouts, e.id, { stima: stimaSensata(e) }) })).filter((r) => r.hist.length);
  if (!rows.length)
    return {
      ...base,
      blocchi: [B.vuoto('progressi', 'Nessun esercizio svolto', 'Dopo la prima seduta trovi qui carichi, ripetizioni, record e andamento di ogni esercizio.')],
    };
  st.cat ??= '';
  st.ordine ??= 'recenti';
  for (const r of rows) {
    r.tr = exerciseTrend(r.hist.slice(-8), r.e.measure);
    r.ult = r.hist[r.hist.length - 1].date;
    const sm = seriesMetric(r.hist.slice(-8), r.e.measure);
    const v = sm?.values[sm.values.length - 1]?.v;
    r.val = v == null ? null : `${kgFmt(v)} ${sm.key === 'e1rm' ? 'kg stimati' : sm.unit === 'rip' ? (v === 1 ? 'ripetizione' : 'ripetizioni') : sm.unit}`;
  }
  const az = (a, b) => a.e.name.localeCompare(b.e.name, 'it');
  const ord = {
    recenti: (a, b) => b.ult.localeCompare(a.ult),
    piu: (a, b) => b.hist.length - a.hist.length || az(a, b),
    migl: (a, b) => (b.tr?.deltaPct ?? -Infinity) - (a.tr?.deltaPct ?? -Infinity) || az(a, b),
    az,
  }[st.ordine];
  return {
    ...base,
    blocchi: [
      B.chips(
        [['', 'Tutti'], ...Object.entries(CATEGORIE).filter(([k]) => rows.some((r) => r.e.categoria === k))],
        st.cat,
        (v) => {
          st.cat = st.cat === v ? '' : v;
          ctx.render();
        },
        'Categoria',
        { forma: 'riga' },
      ),
      rows.length > 4
        ? B.lista(
            B.scelta(
              'Ordina',
              [
                ['recenti', 'Recenti'],
                ['piu', 'Più svolti'],
                ['migl', 'Più migliorati'],
                ['az', 'A–Z'],
              ],
              st.ordine,
              (v) => {
                st.ordine = v;
                ctx.render();
              },
            ),
          )
        : null,
      {
        ...B.testo('Variazione: ultime 8 sedute'),
        titolo: 'Variazione',
        info: [
          "Quanto è cambiata la misura nelle ultime 8 sedute, guardandole tutte. È colorata solo quando il cambiamento è più grande delle normali differenze tra una seduta e l'altra. In «Riepilogo» riguarda il periodo scelto: i due numeri possono essere diversi.",
        ],
      },
      B.lista(
        rows
          .filter((r) => !st.cat || r.e.categoria === st.cat)
          .sort(ord)
          .map((r) => ({
            id: r.e.id,
            mini: miniatura(r.e),
            titolo: r.e.name,
            sotto: unisci(r.val, st.ordine === 'piu' ? `${r.hist.length} ${r.hist.length === 1 ? 'seduta' : 'sedute'}` : null, formatShort(r.ult)),
            delta: r.tr && r.tr.deltaPct !== 0 ? delta(r.tr) : null,
            azione: () => ctx.vai(`#/progressi/esercizio/${r.e.id}`),
          })),
      ),
    ],
  };
}

// «I tuoi dati» di un esercizio: record, massimali, andamento e sedute.
export async function datiEsercizio(ctx, ex, q = {}) {
  const { repo, stato: st } = ctx;
  const [workouts, tests, storicoProfilo] = await Promise.all([repo.listWorkouts(), repo.listTests(), repo.profileHistory()]);
  const stima = stimaSensata(ex);
  const storia = exerciseHistory(workouts, ex.id, { stima });
  const rec = personalRecords(workouts, ex.id, { stima });
  const prove = tests.filter((t) => t.typeId === 'forza' && t.exerciseId === ex.id).sort((a, b) => b.date.localeCompare(a.date));
  const video = await sezioniVideo(ctx, ex, conResto);
  if (!storia.length && !prove.length)
    return video.length
      ? video
      : [B.vuoto('progressi', 'Nessun dato', 'Non hai ancora svolto questo esercizio: dopo la prima seduta qui compaiono record e andamento.')];
  const kg = ex.measure === 'kg_reps' || ex.measure === 'kg_time';
  const rif = kg ? riferimentoCarico({ workouts, tests, exerciseId: ex.id, today: dateStr(), stima }) : null;
  const card = (icona, titolo, tinta, valore, sotto) => ({ icona, titolo, tinta, valore, sotto });
  const riquadri = [
    rec.maxLoad
      ? card(
          'medaglia',
          rec.maxLoad.totale ? 'Carico totale massimo' : 'Carico massimo',
          'torneo',
          `${kgFmt(rec.maxLoad.load)} kg × ${rec.maxLoad.reps}`,
          `${rec.maxLoad.totale ? 'Scritto da te, corpo compreso' : 'Sollevato in seduta'} · ${formatDate(rec.maxLoad.date)}`,
        )
      : null,
    rec.bestE1rm && (!rif?.stima || rec.bestE1rm.isolata)
      ? card(
          'tendenza',
          rec.bestE1rm.isolata ? 'Prestazione isolata' : 'Miglior stima',
          'gym',
          `circa ${kgFmt(Math.round(rec.bestE1rm.value))} kg`,
          rec.bestE1rm.isolata
            ? `Stima da ${kgFmt(rec.bestE1rm.load)} × ${rec.bestE1rm.reps} (${formatDate(rec.bestE1rm.date)}), non ancora ripetuta: non guida i carichi`
            : `Stima e1RM da ${kgFmt(rec.bestE1rm.load)} × ${rec.bestE1rm.reps} · non testato`,
        )
      : null,
    prove.length && !kg
      ? card('cronometro', 'Massimale testato', 'test', `${kgFmt(prove[0].value)} kg × ${prove[0].reps}`, `Prova di forza · ${formatDate(prove[0].date)}`)
      : null,
    rec.maxReps ? card('medaglia', 'Più ripetizioni', 'gym', String(rec.maxReps.reps), formatDate(rec.maxReps.date)) : null,
    rec.maxDuration ? card('cronometro', 'Durata più lunga', 'gym', `${rec.maxDuration.sec} s`, formatDate(rec.maxDuration.date)) : null,
  ].filter(Boolean);
  st.per ??= ['3M', '6M', 'A', 'T'].includes(q.p) ? q.p : 'T';
  const from = st.per === 'T' ? '0000' : addDays(dateStr(), st.per === '3M' ? -91 : st.per === '6M' ? -182 : -365);
  const hist = storia.filter((x) => x.date >= from);
  const P = (f) =>
    hist
      .filter((x) => f(x))
      .map((x) => ({
        data: x.date,
        etichetta: formatShort(x.date),
        y: f(x),
        dettaglio: x.sets
          .map((s) => setText(s, ex.measure))
          .slice(0, 4)
          .join(' · '),
      }));
  const g = [];
  const metti = (id, titolo, punti, unita, nota = null, tinta = 'g-palestra') =>
    g.push({ id, titolo, punti, nota, blocco: G.linea(punti, { unita, tinta, sommario: variazione(punti, unita), nome: titolo }) });
  const variazione = G.variazione;
  if (kg && hist.some((x) => x.bwMaxReps))
    metti(
      'Ripetizioni',
      'Ripetizioni a corpo libero (serie migliore)',
      P((x) => x.bwMaxReps),
      'rip',
    );
  if (kg && hist.some((x) => x.sets.some((s) => s.load > 0 && !s.autoBodyweight))) {
    const tot = hist.some((x) => x.usesBodyweight);
    metti(
      'Carico',
      tot ? 'Carico totale più alto per seduta' : 'Carico più alto per seduta',
      P((x) => x.topLoad),
      'kg',
      tot ? 'Solo i carichi che hai scritto, corpo compreso. Il peso corporeo automatico non è un carico: si segue nelle ripetizioni.' : null,
    );
    const stime = stima ? storiaStime(workouts, ex.id) : [];
    if (stime.length >= 3)
      metti(
        'Massimale stimato',
        'Massimale stimato',
        stime
          .filter((x) => x.date >= from)
          .map((x) => ({
            data: x.date,
            etichetta: formatShort(x.date),
            y: x.value,
            dettaglio: `${x.n} ${x.n === 1 ? 'seduta' : 'sedute'} · affidabilità ${x.affidabilita}`,
          })),
        'kg',
        'Stima, non un massimale testato: mediana delle migliori delle ultime 3 sedute, così una seduta anomala non la sposta. Senza RPE o RIR può risultare per difetto.',
        'ultimate',
      );
    else if (stima)
      metti(
        'Massimale stimato',
        'Massimale stimato (e1RM)',
        P((x) => x.e1rm),
        'kg',
        'Stima (formula di Epley) dalle serie di lavoro con carico fino a 10 ripetizioni, contando anche le ripetizioni in riserva se hai registrato RPE o RIR: non è un massimale testato.',
        'ultimate',
      );
    const rel = forzaRelativa(
      stime.filter((x) => x.date >= from).map((x) => ({ date: x.date, v: x.value })),
      pesiDaStorico(storicoProfilo),
    );
    if (rel.length >= 3)
      metti(
        'Per kg',
        'Forza rispetto al peso',
        rel.map((x) => ({ data: x.date, etichetta: formatShort(x.date), y: x.y, dettaglio: `peso ${kgFmt(x.kg)} kg` })),
        '× peso',
        'Massimale stimato diviso per il peso corporeo di quel periodo (quello scritto nel Profilo): dice se la forza cresce più o meno del peso.',
      );
    metti(
      'Volume',
      'Volume per seduta',
      P((x) => Math.round(x.volume)),
      'kg',
      hist.some((x) => x.autoBodyweightSets) ? 'Carico × ripetizioni; il peso corporeo automatico è incluso.' : null,
    );
  }
  if (!kg && ex.measure === 'time')
    metti(
      'Durata',
      'Durata massima per seduta',
      P((x) => x.maxDuration),
      's',
    );
  else if (!kg) {
    metti(
      'Serie migliore',
      'Ripetizioni nella serie migliore',
      P((x) => x.maxSetReps),
      'rip',
    );
    metti(
      'Totali',
      'Ripetizioni totali per seduta',
      P((x) => x.totalReps),
      'rip',
    );
  }
  const rp = P((x) => x.rpeAvg);
  if (rp.length) metti('RPE', 'Sforzo medio delle serie (RPE)', rp, '', null, 'torneo');
  if (!g.some((x) => x.id === st.met)) st.met = (g.find((x) => x.blocco) || g[0])?.id;
  const ora = g.find((x) => x.id === st.met);
  const pochi = (p) =>
    B.testo(
      `Servono almeno 3 sedute in giorni diversi per mostrare un andamento (nel periodo: ${new Set(p.map((x) => x.data ?? x.date)).size}).`,
      'secondario',
    );
  return [
    riquadri.length ? { tipo: 'riquadri', riquadri } : null,
    rif && (rif.prova || rif.stima || rif.ultimo)
      ? B.sezione(
          'Massimali e carichi',
          { info: NOTA_RIFERIMENTI },
          riferimenti(istantanea(rif)),
          rif.note.map((x) => B.testo(x)),
        )
      : null,
    B.sezione(
      'Andamento',
      {},
      B.periodo(
        [
          ['3M', '3 mesi'],
          ['6M', '6 mesi'],
          ['A', '1 anno'],
          ['T', 'Tutto'],
        ],
        st.per,
        (v) => {
          st.per = v;
          ctx.render();
        },
      ),
      ora && g.some((x) => x.blocco)
        ? [
            g.length > 1
              ? B.chips(
                  g.map((x) => [x.id, x.id]),
                  st.met,
                  (v) => {
                    st.met = v;
                    ctx.render();
                  },
                  'Che cosa mostrare',
                )
              : null,
            B.scheda(B.testo(ora.titolo, 'titoletto'), ora.blocco || pochi(ora.punti), B.testo(ora.nota)),
          ]
        : pochi(hist),
    ),
    ...video,
    storia.length
      ? B.sezione(
          'Sedute',
          {},
          conResto(
            ctx,
            'sed',
            [...storia].reverse().map((x) => ({
              id: x.workoutId,
              titolo: formatDate(x.date),
              sotto: serieRaggruppate(x.sets, ex.measure, { massimo: 6 }),
              azione: () => ctx.vai(`#/seduta/${x.workoutId}`),
            })),
            'Tutte',
            5,
          ),
        )
      : null,
  ];
}
