// (0.59.0) Una seduta prevista, in un pannello solo: che cosa c'è dentro, quanto dura e tutto ciò che se ne può fare.
// Prima dal Calendario si apriva un menu che non diceva quali esercizi, e in Oggi se ne vedevano due su otto.
import { h, icon, openSheet, sheetBar, list, cell } from './kit.js';
import { formatDate, dateStr, capitalize } from '../core/dates.js';
import { describePlan } from '../core/programs.js';
import { sedutaPrevista } from '../core/pianificazione.js';
import { durataSeduta } from '../core/durata.js';
import { eventTitle } from '../core/eventi.js';
import { faseDelGiorno } from '../core/fase.js';
import { statoBlocco } from '../core/blocco.js';
import { contestoSettimana } from '../core/settimana.js';
import { tenutaGara } from '../core/tenuteProposte.js';
import { obiettivoAttuale, prefissoObiettivo, suffissoObiettivo } from '../core/obiettivoSerie.js';
import { anteprimaObiettivi, sedutaAlleggerita, sedutaPochiSalti } from '../data/sessione.js';
import { testoSerie } from './sedutaObiettivo.js';
import { showExercise, etichetteSuperset } from './comuni.js';
import { miniatura } from './mappaMuscoli.js';
import { loadData, openOccurrence, faiOggi, startAt, moveOccurrence, skipOccurrence } from './azioni.js';
import { apriSettimana } from './settimana.js';

// Che cosa cambia oggi per la fase del calendario o del blocco: serie ridotte, salti dimezzati, spinte brevi. Sono scelte offerte, mai applicate
// da sole. `nota`: la riga che dice perché. Vale solo per la seduta di oggi non già modificata.
export function variantiDiOggi({ occ, seduta, data, exMap, today = dateStr() }) {
  if (!seduta || occ.settimana || occ.date !== today) return { varianti: [], nota: null };
  const exs = seduta.exercises || [];
  const fase = faseDelGiorno({ today, events: data.events, workouts: data.workouts });
  const prog = data.programs.find((q) => q.id === occ.programId);
  const blocco = prog ? statoBlocco({ program: prog, today }) : null;
  // prima di una partita di campionato l'invito a ridurre compare solo se l'hai segnata come importante: ogni settimana non si legge più
  const perFase = !!(fase.evento && (['settimana-gara', 'torneo', 'dopo-torneo'].includes(fase.fase) || (fase.fase === 'vigilia-partita' && ['A', 'B'].includes(fase.evento.priorita))));
  // ultima settimana del blocco più leggera (se l'utente l'ha chiesta): si propone di ridurre le serie, la scelta resta sua
  const adatta = perFase || !!blocco?.scarico;
  // con una gara in settimana, anche di campionato, si possono dimezzare solo i salti
  const gara = !adatta ? contestoSettimana({ date: [today], eventi: data.events }).gara : null;
  const ridotta = adatta ? sedutaAlleggerita(seduta, exMap) : gara ? sedutaPochiSalti(seduta, exMap) : null;
  const differenze = ridotta ? ridotta.exercises.flatMap((pe, i) => pe.sets < exs[i].sets
    ? [`${exMap.get(pe.exerciseId)?.name || pe.exerciseId} ${exs[i].sets} → ${pe.sets}`] : []) : [];
  // gara entro pochi giorni: in alternativa, metà dello squat come spinta breve contro i fermi (solo oggi)
  const spinte = tenutaGara({ session: seduta, exMap, events: data.events, today, profile: data.profile });
  const trasforma = (s, m) => tenutaGara({ session: s, exMap: m, events: data.events, today, profile: data.profile })?.session || s;
  const varianti = [
    differenze.length ? { titolo: gara ? 'Dimezza i salti solo oggi' : 'Riduci le serie solo oggi', testo: `${differenze.join(' · ')} serie. Circa ${durataSeduta(ridotta, exMap, data.tempi).minuti} minuti.`, icona: 'regola', alleggerita: gara ? 'salti' : true } : null,
    spinte ? { titolo: 'Spinte brevi al posto di metà squat', testo: spinte.testo, icona: 'cronometro', alleggerita: trasforma } : null,
  ].filter(Boolean);
  const nota = adatta ? (perFase ? `${fase.etichetta} · ${fase.evento.titolo}` : 'Ultima settimana del blocco, più leggera: puoi ridurre le serie.')
    : gara && differenze.length ? `«${eventTitle(gara)}» è vicina: puoi dimezzare i salti, stessa intensità.` : null;
  return { varianti, nota };
}

