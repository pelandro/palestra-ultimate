// Revisione della progressione: per ogni esercizio che cosa dicono le sedute svolte. Si propone, mai si applica da soli.
import { risposteDomanda, segnoTieni, DOMANDE } from '../../../public/js/core/restaIndietro.js';
import { MOTIVI_SOSTITUZIONE } from '../../../public/js/core/sostituzione.js';
import { controlliProgramma } from '../../../public/js/core/qualitaProgramma.js';
import { p } from '../../../public/js/core/parametri.js';
import { describePlan } from '../../../public/js/core/programs.js';
import { applicaVariazioni, testoVariazione, MOTIVI_VARIAZIONE } from '../../../public/js/core/progressione.js';
import { CAUSE, motivoProposta, AVVISO_DIFFUSO } from '../../../public/js/core/stallo.js';
import { contestoScheda } from '../../../public/js/core/contestoDecisione.js';
import { RUOLI, RUOLI_CONTINUI } from '../../../public/js/core/catalogoNucleo.js';
import { dateStr, formatDate, formatShort } from '../../../public/js/core/dates.js';
import { ESITI, nonProporre } from '../../../public/js/core/memoria.js';
import { kgFmt } from '../../../public/js/core/calc.js';
import { tenutaScheda, spintaPerStallo, DOVE } from '../../../public/js/core/tenuteProposte.js';
import { settimanaDiversa } from './azioni.js';
import { scegliSostituto } from './esercizi.js';
import { ricorda } from './memoria.js';
import { conResto } from './progressi.js';
import { unisci, miniatura } from '../vista/base.js';
import * as B from '../blocchi.js';

const AZIONI = {
  aumenta: ['Sali', 'su'],
  mantieni: ['Resta', null],
  riduci: ['Scendi', 'giu'],
  rientro: ['Riparti', 'ripristina'],
  varia: ['Fermo', 'pausa'],
  cala: ['In calo', 'giu'],
  chiedi: ['Da decidere', 'info'],
  dati: ['Pochi dati', null],
};

// Il motivo è obbligatorio: uno concreto, e in poche parole.
const chiediMotivo = (ctx, { titolo, suggerito = '', preselezionato = null, avviso = null }) =>
  ctx.foglio((c) => {
    const st = c.stato;
    st.id ??= preselezionato;
    st.t ??= suggerito;
    return {
      ...B.barra(titolo, {
        etichetta: 'Applica',
        salva: () => {
          const motivo = st.t.trim();
          if (!st.id || motivo.length < 5) {
            st.err = !st.id ? 'Scegli il motivo.' : 'Scrivi in poche parole il motivo.';
            return c.render();
          }
          return c.chiudi({ motivoId: st.id, motivo });
        },
      }),
      blocchi: [
        B.errore(st.err),
        avviso ? B.avviso('attenzione', avviso, { tono: 'attenzione' }) : null,
        B.sezione(
          'Perché?',
          {},
          B.lista(
            MOTIVI_VARIAZIONE.map((m) => ({
              id: m.id,
              titolo: m.label,
              spunta: st.id === m.id,
              azione: () => {
                st.id = m.id;
                st.err = null;
                c.render();
              },
            })),
          ),
        ),
        B.sezione(
          'Motivo in poche parole',
          {},
          B.nota(
            st.t,
            (v) => {
              st.t = v;
            },
            { segnaposto: 'Per esempio: quattro sedute ferme a 100 kg', righe: 2, nome: 'Motivo in poche parole' },
          ),
        ),
        B.testo('Nasce una versione nuova della scheda con questo motivo registrato. La versione attuale e le sedute già svolte non cambiano.'),
      ],
    };
  });

