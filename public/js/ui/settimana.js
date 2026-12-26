// «Questa settimana è diversa»: si toccano i giorni in cui ci si può allenare e il tempo che si ha, si legge che cosa cambia e si
// applica. La scheda non si tocca (core/settimana.js); si torna indietro con un tocco.
import { h, replace } from './dom.js';
import { section, list, cell, notice, openSheet, sheetBar, segmented, toast } from './kit.js';
import { loadData, planFor } from './azioni.js';
import { pianificaSettimana, baseSettimana, contestoSettimana } from '../core/settimana.js';
import { settimanaDel } from '../core/pianificazione.js';
import { durataSeduta } from '../core/durata.js';
import { livelloAtleta } from '../core/prescrizione.js';
import { sportDiCampo, SPORT_DA_TESTO } from '../core/obiettivi.js';
import { dateStr, addDays, weekStart, isoWeekday, formatDate, GIORNI_BREVI, GIORNI_NOMI, capitalize } from '../core/dates.js';

const MINUTI = [[null, 'Come sempre'], [60, '60 min'], [45, '45 min'], [30, '30 min']];
const versioneAttiva = (prog) => prog.versions.find((v) => v.id === prog.activeVersionId) || prog.versions[prog.versions.length - 1];
export const schedaAttuale = (data) => data.programs.find((x) => x.isCurrent && !x.archived) || null;

const nomeEsercizi = (s, exMap) => s.exercises.map((pe) => `${pe.abbinato ? '+ ' : ''}${exMap.get(pe.exerciseId)?.name || 'Esercizio'} ${pe.sets}×`).join(' · ');

