// La seduta: che cosa si vede e che cosa fa ogni comando. Come si disegna lo decide l'app (App/Seduta).
import { ritmoDi } from '../../../public/js/core/isometrie.js';
import { MOTIVI_SOSTITUZIONE } from '../../../public/js/core/sostituzione.js';
import { applicaVariazioni } from '../../../public/js/core/progressione.js';
import {
  addSet,
  updateSet,
  removeSet,
  replaceEntry,
  doneSetsOf,
  visibleSets,
  finishWorkout,
  suggestStatus,
  minutesOf,
} from '../../../public/js/core/workout.js';
import { lastPerformance, kgFmt, numeroIt, righePreviste, countedSets, isWrittenLoad, workoutSummary, isCounted } from '../../../public/js/core/calc.js';
import {
  unitaSerie,
  unitaDi,
  unitaFatta,
  addCoppia,
  addRiscaldamento,
  riscaldamentoPossibile,
  conteggioSerie,
  conteggioSeduta,
  testoCoppia,
  latiDiversi,
} from '../../../public/js/core/lati.js';
import { describePlan, newPrescription } from '../../../public/js/core/programs.js';
import { formatDate, formatShort, dateStr } from '../../../public/js/core/dates.js';
import { entryFor } from '../../../public/js/data/sessione.js';
import { indicazioneFase, FASI, faseDelGiorno, FASI_SENZA_AUMENTI } from '../../../public/js/core/fase.js';
import { sequenzaSerie, compagno, normalizzaRighe } from '../../../public/js/core/superset.js';
import { serieDaFare } from '../../../public/js/core/schermoBlocco.js';
import { preferitiPerSostituzione } from '../../../public/js/core/alternative.js';
import { nonProporre } from '../../../public/js/core/memoria.js';
import { usaDischi, dischiPerLato, testoDischi } from '../../../public/js/core/dischi.js';
import { rampaRiscaldamento } from '../../../public/js/core/rampa.js';
import { p as par } from '../../../public/js/core/parametri.js';
import { caricoLeggero } from '../../../public/js/core/serieDiverse.js';
import { pianoTempo, applicaTempo, unitaLasciata } from '../../../public/js/core/tempoRimasto.js';
import { workoutRecords } from '../../../public/js/core/tendenze.js';
import { confrontoEsercizio } from '../../../public/js/core/fineSeduta.js';
import { passoPer, unitaCarico, cambiaManubri, MANUBRI_DA_DIRE } from '../../../public/js/core/carichi.js';
import { domandaInsolita } from '../../../public/js/core/normalizza.js';
import { ruoloDi } from '../../../public/js/core/catalog.js';
import { muscoliSvolti, MUSCOLI } from '../../../public/js/core/muscoli.js';
import { obiettivoAttuale, applicaObiettivo, scriviObiettivo, prefissoObiettivo, suffissoObiettivo } from '../../../public/js/core/obiettivoSerie.js';
import { setText, effortText } from '../../../public/js/ui/comuni.js';
import { testoSerie } from '../../../public/js/ui/sedutaObiettivo.js';
import { stato, gradini, serieBreve } from '../vista/base.js';
import { scegliEsercizio, scegliSostituto, infoEsercizio } from './esercizi.js';
import { filma, analizzabile, rigaRipresa, ultimaRipresa, pannello as pannelloRipresa } from './velocita.js';
import { elencaMovimenti } from '../movimento/record.js';
import { applicaConsiglio, annullaConsiglio } from './analisi.js';
import { spiegaProposta, spiegaCorrezione } from './programmazione.js';
import { correzioneOggi, annullaCorrezione } from '../../../public/js/core/correzioneSerie.js';
import { consiglioVelocita, misuraDellaSeduta } from '../../../public/js/core/consiglioVelocita.js';
import { allineaSalute } from './salute.js';
import {
  adesso,
  carica,
  viva,
  salva,
  muta,
  esercizio,
  conEsercizio,
  avviaRecupero,
  spostaRecupero,
  fermaRecupero,
  prossima,
  fuoriDallApp,
  segnaFatta,
  elapsed,
} from './sedutaMosse.js';
import * as B from '../blocchi.js';

// I due lati in poco spazio: uguali si scrivono una volta sola, con lo stesso carico cambiano solo le ripetizioni («12 / 11 rip · 50 kg»).
function dueLati(dx, sx, measure, nomi = false) {
  const [a, b] = [dx, sx].map((x) => setText({ ...x, side: null }, measure));
  if (a === b) return a;
  const senzaNumero = (x) => x.replace(/^\d+/, '');
  const numeri = [a, b].every((x) => /^\d/.test(x));
  if (numeri && senzaNumero(a) === senzaNumero(b)) return nomi ? `Dx ${parseInt(a, 10)} · Sx ${b}` : `${parseInt(a, 10)} / ${b}`;
  return nomi ? `Dx ${a} · Sx ${b}` : `${a} / ${b}`;
}

const LATI = { dx: 'Dx', sx: 'Sx' };
const scale = (S) => (S.scala === 'rpe' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4]);

export async function vista(ctx, { id, q = {} }) {
  const st = ctx.stato;
  if (!st.S) {
    st.S = await carica(ctx.repo, id);
    if (st.S) {
      Object.assign(st, { aperte: new Set(), extra: new Set(), lati: new Set() });
      if (st.S.daCopia) salva(st.S);
      ctx.ascolta(() => {
        st.S.uscita = true;
      });
    }
  }
  const S = st.S;
  if (!S) return { titolo: 'Seduta', blocchi: [B.vuoto('info', 'Seduta non trovata', 'Questa seduta non esiste più.')] };
  // la seduta può essere cambiata altrove (schermata di blocco, ripristino): si riparte da ciò che è salvato
  await S.coda;
  if (!S.errore) {
    const x = await ctx.repo.getWorkout(id);
    if (x && x.updatedAt !== S.w.updatedAt) {
      S.w = x;
      S.annulla = null;
      S.attiva = viva(S) ? serieDaFare(x) : null;
      S.settings = await ctx.repo.getSettings();
    }
  }
  // le misure dai video cambiano da altre schermate (analisi, eliminazione)
  [S.velocita, S.movimenti] = await Promise.all([ctx.repo.listVelocita(), elencaMovimenti(ctx.repo)]);
  if (q.minuti != null && !st.tempoChiesto && S.w.status === 'in_corso') {
    st.tempoChiesto = true;
    Promise.resolve()
      .then(() => pocoTempo(ctx, S, Number(q.minuti) || null))
      .then(() => {
        S.attiva = viva(S) ? serieDaFare(S.w) : null;
        ctx.render();
      });
  }
  const P = schermata(ctx, S);
  const d = fuoriDallApp(S);
  const chiave = JSON.stringify({ ...d, blocco: { ...d.blocco, iniziata: 0, inizio: 0 } });
  if (chiave !== st.fuori) {
    st.fuori = chiave;
    ctx.segnala('seduta', d);
  }
  return P;
}

