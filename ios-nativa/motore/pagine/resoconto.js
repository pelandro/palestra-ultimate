// «Com'è andata» una scheda e confronto tra due periodi: descrizioni, senza voti né cause.
import { testoVariazione } from '../../../public/js/core/progressione.js';
import { periodoScheda } from '../../../public/js/core/resoconto.js';
import { formatDate, formatShort, dateStr, addDays, weekStart, capitalize } from '../../../public/js/core/dates.js';
import { isCounted, kgFmt } from '../../../public/js/core/calc.js';
import { volumeSvolto } from '../../../public/js/core/volume.js';
import { datiResoconto, calcolaResoconto } from '../../../public/js/ui/resoconto.js';
import { confrontaBlocchi, periodiPredefiniti, validaPeriodi, schedeConfrontabili, SETTIMANE_PREDEFINITE } from '../../../public/js/core/confrontoBlocchi.js';
import { adherence } from '../../../public/js/core/pianificazione.js';
import { formatTestValue } from '../../../public/js/core/testAtletici.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { unisci, miniatura } from '../vista/base.js';
import { conResto } from './progressi.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

const fmtN = (v, dec = 1) => (dec > 1 ? String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',') : kgFmt(v));
const pct = (v) => (v == null ? null : v ? `${v > 0 ? '+' : '−'}${fmtN(Math.abs(v))}%` : '=');
const daA = (e) =>
  `${e.metrica === 'massimale stimato' ? 'stimato: ' : ''}${e.primo === e.ultimo ? fmtN(e.ultimo) : `${fmtN(e.primo)} → ${fmtN(e.ultimo)}`} ${e.unita}`;