// L'obiettivo di un esercizio in poche parole («Prova 5 rip · 82,5 kg»), lo stesso che si vede in seduta; null se non c'è ancora un dato.
export function testoObiettivo(x) {
  const o = x.proposta ? obiettivoAttuale(x.proposta) : null;
  return o && o.tipo !== 'prima' && (o.kg || o.reps) ? prefissoObiettivo(o) + testoSerie(o.kg, o.reps) + suffissoObiettivo(o) : null;
}

export async function apriSedutaPrevista(ctx, occ) {
  const { repo } = ctx;
  const today = dateStr();
  const [data, esercizi, obiettivi] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true }),
    anteprimaObiettivi(repo, { programId: occ.programId, versionId: occ.versionId, sessionId: occ.sessionId, settimana: occ.settimana, quanti: Infinity }).catch(() => [])]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const seduta = sedutaPrevista(data.programs, occ);
  const exs = seduta?.exercises || [];
  const sup = etichetteSuperset(exs);
  const perEsercizio = new Map(obiettivi.map((x) => [x.plan.id, testoObiettivo(x)]));
  const { varianti, nota } = variantiDiOggi({ occ, seduta, data, exMap, today });
  const futura = occ.date > today;
  const quando = futura ? 'Falla oggi' : occ.date < today ? 'Registra la seduta svolta' : 'Inizia la seduta';
  openSheet((close) => {
    const fai = (azione) => () => { close(); azione(); };
    return h('div', { class: 'seduta-prevista' }, sheetBar(occ.sessionName, { onClose: close }),
      h('p', { class: 'muted' }, [capitalize(formatDate(occ.date, { weekday: true })), exs.length ? `${exs.length} ${exs.length === 1 ? 'esercizio' : 'esercizi'}` : null, exs.length ? `≈\u00a0${durataSeduta(seduta, exMap, data.tempi).minuti}\u00a0min` : null].filter(Boolean).join(' · ')),
      nota ? h('p', { class: 'foot mt-1' }, nota) : null,
      h('button', { class: 'btn primary block mt-3', onClick: fai(() => (futura ? faiOggi(ctx, occ) : openOccurrence(ctx, occ))) }, icon('play'), quando),
      varianti.length ? h('div', { class: 'list mt-3' }, varianti.map((x) => cell({ icon: x.icona, tint: 't-gray', title: x.titolo, sub: x.testo, onClick: fai(() => startAt(ctx, occ, today, { alleggerita: x.alleggerita })) }))) : null,
      h('div', { class: 'grid2 mt-3' },
        h('button', { class: 'btn gray', 'aria-label': 'Sposta a un altro giorno', onClick: fai(() => moveOccurrence(ctx, occ)) }, icon('sposta'), 'Sposta'),
        h('button', { class: 'btn gray', 'aria-label': 'Salta questa seduta', onClick: fai(() => skipOccurrence(ctx, occ)) }, icon('salta'), 'Salta')),
      exs.length ? h('div', { class: 'mt-4' }, list(...exs.map((pe, i) => {
        const ex = exMap.get(pe.exerciseId);
        const piano = [sup[i]?.etichetta, describePlan({ ...pe, abbinato: false, rpe: null, restSec: null }, ex?.measure)].filter(Boolean).join(' · ');
        return cell({ icon: miniatura(ex), title: ex?.name || pe.exerciseId, sub: piano, value: perEsercizio.get(pe.id) || null, cls: sup[i] ? `ss ss-${sup[i].posto}` : '', onClick: () => ex && showExercise(ex) });
      }))) : null,
      h('div', { class: 'mt-4' }, list(cell({ icon: 'calendario', tint: 't-gray', title: 'Questa settimana è diversa…', sub: 'Meno giorni, meno tempo o una gara', onClick: fai(() => apriSettimana(ctx)) }))));
  }, { label: occ.sessionName });
}