function schermata(ctx, S) {
  const { stato: st, repo } = ctx;
  const { w, settings, exMap } = S;
  const in_corso = viva(S);
  const ridisegna = () => ctx.render();
  const cambia = (eid, fn) => {
    muta(S, eid, fn);
    ridisegna();
  };
  const vai = (sid) => {
    S.attiva = sid;
    ridisegna();
  };
  const prossimaDaFare = () => {
    S.attiva = viva(S) ? serieDaFare(S.w) : null;
  };

  // ---- fatica della serie appena fatta
  const segna = (s, v) => {
    S.chiediSforzo = null;
    cambia(s.eid, (x) => s.ids.reduce((a, i) => updateSet(a, i, { [S.scala]: v }, adesso()), x));
  };
  const domandaFatica = S.chiediSforzo
    ? {
        titolo: `Ultima serie, ${S.scala.toUpperCase()}`,
        opzioni: scale(S),
        azione: (v) => {
          segna(S.chiediSforzo, v);
          ctx.avviso(`Fatica segnata: ${S.scala.toUpperCase()} ${v}`);
        },
      }
    : null;
  const faticaUltima = () => {
    const s = S.ultima;
    const r = s && esercizio(S, s.eid)?.sets.find((x) => x.id === s.ids[0] && x.done && !x.deletedAt);
    return r
      ? { titolo: `Fatica della serie appena fatta (${S.scala.toUpperCase()})`, opzioni: scale(S), numero: r[S.scala] ?? null, azione: (v) => segna(s, v) }
      : null;
  };

  // ---- serie
  const fatta = (eid, uid) => {
    // un valore molto lontano dal solito (1000 al posto di 100) si chiede subito: dopo entrerebbe in record e proposte
    const e0 = esercizio(S, eid);
    const u0 = e0 && unitaDi(e0, uid);
    const strano = u0 && !u0.warmup && !unitaFatta(u0) ? domandaInsolita(u0.righe, e0, lastPerformance(S.altre, e0.exerciseId)) : null;
    if (strano) {
      ctx.chiedi({ titolo: strano.titolo, testo: strano.testo, ok: 'È giusto', annulla: 'Correggo' }).then((ok) => {
        if (!ok || !esercizio(S, eid)) return;
        muta(S, eid, (x) => strano.ids.reduce((a, id) => updateSet(a, id, { confermata: true }, adesso()), x));
        fatta(eid, uid);
      });
      return;
    }
    const r = segnaFatta(S, eid, uid);
    if (!r) return;
    if (r.finito && in_corso) st.aperte.delete(eid);
    ctx.segnala('tocco', { genere: r.record ? 'record' : 'serie' });
    if (r.record) ctx.avviso(`Nuovo record: ${r.record.name}, ${kgFmt(r.record.load)} kg`);
    else if (!r.rest && !r.tutte)
      ctx.avviso(r.testo, {
        fn: () => {
          S.annulla?.fn();
          ridisegna();
        },
      });
    ridisegna();
    if (r.rest) proponiAvviso(ctx, S);
  };
  const nuovaSerie = (e) => {
    const lav = unitaSerie(e).filter((x) => !x.warmup);
    const ref =
      lav[lav.length - 1]?.righe[0] ||
      visibleSets(e)
        .filter((x) => !x.warmup)
        .pop();
    const vals = ref
      ? { load: ref.load, reps: ref.reps, durationSec: ref.durationSec, ...(ref.leggera ? { leggera: true, autoLoad: !!ref.autoLoad } : {}) }
      : {};
    const due = e.laterality === 'unilaterale';
    muta(S, e.id, (x) => {
      const y = due ? addCoppia(x, vals, adesso()) : addSet(x, vals, adesso());
      S.attiva = y.sets[y.sets.length - (due ? 2 : 1)].id;
      return y;
    });
    ridisegna();
  };
  const caricoLavoro = (e) => {
    const x = visibleSets(e).find((z) => !z.warmup && Number(z.load) > 0 && !z.autoBodyweight);
    return x ? Number(x.load) : null;
  };
  const rampaDi = (e) => {
    const ex = exMap.get(e.exerciseId);
    if (
      !in_corso ||
      e.stopped ||
      e.skipped ||
      !ex ||
      e.measure !== 'kg_reps' ||
      ruoloDi(ex) !== 'principale' ||
      !riscaldamentoPossibile(e, ex) ||
      visibleSets(e).some((x) => x.warmup)
    )
      return [];
    const kg = caricoLavoro(e);
    return kg ? rampaRiscaldamento({ caricoLavoro: kg, passo: passoPer(ex, settings), barraKg: S.barraKg, conBarra: usaDischi(ex) }) : [];
  };
  const riscaldamento = async (e) => {
    const rampa = rampaDi(e);
    let serie = null;
    if (rampa.length) {
      const v = await ctx.scegli('Riscaldamento', [
        { etichetta: `Rampa: ${rampa.map((r) => `${kgFmt(r.load)} kg × ${r.reps}`).join(', ')}`, icona: 'tendenza', valore: 'rampa' },
        { etichetta: 'Una serie, scelgo io il carico', icona: 'piu', valore: 'una' },
      ]);
      if (!v) return;
      if (v === 'rampa') serie = rampa.map((r) => ({ load: r.load, reps: r.reps }));
    }
    const prec = unitaSerie(e)
      .filter((x) => x.warmup)
      .pop()?.righe[0];
    serie ??= [prec ? { load: prec.load ?? null, reps: prec.reps ?? null, durationSec: prec.durationSec ?? null } : {}];
    muta(S, e.id, (x) =>
      serie.reduce((acc, r, i) => {
        const o = addRiscaldamento(acc, r, adesso());
        if (!i) S.attiva = o.nuova.id;
        return o.entry;
      }, x),
    );
    ridisegna();
  };

  // ---- pannello della serie in corso
  function pannello(e, u) {
    const s = u.righe[0];
    const ids = u.righe.map((r) => r.id);
    const ex = exMap.get(e.exerciseId);
    const unita = unitaSerie(e);
    const lav = unita.filter((x) => !x.warmup);
    const i = lav.findIndex((x) => x.id === u.id);
    const risc = unita.filter((x) => x.warmup);
    const kg = ['kg_reps', 'kg_time'].includes(e.measure);
    const reps = ['kg_reps', 'reps'].includes(e.measure);
    const tempo = ['time', 'kg_time'].includes(e.measure);
    const giaFatta = unitaFatta(u);
    const divisa = !!u.coppia && (st.lati.has(u.id) || latiDiversi(u));
    const uni = e.laterality === 'unilaterale';
    const upd = (patch, su = ids) => cambia(e.id, (x) => su.reduce((a, r) => updateSet(a, r, patch, adesso()), x));
    const last = lastPerformance(conEsercizio(S, e.exerciseId), e.exerciseId);
    const passo = passoPer(ex, settings);
    const campo = (chiave, nome, unitaC, val, passoC, dec, su, lato) => ({
      chiave: `${chiave}${lato || ''}`,
      nome: `${nome}${lato ? ` ${lato}` : ''}`,
      unita: unitaC,
      numero: val,
      passo: passoC,
      dec,
      segnaposto: chiave === 'load' && e.usesBodyweight && S.corpoKg ? numeroIt(S.corpoKg) : null,
      azione: (v) => {
        const n = v == null || v === '' ? null : Number(v);
        upd(
          {
            [chiave]: Number.isFinite(n) && n >= 0 && n !== null ? Math.round(n * 100) / 100 : null,
            ...(chiave === 'load' ? { autoBodyweight: false, autoLoad: false, caricoManuale: true } : { doseManuale: true }),
          },
          su,
        );
      },
    });
    const campi = (r, su, lato) => [
      kg ? campo('load', 'carico', unitaCarico(e.exerciseId, settings), r.load ?? null, passo, true, su, lato) : null,
      reps ? campo('reps', 'ripetizioni', 'rip.', r.reps ?? null, 1, false, su, lato) : null,
      tempo ? campo('durationSec', 'durata', 'sec', r.durationSec ?? null, 5, false, su, lato) : null,
    ];
    // «Copia»: solo se cambierebbe qualcosa
    const pos = unita.findIndex((x) => x.id === u.id);
    const prima = u.warmup ? unita[pos - 1] : i > 0 ? lav[i - 1] : null;
    const prevU = prima && !!prima.righe[0].leggera !== !!s.leggera ? null : prima;
    const prec = prevU ? prevU.righe : u.warmup || s.leggera || prima ? [] : (last?.sets || []).filter((x) => !x.leggera);
    const rif = u.righe.map((r) => {
      const f = r.side ? prec.find((p) => p.side === r.side) || prec.find((p) => !p.side) : prec[0];
      return f && { load: f.autoBodyweight ? null : (f.load ?? null), reps: f.reps ?? null, durationSec: f.durationSec ?? null };
    });
    const diversa = !giaFatta && u.righe.some((r, j) => rif[j] && Object.keys(rif[j]).some((k) => rif[j][k] !== (r[k] ?? null)));
    const disco = kg && usaDischi(ex) && !divisa ? dischiPerLato(Number(s.load), { barraKg: S.barraKg, dischi: S.dischiKg }) : null;
    const segno = u.righe.some((r) => r.flag);
    const fat = s[S.scala] ?? null;
    let poi = null;
    if (!giaFatta && !u.warmup && compagno(w.entries, e.id)) {
      const seq = sequenzaSerie(w.entries);
      const k = seq.findIndex((x) => x.setId === ids[ids.length - 1]);
      const d = k >= 0 && !seq[k].fineGiro ? w.entries.find((x) => x.id === seq[k + 1]?.entryId) : null;
      poi = d ? `Poi: ${d.exerciseName}, senza recupero.` : 'Fine del giro: poi il recupero.';
    }
    const togli = async () => {
      if (
        giaFatta &&
        !(await ctx.chiedi({
          titolo: 'Togliere la serie?',
          testo: 'Non conterà più nelle statistiche, ma resta nello storico delle correzioni.',
          ok: 'Togli la serie',
          pericolo: true,
        }))
      )
        return;
      muta(S, e.id, (x) => ids.reduce((a, r) => removeSet(a, r, adesso()), x));
      if (ids.includes(S.attiva)) prossimaDaFare();
      ridisegna();
      ctx.avviso('Serie tolta', { fn: () => cambia(e.id, (x) => ({ ...x, sets: x.sets.map((z) => (ids.includes(z.id) ? { ...z, deletedAt: null } : z)) })) });
    };
    const altro = st.extra.has(u.id) || !!(s.note || segno || s.quality);
    // chi ha segnato la fatica nella serie prima la ritrova pronta; per gli altri sta con il resto
    const chiedeFatica = altro || fat != null || (i > 0 && unitaFatta(lav[i - 1]) && lav[i - 1].righe[0][S.scala] != null);
    return {
      id: u.id,
      esercizio: e.exerciseName,
      nome: u.warmup
        ? risc.length > 1
          ? `Riscaldamento ${risc.findIndex((x) => x.id === u.id) + 1}`
          : 'Riscaldamento'
        : `Serie ${i + 1} di ${lav.length}${s.leggera ? ' · leggera' : ''}`,
      sotto: u.coppia ? 'Dx e Sx' : null,
      fatta: giaFatta || null,
      lato:
        uni && !u.coppia && !u.warmup
          ? {
              opzioni: ['dx', 'sx'].map((x) => ({ etichetta: LATI[x], scelta: s.side === x })),
              azione: (k) => {
                const x = ['dx', 'sx'][k];
                upd({ side: s.side === x ? null : x });
              },
            }
          : null,
      obiettivo: !u.warmup && !giaFatta && in_corso && !s.leggera ? obiettivo(e) : null,
      nota:
        !u.warmup && !giaFatta
          ? [
              s.leggera && e.plan?.leggere ? `Serie leggera: ${e.plan.leggere.pct}% del carico della serie pesante.` : null,
              s.libera ? 'Ultima serie libera: quante ripetizioni riesci con buona tecnica, poi ti fermi.' : null,
            ]
              .filter(Boolean)
              .join(' ') || null
          : null,
      gruppi: divisa
        ? u.righe.map((r) => ({ titolo: r.side === 'dx' ? 'Destra' : 'Sinistra', campi: campi(r, [r.id], LATI[r.side]) }))
        : [{ campi: campi(s, ids) }],
      dischi: disco ? testoDischi(disco) : null,
      corpo:
        kg && e.usesBodyweight
          ? !S.corpoKg
            ? 'Inserisci il peso corporeo nel Profilo (Dati atleta) per usarlo in automatico.'
            : s.autoBodyweight
              ? `Peso corporeo: ${kgFmt(s.load)} kg. Con una zavorra scrivi il carico totale.`
              : `Se lasci vuoto vale il tuo peso corporeo (${kgFmt(S.corpoKg)} kg).`
          : null,
      lati: u.coppia
        ? {
            etichetta: divisa ? 'Stessi valori' : 'Lati diversi',
            icona: divisa ? 'unisci' : 'dividi',
            azione: () => {
              if (divisa) {
                st.lati.delete(u.id);
                upd({ load: s.load ?? null, reps: s.reps ?? null, durationSec: s.durationSec ?? null, ...(s.autoLoad ? { autoLoad: true } : {}) });
              } else {
                st.lati.add(u.id);
                ridisegna();
              }
            },
          }
        : null,
      fatica: {
        nome: S.scala === 'rpe' ? 'Sforzo percepito (RPE)' : 'Ripetizioni in riserva (RIR)',
        aperta: chiedeFatica,
        opzioni: scale(S),
        numero: fat,
        azione: (v) => upd({ [S.scala]: fat === v ? null : v }),
      },
      altro: {
        aperto: altro,
        apri: () => {
          if (st.extra.has(u.id)) st.extra.delete(u.id);
          else st.extra.add(u.id);
          ridisegna();
        },
        nota: s.note || '',
        scriviNota: (t) => {
          muta(S, e.id, (x) => updateSet(x, s.id, { note: String(t || '').trim() }, adesso()));
        },
        disagio: segno,
        segnaDisagio: () => upd({ flag: !segno }, segno ? ids : [s.id]),
        qualita:
          !u.warmup && ['pliometria', 'potenza'].includes(ex?.categoria)
            ? {
                opzioni: [
                  ['mantenuta', 'Mantenuta'],
                  ['in-calo', 'In calo'],
                ].map(([k, l]) => ({ etichetta: l, scelta: s.quality === k })),
                azione: (k) => {
                  const q = ['mantenuta', 'in-calo'][k];
                  upd({ quality: s.quality === q ? null : q });
                },
              }
            : null,
        nonRiscaldamento: u.warmup ? () => upd({ warmup: false }) : null,
        togli,
      },
      poi,
      copia: diversa
        ? {
            nome: i > 0 ? 'Copia i valori della serie precedente' : "Copia i valori dell'ultima volta",
            azione: () => {
              cambia(e.id, (x) =>
                u.righe.reduce(
                  (a, r, j) =>
                    rif[j] ? updateSet(a, r.id, { ...rif[j], autoBodyweight: false, autoLoad: false, caricoManuale: true, doseManuale: true }, adesso()) : a,
                  x,
                ),
              );
            },
          }
        : null,
      tenuta: st.tenuta?.uid === u.id && !giaFatta ? tenutaDescritta() : null,
      avvia: tempo && in_corso && !giaFatta ? () => avviaTenuta(e, u) : null,
      fatto: giaFatta ? null : () => fatta(e.id, s.id),
      nonFatta: giaFatta ? () => upd({ done: false }) : null,
      ok: giaFatta
        ? () => {
            prossimaDaFare();
            ridisegna();
          }
        : null,
    };
  }
  // il consiglio dalla velocità misurata (core/consiglioVelocita.js), finché riguarda l'ultima serie pesante fatta; altrimenti null
  function consiglioDalVideo(e) {
    const m = misuraDellaSeduta(S.velocita, e, w.id);
    const ex = exMap.get(e.exerciseId);
    const c = m && in_corso ? consiglioVelocita({ m, misure: S.velocita, ex, entry: e, passo: passoPer(ex, settings) }) : null;
    return c && c.tipo !== 'niente' && !c.superata ? c : null;
  }
  // l'obiettivo di oggi: si applica con un tocco, mai da solo
  function obiettivo(e) {
    const c = e.caricoProposto;
    const righe = visibleSets(e).filter((x) => !x.warmup && !x.done && !x.leggera);
    if (!righe.length || e.stopped) return null;
    const leggeroDa = (kg) => (kg && e.plan?.leggere ? caricoLeggero(kg, e.plan.leggere.pct, passoPer(exMap.get(e.exerciseId), settings)) : null);
    // la prima serie dice che oggi il carico è sbagliato: un passo solo, solo per oggi, con un tocco (core/correzioneSerie.js)
    const v = consiglioDalVideo(e);
    if (v?.applica) {
      const scritto = testoSerie(v.applica.kg, v.applica.reps);
      return {
        titolo: 'Prossime serie',
        valore: scritto,
        gia: null,
        perche: () => spiegaCorrezione(ctx, v, e.exerciseName),
        applica: () => {
          const prima = applicaConsiglio(S, e.id, v);
          ridisegna();
          if (prima)
            ctx.avviso(`${scritto} per le serie rimaste, solo oggi`, {
              fn: () => {
                if (viva(S)) annullaConsiglio(S, prima);
                ridisegna();
              },
            });
        },
      };
    }
    if (e.correzione) return { titolo: 'Solo per oggi', valore: `${kgFmt(e.correzione.a)} kg` };
    // la velocità ha già detto la sua su questa serie: una proposta sola, mai due che si contraddicono
    const cor = v ? null : correzioneOggi(e, exMap.get(e.exerciseId), passoPer(exMap.get(e.exerciseId), settings));
    const daCambiare = cor ? applicaObiettivo(cor, righe).modificabili : [];
    if (daCambiare.length) {
      const scritto = testoSerie(cor.kg, cor.reps);
      const prima = e.sets;
      return {
        titolo: 'Prossime serie',
        valore: scritto,
        gia: null,
        perche: () => spiegaCorrezione(ctx, cor, e.exerciseName),
        applica: () => {
          cambia(e.id, (x) => scriviObiettivo(x, cor, daCambiare, { now: adesso(), leggero: leggeroDa(cor.kg) }));
          ctx.avviso(`${scritto} per le serie rimaste, solo oggi`, {
            fn: () => {
              if (viva(S)) cambia(e.id, (x) => annullaCorrezione(x, prima, adesso()));
            },
          });
        },
      };
    }
    if (!c) return null;
    const perche = () => spiegaProposta(ctx, esercizio(S, e.id), e.exerciseName);
    const m = c.decisione?.margine;
    if (m && !c.margineRisposta)
      return {
        testo: `A ${kgFmt(m.da)} kg: quante ripetizioni avevi ancora?`,
        perche,
        opzioni: ['0', '1', '2', '3 o più'].map((etichetta) => ({ etichetta })),
        rispondi: (v) => cambia(e.id, (x) => ({ ...x, caricoProposto: { ...x.caricoProposto, margineRisposta: { v, at: adesso() } } })),
      };
    const o = obiettivoAttuale(c);
    if (!o) return null;
    if (o.tipo === 'prima') return righe.some((r) => r.load > 0) ? null : { testo: o.motivo };
    const base = testoSerie(o.kg, o.reps);
    if (!base) return null;
    const testo = base + suffissoObiettivo(o);
    const { modificabili, gia } = applicaObiettivo(o, righe);
    const applica = () => {
      cambia(e.id, (x) => scriviObiettivo(x, o, modificabili, { now: adesso(), leggero: leggeroDa(o.kg) }));
      ctx.avviso(`${testo} su ${unitaSerie(esercizio(S, e.id)).filter((u) => u.righe.some((r) => modificabili.includes(r.id))).length} serie da fare`);
    };
    return {
      titolo: 'Obiettivo',
      valore: prefissoObiettivo(o) + testo,
      gia: gia && !modificabili.length ? true : null,
      applica: modificabili.length ? applica : null,
      perche,
    };
  }

  // ---- serie a tempo: gli orari li tiene il motore, l'app mostra il conto e avvisa quando finisce
  function avviaTenuta(e, u) {
    const passi = [{ nome: 'Preparati', sec: par('tempo.preparazioneSec') }];
    u.righe.forEach((r, i) => {
      const x = esercizio(S, e.id).sets.find((z) => z.id === r.id);
      passi.push({
        nome: u.righe.length > 1 ? `Tenuta · ${r.side === 'sx' ? 'Sinistra' : 'Destra'}` : 'Tenuta',
        sec: Number(x.durationSec) > 0 ? Number(x.durationSec) : 30,
        riga: r.id,
      });
      if (i < u.righe.length - 1) passi.push({ nome: 'Cambia lato', sec: par('tempo.cambioLatoSec') });
    });
    st.tenuta = { uid: u.id, eid: e.id, passi, inizio: Date.now(), ritmo: ritmoDi(e.plan) };
    ridisegna();
  }
  function tenutaDescritta() {
    const t = st.tenuta;
    const righe = () => t.passi.filter((q) => q.riga);
    const scrivi = (x, r, sec) => updateSet(x, r, { durationSec: sec, doseManuale: true }, adesso());
    return {
      inizio: t.inizio,
      passi: t.passi.map((q) => ({ nome: q.nome, sec: q.sec, lavoro: !!q.riga })),
      ritmo: t.ritmo || null,
      finita: () => {
        if (st.tenuta !== t || Date.now() < t.inizio + t.passi.reduce((a, q) => a + q.sec, 0) * 1000 - 500) return;
        st.tenuta = null;
        S.w = { ...S.w, entries: S.w.entries.map((x) => (x.id === t.eid ? righe().reduce((a, q) => scrivi(a, q.riga, q.sec), x) : x)) };
        fatta(t.eid, righe()[0].riga);
      },
      // fermata a metà: si scrive il tempo davvero tenuto, la serie la conferma l'utente
      ferma: () => {
        if (st.tenuta !== t) return;
        st.tenuta = null;
        let passati = (Date.now() - t.inizio) / 1000;
        const fatti = [];
        for (const q of t.passi) {
          if (passati <= 0) break;
          if (q.riga) fatti.push([q.riga, Math.min(q.sec, Math.round(passati))]);
          passati -= q.sec;
        }
        if (fatti.some(([, x]) => x > 0)) muta(S, t.eid, (x) => fatti.reduce((a, [r, sec]) => (sec > 0 ? scrivi(a, r, sec) : a), x));
        ridisegna();
      },
    };
  }

  // ---- esercizi
  const haAttiva = (e) => !!e && unitaSerie(e).some((u) => u.righe.some((z) => z.id === S.attiva));
  const forma = (e) => {
    if (!in_corso) return st.aperte.has(e.id) || haAttiva(e) ? 'aperta' : 'chiusa';
    if (e.skipped || e.stopped || st.aperte.has(e.id) || haAttiva(e) || haAttiva(compagno(w.entries, e.id)?.altro)) return 'aperta';
    const u = unitaSerie(e);
    if (!u.some((x) => !x.warmup)) return 'aperta';
    if (u.every((x) => unitaFatta(x) || unitaLasciata(x)) && u.some(unitaFatta)) return 'fatta';
    return u.every((x) => !unitaFatta(x)) ? 'prossima' : 'aperta';
  };
  const rispetto = (e, last) => {
    const oggi = countedSets(e);
    if (!oggi.length || !last) return null;
    const kg = Math.max(0, ...oggi.filter(isWrittenLoad).map((x) => x.load));
    if (kg > 0 && last.topLoad > 0) {
      const d = Math.round((kg - last.topLoad) * 100) / 100;
      return d ? `Oggi ${kgFmt(Math.abs(d))} kg in ${d > 0 ? 'più' : 'meno'} dell'ultima volta.` : "Oggi lo stesso carico dell'ultima volta.";
    }
    const r = Math.max(0, ...oggi.map((x) => x.reps || 0));
    if (r > 0 && last.maxSetReps > 0) {
      const d = r - last.maxSetReps;
      return d
        ? `Oggi ${Math.abs(d)} ${Math.abs(d) === 1 ? 'ripetizione' : 'ripetizioni'} in ${d > 0 ? 'più' : 'meno'} nella serie migliore.`
        : "Oggi le stesse ripetizioni dell'ultima volta nella serie migliore.";
    }
    return null;
  };
  const descritta = (e) => (e.plan ? describePlan({ ...e.plan, abbinato: false }, e.measure) : null);
  function esercizioDescritto(e, n) {
    const f = forma(e);
    const base = { id: e.id, forma: f, posizione: n + 1, nome: e.exerciseName, menu: () => menuEsercizio(e) };
    const unita = unitaSerie(e);
    const c = conteggioSerie(e);
    if (f === 'chiusa')
      return {
        ...base,
        ...chiuso(e),
        apri: () => {
          st.aperte.add(e.id);
          ridisegna();
        },
      };
    if (f !== 'aperta') {
      const top = Math.max(
        0,
        ...countedSets(e)
          .filter(isWrittenLoad)
          .map((x) => x.load),
      );
      return {
        ...base,
        sotto:
          f === 'fatta'
            ? `Fatto · ${c.fatte}${c.previste ? `/${c.previste}` : ''} serie${top > 0 ? ` · ${kgFmt(top)} kg` : ''}`
            : descritta(e) || `${unita.filter((u) => !u.warmup).length} serie`,
        fatica: S.chiediSforzo?.eid === e.id && !w.rest ? domandaFatica : null,
        apri: () => {
          st.aperte.add(e.id);
          if (f === 'prossima') {
            const p = unita.find((u) => !unitaFatta(u));
            if (p) S.attiva = p.righe[0].id;
          }
          ridisegna();
        },
      };
    }
    const ex = exMap.get(e.exerciseId);
    const comp = compagno(w.entries, e.id);
    const ripresa = ultimaRipresa(S.velocita, S.movimenti, ex, w.id);
    const corrente = in_corso && haAttiva(e);
    const last = lastPerformance(conEsercizio(S, e.exerciseId), e.exerciseId);
    const testa = {
      ...base,
      corrente: corrente || null,
      info: ex ? () => infoEsercizio(ctx, ex) : null,
      chiudi: in_corso
        ? null
        : () => {
            st.aperte.delete(e.id);
            S.attiva = null;
            ridisegna();
          },
      superset: comp
        ? { etichetta: `Superset ${comp.primo ? 'A1' : 'A2'}`, testo: `${comp.primo ? 'poi' : 'dopo'} ${comp.altro.exerciseName}, un solo recupero` }
        : null,
      mia: settings.noteEsercizi?.[e.exerciseId] || null,
      velocita: rigaRipresa(ripresa, S.velocita, ex),
      apriVelocita: ripresa ? () => pannelloRipresa(ctx, ripresa, S.velocita, S.movimenti, ex) : null,
      alPostoDi: e.replacedFrom ? `al posto di ${exMap.get(e.replacedFrom)?.name || 'un altro esercizio'}` : null,
      piano: descritta(e),
      scopo: e.plan?.intent || null,
    };
    if (e.skipped)
      return {
        ...testa,
        saltato: e.skipReason === 'sostituito' ? 'Sostituito.' : e.skipReason === 'tempo' ? 'Lasciato per mancanza di tempo.' : 'Esercizio saltato.',
        riprendi:
          e.skipReason === 'sostituito'
            ? null
            : () => {
                muta(S, e.id, (x) => ({ ...x, skipped: false, skipReason: '' }));
                S.attiva ||= serieDaFare(S.w);
                ridisegna();
              },
      };
    // l'ultima volta sta nella stessa riga della serie di oggi; se le serie erano di più, o a seduta chiusa, si scrive in una riga sola
    const scorse = last ? { righe: last.sets, dx: last.sets.filter((x) => x.side === 'dx'), sx: last.sets.filter((x) => x.side === 'sx') } : null;
    const sc = (x) => setText({ ...x, side: null }, e.measure);
    const primaDi = (u, i) => {
      if (!scorse || !i) return null;
      const lato = u.righe[0].side;
      if (!scorse.dx.length && !scorse.sx.length) return scorse.righe[i - 1] ? sc(scorse.righe[i - 1]) : null;
      const [a, b] = [scorse.dx[i - 1], scorse.sx[i - 1]].map((x) => (x ? sc(x) : null));
      return u.coppia ? (scorse.dx[i - 1] && scorse.sx[i - 1] ? dueLati(scorse.dx[i - 1], scorse.sx[i - 1], e.measure) : a || b) : lato === 'sx' ? b : a;
    };
    const colonna =
      in_corso &&
      !!scorse &&
      unita.filter((u) => !u.warmup).length >= Math.max(scorse.dx.length, scorse.sx.length, scorse.dx.length || scorse.sx.length ? 0 : scorse.righe.length);
    let lav = 0;
    let risc = 0;
    const nRisc = unita.filter((u) => u.warmup).length;
    const serie = unita.map((u) => {
      const i = u.warmup ? null : ++lav;
      const k = u.warmup ? ++risc : 0;
      if ((!in_corso || e.stopped) && !u.righe.some((r) => r.done)) return null;
      const s = u.righe[0];
      const ok = unitaFatta(u);
      const lasciata = !u.warmup && unitaLasciata(u);
      const attiva = u.righe.some((z) => z.id === S.attiva);
      const testo = u.coppia ? testoCoppia(u, (r) => setText({ ...r, side: null }, e.measure)) : setText(s, e.measure);
      const nome = u.warmup ? (nRisc > 1 ? `Riscaldamento ${k}` : 'Riscaldamento') : `Serie ${i}`;
      return {
        id: s.id,
        segno: u.warmup ? 'R' : lasciata ? '–' : String(i),
        fatta: ok,
        riscaldamento: !!u.warmup,
        attiva,
        lasciata,
        testo: u.coppia && colonna ? dueLati(u.righe.find((r) => r.side === 'dx') || s, u.righe.find((r) => r.side === 'sx') || s, e.measure, true) : testo,
        prima: colonna ? primaDi(u, i) : null,
        dettagli:
          [effortText(s), s.leggera ? 'leggera' : s.libera ? 'libera' : null, lasciata ? 'non svolta' : null, u.righe.some((r) => r.flag) ? 'disagio' : null]
            .filter(Boolean)
            .join(' · ') || null,
        nome: `${nome}, ${attiva ? 'in corso' : ok ? 'svolta' : lasciata ? 'non svolta' : 'da fare'}: ${testo}${colonna && primaDi(u, i) ? `. L'ultima volta ${primaDi(u, i)}` : ''}`,
        azione: () => vai(s.id),
      };
    });
    return {
      ...testa,
      criterio: [corrente && !last ? e.plan?.loadCriterion : null, e.plan?.note].filter(Boolean).join(' — ') || null,
      ultimaVolta: last
        ? {
            testo: serieBreve(last.sets, e.measure),
            quando: formatDate(last.date),
            breve: formatShort(last.date),
            colonna: colonna || null,
            perLato: unita.some((u) => u.coppia) || null,
          }
        : null,
      chiedeCambio:
        e.caricoProposto?.decisione?.azione === 'chiedi' && e.caricoProposto.decisione.domanda?.tipo !== 'non-finito'
          ? {
              testo:
                e.caricoProposto.decisione.domanda?.tipo === 'sostituito'
                  ? 'Di solito ne fai un altro: vuoi cambiarlo nella scheda?'
                  : 'Lo hai saltato spesso: vuoi cambiarlo?',
              azione: () => spiegaProposta(ctx, e, e.exerciseName),
            }
          : null,
      confronto: rispetto(e, last),
      serie,
      riprendi:
        in_corso && e.stopped
          ? () => {
              muta(S, e.id, (x) => ({ ...x, stopped: false }));
              prossimaDaFare();
              ridisegna();
            }
          : null,
      nuova: in_corso && !e.stopped ? () => nuovaSerie(e) : null,
      riscalda: in_corso && !e.stopped && !unita.some((u) => !u.warmup && unitaFatta(u)) && riscaldamentoPossibile(e, ex) ? () => riscaldamento(e) : null,
    };
  }
  function chiuso(e) {
    const svolta = ['completata', 'parziale'].includes(w.status);
    const serie = countedSets(e);
    const c = conteggioSerie(e);
    const fatte = visibleSets(e).filter((x) => x.done && !x.warmup).length;
    const esito = e.skipped || !fatte ? 'saltata' : c.previste && c.fatte < c.previste ? 'parziale' : 'completata';
    let sforzo = null;
    for (const k of ['rpe', 'rir']) {
      const v = serie.map((x) => x[k]).filter((x) => x != null);
      if (v.length) {
        const [a, b] = [Math.min(...v), Math.max(...v)];
        sforzo = `${k.toUpperCase()} ${a === b ? numeroIt(a) : `${numeroIt(a)}–${numeroIt(b)}`}`;
        break;
      }
    }
    const d =
      svolta && !e.skipped
        ? confrontoEsercizio(
            { ...e, workoutId: w.id },
            S.altre.filter((x) => isCounted(x) && x.date <= w.date),
            exMap.get(e.exerciseId),
          )
        : null;
    return {
      esito,
      sotto: [
        serie.length ? [serieBreve(serie, e.measure), sforzo].filter(Boolean).join(' · ') : null,
        esito === 'saltata'
          ? e.skipReason === 'sostituito'
            ? 'Sostituito'
            : e.skipReason === 'tempo'
              ? 'Lasciato per mancanza di tempo'
              : 'Non fatto'
          : esito === 'parziale'
            ? `${c.fatte} di ${c.previste} serie`
            : null,
      ]
        .filter(Boolean)
        .join('\n'),
      delta: d ? { testo: d.delta, verso: d.verso, nome: d.verso ? `${d.delta} rispetto all'ultima volta` : "come l'ultima volta" } : null,
    };
  }

  // ---- menu
  // Il carico è quello della serie che si sta per filmare: la prossima da fare, altrimenti l'ultima fatta.
  async function analizza(e, ex) {
    const lavoro = visibleSets(e).filter((s) => !s.warmup);
    const serie = lavoro.find((s) => !s.done) || lavoro.at(-1);
    await filma(ctx, ex, { kg: serie?.load > 0 && !serie.autoBodyweight ? serie.load : null, seduta: w.id, serie: serie?.id || null, subito: true });
    S.velocita = await repo.listVelocita();
    S.movimenti = await elencaMovimenti(repo);
    ridisegna();
  }
  async function menuEsercizio(e0) {
    const e = esercizio(S, e0.id);
    const ex = exMap.get(e.exerciseId);
    const haFatte = e.sets.some((s) => s.done && !s.deletedAt);
    const chiudi = (fn) => {
      muta(S, e.id, fn);
      prossimaDaFare();
      ridisegna();
    };
    return ctx.scegli(e.exerciseName, [
      ex ? { etichetta: 'Come si esegue (video e istruzioni)', icona: 'video', fn: () => infoEsercizio(ctx, ex) } : null,
      ex
        ? analizzabile(ex)
          ? { etichetta: 'Analizza la serie con un video', icona: 'ripresa', fn: () => analizza(e, ex) }
          : { etichetta: 'Filma la tua tecnica', icona: 'ripresa', fn: () => filma(ctx, ex) }
        : null,
      { etichetta: 'Sostituisci esercizio (attrezzo occupato?)', icona: 'scambia', fn: () => sostituisci(e) },
      {
        etichetta: settings.noteEsercizi?.[e.exerciseId] ? 'Modifica la tua nota' : 'Scrivi una nota per questo esercizio',
        icona: 'matita',
        fn: () => notaEsercizio(e),
      },
      !e.skipped && !e.stopped
        ? {
            etichetta: 'Aggiungi una serie',
            icona: 'piu',
            fn: () => {
              st.aperte.add(e.id);
              nuovaSerie(e);
            },
          }
        : null,
      riscaldamentoPossibile(e, ex) ? { etichetta: 'Aggiungi un riscaldamento', icona: 'riscalda', fn: () => riscaldamento(e) } : null,
      MANUBRI_DA_DIRE.has(e.exerciseId)
        ? {
            etichetta: settings.dueManubri?.[e.exerciseId] ? 'Scrivi il peso totale' : 'Uso due manubri: scrivo il peso di uno',
            icona: 'schede',
            fn: () => manubri(e),
          }
        : null,
      e.caricoProposto ? { etichetta: 'Perché questo carico', icona: 'info', fn: () => spiegaProposta(ctx, e, e.exerciseName) } : null,
      in_corso
        ? {
            etichetta: 'Avvia recupero',
            icona: 'cronometro',
            fn: () => {
              avviaRecupero(S, e.plan?.restSec || settings.restDefaultSec || 90);
              ridisegna();
            },
          }
        : null,
      e.skipped || e.stopped
        ? null
        : {
            etichetta: doneSetsOf(e).length ? 'Termina qui (conserva le serie svolte)' : 'Salta esercizio',
            icona: 'salta',
            fn: () => chiudi((x) => (doneSetsOf(x).length ? { ...x, stopped: true } : { ...x, skipped: true, skipReason: 'saltato' })),
          },
      !haFatte && !e.plan
        ? {
            etichetta: 'Rimuovi dalla seduta',
            icona: 'cestino',
            pericolo: true,
            fn: () => {
              S.w = { ...S.w, entries: S.w.entries.filter((x) => x.id !== e.id) };
              salva(S);
              prossimaDaFare();
              ridisegna();
            },
          }
        : null,
    ]);
  }
  const manubri = async (e) => {
    const dueManubri = cambiaManubri(S.settings, e.exerciseId);
    await repo.saveSettings({ dueManubri });
    S.settings.dueManubri = dueManubri;
    const due = !!dueManubri[e.exerciseId];
    muta(S, e.id, (x) => ({ ...x, manubri: due ? 2 : undefined }));
    ridisegna();
    ctx.avviso(
      due
        ? 'Da ora qui scrivi il peso di un manubrio: il volume ne conta due. Le sedute passate restano come sono.'
        : 'Da ora qui scrivi il peso totale. Le sedute passate restano come sono.',
    );
  };
  const notaEsercizio = (e) =>
    ctx
      .foglio(
        (c) => {
          c.stato.t ??= settings.noteEsercizi?.[e.exerciseId] || '';
          return {
            ...B.barra(e.exerciseName, {
              salva: async () => {
                const n = { ...(S.settings.noteEsercizi || {}) };
                const t = c.stato.t.trim().slice(0, 200);
                if (t) n[e.exerciseId] = t;
                else delete n[e.exerciseId];
                await repo.saveSettings({ noteEsercizi: n });
                S.settings.noteEsercizi = n;
                c.chiudi(true);
              },
            }),
            blocchi: [
              B.testo("Resta con l'esercizio, in ogni seduta. Non viene mai inviata a Claude."),
              B.nota(
                c.stato.t,
                (v) => {
                  c.stato.t = v || '';
                },
                { righe: 3, max: 200, segnaposto: 'Per esempio: sedile 4, presa stretta', nome: `Nota per ${e.exerciseName}` },
              ),
            ],
          };
        },
        {},
        { misura: 'media' },
      )
      .then(ridisegna);
  async function sostituisci(e) {
    const fatte = doneSetsOf(e).length;
    const totale = righePreviste(e.plan, e.laterality) || visibleSets(e).filter((x) => !x.warmup).length;
    if (fatte && fatte >= totale) return ctx.avviso('Tutte le serie di questo esercizio sono già svolte: se vuoi continuare, aggiungi un altro esercizio.');
    const ex = exMap.get(e.exerciseId);
    const tutti = [...exMap.values()];
    const P = S.profilo;
    const r = await scegliSostituto(ctx, {
      ex,
      esercizi: tutti,
      profilo: P,
      preferiti: settings.preferiti || [],
      nonProposti: nonProporre(settings),
      prefer: preferitiPerSostituzione(ex, tutti, {
        alternativeScheda: e.plan?.alternatives || [],
        attrezzi: P.attrezzatura || [],
        evita: P.eserciziEvitati || [],
      }),
      presenti: S.w.entries.filter((x) => !(x.skipped && x.skipReason === 'sostituito')).map((x) => x.exerciseId),
    });
    if (!r) return null;
    const nuovo = r.ex;
    exMap.set(nuovo.id, nuovo);
    const misura = e.plan && e.measure !== nuovo.measure;
    const ora = esercizio(S, e.id);
    const { keep, fresh, remaining, bloccata } = replaceEntry(ora, nuovo, adesso(), misura ? newPrescription(nuovo) : e.plan);
    if (bloccata) return null;
    if (
      (misura || e.laterality !== nuovo.laterality) &&
      !(await ctx.chiedi({
        titolo: `Sostituire con ${nuovo.name}?`,
        testo: fresh.plan ? `${describePlan(fresh.plan, nuovo.measure)}. Puoi modificare i valori in seduta.` : 'Le serie svolte rimangono nello storico.',
        ok: 'Sostituisci',
      }))
    )
      return null;
    const f0 = await entryFor(repo, nuovo, fresh.plan, adesso(), remaining, S.w.date);
    const entry = { ...fresh, motivoSostituzione: r.motivo, sets: f0.sets, caricoProposto: f0.caricoProposto, manubri: f0.manubri };
    if (!keep.skipped && entry.plan?.abbinato) {
      const { abbinato, ...resto } = entry.plan;
      entry.plan = resto;
    }
    const righe = [...S.w.entries];
    righe.splice(
      righe.findIndex((x) => x.id === e.id),
      1,
      keep,
      entry,
    );
    const norm = normalizzaRighe(righe, exMap);
    S.w = { ...S.w, entries: norm.entries };
    salva(S);
    prossimaDaFare();
    ridisegna();
    const anche = r.motivo !== 'occupato' && e.plan?.id && !e.plan.daSeduta ? await ancheNellaScheda(e, nuovo, r.motivo) : null;
    return ctx.avviso(
      (fatte ? `Sostituito con ${nuovo.name}: ${remaining === 1 ? 'resta 1 serie' : `restano ${remaining} serie`}.` : `Sostituito con ${nuovo.name}.`) +
        (norm.rimossi.length ? ' Il superset non è più possibile: un esercizio alla volta.' : ''),
      anche ? { etichetta: 'Anche nella scheda', fn: anche } : {},
    );
  }
  async function ancheNellaScheda(e, nuovo, motivo) {
    const prog = w.source?.programId ? await repo.getProgram(w.source.programId) : null;
    if (!prog?.isCurrent || !prog.active.sessions.some((s) => s.exercises.some((x) => x.id === e.plan.id && x.exerciseId === e.exerciseId))) return null;
    const m = MOTIVI_SOSTITUZIONE.find((x) => x.id === motivo);
    return async () => {
      const r = applicaVariazioni(
        prog.active,
        [{ tipo: 'sostituisci', peId: e.plan.id, aExerciseId: nuovo.id, motivoId: m.motivoId, motivo: `${m.label} (in seduta)` }],
        exMap,
        adesso(),
      );
      if (!r.ok) return ctx.avviso(r.errors[0]);
      const v = await repo.saveProgramVersion(prog.id, {
        sessions: r.sessions,
        note: 'Sostituzione decisa in seduta',
        origin: 'progressione',
        changeLog: r.changeLog,
      });
      return ctx.avviso(`Versione ${v.number} della scheda creata: la precedente resta.`);
    };
  }
  const aggiungi = async () => {
    const ex = await scegliEsercizio(ctx, { titolo: 'Aggiungi esercizio' });
    if (!ex) return;
    exMap.set(ex.id, ex);
    const entry = await entryFor(repo, ex, null, adesso(), null, S.w.date);
    S.w = { ...S.w, entries: [...S.w.entries, entry] };
    salva(S);
    S.attiva = visibleSets(entry)[0]?.id || S.attiva;
    ridisegna();
  };

  const fineSeduta = () =>
    esitoSeduta(ctx, S).then((ok) => {
      if (ok) {
        st.aperte.clear();
        st.cima = (st.cima || 0) + 1;
      }
      ridisegna();
    });
  const annullaSeduta = async () => {
    if (
      !(await ctx.chiedi({
        titolo: 'Annullare la seduta?',
        testo: 'Non viene cancellata: resta nello storico come «annullata», non conta come lavoro svolto e puoi ripristinarla.',
        ok: 'Annulla la seduta',
        annulla: 'Indietro',
        pericolo: true,
      }))
    )
      return;
    await salva(S);
    await repo.cancelWorkout(w.id);
    allineaSalute(ctx, w.id);
    ctx.avviso('Seduta annullata', {
      fn: async () => {
        await repo.restoreWorkout(w.id);
        allineaSalute(ctx, w.id);
      },
    });
    ridisegna();
  };
  const cambiaData = () =>
    ctx
      .foglio(
        (c) => {
          c.stato.d ??= S.w.date;
          const legata = w.source?.sessionId ? w.plannedDate || w.date : null;
          return {
            ...B.barra('Data della seduta', {
              salva: async () => {
                if (!c.stato.d) return;
                await salva(S);
                await repo.setWorkoutDate(w.id, c.stato.d);
                ctx.avviso('Data aggiornata');
                c.chiudi(true);
              },
            }),
            blocchi: [
              B.lista(
                B.data(
                  'Giorno',
                  c.stato.d,
                  (v) => {
                    c.stato.d = v;
                  },
                  { max: dateStr() },
                ),
              ),
              legata
                ? B.testo(`Resta collegata alla seduta prevista del ${formatDate(legata)}: cambiare il giorno non la trasforma in un allenamento in più.`)
                : null,
            ],
          };
        },
        {},
        { misura: 'media' },
      )
      .then(ridisegna);
  const chiusa = ['completata', 'parziale', 'saltata'].includes(w.status);
  const menuSeduta = () =>
    ctx.scegli(w.name, [
      in_corso ? { etichetta: 'Aggiungi esercizio', icona: 'piu', fn: aggiungi } : null,
      in_corso
        ? {
            etichetta: 'Ho poco tempo',
            icona: 'cronometro',
            fn: () =>
              pocoTempo(ctx, S).then(() => {
                prossimaDaFare();
                ridisegna();
              }),
          }
        : null,
      chiusa ? { etichetta: 'Cambia esito, sforzo o note', icona: 'matita', fn: fineSeduta } : null,
      w.status !== 'annullata' ? { etichetta: 'Cambia data', icona: 'calendario', fn: cambiaData } : null,
      chiusa
        ? {
            etichetta: 'Riapri per continuare',
            icona: 'ripristina',
            fn: async () => {
              await salva(S);
              try {
                await repo.reopenWorkout(w.id);
              } catch (e) {
                return ctx.avviso(e.message || 'Non posso riaprirla');
              }
              ctx.avviso('Seduta riaperta');
              return ridisegna();
            },
          }
        : null,
      w.status !== 'annullata' ? { etichetta: 'Annulla questa seduta', icona: 'cestino', pericolo: true, fn: annullaSeduta } : null,
    ]);

  // ---- la pagina
  const cs = conteggioSeduta(w);
  const previste = Math.max(cs.previste, cs.fatte);
  const e = w.entries.find((x) => x.sets.some((z) => z.id === S.attiva));
  const u = e && unitaDi(e, S.attiva);
  const tutte = in_corso && !S.attiva && w.entries.some((x) => !x.skipped && unitaSerie(x).some((z) => !z.warmup));
  const r = in_corso ? w.rest : null;
  const an = S.annulla && Date.now() < S.annulla.fino ? S.annulla : null;
  const disfa = () => {
    S.annulla?.fn();
    ridisegna();
  };
  const n = r ? prossima(S) : null;
  const stessa = n && S.ultima && n.esercizio === S.ultima.eid;
  return {
    genere: 'seduta',
    titolo: w.name,
    tono: 'gym',
    cima: st.cima || null,
    blocchi: in_corso ? [] : riepilogo(S),
    seduta: {
      id: w.id,
      viva: in_corso,
      quando: formatDate(w.date, { weekday: true }),
      stato: in_corso ? null : stato(w.status),
      iniziata: in_corso ? Date.now() - elapsed(S) : null,
      fatte: cs.fatte,
      previste,
      schermo: in_corso && settings.schermoAcceso !== false,
      suono: !!settings.restSound,
      inElenco: settings.comandiFissi === false,
      menu: menuSeduta,
      termina: in_corso ? fineSeduta : null,
      recupera:
        in_corso && !r && (!settings.restAuto || S.timerChiuso)
          ? () => {
              avviaRecupero(S, settings.restDefaultSec || 90);
              ridisegna();
            }
          : null,
      fase: in_corso ? fase(ctx, S) : null,
      allarme: S.errore
        ? {
            testo: S.errore.copiata
              ? "L'archivio del telefono non risponde. Ho messo da parte una copia di questa seduta: riprova, oppure chiudi e riapri l'app per salvarla."
              : "L'archivio del telefono non risponde e non riesco a mettere da parte una copia. Non chiudere l'app.",
            riprova: async () => {
              await salva(S);
              ridisegna();
            },
          }
        : null,
      esercizi: w.entries.map(esercizioDescritto),
      attiva: S.attiva,
      pannello: e && u && (in_corso || forma(e) === 'aperta') ? pannello(e, u) : null,
      recupero: r
        ? {
            fine: Date.parse(r.endsAt),
            durata: r.durationSec,
            poi: n ? (stessa ? [n.serie, n.valori].filter(Boolean).join(' · ') : n.nome) : null,
            prossima: n,
            fatica: domandaFatica,
            faticaUltima: faticaUltima(),
            annulla: an?.nelTimer ? { testo: an.testo, fino: an.fino, azione: disfa } : null,
            sposta: (d) => {
              spostaRecupero(S, Number(d));
              ridisegna();
            },
            chiudi: () => {
              S.timerChiuso = true;
              fermaRecupero(S);
              ridisegna();
            },
          }
        : null,
      vuota: w.entries.length ? null : true,
      aggiungi: in_corso ? aggiungi : null,
      fine: tutte ? { termina: fineSeduta, annulla: S.annulla?.finale ? disfa : null } : null,
      ripristina:
        w.status === 'annullata'
          ? async () => {
              await repo.restoreWorkout(w.id);
              allineaSalute(ctx, w.id);
              ctx.avviso('Seduta ripristinata');
              ridisegna();
            }
          : null,
    },
  };
}