export async function comEAndata(ctx, { id, q = {} }) {
  const st = ctx.stato;
  const prog = await ctx.repo.getProgram(id);
  if (!prog) return { titolo: "Com'è andata", blocchi: [B.vuoto('info', 'Scheda non trovata')] };
  const base = { titolo: "Com'è andata", sotto: prog.name };
  const dati = await datiResoconto({ repo: ctx.repo });
  const intero = periodoScheda(prog, dati.workouts, dateStr());
  if (!intero)
    return { ...base, blocchi: [B.vuoto('schede', 'Nessun dato', "Questa scheda non è ancora stata seguita: dopo le prime sedute qui trovi com'è andata.")] };
  st.s ??= ['8', '4'].includes(q.s) ? q.s : 'tutto';
  const { r } = calcolaResoconto(dati, prog, { settimane: st.s === 'tutto' ? null : Number(st.s) });
  const exMap = new Map(dati.exercises.map((e) => [e.id, e]));
  const s = r.sedute;
  const n = s.svolte + s.parziali;
  const f = r.sforzo;
  const rec = r.recupero;
  const settimane = [];
  if (!r.vuoto) {
    const svolte = dati.workouts.filter((w) => w.source?.programId === prog.id && isCounted(w));
    for (let d = weekStart(r.periodo.from); d <= r.periodo.to && settimane.length < 60; d = addDays(d, 7)) {
      const v = volumeSvolto(svolte, exMap, d, addDays(d, 6)).serie;
      settimane.push({ etichetta: formatShort(d), sotto: `Settimana del ${formatDate(d)}`, palestra: v, fuori: 0, dettaglio: `${fmtN(v)} serie` });
    }
  }
  const u = (o, v) => `${fmtN(v, o.dec)}${o.unita ? ` ${o.unita}` : ''}`;
  const uguali = rec.orologio.length > 1 && rec.orologio.every((o) => o.giorni === rec.orologio[0].giorni);
  const senza = rec.orologio.filter((o) => o.confronto.stato !== 'confronto').length;
  return {
    ...base,
    blocchi: [
      B.periodo(
        [
          ['tutto', 'Tutto'],
          ['8', '8 settimane'],
          ['4', '4 settimane'],
        ],
        st.s,
        (v) => {
          st.s = v;
          ctx.render();
        },
      ),
      {
        ...B.testo('Descrive ciò che hai registrato, senza voti né cause.', 'secondario'),
        titolo: "Com'è andata",
        info: [
          `La scheda è stata seguita dal ${formatDate(intero.from)} al ${formatDate(intero.to)}. Il resoconto descrive ciò che hai registrato: non dà voti e non dice perché le cose sono andate così. Il riscaldamento non conta e i dati mancanti non si stimano.`,
        ],
      },
      B.scheda(
        B.testata('schede', 'Sedute', { tinta: 'gym', quando: `${formatShort(r.periodo.from)} – ${formatShort(r.periodo.to)}` }),
        B.misure(B.misura(n === 1 ? 'seduta svolta' : 'sedute svolte', n)),
        B.testo(
          unisci(
            s.previste ? `${s.previsteSvolte} delle ${s.previste} previste (${s.costanzaPct}%)` : null,
            s.parziali ? `${s.parziali} parziali` : null,
            s.saltate ? `${s.saltate} saltate` : null,
            s.fuoriScheda ? `${s.fuoriScheda} fuori scheda` : null,
            s.allaSettimana ? `${fmtN(s.allaSettimana)} a settimana` : null,
          ),
        ),
      ),
      r.vuoto
        ? null
        : B.scheda(
            {
              ...B.testata('progressi', 'Volume', { tinta: 'volume' }),
              info: ['Serie di lavoro svolte (riscaldamento escluso; nei lavori unilaterali per lato).'],
            },
            settimane.length >= 2
              ? G.barre(settimane, {
                  unita: 'serie',
                  media: 'media',
                  sommario: {
                    nome: 'Media a settimana',
                    valore: fmtN(r.volume.serieASettimana),
                    unita: 'serie',
                    sotto: `${fmtN(r.volume.serie, 0)} serie di lavoro in tutto`,
                  },
                  nome: 'Serie di lavoro per settimana',
                })
              : [B.misure(B.misura('serie di lavoro', fmtN(r.volume.serie, 0))), B.testo(`${fmtN(r.volume.serieASettimana)} a settimana`)],
            r.volume.muscoli.length
              ? [
                  B.testo('Serie a settimana per muscolo', 'titoletto'),
                  G.orizzontali(
                    r.volume.muscoli.slice(0, 8).map((g) => ({ nome: g.nome, valore: g.serieASettimana, testo: fmtN(g.serieASettimana) })),
                    'Serie a settimana per muscolo',
                  ),
                ]
              : null,
          ),
      r.vuoto
        ? null
        : B.scheda(
            B.testata('fiamma', 'Sforzo medio', { tinta: 'sforzo' }),
            f.rpeMedioSerie || f.rpeMedioSeduta || f.durataMediaMin
              ? B.misure(
                  B.misura('RPE delle serie', f.rpeMedioSerie ? fmtN(f.rpeMedioSerie) : null, null, 'sforzo'),
                  B.misura('RPE delle sedute', f.rpeMedioSeduta ? fmtN(f.rpeMedioSeduta) : null, null, 'sforzo'),
                  B.misura('Durata', f.durataMediaMin, 'min', 'tempo'),
                )
              : B.testo('Nessun RPE o durata registrati.', 'secondario'),
            r.carico.palestra || r.carico.sport
              ? B.testo(
                  `Carico (RPE × minuti): palestra ${fmtN(r.carico.palestra, 0)}${r.carico.sport ? `, fuori palestra ${fmtN(r.carico.sport, 0)}${r.carico.stimato ? ` (di cui stimato ${fmtN(r.carico.stimato, 0)})` : ''}` : ''}.${r.carico.senzaDati ? ` ${r.carico.senzaDati} allenamenti senza sforzo o durata non sono conteggiati.` : ''}`,
                )
              : null,
          ),
      r.esercizi.length
        ? B.sezione(
            'Esercizi',
            {
              info: 'Per ogni esercizio la media delle prime tre e delle ultime tre sedute del periodo (con meno di sei sedute se ne usano meno), così una giornata buona o storta non cambia il risultato. Sempre con la stessa misura: il carico più alto in kg, le ripetizioni della serie migliore o la durata più lunga. A destra la differenza.',
            },
            conResto(
              ctx,
              'es',
              r.esercizi.map((e) => ({
                id: e.exerciseId,
                mini: miniatura(exMap.get(e.exerciseId)),
                titolo: e.nome,
                sotto: unisci(
                  e.primo !== undefined ? daA(e) : 'una seduta sola',
                  e.saltato ? `saltato ${e.saltato} ${e.saltato === 1 ? 'volta' : 'volte'}` : null,
                ),
                valore: e.primo !== undefined ? pct(e.pct) : null,
                azione: () => ctx.vai(`#/progressi/esercizio/${e.exerciseId}`),
              })),
              'Mostra tutti',
              8,
            ),
            r.eserciziSaltati.length ? B.testo(`Saltati sempre: ${r.eserciziSaltati.map((x) => x.nome).join(', ')}.`) : null,
          )
        : null,
      r.test.length
        ? B.sezione(
            'Test atletici',
            { info: 'Si confrontano solo risultati dello stesso test, con lo stesso protocollo e lo stesso lato.' },
            B.lista(
              r.test.map((t) => {
                const ok = t.da !== null && t.stato !== 'dati-insufficienti';
                return {
                  titolo: `${t.test}${t.lato ? ` (${t.lato === 'dx' ? 'destra' : 'sinistra'})` : ''}`,
                  sotto: ok
                    ? `${fmtN(t.da, 2)} → ${fmtN(t.a, 2)} ${t.unita}`
                    : t.stato === 'protocollo-diverso'
                      ? 'Protocolli diversi: non confrontabili'
                      : `${fmtN(t.a, 2)} ${t.unita} · un solo risultato`,
                  valore: ok ? pct(t.pct) : null,
                };
              }),
            ),
          )
        : null,
      rec.sensazioni || rec.orologio.length
        ? B.sezione(
            'Recupero',
            { info: "Sensazioni scritte da te e numeri dell'orologio, nello stesso periodo. Descrizione: non dicono se stai bene o male né come allenarti." },
            B.lista(
              rec.sensazioni
                ? {
                    titolo: 'Le tue sensazioni',
                    sotto: `${rec.sensazioni.giorni} giorni · ${['sonno', 'stanchezza', 'indolenzimento', 'recupero']
                      .filter((k) => rec.sensazioni[k] !== undefined)
                      .map((k) => `${k} ${fmtN(rec.sensazioni[k])}/5`)
                      .join(' · ')}`,
                  }
                : null,
              rec.orologio.map((o) => ({
                titolo: o.nome,
                sotto:
                  unisci(
                    o.confronto.stato === 'confronto'
                      ? `${capitalize({ 'in-linea': 'in linea con', 'piu-alta': 'più alta di', 'piu-bassa': 'più bassa di' }[o.confronto.esito])} quella dei giorni prima (${u(o, o.confronto.mediaBase)})`
                      : null,
                    uguali ? null : `media di ${o.giorni} giorni`,
                  ) || null,
                valore: u(o, o.media),
              })),
            ),
            rec.orologio.length
              ? B.testo(
                  unisci(
                    uguali ? `Orologio: media di ${rec.orologio[0].giorni} giorni con il dato` : 'Orologio: media dei giorni con il dato',
                    senza
                      ? senza === rec.orologio.length
                        ? 'prima del periodo non ci sono abbastanza giorni per un confronto'
                        : "dove non c'è il confronto, prima del periodo mancano abbastanza giorni"
                      : null,
                  ),
                )
              : null,
          )
        : null,
      r.variazioni.length
        ? B.sezione(
            'Variazioni alla scheda',
            {},
            B.lista(r.variazioni.map((v) => ({ titolo: testoVariazione(v, exMap), sotto: `${formatDate(v.data)} · ${v.motivo}` }))),
          )
        : null,
      ...r.note.map((x) => B.avviso('info', x)),
      schedeConfrontabili(dati.programs, dati.workouts, dateStr()).length > 1
        ? B.bottone("Confronta con un'altra scheda", () => ctx.vai(`#/progressi/confronto?s=${id}`), { icona: 'regola' })
        : null,
      B.bottone('Chiedi una nuova scheda a Claude', () => ctx.vai('#/schede/claude'), { icona: 'lampadina' }),
    ],
  };
}

