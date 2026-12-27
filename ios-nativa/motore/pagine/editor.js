// Editor di una scheda: sedute, giorni, esercizi, prescrizione. Una bozza finché non si tocca «Salva».
import { emptySession, describePlan, erroreCampiPrescrizione, duplicaSeduta, nomeCopia } from '../../../public/js/core/programs.js';
import { scopiPer, applicaScopo, ritmoDi, durataRitmo } from '../../../public/js/core/isometrie.js';
import { preferitiPerSostituzione } from '../../../public/js/core/alternative.js';
import { prescrizioneConsigliata } from '../../../public/js/core/prescrizione.js';
import { dateStr, GIORNI_BREVI } from '../../../public/js/core/dates.js';
import { controlliProgramma } from '../../../public/js/core/qualitaProgramma.js';
import { volumeSostenuto } from '../../../public/js/core/sostenuto.js';
import { gareVicine } from '../../../public/js/core/fase.js';
import { ruoloDi } from '../../../public/js/core/catalog.js';
import { RUOLI, RUOLI_CONTINUI } from '../../../public/js/core/catalogoNucleo.js';
import { compatibili, normalizza, dopoSpostamento } from '../../../public/js/core/superset.js';
import { ammetteLeggere, ammetteLibera, erroreSerieDiverse } from '../../../public/js/core/serieDiverse.js';
import { p } from '../../../public/js/core/parametri.js';
import { etichetteSuperset } from '../../../public/js/ui/comuni.js';
import { unisci, miniatura } from '../vista/base.js';
import { giorniTesto } from './schede.js';
import { scegliEsercizio, scegliAlPosto, infoEsercizio } from './esercizi.js';
import { alternativePerMotivo } from '../../../public/js/core/sostituzione.js';
import { conAltroEsercizio } from '../../../public/js/core/progressione.js';
import { controlli } from './programmazione.js';
import * as B from '../blocchi.js';

let bozza = null; // dalla creazione guidata o da un testo importato: l'editor la prende una volta sola
export const apriBozza = (b) => {
  bozza = b;
};
// Una scheda nuova, da qualunque strada arrivi. Se non ce n'è una attuale lo diventa.
export async function salvaNuova(ctx, d, { origin = null } = {}) {
  const { repo } = ctx;
  const { program } = await repo.createProgram({ name: d.name, goal: d.goal, sessions: d.sessions, ...(origin ? { origin } : {}) });
  const altra = (await repo.listPrograms()).find((x) => x.isCurrent && x.id !== program.id);
  if (!altra) await repo.setCurrentProgram(program.id);
  ctx.avviso(altra ? 'Scheda creata: quella attuale resta la stessa' : 'Scheda creata: è la tua scheda attuale');
  return ctx.vai(`#/schede/${program.id}`, { sostituisci: true });
}
const conta = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const aTempo = (ex) => ex?.measure === 'time' || ex?.measure === 'kg_time';