// Una volta sola, al primo recupero che parte: senza la notifica si resta a guardare il telefono. Se è già accesa, o si è già risposto, niente.
async function proponiAvviso(ctx, S) {
  if (S.settings.avvisoRecupero || S.settings.avvisoProposto) return;
  S.settings.avvisoProposto = true;
  await S.repo.saveSettings({ avvisoProposto: true });
  if (
    !(await ctx.chiedi({
      titolo: 'Ti avviso quando il recupero finisce?',
      testo: 'Una notifica del telefono, anche con lo schermo bloccato. Puoi cambiare idea in Profilo → Impostazioni.',
      ok: 'Sì, avvisami',
      annulla: 'No, grazie',
    }))
  )
    return;
  if ((await ctx.nativo('notifiche-autorizza')) === false) {
    ctx.avviso('Le notifiche sono spente per questa app: accendile in Impostazioni di iPhone → Notifiche');
    return;
  }
  S.settings.avvisoRecupero = true;
  await S.repo.saveSettings({ avvisoRecupero: true });
  ctx.render();
}

function fase(ctx, S) {
  const eventi = S.eventi;
  if (!eventi) {
    S.repo.listEvents().then((x) => {
      S.eventi = x;
      if (x.length) ctx.render();
    });
    return null;
  }
  const f = (S.fase ??= faseDelGiorno({ today: S.w.date, events: eventi, workouts: S.altre }) || {});
  if (!FASI_SENZA_AUMENTI.includes(f.fase)) return null;
  const testo =
    f.fase === 'dopo-torneo'
      ? 'Dopo la gara'
      : f.fase === 'torneo' || f.giorni === 0
        ? 'Giorno di gara'
        : `${f.fase === 'vigilia-partita' ? 'Partita' : 'Gara'} ${f.giorni === 1 ? 'domani' : `tra ${f.giorni} giorni`}`;
  return { testo, azione: () => ctx.spiega(FASI[f.fase], indicazioneFase(f.fase)) };
}

