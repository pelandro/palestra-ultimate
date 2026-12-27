// Schede: elenco, dettaglio (Sedute · Analisi · Storia), confronto tra versioni.
import { testoVariazione } from '../../../public/js/core/progressione.js';
import { describePlan, nextSessionIndex, duplicaSeduta, nomeCopia } from '../../../public/js/core/programs.js';
import { nextPlanned } from '../../../public/js/core/pianificazione.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { durataSeduta, NOTA_DURATA } from '../../../public/js/core/durata.js';
import { etichetteSuperset } from '../../../public/js/ui/comuni.js';
import { formatDate, dateStr, addDays, capitalize, isoWeekday, GIORNI_NOMI } from '../../../public/js/core/dates.js';
import { anteprimaObiettivi } from '../../../public/js/data/sessione.js';
import { testoObiettivo } from '../../../public/js/ui/sedutaPrevista.js';
import { apriPrevista, avviaDaScheda } from './azioni.js';
import { infoEsercizio } from './esercizi.js';
import { analisiScheda } from './programmazione.js';
import { primaDelCambio } from './resoconto.js';
import { rigaDurata } from './blocco.js';
import { cheCosaCambiare } from './richieste.js';
import { unisci, miniatura } from '../vista/base.js';
import * as B from '../blocchi.js';

export const giorniTesto = (wd) =>
  wd?.length
    ? [...wd]
        .sort()
        .map((d) => GIORNI_NOMI[d - 1].slice(0, 3))
        .join(', ')
    : '';
const nSedute = (v) => `${v.sessions.length} ${v.sessions.length === 1 ? 'seduta' : 'sedute'}`;

async function prossima(repo, prog, v) {
  const oggi = dateStr();
  const data = await loadData(repo);
  const occ = nextPlanned(
    planFor(data, oggi, addDays(oggi, 14), oggi).items.filter((o) => o.programId === prog.id),
    oggi,
  );
  return {
    occ,
    id: occ ? occ.sessionId : v.sessions[nextSessionIndex(v, data.workouts, prog.id)]?.id,
    quando: !occ ? 'Prossima' : occ.date === oggi ? 'Oggi' : capitalize(GIORNI_NOMI[isoWeekday(occ.date) - 1].slice(0, 3)),
  }; // stessa forma di «lun, mer, ven»
}
function testoSeduta(s, pr, exMap, tempi) {
  const d = s.exercises.length ? durataSeduta(s, exMap, tempi) : null;
  const n = s.exercises.length;
  return {
    d,
    t: unisci(
      pr?.id === s.id ? pr.quando : null,
      s.weekdays?.length && !(pr?.id === s.id && pr.occ && s.weekdays.length === 1) ? giorniTesto(s.weekdays) : null,
      `${n} ${n === 1 ? 'esercizio' : 'esercizi'}`,
      d ? `≈\u00a0${d.minuti}\u00a0min` : null,
    ),
  };
}
const inizia = (ctx, prog, v, s, pr) =>
  !s.exercises.length
    ? null
    : {
        etichetta: 'Inizia',
        icona: 'play',
        pieno: pr?.id === s.id || null,
        nome: `Inizia ${s.name}`,
        azione: () => (pr?.id === s.id && pr.occ ? apriPrevista(ctx, pr.occ) : avviaDaScheda(ctx, prog.id, v.id, s.id)),
      };

// Ciò che si fa con una scheda oltre ad allenarsi: gli stessi comandi nell'elenco e nel dettaglio.
const comandiScheda = (ctx, prog, svolta) =>
  B.scorciatoie(
    svolta ? { icona: 'tendenza', titolo: "Com'è andata", azione: () => ctx.vai(`#/schede/${prog.id}/resoconto`) } : null,
    { icona: 'progressi', titolo: 'Progressione', azione: () => ctx.vai(`#/schede/${prog.id}/progressione`) },
    { icona: 'regola', titolo: 'Cambia', nome: 'Che cosa vuoi cambiare?', azione: () => cheCosaCambiare(ctx, prog.id) },
  );