export async function editor(ctx, { id }) {
  const { repo, stato: st } = ctx;
  if (!st.d) {
    const es = id ? await repo.getProgram(id) : null;
    if (id && !es) return { titolo: 'Scheda', blocchi: [B.vuoto('info', 'Scheda non trovata')] };
    const g = es ? null : bozza;
    bozza = null;
    const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
    const oggi = dateStr();
    Object.assign(st, {
      es,
      exMap,
      guidata: !!g && !g.origine,
      origine: g?.origine || null,
      toccata: !!g,
      perche: new Map(Object.entries(g?.perche || {})),
      profilo: await repo.getProfile(),
      rec: (await repo.getSettings()).restDefaultSec,
      sostenuto: volumeSostenuto(await repo.listWorkouts(), exMap, oggi),
      misure: { ritmo: (await repo.tempi()).ritmo, oggi, gare: gareVicine(await repo.listEvents(), oggi) },
      d: es
        ? { name: es.name, goal: es.goal, sessions: JSON.parse(JSON.stringify(es.active.sessions)) }
        : g
          ? JSON.parse(JSON.stringify(g.draft))
          : { name: '', goal: '', sessions: [emptySession(0, 'Seduta A')] },
      salvate: new Map((es?.active.sessions || []).flatMap((s) => s.exercises.map((pe) => [pe.id, JSON.parse(JSON.stringify(pe))]))),
    });
    st.chiuse = es && st.d.sessions.length > 1 ? st.d.sessions.slice(1).map((s) => s.id) : [];
  }
  const { d, exMap, es } = st;
  const nome = (x) => exMap.get(x)?.name || x;
  const cambia = () => {
    st.toccata = true;
    ricontrolla();
    return ctx.render();
  };
  function ricontrolla() {
    const sciolti = [];
    d.sessions.forEach((s, i) => {
      s.order = i;
      s.weekdays ||= [];
      const n = normalizza(s.exercises, exMap);
      if (n.rimossi.length) {
        s.exercises = n.exercises;
        sciolti.push(...n.rimossi.map((r) => `${nome(r.exerciseId)}: ${r.motivo}`));
      }
    });
    if (sciolti.length) ctx.avviso(`Superset sciolto. ${sciolti[0]}`);
  }
  const errore1 = (pe) => {
    const ex = exMap.get(pe.exerciseId);
    const x = erroreSerieDiverse(pe, ex?.measure);
    if (x) return x;
    if (pe.tenuta?.ritmo && !ritmoDi(pe)) return 'Controlla le contrazioni: da 2 a 30, ognuna da 1 a 30 secondi, con la pausa da 1 a 30 secondi.';
    const pr = st.salvate.get(pe.id);
    return pr && ['sets', 'repsMin', 'repsMax', 'durationMin', 'durationMax', 'restSec'].every((k) => pe[k] === pr[k])
      ? null
      : erroreCampiPrescrizione(pe, aTempo(ex));
  };
  const erroreTutta = () => {
    for (const s of d.sessions)
      for (const pe of s.exercises) {
        const e = errore1(pe);
        if (e) return `${nome(pe.exerciseId)}: ${e}`;
      }
    return null;
  };
  const spostaEs = (s, da, a) => {
    if (a < 0 || a >= s.exercises.length || a === da) return null;
    const prima = s.exercises;
    const dopo = [...prima];
    dopo.splice(a, 0, ...dopo.splice(da, 1));
    const n = dopoSpostamento(prima, dopo);
    s.exercises = n.exercises;
    if (n.sciolti.length)
      ctx.avviso(`Superset sciolto: ${n.sciolti.map(nome).join(', ')}`, {
        fn: () => {
          s.exercises = prima;
          return cambia();
        },
      });
    return cambia();
  };
  const spostaSed = (i, di) => {
    const j = i + di;
    if (j >= 0 && j < d.sessions.length) {
      [d.sessions[i], d.sessions[j]] = [d.sessions[j], d.sessions[i]];
    }
    return cambia();
  };
  const menuSeduta = (s, i) =>
    ctx.scegli(s.name, [
      i > 0 ? { etichetta: 'Sposta su', icona: 'su', fn: () => spostaSed(i, -1) } : null,
      i < d.sessions.length - 1 ? { etichetta: 'Sposta giù', icona: 'giu', fn: () => spostaSed(i, 1) } : null,
      {
        etichetta: 'Duplica la seduta',
        icona: 'copia',
        fn: () => {
          d.sessions.splice(
            i + 1,
            0,
            duplicaSeduta(
              s,
              nomeCopia(
                s.name,
                d.sessions.map((x) => x.name),
              ),
            ),
          );
          ctx.avviso('Seduta duplicata: scegli i giorni');
          return cambia();
        },
      },
      {
        etichetta: 'Elimina la seduta',
        icona: 'cestino',
        pericolo: true,
        fn: async () => {
          if (
            s.exercises.length &&
            !(await ctx.chiedi({ titolo: `Eliminare «${s.name}»?`, testo: 'Le sedute già registrate non cambiano.', ok: 'Elimina', pericolo: true }))
          )
            return null;
          d.sessions.splice(i, 1);
          return cambia();
        },
      },
    ]);
  // cambiare un esercizio: restano il posto, le serie e, se il lavoro è dello stesso tipo, la dose (core/progressione.js)
  const sostituisci = async (s, pe) => {
    const vecchio = exMap.get(pe.exerciseId);
    const imp = await repo.getSettings();
    const presenti = s.exercises.map((x) => x.exerciseId);
    const alt = alternativePerMotivo({
      ex: vecchio,
      esercizi: [...exMap.values()],
      motivo: 'non-piace',
      attrezzi: st.profilo.attrezzatura || [],
      evita: st.profilo.eserciziEvitati || [],
      presenti,
      preferiti: imp.preferiti || [],
    }).map((x) => x.ex);
    const ex = await scegliAlPosto(ctx, { ex: vecchio, proposte: [...(pe.alternatives || []).map((id) => exMap.get(id)), ...alt], escludi: presenti });
    if (!ex) return null;
    exMap.set(ex.id, ex);
    const prima = s.exercises;
    const perche = st.perche.get(pe.id);
    st.perche.delete(pe.id);
    s.exercises = prima.map((x) => (x === pe ? conAltroEsercizio(pe, vecchio, ex) : x));
    ctx.avviso(`${ex.name} al posto di ${vecchio.name}`, {
      fn: () => {
        s.exercises = prima;
        if (perche) st.perche.set(pe.id, perche);
        return cambia();
      },
    });
    return cambia();
  };
  const modifica = (s, pe) => ctx.foglio((c) => prescrizione(c, { st, s, pe, exMap, errore1, spostaEs, sostituisci, ctx })).then((r) => (r ? r() : cambia()));
  const aggiungi = async (s) => {
    const ex = await scegliEsercizio(ctx, { titolo: `Aggiungi a «${s.name}»` });
    if (!ex) return;
    exMap.set(ex.id, ex);
    const c = prescrizioneConsigliata(ex, { profilo: st.profilo });
    st.perche.set(c.pe.id, c);
    s.exercises.push(c.pe);
    cambia();
    await modifica(s, c.pe);
  };
  const conE = d.sessions.filter((x) => x.exercises.length);
  const elenco = conE.length
    ? controlliProgramma({
        version: { sessions: conE },
        exMap,
        profile: st.profilo,
        ignorati: es?.controlliIgnorati || [],
        recuperoPredefinito: st.rec,
        sostenuto: st.sostenuto,
        misure: st.misure,
      })
    : null;
  const n = (l) => elenco.filter((x) => !x.ignorato && x.livello === l).length;
  const vedi = () => {
    const e = erroreTutta();
    if (e) return ctx.avviso(e);
    return ctx.foglio((c) => ({
      ...B.barra('Controlli sulla scheda'),
      blocchi: [
        controlli(c, elenco, {}),
        B.testo('Sono segnalazioni, non divieti: la scheda è tua. Per ignorarne una con un motivo, apri «Analisi» nella scheda salvata.'),
      ],
    }));
  };
  const salva = async () => {
    if (!d.name.trim()) return ctx.avviso('Dai un nome alla scheda');
    if (!conE.length) return ctx.avviso('Aggiungi almeno un esercizio');
    const e = erroreTutta();
    if (e) return ctx.avviso(e);
    const sessions = d.sessions.filter((s) => s.exercises.length || d.sessions.length === 1);
    if (es) {
      const v = await repo.saveProgramVersion(es.id, { name: d.name, goal: d.goal, sessions });
      ctx.avviso(v.number > es.active.number ? `Salvata come versione ${v.number}` : 'Scheda salvata');
      return ctx.indietro();
    }
    return salvaNuova(ctx, { name: d.name, goal: d.goal, sessions }, { origin: st.origine });
  };
  return {
    titolo: es ? 'Modifica scheda' : 'Nuova scheda',
    compatto: true,
    annulla: 'Annulla',
    guardia: true,
    toccata: st.toccata || null,
    fatto: { etichetta: 'Salva', azione: salva },
    blocchi: [
      B.lista(
        B.campo(
          'Nome',
          d.name,
          (v) => {
            d.name = v;
            st.toccata = true;
          },
          { segnaposto: 'Per esempio: Blocco di forza' },
        ),
        B.campo(
          'Obiettivo',
          d.goal,
          (v) => {
            d.goal = String(v).replace(/\n+/g, ' ');
            st.toccata = true;
          },
          { segnaposto: 'Facoltativo' },
        ),
      ),
      st.guidata
        ? B.avviso(
            'info',
            'Bozza dalla creazione guidata. Non è ancora salvata: cambia esercizi, serie e giorni come vuoi, poi tocca «Salva». Nel pannello di ogni esercizio, «Perché questi numeri» spiega la proposta.',
          )
        : null,
      elenco
        ? B.lista({
            icona: n('importante') ? 'attenzione' : 'spunta',
            tinta: n('importante') ? 'torneo' : 'gym',
            titolo: 'Controlli sulla scheda',
            sotto:
              unisci(
                n('importante') ? conta(n('importante'), 'importante', 'importanti') : null,
                n('avviso') ? conta(n('avviso'), 'avviso', 'avvisi') : null,
                n('suggerimento') ? conta(n('suggerimento'), 'suggerimento', 'suggerimenti') : null,
              ) || 'Nessuna segnalazione',
            azione: vedi,
          })
        : null,
      ...d.sessions.map((s, i) => {
        const sup = etichetteSuperset(s.exercises);
        return B.apribile(
          s.name || `Seduta ${i + 1}`,
          {
            sotto: unisci(giorniTesto(s.weekdays), conta(s.exercises.length, 'esercizio', 'esercizi')),
            aperto: !st.chiuse.includes(s.id),
            onCambio: (si) => {
              st.chiuse = si ? st.chiuse.filter((x) => x !== s.id) : [...st.chiuse, s.id];
            },
          },
          B.lista(
            B.campo(
              'Nome',
              s.name,
              (v) => {
                s.name = v;
                st.toccata = true;
              },
              { nome: `Nome seduta ${i + 1}` },
            ),
          ),
          B.giorni(
            GIORNI_BREVI.map((g, k) => [k + 1, g]),
            s.weekdays || [],
            (k) => {
              const w = s.weekdays || [];
              s.weekdays = w.includes(k) ? w.filter((x) => x !== k) : [...w, k].sort();
              return cambia();
            },
            `Giorni di ${s.name}`,
          ),
          s.exercises.length
            ? {
                ...B.lista(
                  s.exercises.map((pe, k) => ({
                    id: pe.id,
                    mini: miniatura(exMap.get(pe.exerciseId)),
                    titolo: nome(pe.exerciseId),
                    sotto: unisci(sup[k]?.etichetta, describePlan({ ...pe, abbinato: false }, exMap.get(pe.exerciseId)?.measure)),
                    posto: sup[k]?.posto,
                    azione: () => modifica(s, pe),
                    freccia: false,
                    comando2: exMap.has(pe.exerciseId) ? { icona: 'scambia', nome: `Cambia ${nome(pe.exerciseId)}`, azione: () => sostituisci(s, pe) } : null,
                  })),
                ),
                sposta: (v) => spostaEs(s, v.da, v.a),
              }
            : null,
          B.bottoni(
            B.bottone('Aggiungi esercizio', () => aggiungi(s), { icona: 'piu', nome: `Aggiungi esercizio a ${s.name}` }),
            B.bottone('Altro', () => menuSeduta(s, i), { icona: 'menu', nome: `Altre azioni di ${s.name}` }),
          ),
        );
      }),
      B.bottone(
        'Aggiungi seduta',
        () => {
          d.sessions.push(emptySession(d.sessions.length, `Seduta ${String.fromCharCode(65 + d.sessions.length)}`));
          return cambia();
        },
        { icona: 'piu' },
      ),
      es ? B.testo('Se hai già usato questa versione, salvando ne nasce una nuova: le sedute passate non cambiano.') : null,
    ],
  };
}