function riepilogo(S) {
  const { w, exMap } = S;
  const svolta = ['completata', 'parziale'].includes(w.status);
  const cs = conteggioSeduta(w);
  const sum = workoutSummary(w);
  const rec = svolta ? workoutRecords(S.altre.concat([w]), w) : [];
  const mus = svolta ? muscoliSvolti([w], exMap, w.date, w.date).muscoli : {};
  return [
    svolta
      ? {
          ...B.misure(
            B.misura('Serie svolte', cs.fatte, cs.previste ? `/ ${cs.previste}` : null, 'gym'),
            B.misura('Durata', w.durationMin || null, 'min', 'tempo'),
            B.misura('Volume', sum.volume ? kgFmt(Math.round(sum.volume)) : null, 'kg', 'volume'),
            B.misura('Sforzo', w.sessionRpe || null, '/ 10', 'sforzo'),
          ),
          figura: gradini(mus),
          serie: Object.entries(mus)
            .filter(([m, n]) => n > 0 && MUSCOLI[m])
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([m, n]) => ({ nome: MUSCOLI[m], valore: numeroIt(Math.round(n * 10) / 10) })),
        }
      : null,
    rec.length
      ? B.scheda(
          B.testata('medaglia', rec.length === 1 ? 'Nuovo record' : 'Nuovi record', { tinta: 'torneo' }),
          B.lista(rec.map((r) => ({ titolo: r.name, sotto: `prima ${kgFmt(r.prev)} kg`, valore: `${kgFmt(r.load)} kg` }))),
        )
      : null,
    w.note ? B.scheda(B.testo('Note'), B.testo(w.note, 'corpo')) : null,
    w.skipReason ? B.scheda(B.testo('Motivo'), B.testo(w.skipReason, 'corpo')) : null,
    w.movedTo ? B.scheda(B.testo(`Seduta spostata al ${formatDate(w.movedTo, { weekday: true })}.`, 'corpo')) : null,
    w.entries.length ? { tipo: 'titolo', titolo: 'Esercizi', testo: svolta ? "dall'ultima volta" : null } : null,
  ].filter(Boolean);
}