// Cambiando scheda attuale: com'è andata quella che si lascia. true = si passa alla nuova.
export async function primaDelCambio(ctx, lascia, nuova) {
  const c = calcolaResoconto(await datiResoconto({ repo: ctx.repo }), lascia);
  if (!c || c.r.vuoto) return true;
  const r = c.r;
  const v = await ctx.foglio((f) => ({
    ...B.barra(`Com'è andata «${lascia.name}»`, { annulla: 'Annulla' }),
    blocchi: [
      B.testo(
        `Dal ${formatDate(r.periodo.from)} al ${formatDate(r.periodo.to)}. Stai passando a «${nuova.name}»: la scheda che lasci resta nello storico.`,
        'secondario',
      ),
      B.lista(
        {
          icona: 'schede',
          tinta: 'gym',
          titolo: `${r.sedute.svolte + r.sedute.parziali} sedute svolte`,
          sotto: r.sedute.previste
            ? `${r.sedute.previsteSvolte} delle ${r.sedute.previste} previste (${r.sedute.costanzaPct}%)`
            : 'Giorni non scelti: sedute previste non note',
        },
        {
          icona: 'progressi',
          tinta: 'volume',
          titolo: `${fmtN(r.volume.serie, 0)} serie di lavoro`,
          sotto: `${fmtN(r.volume.serieASettimana)} a settimana${r.sforzo.rpeMedioSerie ? ` · RPE medio ${fmtN(r.sforzo.rpeMedioSerie)}` : ''}`,
        },
        r.esercizi
          .filter((e) => e.pct != null)
          .slice(0, 3)
          .map((e) => ({ icona: 'tendenza', tinta: 'gym', titolo: e.nome, sotto: daA(e), valore: pct(e.pct) })),
      ),
      B.principale(`Passa a «${nuova.name}»`, () => f.chiudi('cambia')),
      B.bottone('Vedi il resoconto completo', () => f.chiudi('vedi')),
    ],
  }));
  if (v === 'vedi') ctx.vai(`#/schede/${lascia.id}/resoconto`);
  return v === 'cambia';
}