export async function apriSettimana(ctx, { leggera: chiestaLeggera = false } = {}) {
  const { repo } = ctx;
  const today = dateStr();
  const [data, esercizi] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true })]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const prog = schedaAttuale(data);
  if (!prog) { toast('Serve una scheda attuale.'); return; }
  const version = versioneAttiva(prog);
  // si riparte sempre dalla scheda, non dalla modifica già fatta: rifarla due volte non toglie il doppio
  const senza = { ...data, programs: data.programs.map((x) => (x.id === prog.id ? { ...x, settimane: (x.settimane || []).filter((s) => s.weekStart < weekStart(today)) } : x)) };
  const base = (inizio) => baseSettimana({ version, items: planFor(senza, weekStart(inizio), addDays(weekStart(inizio), 6), today).items.filter((o) => o.programId === prog.id), today, inizio, svolte: data.workouts.filter((w) => w.source?.programId === prog.id && ['completata', 'parziale', 'in_corso'].includes(w.status) && weekStart(w.date) === weekStart(inizio)).map((w) => w.source.sessionId) });
  const questa = base(today);
  const prossima = base(addDays(weekStart(today), 7));
  const st = { quale: questa.giorni.length && questa.rimaste ? 'questa' : 'prossima', minuti: null, date: null, leggera: null };

  openSheet((close, cancel) => {
    const corpo = h('div');
    let piano = null;
    const dati = () => (st.quale === 'questa' ? questa : prossima);
    const salva = async () => {
      const b = dati();
      if (!st.date.length) { toast('Scegli almeno un giorno, oppure segna le sedute come saltate.'); return; }
      if (piano.uguale) { toast('Così è uguale alla scheda: non c\'è niente da cambiare.'); return; }
      const rec = await repo.salvaSettimana({ programId: prog.id, versionId: version.id, weekStart: b.weekStart, dal: b.dal, sostituite: b.sostituite, sessions: piano.sessions, cambi: piano.cambi, scelte: { minuti: st.minuti, leggera: st.leggera } });
      close();
      toast(st.quale === 'questa' ? 'Settimana modificata. La scheda resta com\'è.' : 'Prossima settimana modificata. La scheda resta com\'è.', { action: { label: 'Annulla', fn: async () => { await repo.annullaSettimana(rec.id); ctx.render(); } } });
      ctx.render();
    };
    const disegna = () => {
      const b = dati();
      st.date ||= b.proposti.length ? [...b.proposti] : [];
      const contesto = contestoSettimana({ date: st.date.length ? st.date : b.giorni, eventi: data.events, workouts: data.workouts });
      st.leggera ??= chiestaLeggera || contesto.leggera;
      piano = pianificaSettimana({ version, exMap, date: st.date, escluse: b.escluse, minuti: st.minuti, leggera: st.leggera, eventi: data.events, workouts: data.workouts, principiante: livelloAtleta(data.profile) === 'principiante', gioca: sportDiCampo(SPORT_DA_TESTO[data.profile.sport]), campo: data.profile.giorniCampo || [], ritmo: data.tempi.ritmo });
      const giorni = h('div', { class: 'daypick', role: 'group', 'aria-label': 'Giorni in cui puoi allenarti' }, b.giorni.map((d) => h('button', { type: 'button', 'aria-pressed': String(st.date.includes(d)), 'aria-label': formatDate(d, { weekday: true }), onClick: () => {
        st.date = st.date.includes(d) ? st.date.filter((x) => x !== d) : [...st.date, d].sort(); disegna();
      } }, GIORNI_BREVI[isoWeekday(d) - 1])));
      replace(corpo,
        questa.giorni.length && questa.rimaste ? h('div', { class: 'mt-2' }, segmented([['questa', 'Questa settimana'], ['prossima', 'La prossima']], st.quale, (v) => { Object.assign(st, { quale: v, date: null, leggera: null }); disegna(); }, 'Quale settimana')) : h('p', { class: 'muted' }, 'Per questa settimana non resta niente da cambiare: vale per la prossima.'),
        section('In quali giorni riesci?', {}, h('div', { class: 'card' }, giorni,
          b.perse.length ? h('p', { class: 'foot mt-2' }, `Senza esito: ${b.perse.join(', ')}. Rientra solo ciò che serve, non si recupera tutto.`) : null)),
        section('Quanto tempo hai per seduta?', {}, segmented(MINUTI, st.minuti, (v) => { st.minuti = v; disegna(); }, 'Minuti per seduta')),
        section('Quanto lavoro?', { info: 'Più leggera: circa metà delle serie, con gli stessi carichi. È utile prima di un torneo o quando più segnali dicono che sei stanco. Non è un obbligo.' },
          segmented([[false, 'Come sempre'], [true, 'Più leggera']], st.leggera, (v) => { st.leggera = v; disegna(); }, 'Quanto lavoro'),
          contesto.perche ? h('p', { class: 'foot mt-2' }, contesto.perche) : null),
        st.date.length ? section('La tua settimana', {}, list(...piano.sessions.map((s) => cell({ title: `${capitalize(GIORNI_NOMI[s.weekdays[0] - 1])} · ${s.name}`, sub: nomeEsercizi(s, exMap), value: `${durataSeduta(s, exMap, data.tempi).minuti} min`, chevron: false })))) : notice('info', 'Scegli almeno un giorno.'),
        st.date.length ? section('Che cosa cambia', {}, h('div', { class: 'card' }, piano.uguale ? h('p', { class: 'muted' }, 'Niente: è la tua scheda.') : h('ul', { class: 'pl-4 elenco-cambi' }, piano.cambi.map((c) => h('li', null, c))))) : null,
        h('p', { class: 'foot mt-3' }, 'Vale solo per questi giorni: lunedì torna la scheda. Le sedute già fatte non cambiano.'));
    };
    disegna();
    return h('div', null, sheetBar('Settimana diversa', { onCancel: cancel, onDone: salva, doneLabel: 'Applica' }), corpo);
  }, { label: 'Questa settimana è diversa' });
}

// La riga che ricorda la modifica in corso (Oggi, Calendario): un tocco la spiega e permette di tornare alla scheda.
export function rigaSettimana(ctx, data, date = dateStr()) {
  const prog = schedaAttuale(data);
  const s = prog ? settimanaDel(prog, date) : null;
  if (!s) return null;
  return cell({ icon: 'calendario', tint: 't-gym', title: 'Settimana modificata', sub: `${s.sessions.length === 1 ? 'Una seduta' : `${s.sessions.length} sedute`}, poi torna la scheda`, onClick: () => openSheet((close) => h('div', null,
    sheetBar('Settimana modificata', { onClose: close }),
    h('div', { class: 'card' }, h('ul', { class: 'pl-4 elenco-cambi' }, s.cambi.map((c) => h('li', null, c)))),
    section(null, {}, list(
      cell({ icon: 'regola', tint: 't-gray', title: 'Cambia ancora', onClick: () => { close(); apriSettimana(ctx); } }),
      cell({ icon: 'ripristina', tint: 't-gray', title: 'Torna alla scheda', sub: 'Le sedute già fatte restano', chevron: false, onClick: async () => {
        await ctx.repo.annullaSettimana(s.id); close();
        toast('Tornata la scheda', { action: { label: 'Annulla', fn: async () => { await ctx.repo.annullaSettimana(s.id, false); ctx.render(); } } });
        ctx.render();
      } })))), { label: 'Settimana modificata' }) });
}