// ---- «Com'è andata?»: prima lo sforzo, l'unica cosa che l'app non sa già; durata ed esito sono proposti
const esitoSeduta = (ctx, S) =>
  ctx.foglio((c) => {
    const st = c.stato;
    const w = S.w;
    const in_corso = viva(S);
    const { fatte, previste } = conteggioSeduta(w);
    if (!st.pronta) {
      const auto = in_corso ? minutesOf(elapsed(S)) : (w.durationMin ?? null);
      const fine = Math.max(0, ...w.entries.flatMap((e) => e.sets).map((x) => Date.parse(x.doneAt || '') || 0));
      const ferma = in_corso && fine > 0 && Date.now() - fine > par('durata.pausaFinaleMin') * 60000;
      const durata = ferma ? minutesOf(elapsed(S) - (Date.now() - fine)) : auto;
      Object.assign(st, {
        pronta: true,
        auto,
        durata: Number(durata) || null,
        esito: in_corso ? suggestStatus(w) : ['completata', 'parziale', 'saltata'].includes(w.status) ? w.status : 'completata',
        rpe: w.sessionRpe,
        nota: w.note || '',
        avviso: ferma
          ? `Ultima serie alle ${new Date(fine).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}: propongo ${durata} minuti (il cronometro ne segna ${auto}).`
          : in_corso && auto >= 180
            ? "Il cronometro è rimasto acceso a lungo: controlla che la durata sia quella dell'allenamento e correggila se serve."
            : null,
      });
    }
    const saltata = st.esito === 'saltata';
    const finisci = async () => {
      if (
        saltata &&
        fatte > 0 &&
        !(await c.chiedi({
          titolo: 'Segnare la seduta come saltata?',
          testo: `Hai ${fatte} ${fatte === 1 ? 'serie fatta' : 'serie fatte'}: una seduta saltata non conta come lavoro svolto, quindi non entrano in volume, record e carico. Per tenerle scegli «Parziale».`,
          ok: 'Segna come saltata',
          pericolo: true,
        }))
      )
        return;
      const mano = st.durata > 0 && Math.round(st.durata) !== st.auto ? Math.round(st.durata) : null;
      const prima = S.w;
      const nuova = in_corso
        ? finishWorkout(w, st.esito, adesso(), { durationMin: mano })
        : { ...w, status: st.esito, updatedAt: adesso(), ...(mano ? { durationMin: mano, activeMs: mano * 60000 } : {}) };
      S.w = { ...nuova, sessionRpe: saltata ? null : st.rpe, note: st.nota.trim(), rest: null };
      const ok = await salva(S);
      // non salvata: resta «in corso», mai chiusa a metà e mai detta «salvata»
      if (!ok) {
        S.w = prima;
        ctx.avviso('Non sono riuscito a salvare: riprova');
        return c.chiudi(false);
      }
      S.attiva = null;
      S.annulla = null;
      ctx.avviso(saltata ? 'Seduta segnata come saltata' : 'Seduta salvata');
      allineaSalute(ctx, w.id);
      ctx.segnala('seduta-chiusa', { esito: st.esito });
      return c.chiudi(true);
    };
    return {
      ...B.barra(in_corso ? "Com'è andata?" : 'Esito della seduta', { guardia: true, salva: finisci }),
      blocchi: [
        {
          ...B.sforzo(
            st.rpe,
            (v) => {
              st.rpe = v;
            },
            { nome: 'Sforzo della seduta da 1 a 10' },
          ),
          spento: saltata || null,
        },
        {
          ...B.lista(
            B.numero('Durata (min)', { valore: st.durata, passo: 5, min: 5, max: 600, nome: 'Durata in minuti' }, (v) => {
              st.durata = v;
            }),
          ),
          spento: saltata || null,
        },
        B.testo(st.avviso),
        B.sezione(
          'Esito',
          {},
          B.segmenti(
            [
              ['completata', 'Completata'],
              ['parziale', 'Parziale'],
              ['saltata', 'Saltata'],
            ],
            st.esito,
            (v) => {
              st.esito = v;
              c.render();
            },
            'Esito della seduta',
          ),
          B.testo(
            [
              previste ? `${fatte} serie su ${previste}.` : fatte ? `${fatte} serie.` : null,
              saltata && fatte > 0 ? 'Con «Saltata» non contano in volume, record e carico: per tenerle scegli «Parziale».' : null,
            ]
              .filter(Boolean)
              .join(' '),
          ),
        ),
        B.nota(
          st.nota,
          (v) => {
            st.nota = v || '';
          },
          { nome: 'Note sulla seduta' },
        ),
      ],
    };
  });