// Il pannello di un esercizio. Le modifiche valgono subito nella bozza; «Fine» le controlla.
function prescrizione(c, { st, s, pe, exMap, errore1, spostaEs, sostituisci, ctx }) {
  const ex = exMap.get(pe.exerciseId);
  const tempo = aTempo(ex);
  const i = s.exercises.indexOf(pe);
  const tocca = () => {
    st.toccata = true;
    return c.render();
  };
  const [kMin, kMax, lim] = tempo ? ['durationMin', 'durationMax', 3600] : ['repsMin', 'repsMax', 100];
  const passo = tempo ? 5 : 1;
  const num = (t, o, k, x = {}, poi) =>
    B.numero(t, { valore: o()[k] ?? null, min: 1, ...x }, (v) => {
      o()[k] = v;
      poi?.(v);
      return tocca();
    });
  const su = () => pe;
  const ritmo = pe.tenuta?.ritmo;
  const dopoRitmo = () => {
    const r = ritmoDi(pe);
    if (r) pe.durationMin = pe.durationMax = durataRitmo(r);
  };
  const scopi = scopiPer(ex);
  const scopo = scopi.find((k) => k.id === pe.tenuta?.scopo);
  const prev = i > 0 ? s.exercises[i - 1] : null;
  let sup = null;
  if (prev) {
    const sopra = `Con ${exMap.get(prev.exerciseId)?.name || "l'esercizio sopra"}`;
    const k = prev.abbinato
      ? { ok: false, motivo: 'Un superset è di due esercizi: quello sopra è già in coppia con il suo precedente.' }
      : compatibili(exMap.get(prev.exerciseId), prev, ex, pe);
    sup =
      !k.ok && !pe.abbinato
        ? { titolo: 'Superset', sotto: `${sopra}. ${k.motivo}`, valore: 'Non consigliato' }
        : B.interruttore(
            'Superset',
            pe.abbinato,
            (v) => {
              if (v) pe.abbinato = true;
              else delete pe.abbinato;
              return tocca();
            },
            {
              spiega: k.ok
                ? `${sopra}: le serie si alternano, con un solo recupero a fine giro (il più lungo dei due).`
                : `Non più valido: ${k.motivo} Verrà sciolto.`,
            },
          );
  }
  const pq = st.perche.get(pe.id);
  pe.alternatives ||= [];
  const area = (t, k, ph) => [
    B.testo(t, 'titoletto'),
    B.nota(
      pe[k],
      (v) => {
        pe[k] = v;
        st.toccata = true;
      },
      { segnaposto: ph, nome: t },
    ),
  ];
  const compilati = ['intent', 'loadCriterion', 'progression', 'rationale', 'note'].filter((k) => (pe[k] || '').trim()).length + (pe.ruolo ? 1 : 0);
  return {
    titolo: ex?.name || 'Esercizio',
    foglio: true,
    fatto: {
      etichetta: 'Fine',
      azione: () => {
        const e = errore1(pe);
        return e ? ctx.avviso(e) : c.chiudi(null);
      },
    },
    blocchi: [
      B.testo(describePlan({ ...pe, abbinato: false }, ex?.measure), 'forte'),
      ex
        ? B.bottoni(
            B.bottone('Cambia esercizio', () => c.chiudi(() => sostituisci(s, pe)), { icona: 'scambia', piccolo: true }),
            B.bottone('Come si fa', () => infoEsercizio(c, ex), { icona: 'info', piccolo: true }),
          )
        : null,
      B.lista(
        num('Serie', su, 'sets', { max: 20 }),
        ritmo
          ? [
              num('Contrazioni', () => pe.tenuta.ritmo, 'n', { max: 30 }, dopoRitmo),
              num('Forti (s)', () => pe.tenuta.ritmo, 'su', { max: 30 }, dopoRitmo),
              num('Pausa (s)', () => pe.tenuta.ritmo, 'giu', { max: 30 }, dopoRitmo),
            ]
          : [
              num(tempo ? 'Secondi, da' : 'Ripetizioni, da', su, kMin, { passo, max: lim }, (v) => {
                if (pe[kMax] != null && v > pe[kMax]) pe[kMax] = v;
              }),
              num(tempo ? 'Secondi, a' : 'Ripetizioni, a', su, kMax, { passo, max: lim }, (v) => {
                if (pe[kMin] != null && v != null && v < pe[kMin]) pe[kMin] = v;
              }),
            ],
        B.scelta('RPE obiettivo', [[null, 'Nessuno'], ...[6, 7, 8, 9, 10].map((v) => [v, String(v)])], pe.rpe ?? null, (v) => {
          pe.rpe = v;
          return tocca();
        }),
        B.numero('Recupero', { valore: pe.restSec ?? null, passo: 15, max: 1800, unita: 'tempo', nome: 'Recupero' }, (v) => {
          pe.restSec = v;
          return tocca();
        }),
      ),
      scopi.length
        ? B.sezione(
            'Scopo della tenuta',
            { info: 'Lo scopo propone la dose, poi la cambi come vuoi. I progressi si confrontano solo a parità di posizione.' },
            B.chips(
              scopi.map((k) => [k.id, k.label]),
              pe.tenuta?.scopo,
              (k) => {
                if (pe.tenuta?.scopo === k) delete pe.tenuta;
                else applicaScopo(pe, k);
                return tocca();
              },
              'Scopo della tenuta',
            ),
            pe.tenuta
              ? [
                  B.testo(`${scopo?.nota || ''} Dose ${scopo?.fonte === 'documento' ? 'orientativa, dalle revisioni' : "orientativa, scelta dell'app"}.`),
                  B.lista(
                    B.scelta('Posizione', [['', 'Non indicata'], ...scopi[0].posizioni.map((x) => [x, x])], pe.tenuta.posizione || '', (v) => {
                      const { posizione, ...r } = pe.tenuta;
                      pe.tenuta = { ...r, ...(v ? { posizione: v } : {}) };
                      return tocca();
                    }),
                  ),
                ]
              : null,
          )
        : null,
      B.lista(
        ammetteLeggere(ex?.measure)
          ? B.interruttore(
              'Ultime serie più leggere',
              pe.leggere,
              (v) => {
                if (v) {
                  if (!(pe.sets >= 2)) pe.sets = 4;
                  pe.leggere = { sets: Math.max(1, pe.sets - 1), repsMin: pe.repsMin, repsMax: pe.repsMax, pct: p('serie.leggeraPctProposta') };
                } else delete pe.leggere;
                return tocca();
              },
              { spiega: 'Le serie leggere sono le ultime, comprese in «Serie», al «Carico %» di quelle pesanti. La progressione guarda solo le pesanti.' },
            )
          : null,
        pe.leggere
          ? [
              num('Serie leggere', () => pe.leggere, 'sets', { max: 19 }),
              num('Ripetizioni leggere, da', () => pe.leggere, 'repsMin', { max: 100 }),
              num('Ripetizioni leggere, a', () => pe.leggere, 'repsMax', { max: 100 }),
              num('Carico %', () => pe.leggere, 'pct', { passo: 5, max: 100 }),
            ]
          : null,
        ammetteLibera(ex?.measure)
          ? B.interruttore(
              'Ultima serie libera',
              pe.ultimaLibera,
              (v) => {
                if (v) pe.ultimaLibera = true;
                else delete pe.ultimaLibera;
                return tocca();
              },
              { spiega: 'Quante ripetizioni riesci con buona tecnica.' },
            )
          : null,
        ex?.laterality === 'unilaterale'
          ? B.interruttore(
              'Serie per lato',
              pe.perLato,
              (v) => {
                pe.perLato = v;
                return tocca();
              },
              { spiega: 'Acceso: 3 serie sono 3 per gamba (Dx e Sx a turno). Spento: le serie sono righe totali, come nelle schede precedenti.' },
            )
          : null,
        sup,
      ),
      pq
        ? B.apribile(
            'Perché questi numeri',
            {},
            B.punti(pq.motivi.map((m) => `${m.testo} [${m.fonte}]`)),
            pq.avvisi.length ? B.avviso('attenzione', pq.avvisi.map((a) => a.testo).join(' '), { tono: 'attenzione' }) : null,
            B.testo(`${pq.affidabilita === 'documento' ? 'Base dai documenti' : 'Base orientativa'}: è una proposta di partenza, cambia pure i valori.`),
          )
        : null,
      B.apribile(
        'Alternative',
        { valore: pe.alternatives.length ? String(pe.alternatives.length) : 'Nessuna' },
        B.lista(
          pe.alternatives.map((a, k) => ({
            id: a,
            mini: miniatura(exMap.get(a)),
            titolo: exMap.get(a)?.name || a,
            comando2: {
              icona: 'chiudi',
              nome: `Togli ${exMap.get(a)?.name || a}`,
              azione: () => {
                pe.alternatives.splice(k, 1);
                return tocca();
              },
            },
          })),
          {
            icona: 'piu',
            titolo: 'Aggiungi alternativa',
            azione: async () => {
              const a = await scegliEsercizio(c, {
                titolo: 'Aggiungi alternativa',
                prefer: preferitiPerSostituzione(ex, [...exMap.values()]),
                escludi: [pe.exerciseId, ...pe.alternatives],
              });
              if (a) {
                exMap.set(a.id, a);
                pe.alternatives.push(a.id);
                tocca();
              }
            },
          },
        ),
      ),
      B.apribile(
        'Dettagli facoltativi',
        { valore: compilati ? conta(compilati, 'compilato', 'compilati') : 'Nessuno' },
        B.lista(
          B.scelta('Ruolo nella scheda', [['', `Come nel catalogo (${RUOLI[ruoloDi(ex)]})`], ...Object.entries(RUOLI)], pe.ruolo || '', (v) => {
            if (v) pe.ruolo = v;
            else delete pe.ruolo;
            return tocca();
          }),
        ),
        B.testo(
          RUOLI_CONTINUI.includes(pe.ruolo || ruoloDi(ex))
            ? 'Principale, di potenza e di prevenzione restano stabili tra le versioni: si cambiano solo con un motivo.'
            : 'Complementare o di mobilità: può variare più liberamente.',
        ),
        area('Intento / esecuzione', 'intent', 'Per esempio: concentrica esplosiva'),
        area('Come scegliere il carico', 'loadCriterion', 'Per esempio: 2–3 ripetizioni in riserva'),
        area('Progressione', 'progression', 'Quando e come aumentare o ridurre'),
        area('Perché questo esercizio', 'rationale', 'Capacità allenata'),
        area('Note tecniche', 'note', 'Facoltativo'),
      ),
      B.bottoni(
        B.bottone('Sposta su', () => c.chiudi(() => spostaEs(s, i, i - 1)), { icona: 'su', spento: i === 0 }),
        B.bottone('Sposta giù', () => c.chiudi(() => spostaEs(s, i, i + 1)), { icona: 'giu', spento: i === s.exercises.length - 1 }),
      ),
      B.bottone(
        'Togli dalla seduta',
        () =>
          c.chiudi(() => {
            const [t] = s.exercises.splice(i, 1);
            st.toccata = true;
            ctx.avviso(`${ex?.name || 'Esercizio'} tolto`, {
              fn: () => {
                s.exercises.splice(Math.min(i, s.exercises.length), 0, t);
                return ctx.render();
              },
            });
            return ctx.render();
          }),
        { stile: 'pericolo' },
      ),
    ],
  };
}