const num = (v, dec = 1) => (dec > 1 ? String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',') : kgFmt(Math.round(v * 10 ** dec) / 10 ** dec));
function rigaConfronto(r, tipi) {
  const t = r.tipo === 'test' ? tipi.find((x) => r.id.startsWith(`test-${x.id}-`)) : null;
  const f = (v) => (v == null ? '—' : t ? formatTestValue(v, t) : `${num(v, r.dec ?? 1)}${r.unit ? `${r.unit === '%' ? '' : ' '}${r.unit}` : ''}`);
  if (r.stato !== 'ok')
    return {
      id: r.id,
      titolo: r.label,
      sotto:
        r.stato === 'nessun-dato'
          ? unisci('Nessun dato nei due periodi', r.nota)
          : unisci(r.a == null && r.b == null ? null : `${f(r.a)} → ${f(r.b)}`, 'non confrontabile', r.nota),
    };
  const diff =
    r.pct != null
      ? `${r.pct > 0 ? '+' : r.pct < 0 ? '−' : ''}${num(Math.abs(r.pct))}%`
      : r.delta
        ? `${r.delta > 0 ? '+' : '−'}${num(Math.abs(r.delta), r.dec ?? 1)}${r.unit === '%' ? ' punti' : r.unit ? ` ${r.unit}` : ''}`
        : '0';
  return {
    id: r.id,
    titolo: r.label,
    sotto: unisci(
      t ? `${formatTestValue(r.a, t).replace(` ${t.unit}`, '')} → ${f(r.b)}` : r.a === r.b ? f(r.b) : `${num(r.a, r.dec ?? 1)} → ${f(r.b)}`,
      r.sub,
      r.nota,
    ),
    delta: {
      testo: `${r.delta > 0 ? '↑' : r.delta < 0 ? '↓' : '='} ${diff}`,
      verso: r.esito === 'migliorato' ? 'su' : r.esito === 'peggiorato' ? 'giu' : 'pari',
      nome: { migliorato: 'Migliorato', peggiorato: 'Peggiorato', stabile: 'Stabile' }[r.esito] || null,
    },
  };
}