// ---- «Ho poco tempo»: propone che cosa lasciare, non applica nulla da sola
const pocoTempo = (ctx, S, minuti = null) =>
  ctx.foglio(
    (c) => {
      const st = c.stato;
      if (st.min === undefined) st.min = minuti;
      const piano = st.min ? pianoTempo(S.w.entries, S.exMap, { minuti: st.min, ...S.tempi }) : null;
      const passo = (x) =>
        x.tipo === 'superset'
          ? `${x.nomi[0]} e ${x.nomi[1]} in superset`
          : x.tipo === 'esercizio'
            ? `${x.nome}: si lascia`
            : `${x.nome}: ${x.quante} serie in meno (ne ${x.restano === 1 ? 'resta 1' : `restano ${x.restano}`})`;
      const applica = () => {
        const prima = new Map(S.w.entries.map((e) => [e.id, e]));
        S.w = { ...S.w, entries: normalizzaRighe(applicaTempo(S.w.entries, piano), S.exMap).entries };
        salva(S);
        c.chiudi(true);
        // «Annulla» toglie solo ciò che ha messo la proposta: le serie fatte nel frattempo restano fatte
        ctx.avviso('Seduta accorciata', {
          fn: () => {
            S.w = {
              ...S.w,
              entries: S.w.entries.map((e) => {
                const p0 = prima.get(e.id);
                if (!p0) return e;
                const gia = new Set(p0.sets.filter((s) => s.lasciata).map((s) => s.id));
                const x = {
                  ...e,
                  plan: p0.plan,
                  sets: e.sets.map((s) => {
                    if (!s.lasciata || gia.has(s.id)) return s;
                    const { lasciata, ...resto } = s;
                    return resto;
                  }),
                };
                return e.skipped && e.skipReason === 'tempo' && !p0.skipped ? { ...x, skipped: false, skipReason: p0.skipReason || '' } : x;
              }),
            };
            salva(S);
            S.attiva = serieDaFare(S.w);
            ctx.render();
          },
        });
      };
      return {
        ...B.barra('Ho poco tempo'),
        blocchi: [
          B.sezione(
            'Quanti minuti hai ancora?',
            {},
            B.segmenti(
              [...new Set([10, 15, 20, 30, 45, minuti])]
                .filter(Boolean)
                .sort((x, y) => x - y)
                .map((m) => [m, String(m)]),
              st.min ?? null,
              (v) => {
                st.min = v;
                c.render();
              },
              'Minuti disponibili',
            ),
          ),
          piano
            ? [
                B.testo(piano.minutiOra ? `Con quello che resta servono circa ${piano.minutiOra} minuti.` : 'Non restano serie da fare.', 'forte'),
                B.lista(piano.passi.map((x) => ({ titolo: passo(x) }))),
                piano.passi.length ? B.testo(`Così circa ${piano.minutiDopo} minuti.`) : null,
                !piano.ci
                  ? B.testo('Principali, potenza e prevenzione restano. Puoi fermarti quando vuoi: quello che non fai risulta non svolto.')
                  : !piano.passi.length && piano.minutiOra
                    ? B.testo('Ci stai senza togliere nulla.')
                    : null,
                piano.passi.length ? B.principale('Applica', applica) : null,
                B.testo('Stima con tempi medi: le serie lasciate non si cancellano, restano come non svolte.'),
              ]
            : null,
        ],
      };
    },
    {},
    { misura: 'media' },
  );

// ---- i pulsanti della schermata di blocco: stessa logica, senza aprire l'app
export async function comandoBlocco(repo, nome, manda) {
  const w = await repo.inProgress();
  if (!w) {
    manda('seduta', { blocco: {}, avviso: {} });
    return;
  }
  const S = await carica(repo, w.id);
  if (nome === 'fatta') {
    const e = S.w.entries.find((x) => x.sets.some((z) => z.id === S.attiva));
    if (e) await segnaFatta(S, e.id, S.attiva)?.salvata;
  } else if (nome === 'piu15') await spostaRecupero(S, 15);
  else if (nome === 'salta') await fermaRecupero(S);
  await S.coda;
  manda('seduta', fuoriDallApp(S));
}