export async function vista(ctx, { id }) {
  const { repo, stato: st } = ctx;
  const prog = await repo.getProgram(id);
  if (!prog || prog.eliminata) return { titolo: 'Progressione', blocchi: [B.vuoto('info', 'Scheda non trovata', 'Forse è stata eliminata.')] };
  const [exList, workouts, events, settings, profilo, tempi, velocita] = await Promise.all([
    repo.listExercises({ withArchived: true }),
    repo.listWorkouts(),
    repo.listEvents(),
    repo.getSettings(),
    repo.getProfile(),
    repo.tempi(),
    repo.listVelocita(),
  ]);
  const exMap = new Map(exList.map((e) => [e.id, e]));
  const v = prog.active;
  const oggi = dateStr();
  const { decisioni, fase, interventi, esiti, faticaDiffusa } = contestoScheda({
    program: prog,
    version: v,
    exMap,
    workouts,
    events,
    settings,
    oggi,
    profilo,
    ritmo: tempi.ritmo,
    velocita,
  });
  const testa = { titolo: 'Progressione', sotto: prog.name, tono: 'gym' };
  const avvisoFase = { ...B.avviso('calendario', fase.etichetta), info: [fase.indicazione, ...fase.note] };
  if (!workouts.some((w) => ['completata', 'parziale'].includes(w.status)))
    return {
      ...testa,
      blocchi: [
        avvisoFase,
        B.vuoto(
          'progressi',
          'Ancora nessuna seduta svolta',
          'Dopo almeno due sedute con carichi e sforzo registrati qui compaiono le indicazioni, esercizio per esercizio.',
        ),
      ],
    };

  const controlla = (sessions) =>
    controlliProgramma({
      version: { ...v, sessions },
      exMap,
      profile: profilo,
      ignorati: prog.controlliIgnorati || [],
      recuperoPredefinito: settings.restDefaultSec,
      misure: { ritmo: tempi.ritmo },
    }).filter((c) => c.livello !== 'suggerimento');
  // `nonPiace`: l'esercizio che l'utente ha detto di non gradire
  async function applica(variazione, titolo, { nonPiace = null, ...opzioni } = {}) {
    const m = await chiediMotivo(ctx, { titolo, ...opzioni });
    if (!m) return null;
    const res = applicaVariazioni(v, [{ ...variazione, ...m }], exMap, new Date().toISOString());
    if (!res.ok) return ctx.avviso(res.errors[0]);
    const prima = new Set(controlla(v.sessions).map((c) => c.id));
    const nuovo = controlla(res.sessions).find((c) => !prima.has(c.id)); // si dice solo ciò che prima non c'era
    if (nuovo && !(await ctx.chiedi({ titolo: 'Applicare comunque?', testo: `Dopo il cambio: ${nuovo.testo}`, ok: 'Applica' }))) return null;
    const n = await repo.saveProgramVersion(prog.id, {
      sessions: res.sessions,
      note: 'Variazione motivata dalla revisione della progressione',
      origin: 'progressione',
      changeLog: res.changeLog,
    });
    const { annulla } = await ricorda(ctx, { version: v, variazioni: [variazione], nonPiace });
    ctx.avviso(
      `Versione ${n.number} creata.${res.supersetSciolti?.length ? ' Un superset non era più possibile con il nuovo esercizio: si fa un esercizio alla volta.' : ''}`,
      {
        fn: async () => {
          if (await repo.annullaVersione(prog.id, n.id, v.id)) await annulla();
        },
      },
    );
    return ctx.render();
  }
  async function altre(d, pe, sed) {
    const passoRec = p('variazione.passoRecuperoSec');
    const i = sed.exercises.findIndex((x) => x.id === pe.id);
    const altreS = v.sessions.filter((s) => s.id !== sed.id);
    const perche = { preselezionato: 'esigenze' };
    const rec = (delta, t) => () => applica({ tipo: 'recupero', peId: pe.id, restSec: (pe.restSec ?? settings.restDefaultSec) + delta }, t, perche);
    const ordine = (delta) => () => applica({ tipo: 'ordine', peId: pe.id, delta }, 'Cambia posto nella seduta', perche);
    return ctx.scegli(
      d.nome,
      [
        pe.repsMin != null && exMap.get(pe.exerciseId)?.categoria === 'forza'
          ? {
              etichetta: 'Cambia fascia di ripetizioni',
              icona: 'regola',
              fn: async () => {
                const fasce = ['forza', 'moderata', 'ipertrofia']
                  .map((k) => [p(`scopo.${k}RepsMin`), p(`scopo.${k}RepsMax`)])
                  .filter(([a, b]) => a !== pe.repsMin || b !== pe.repsMax);
                const f = await ctx.scegli(
                  'Quale fascia?',
                  fasce.map((x) => ({ etichetta: `${x[0]}–${x[1]} ripetizioni`, valore: x })),
                  'Il carico proposto si adegua da solo alla fascia nuova.',
                );
                return f && applica({ tipo: 'ripetizioni', peId: pe.id, repsMin: f[0], repsMax: f[1] }, 'Cambia fascia di ripetizioni', perche);
              },
            }
          : null,
        { etichetta: 'Più recupero', icona: 'cronometro', fn: rec(passoRec, `Più recupero (+${passoRec} s)`) },
        pe.restSec > passoRec ? { etichetta: 'Meno recupero', icona: 'cronometro', fn: rec(-passoRec, `Meno recupero (−${passoRec} s)`) } : null,
        i > 0 ? { etichetta: 'Fallo prima nella seduta', icona: 'su', fn: ordine(-1) } : null,
        i < sed.exercises.length - 1 ? { etichetta: 'Fallo dopo nella seduta', icona: 'giu', fn: ordine(1) } : null,
        altreS.length
          ? {
              etichetta: "Spostalo in un'altra seduta",
              icona: 'sposta',
              fn: async () => {
                const s =
                  altreS.length === 1
                    ? altreS[0]
                    : await ctx.scegli(
                        'In quale seduta?',
                        altreS.map((x) => ({ etichetta: x.name, valore: x })),
                      );
                return s && applica({ tipo: 'sposta', peId: pe.id, aSessionId: s.id }, `Sposta in ${s.name}`, perche);
              },
            }
          : null,
      ].filter(Boolean),
    );
  }
  const tieni = async (pe) => {
    const prima = settings.dismissedHints || [];
    await repo.dismissHint(segnoTieni(pe.id));
    ctx.avviso("Resta com'è", { fn: () => repo.saveSettings({ dismissedHints: prima }).then(ctx.render) });
    return ctx.render();
  };
  const dettaglio = async (d, pe, sed) => {
    const ex = exMap.get(d.exerciseId);
    const continuo = RUOLI_CONTINUI.includes(d.ruolo);
    const pr = d.proposta;
    const stallo = { suggerito: motivoProposta(d), preselezionato: 'stallo' };
    const spinta = d.stallo ? spintaPerStallo({ ex, version: v, exMap, profile: profilo }) : null;
    const serie = (delta, o) => applica({ tipo: 'serie', peId: pe.id, delta }, delta > 0 ? 'Aggiungi una serie' : 'Togli una serie', o);
    const righe = [
      pr?.tipo === 'serie'
        ? {
            titolo: pr.delta > 0 ? 'Aggiungi una serie' : 'Togli una serie',
            sotto: `Proposta · da ${pe.sets} a ${pe.sets + pr.delta}`,
            fn: () => serie(pr.delta, stallo),
          }
        : null,
      pr?.tipo === 'indietro'
        ? {
            titolo: "Rimetti com'era",
            sotto: `Proposta · ${pr.testo.replace(/^Rimetti com'era: |\.$/g, '')}`,
            fn: () => applica(pr.variazione, "Rimetti com'era", stallo),
          }
        : null,
      pr?.tipo === 'leggera' && prog.isCurrent
        ? { titolo: 'Prepara una settimana più leggera', sotto: "Proposta · la scheda resta com'è", fn: () => settimanaDiversa(ctx, { leggera: true }) }
        : null,
      pr?.tipo === 'ripetizioni'
        ? {
            titolo: `Passa a ${pr.repsMin === pr.repsMax ? pr.repsMax : `${pr.repsMin}–${pr.repsMax}`} ripetizioni`,
            sotto: d.contatti ? 'Proposta · qualche salto in più' : 'Proposta · stesso esercizio, altra fascia',
            fn: () =>
              applica(
                { tipo: 'ripetizioni', peId: pe.id, repsMin: pr.repsMin, repsMax: pr.repsMax },
                d.contatti ? 'Più salti' : 'Cambia fascia di ripetizioni',
                d.contatti ? { suggerito: 'Qualità mantenuta: qualche salto in più', preselezionato: 'nuova-capacita' } : stallo,
              ),
          }
        : null,
      spinta
        ? {
            titolo: 'Ti blocchi sempre nello stesso punto?',
            sotto: `Aggiungi ${spinta.name.toLowerCase()} a quell'altezza · l'esercizio resta`,
            fn: async () => {
              const pos = await ctx.scegli(
                'Dove ti blocchi?',
                DOVE.map(([valore, etichetta]) => ({ etichetta, valore })),
                "La forza cresce soprattutto vicino all'altezza che alleni: quanto passi al sollevamento intero è incerto.",
              );
              return (
                pos &&
                applica({ tipo: 'aggiungi', aSessionId: sed.id, aExerciseId: spinta.id, dopoPeId: pe.id, posizione: pos }, spinta.name, {
                  suggerito: `Mi blocco ${pos.toLowerCase()}`,
                  preselezionato: 'stallo',
                })
              );
            },
          }
        : null,
      ...(d.domanda
        ? [
            ...risposteDomanda(d, { pe, sessione: sed, exMap }).map((r) => ({
              titolo: r.titolo,
              sotto: r.sub,
              fn: () => applica(r.variazione, r.titolo, r.motivo),
            })),
            { titolo: 'Tienilo così', sotto: "Resta com'è: per qualche mese non te lo chiedo più", fn: () => tieni(pe) },
          ]
        : []),
      {
        titolo: "Sostituisci con un'alternativa",
        sotto: continuo && !d.stallo ? 'È un esercizio da mantenere: serve un motivo concreto' : null,
        fn: async () => {
          const s = await scegliSostituto(ctx, {
            ex,
            esercizi: exList,
            profilo,
            preferiti: settings.preferiti || [],
            nonProposti: nonProporre(settings),
            prefer: d.alternative,
            presenti: sed.exercises.map((x) => x.exerciseId),
            motivo: d.stallo ? 'fermo' : 'non-piace',
            conOccupato: false,
          });
          if (!s) return null;
          const m = MOTIVI_SOSTITUZIONE.find((x) => x.id === s.motivo);
          exMap.set(s.ex.id, s.ex);
          return applica({ tipo: 'sostituisci', peId: pe.id, aExerciseId: s.ex.id }, `Sostituisci con ${s.ex.name}`, {
            suggerito: d.stallo && m.id === 'fermo' ? d.motivo.split('. ')[0] : m.label,
            preselezionato: m.motivoId,
            nonPiace: s.motivo === 'non-piace' ? d.exerciseId : null,
            avviso: continuo && !d.stallo ? `«${d.nome}» è un esercizio ${RUOLI[d.ruolo].toLowerCase()}: si cambia solo per un motivo concreto.` : null,
          });
        },
      },
      pe.sets > 1 && !(pr?.tipo === 'serie' && pr.delta < 0) && d.domanda?.tipo !== 'non-finito'
        ? { titolo: 'Togli una serie', sotto: `Da ${pe.sets} a ${pe.sets - 1}`, fn: () => serie(-1) }
        : null,
      { titolo: 'Altre modifiche', sotto: 'Ripetizioni, recupero, posto, seduta', fn: () => altre(d, pe, sed) },
    ].filter(Boolean);
    const f = await ctx.foglio((c) => ({
      ...B.barra(d.nome),
      sotto: sed.name,
      blocchi: [
        B.scheda(
          B.testo(AZIONI[d.azione][0], 'forte'),
          B.testo(`${describePlan(pe, ex?.measure)} · ${RUOLI[d.ruolo]}${continuo ? ' (stabile)' : ''}`, 'secondario'),
          B.testo(d.motivo, 'corpo'),
          d.causa
            ? B.testo(
                `Causa più probabile: ${CAUSE[d.causa].toLowerCase()} · sicurezza ${d.sicurezza}. È un ragionamento sui dati registrati, non una certezza.`,
              )
            : null,
          d.dettagli.length ? B.punti(d.dettagli) : null,
        ),
        d.carico ? B.testo(`In seduta troverai la proposta ${kgFmt(d.carico.a)} kg da applicare con un tocco: la scheda non cambia.`) : null,
        B.sezione(
          d.domanda ? DOMANDE[d.domanda.tipo] : 'Se vuoi cambiare la scheda',
          {},
          B.lista(righe.map(({ fn, ...r }) => ({ ...r, azione: () => c.chiudi(fn) }))),
        ),
      ],
    }));
    return f?.();
  };
  const riga = (d, etichetta) => {
    const sed = v.sessions.find((x) => x.id === d.sessionId);
    const pe = sed?.exercises.find((x) => x.id === d.peId);
    if (!pe) return null;
    const ex = exMap.get(d.exerciseId);
    return {
      id: d.peId,
      mini: miniatura(ex),
      titolo: d.nome,
      sotto: unisci(sed.name, etichetta ? null : describePlan({ ...pe, abbinato: false }, ex?.measure)),
      etichetta: etichetta ? AZIONI[d.azione][0] : null,
      icona2: etichetta ? AZIONI[d.azione][1] : null,
      azione: () => dettaglio(d, pe, sed),
    };
  };
  const cambia = ['cala', 'varia', 'rientro', 'riduci', 'aumenta', 'chiedi'].flatMap((a) => decisioni.filter((d) => d.azione === a));
  const bene = decisioni.filter((d) => d.azione === 'mantieni');
  const pochi = decisioni.filter((d) => d.azione === 'dati');
  const tenuta = tenutaScheda({
    version: v,
    programId: prog.id,
    exMap,
    profile: profilo,
    workouts,
    interventi,
    novita: fase.consentiAumenti !== false,
    ritmo: tempi.ritmo,
    rifiutati: nonProporre(settings),
  });
  // com'è andata dopo i cambi già fatti (core/memoria.js): una descrizione, mai il merito o la colpa
  const rigaEsito = (e) => ({
    id: e.id,
    titolo: testoVariazione(e.c, exMap),
    sotto: unisci(formatDate(e.data), e.kind === 'presto' ? `se ne parla dal ${formatShort(e.riguarda)}` : e.testo),
    etichetta: ESITI[e.kind],
    azione: e.indietro ? () => applica(e.indietro, "Rimetti com'era", { suggerito: 'Dopo la modifica è sceso', preselezionato: 'stallo' }) : null,
  });
  return {
    ...testa,
    blocchi: [
      avvisoFase,
      faticaDiffusa ? B.avviso('attenzione', AVVISO_DIFFUSO, { tono: 'attenzione' }) : null,
      tenuta
        ? B.sezione(
            'Una tenuta da aggiungere',
            { info: tenuta.sostegno },
            B.lista({
              icona: 'tenuta',
              tinta: 'gym',
              titolo: tenuta.titolo,
              sotto: tenuta.testo,
              azione: () => applica(tenuta.variazione, tenuta.titolo, { suggerito: tenuta.sostegno, preselezionato: 'nuova-capacita' }),
            }),
          )
        : null,
      B.sezione(
        'Da cambiare',
        {
          info: 'Si guarda solo il lavoro svolto: servono almeno 2 sedute allo stesso carico per proporre di salire, una sola se era molto facile. Gli esercizi principali, di potenza e di prevenzione restano gli stessi: si cambiano solo con un motivo concreto. I complementari possono variare di più.',
        },
        cambia.length ? B.lista(cambia.map((d) => riga(d, true))) : B.scheda(B.testo('Per ora nulla da cambiare.', 'secondario')),
      ),
      bene.length
        ? B.apribile(
            'Va bene così',
            {
              valore: String(bene.length),
              aperto: !!st.bene,
              onCambio: (x) => {
                st.bene = x;
              },
            },
            B.lista(bene.map((d) => riga(d))),
          )
        : null,
      esiti.length ? B.sezione('Dopo i cambi', { info: ESITI.spiega }, conResto(ctx, 'esiti', esiti.map(rigaEsito), 'Tutti i cambi', 3)) : null,
      pochi.length ? B.sezione('Dati insufficienti', {}, B.lista(pochi.map((d) => riga(d)))) : null,
    ],
  };
}