export async function confronto(ctx, { q = {} }) {
  const { repo, stato: st } = ctx;
  const today = dateStr();
  const [data, exercises, tests, tipi] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true }), repo.listTests(), repo.testTypes()]);
  if (!(data.workouts.some(isCounted) || data.events.some((e) => e.status === 'svolto')))
    return {
      titolo: 'Confronto',
      blocchi: [
        B.vuoto(
          'progressi',
          'Ancora nessun dato',
          'Per confrontare due periodi servono sedute o attività svolte in tutti e due. Dopo qualche settimana di allenamento potrai vedere che cosa è cambiato.',
          B.principale('Vai a Oggi', () => ctx.vai('#/oggi')),
        ),
      ],
    };
  // due schede (0.66): ognuna con le sue sedute; si parte da quella da cui si arriva, o dall'attuale, contro la più recente delle altre
  const schede = schedeConfrontabili(data.programs, data.workouts, today);
  const conSchede = schede.length > 1;
  if (!st.modo) {
    const una = schede.find((x) => x.programId === q.s) || schede[0];
    if (conSchede) {
      st.sb = una.programId;
      st.sa = schede.find((x) => x !== una).programId;
    }
    st.modo = conSchede && q.s ? 'schede' : SETTIMANE_PREDEFINITE.includes(Number(q.n)) ? Number(q.n) : 8;
    const x = periodiPredefiniti(today, 8);
    st.a = { ...x.a };
    st.b = { ...x.b };
  }
  const calcola = (a, b) => {
    const co = (r) => {
      const x = adherence(
        planFor(data, r.from, r.to, today).items.filter((o) => !r.programId || o.programId === r.programId),
        r.from,
        r.to,
        today,
      );
      return { previste: x.planned, svolte: x.completed + x.partial };
    };
    return confrontaBlocchi({ workouts: data.workouts, events: data.events, exercises, tests, testTypes: tipi, a, b, costanza: { a: co(a), b: co(b) } });
  };
  const err = st.modo === 'date' ? validaPeriodi(st.a, st.b) : null;
  const quale = (x) => schede.find((s) => s.programId === x);
  const { a, b } = st.modo === 'date' ? st : st.modo === 'schede' ? { a: quale(st.sa), b: quale(st.sb) } : periodiPredefiniti(today, st.modo);
  const menu = (t, k) =>
    B.scelta(
      t,
      schede.map((s) => [s.programId, s.nome]),
      st[k],
      (v) => {
        st[k] = v;
        ctx.render();
      },
    );
  const d = (r, k, t) =>
    B.data(
      t,
      r[k],
      (v) => {
        r[k] = v;
        ctx.render();
      },
      { max: today },
    );
  const testa = [
    B.segmenti(
      [...SETTIMANE_PREDEFINITE.map((n) => [n, `${n} sett.`]), ['date', 'Date'], ...(conSchede ? [['schede', 'Schede']] : [])],
      st.modo,
      (v) => {
        st.modo = v;
        ctx.render();
      },
      'Periodi da confrontare',
    ),
    st.modo === 'date'
      ? [
          B.sezione('Periodo A (di partenza)', {}, B.lista(d(st.a, 'from', 'Dal'), d(st.a, 'to', 'Al'))),
          B.sezione('Periodo B (più recente)', {}, B.lista(d(st.b, 'from', 'Dal'), d(st.b, 'to', 'Al'))),
          B.errore(err),
        ]
      : null,
    st.modo === 'schede'
      ? [B.lista(menu('Scheda A (di partenza)', 'sa'), menu('Scheda B', 'sb')), a === b ? B.avviso('info', 'Scegli due schede diverse.') : null]
      : null,
  ];
  if (err || a === b) return { titolo: 'Confronto', blocchi: testa };
  const res = calcola(a, b);
  const per = (nome, r, g, n) => ({
    titolo: nome,
    sotto: `${formatShort(r.from)} – ${formatShort(r.to)} · ${g} giorni`,
    valore: `${n} ${n === 1 ? 'seduta' : 'sedute'}`,
  });
  testa.push(B.lista(per(a.nome ? `A · ${a.nome}` : 'Periodo A', a, res.giorniA, res.nA), per(b.nome ? `B · ${b.nome}` : 'Periodo B', b, res.giorniB, res.nB)));
  if (!res.nA || !res.nB) {
    const validi = SETTIMANE_PREDEFINITE.filter((n) => {
      const x = periodiPredefiniti(today, n);
      const r = calcola(x.a, x.b);
      return r.nA > 0 && r.nB > 0;
    });
    return {
      titolo: 'Confronto',
      blocchi: [
        ...testa,
        B.scheda(
          B.testo(
            !res.nA && !res.nB
              ? "In questi due periodi non c'è nessuna seduta svolta."
              : `Nel periodo ${res.nA ? 'B' : 'A'} non c'è nessuna seduta svolta: non c'è nulla da confrontare.`,
            'corpo',
          ),
          B.testo(
            validi.length
              ? 'Prova con un periodo in cui hai sedute in tutti e due:'
              : 'Servono sedute svolte in entrambi i periodi: dopo qualche settimana di allenamento potrai confrontarli.',
          ),
          validi.length
            ? B.bottoni(
                validi.map((n) =>
                  B.bottone(
                    `${n} settimane`,
                    () => {
                      st.modo = n;
                      ctx.render();
                    },
                    { piccolo: true },
                  ),
                ),
              )
            : null,
        ),
      ],
    };
  }
  const gruppi = res.gruppi.filter((g) => g.righe.length);
  return {
    titolo: 'Confronto',
    blocchi: [
      ...testa,
      res.avvisi.length ? B.avviso('info', res.avvisi.join(' ')) : null,
      ...gruppi.map((g) =>
        B.sezione(
          g.titolo,
          { info: g.nota },
          conResto(
            ctx,
            g.titolo,
            g.righe.map((r) => rigaConfronto(r, tipi)),
            'Mostra tutti',
            3,
          ),
        ),
      ),
      gruppi.length ? null : B.avviso('info', 'Nessun dato da confrontare in questi periodi.'),
      {
        ...B.testo('Descrive ciò che hai registrato, non le cause.'),
        titolo: 'Come leggere il confronto',
        info: [
          'Le differenze descrivono quello che hai registrato: non dicono quale causa le abbia prodotte (la stagione, gli impegni, la scheda, il caso). Più volume o più carico non sono di per sé «meglio». Solo i test hanno un verso, e si confrontano solo con lo stesso protocollo.',
        ],
      },
    ],
  };
}