export async function elenco(ctx) {
  const { repo } = ctx;
  const tutte = await repo.listProgramsFull();
  const vive = tutte.filter((p) => !p.archived);
  const arch = tutte.filter((p) => p.archived && !p.eliminata);
  const daRivedere = (await repo.listProposals()).filter((x) => x.status === 'in_revisione').length;
  const versione = (p) => p.versions.find((x) => x.id === p.activeVersionId) || p.versions[p.versions.length - 1];
  const giorni = (v) => giorniTesto([...new Set(v.sessions.flatMap((x) => x.weekdays || []))]) || 'giorni non scelti';
  const modi = [
    ['Crea con la guida', 'Cinque passi, una bozza da modificare: senza AI', 'regola', 'gym', 'guidata'],
    [
      daRivedere ? `Chiedi a Claude · ${daRivedere} da rivedere` : 'Chiedi a Claude',
      'Una proposta basata sui tuoi dati, che approvi tu',
      'lampadina',
      'ultimate',
      'claude',
    ],
    ['Scrivila a mano', 'Sedute ed esercizi scelti da te', 'matita', null, 'nuova'],
    ['Importa dal testo', 'Incolla il testo di una scheda', 'carica', null, 'importa'],
  ];
  const nuova = () =>
    ctx.scegli(
      'Nuova scheda',
      modi.map(([etichetta, , icona, , h]) => ({ etichetta, icona, fn: () => ctx.vai(`#/schede/${h}`) })),
    );
  const cur = vive.find((p) => p.isCurrent);
  const blocchi = [];
  if (daRivedere)
    blocchi.push(
      B.lista({
        icona: 'lampadina',
        tinta: 'ultimate',
        titolo: `${daRivedere} ${daRivedere === 1 ? 'proposta' : 'proposte'} di Claude da rivedere`,
        azione: () => ctx.vai('#/schede/claude'),
      }),
    );
  if (cur) {
    const v = versione(cur);
    const pr = await prossima(repo, cur, v);
    const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
    const tempi = await repo.tempi();
    // qui la scheda e la prossima seduta; tutte le sedute, l'andamento e le modifiche stanno nel dettaglio
    const s = v.sessions.find((x) => x.id === pr.id) || v.sessions[0];
    blocchi.push(
      B.sezione(
        'Scheda attuale',
        {},
        {
          ...B.lista(
            {
              icona: 'schede',
              tinta: 'gym',
              grande: true,
              titolo: cur.name,
              sotto: unisci(nSedute(v), giorni(v)),
              azione: () => ctx.vai(`#/schede/${cur.id}`),
            },
            s
              ? {
                  id: s.id,
                  titolo: s.name,
                  sotto: testoSeduta(s, pr, exMap, tempi).t,
                  comando2: inizia(ctx, cur, v, s, pr),
                  freccia: false,
                  azione: () => ctx.vai(`#/schede/${cur.id}?s=${s.id}`),
                }
              : null,
          ),
          evidenza: true,
        },
      ),
    );
  }
  const altre = vive.filter((p) => p.id !== cur?.id);
  if (altre.length)
    blocchi.push(
      B.sezione(
        cur ? 'Altre schede' : 'Le tue schede',
        {},
        B.lista(
          altre.map((p) => {
            const v = versione(p);
            return {
              id: p.id,
              icona: 'schede',
              tinta: 'gym',
              grande: true,
              titolo: p.name,
              sotto: unisci(nSedute(v), p.conclusa ? `conclusa il ${formatDate(p.conclusa)}` : giorni(v)),
              azione: () => ctx.vai(`#/schede/${p.id}`),
            };
          }),
        ),
      ),
    );
  if (!vive.length)
    blocchi.push(
      B.sezione(
        'Crea la tua prima scheda',
        {},
        B.lista(modi.map(([titolo, sotto, icona, tinta, h]) => ({ id: h, icona, tinta, grande: true, titolo, sotto, azione: () => ctx.vai(`#/schede/${h}`) }))),
        B.testo('Puoi anche allenarti senza scheda, con una seduta libera da Oggi.'),
      ),
    );
  if (arch.length)
    blocchi.push(
      B.apribile(
        'Archiviate',
        { valore: String(arch.length) },
        B.lista(arch.map((p) => ({ id: p.id, titolo: p.name, sotto: 'Archiviata', azione: () => ctx.vai(`#/schede/${p.id}`) }))),
      ),
    );
  blocchi.push(
    B.lista({
      id: 'esercizi',
      icona: 'cerca',
      tinta: 'ultimate',
      titolo: 'Tutti gli esercizi',
      sotto: 'Cerca, impara la tecnica, scegli i preferiti',
      azione: () => ctx.vai('#/esercizi'),
    }),
  );
  return { titolo: 'Schede', tono: 'gym', azioni: [{ icona: 'piu', nome: 'Nuova scheda', azione: nuova }], blocchi };
}

const ORIGINI = {
  manuale: 'creata a mano',
  ai: 'proposta di Claude',
  importata: 'importata',
  progressione: 'variazione motivata',
  ripristino: 'versione ripristinata',
};
export async function dettaglio(ctx, { id, q = {} }) {
  const { repo, stato: st } = ctx;
  const prog = await repo.getProgram(id);
  if (!prog || prog.eliminata) return { titolo: 'Scheda', blocchi: [B.vuoto('info', 'Scheda non trovata', 'Forse è stata eliminata.')] };
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const v = prog.active;
  const [tempi, profilo, workouts] = await Promise.all([repo.tempi(), repo.getProfile(), repo.listWorkouts()]);
  const pr = prog.isCurrent && !prog.archived ? await prossima(repo, prog, v) : null;
  st.v ??= 'sedute';
  st.aperte ??= [v.sessions.find((x) => x.id === q.s)?.id || pr?.id || v.sessions[0]?.id];
  const sue = workouts.filter((w) => w.source?.programId === prog.id && w.status !== 'annullata');
  const an = prog.archived ? null : await analisiScheda(ctx, prog, v, exMap);
  const impostaAttuale = async () => {
    const altra = (await repo.listProgramsFull()).find((x) => x.isCurrent && !x.archived && x.id !== prog.id);
    if (altra && !(await primaDelCambio(ctx, altra, prog))) return;
    await repo.setCurrentProgram(prog.id);
    ctx.avviso('Impostata come scheda attuale');
    ctx.render();
  };
  // i carichi di oggi per ogni esercizio, gli stessi che si trovano iniziando la seduta
  const carichi = new Map(
    prog.archived
      ? []
      : (
          await Promise.all(
            v.sessions
              .filter((s) => s.exercises.length)
              .map((s) => anteprimaObiettivi(repo, { programId: prog.id, versionId: v.id, sessionId: s.id, quanti: Infinity }).catch(() => [])),
          )
        )
          .flat()
          .map((x) => [x.plan.id, testoObiettivo(x)]),
  );
  const seduta = (s) => {
    const { d, t } = testoSeduta(s, pr, exMap, tempi);
    const sup = etichetteSuperset(s.exercises);
    const min = Number(profilo.minutiSeduta) || null;
    const recenti = sue
      .filter((w) => w.status === 'completata' && w.source?.versionId === v.id && w.source?.sessionId === s.id && w.durationMin > 0 && !w.adattamento)
      .slice(0, 3);
    return B.apribile(
      s.name,
      {
        sotto: t,
        aperto: st.aperte.includes(s.id),
        onCambio: (si) => {
          st.aperte = si ? [...st.aperte, s.id] : st.aperte.filter((x) => x !== s.id);
        },
      },
      prog.archived || !s.exercises.length
        ? null
        : (() => {
            const c = inizia(ctx, prog, v, s, pr);
            return B.bottone('Inizia', c.azione, { icona: 'play', nome: c.nome, stile: c.pieno ? 'principale' : 'secondario' });
          })(),
      B.lista(
        s.exercises.map((pe, i) => {
          const ex = exMap.get(pe.exerciseId);
          return {
            id: pe.id,
            mini: miniatura(ex),
            titolo: ex?.name || pe.exerciseId,
            sotto: unisci(sup[i]?.etichetta, describePlan({ ...pe, abbinato: false }, ex?.measure)),
            nota: pe.intent || null,
            valore: carichi.get(pe.id) || null,
            freccia: false,
            posto: sup[i]?.posto,
            azione: ex ? () => infoEsercizio(ctx, ex) : null,
          };
        }),
      ) || B.testo('Nessun esercizio', 'secondario'),
      d
        ? {
            ...B.testo(min && d.secondi > min * 60 ? `Durata stimata oltre i tuoi ${min} minuti` : 'Come si arriva alla durata'),
            titolo: 'Durata stimata',
            info: [
              `Riscaldamento: ${d.riscaldamentoMin} min`,
              ...d.blocchi.map((b) => `${b.nomi.join(' + ')}: ${b.secondi < 60 ? `${Math.round(b.secondi)} s` : `≈ ${Math.round(b.secondi / 60)} min`}`),
              d.cambiMin ? `Cambi di esercizio: ≈ ${d.cambiMin} min` : null,
              recenti.length ? `Durate registrate di recente: ${recenti.map((w) => w.durationMin).join(' · ')} min` : null,
              tempi.nota,
              NOTA_DURATA,
            ].filter(Boolean),
          }
        : null,
    );
  };
  const viste = {
    sedute: () => [
      prog.archived || prog.isCurrent
        ? null
        : B.scheda(
            B.testo(
              `${prog.conclusa ? `Conclusa il ${formatDate(prog.conclusa)}. ` : ''}Impostandola come attuale, le sue sedute diventano quelle proposte in Oggi e nel calendario.`,
              'corpo',
            ),
            B.principale('Imposta come attuale', impostaAttuale),
          ),
      v.note ? B.avviso('info', v.note) : null,
      B.sezione('Sedute', {}, v.sessions.map(seduta)),
      !prog.archived && prog.isCurrent
        ? B.lista(
            rigaDurata(
              ctx,
              prog,
              v.sessions.some((x) => x.weekdays?.length),
            ),
          )
        : null,
    ],
    analisi: () => an?.blocchi || [],
    storia: () => [
      prog.versions.length > 1
        ? B.sezione(
            'Versioni',
            { info: 'Le sedute già registrate restano legate alla versione con cui sono state svolte.' },
            B.lista(
              [...prog.versions].reverse().map((x) => ({
                id: x.id,
                titolo: `Versione ${x.number}${x.id === v.id ? ' · attiva' : ''}`,
                sotto: unisci(
                  formatDate(x.createdAt.slice(0, 10)),
                  nSedute(x),
                  ORIGINI[x.origin] || x.origin,
                  x.changeLog?.length ? (x.changeLog.length === 1 ? '1 variazione motivata' : `${x.changeLog.length} variazioni motivate`) : null,
                ),
                azione: () =>
                  ctx.foglio((c) => ({
                    ...B.barra(`Versione ${x.number}`),
                    blocchi: [
                      x.changeLog?.length
                        ? B.lista(x.changeLog.map((k) => ({ titolo: testoVariazione(k, exMap), sotto: `${formatDate(k.at.slice(0, 10))} · ${k.motivo}` })))
                        : null,
                      B.lista(
                        x.sessions.map((s) => ({
                          id: s.id,
                          titolo: s.name,
                          sotto: s.exercises.map((pe) => `${exMap.get(pe.exerciseId)?.name || pe.exerciseId} ${pe.sets}×`).join(' · '),
                        })),
                      ),
                      x.id === v.id || prog.archived
                        ? null
                        : B.bottone(
                            'Torna a questa versione',
                            async () => {
                              const n = await repo.ripristinaVersione(prog.id, x.id);
                              await c.chiudi(true);
                              if (n) ctx.avviso(`Sei tornato alla versione ${x.number}`, { fn: () => repo.annullaVersione(prog.id, n.id, v.id) });
                              return ctx.render();
                            },
                            { icona: 'ripristina' },
                          ),
                      B.testo('Le altre versioni e le sedute già svolte non si toccano.'),
                    ],
                  })),
              })),
            ),
          )
        : B.testo(
            `Versione ${v.number}, creata il ${formatDate(v.createdAt.slice(0, 10))} (${ORIGINI[v.origin] || v.origin}). Quando modifichi una scheda già usata, nasce una versione nuova.`,
          ),
      B.lista({
        icona: 'copia',
        titolo: 'Duplica scheda',
        freccia: false,
        azione: async () => {
          const nomi = (await repo.listPrograms({ withArchived: true })).map((x) => x.name);
          const { program } = await repo.createProgram({
            name: nomeCopia(prog.name, nomi),
            goal: prog.goal,
            sessions: v.sessions.map((s) => duplicaSeduta(s, s.name, { giorni: true })),
          });
          ctx.avviso('Copia creata: non è la scheda attuale');
          ctx.vai(`#/schede/${program.id}`);
        },
      }),
      B.lista(
        prog.archived
          ? {
              icona: 'cestino',
              titolo: 'Elimina scheda',
              pericolo: true,
              freccia: false,
              azione: async () => {
                if (
                  !(await ctx.chiedi({
                    titolo: `Eliminare «${prog.name}»?`,
                    testo:
                      "Le sedute svolte, i carichi, i record, i test e i progressi restano com'erano. Si elimina la scheda con le sue note e motivazioni. Resta solo una traccia minima (giorni e serie previste) perché calendario, costanza e volume delle settimane passate restano uguali. Potrai annullare subito dopo.",
                    ok: 'Elimina',
                    pericolo: true,
                  }))
                )
                  return;
                const o = await repo.eliminaScheda(prog.id);
                ctx.indietro();
                if (o) ctx.avviso('Scheda eliminata', { fn: () => repo.ripristinaEliminata(o) });
              },
            }
          : {
              icona: 'archivio',
              titolo: 'Archivia scheda',
              pericolo: true,
              freccia: false,
              azione: async () => {
                if (
                  !(await ctx.chiedi({
                    titolo: 'Archiviare la scheda?',
                    testo: 'Non viene cancellata e lo storico resta intatto. Le sedute previste si fermano a ieri. Potrai ripristinarla.',
                    ok: 'Archivia',
                    pericolo: true,
                  }))
                )
                  return;
                await repo.archiveProgram(prog.id);
                ctx.indietro();
              },
            },
      ),
    ],
  };
  if (st.v === 'analisi' && !an) st.v = 'sedute';
  return {
    titolo: prog.name,
    sotto: prog.goal || `Versione ${v.number}`,
    tono: 'gym',
    azioni: prog.archived ? [] : [{ testo: 'Modifica', azione: () => ctx.vai(`#/schede/${prog.id}/modifica`) }],
    blocchi: [
      prog.archived
        ? B.avviso('archivio', 'Scheda archiviata. Lo storico delle sedute resta intatto.', {
            tono: 'attenzione',
            bottoni: [
              B.bottone(
                'Ripristina',
                async () => {
                  await repo.archiveProgram(prog.id, false);
                  ctx.render();
                },
                { piccolo: true },
              ),
            ],
          })
        : null,
      B.segmenti(
        [['sedute', 'Sedute'], ...(an ? [['analisi', an.importanti ? `Analisi · ${an.importanti}` : 'Analisi']] : []), ['storia', 'Storia']],
        st.v,
        (x) => {
          st.v = x;
          ctx.render();
        },
        'Vista della scheda',
      ),
      st.v !== 'sedute'
        ? null
        : prog.archived
          ? sue.length
            ? B.lista({ icona: 'tendenza', tinta: 'gym', titolo: "Com'è andata", azione: () => ctx.vai(`#/schede/${prog.id}/resoconto`) })
            : null
          : comandiScheda(ctx, prog, sue.length > 0),
      ...viste[st.v](),
    ],
  };
}
