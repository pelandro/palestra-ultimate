// Creazione guidata di una scheda (facoltativa): quattro scelte, poi un'anteprima con il perché delle scelte e i controlli di
// qualità. Niente si salva qui: «Apri nell'editor» porta la bozza nell'editor normale, dove si cambia tutto e si salva.
// Le scelte partono dal profilo ma non lo modificano.
import { h, icon, page, section, segmented, groupF, cardHead } from './kit.js';
import { replace } from './dom.js';
import { generaBozza } from '../core/generatore.js';
import { PRIORITA, PRIORITA_MAX } from '../core/profile.js';
import { GIORNI_BREVI, GIORNI_NOMI } from '../core/dates.js';
import { describePlan } from '../core/programs.js';
import { durataSeduta, NOTA_DURATA } from '../core/durata.js';
import { elencoControlli } from './controlli.js';
import { apriBozza } from './schede.js';

const MINUTI = [[45, '45′'], [60, '60′'], [75, '75′'], [90, '90′']];

export async function view(ctx) {
  const { repo, go } = ctx;
  const profilo = await repo.getProfile();
  const esercizi = await repo.listExercises();
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const vicino = (v, lista) => lista.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  const scelte = {
    sedute: Math.min(4, Math.max(1, Number(profilo.giorniSettimana) || 2)),
    minuti: profilo.minutiSeduta ? vicino(Number(profilo.minutiSeduta), MINUTI.map((m) => m[0])) : 60,
    priorita: [...(profilo.priorita || [])].slice(0, PRIORITA_MAX),
    giorni: [],
  };
  const anteprima = h('div');
  let risultato = null;

  const mancanti = [!profilo.esperienzaPalestra && 'esperienza in palestra', !(profilo.attrezzatura || []).length && 'attrezzatura'].filter(Boolean);

  const prioritaBox = h('div', { class: 'checks', role: 'group', 'aria-label': 'Priorità' });
  const disegnaPriorita = () => {
    const pieno = scelte.priorita.length >= PRIORITA_MAX;
    prioritaBox.replaceChildren(...Object.entries(PRIORITA).map(([k, v]) => {
      const attivo = scelte.priorita.includes(k);
      return h('label', null, h('input', { type: 'checkbox', checked: attivo, disabled: pieno && !attivo, onChange: (e) => { scelte.priorita = e.target.checked ? [...scelte.priorita, k] : scelte.priorita.filter((x) => x !== k); disegnaPriorita(); azzera(); } }), v);
    }));
  };
  const giorniBox = h('div', { class: 'daypick', role: 'group', 'aria-label': 'Giorni disponibili' });
  const disegnaGiorni = () => giorniBox.replaceChildren(...GIORNI_BREVI.map((g, gi) => {
    const wd = gi + 1;
    const attivo = scelte.giorni.includes(wd);
    const partita = (profilo.giorniPartita || []).includes(wd);
    return h('button', { type: 'button', 'aria-pressed': String(attivo), 'aria-label': `${GIORNI_NOMI[gi]}${partita ? ' (giorno di partita)' : ''}`, onClick: () => { scelte.giorni = attivo ? scelte.giorni.filter((x) => x !== wd) : [...scelte.giorni, wd].sort((a, b) => a - b); disegnaGiorni(); azzera(); } }, g);
  }));
  disegnaPriorita(); disegnaGiorni();

  function azzera() { if (risultato) { risultato = null; replace(anteprima); } }

  function mostra() {
    risultato = generaBozza({ profilo, esercizi, opzioni: { ...scelte } });
    const { draft, spiegazione, controlli } = risultato;
    replace(anteprima,
      section('Bozza', {},
        ...draft.sessions.map((s) => h('div', { class: 'card' },
          cardHead('schede', s.name, { when: [s.weekdays?.length ? GIORNI_NOMI[s.weekdays[0] - 1] : 'giorno da scegliere', `~${durataSeduta(s, exMap).minuti} min`].join(' · ') }),
          h('ol', { class: 'mt-2 pl-4' }, s.exercises.map((pe) => {
            const ex = exMap.get(pe.exerciseId);
            return h('li', { class: 'mb-1' }, h('span', { class: 'fw-6' }, ex?.name || pe.exerciseId), h('span', { class: 'foot num' }, ` · ${describePlan(pe, ex?.measure)}`));
          })))),
        groupF(NOTA_DURATA)),
      section('Perché così', {}, h('div', { class: 'card' }, h('ul', { class: 'pl-4' }, spiegazione.map((t) => h('li', { class: 'mb-1 foot' }, t))),
        h('p', { class: 'fs-cap muted mt-2' }, 'Modelli di seduta e distribuzione sono scelte dell\'app basate sul documento di partenza, non una scheda personale definitiva: controlla, cambia e decidi tu.'))),
      section('Controlli', {}, elencoControlli(controlli)),
      h('button', { class: 'btn primary block mt-4', onClick: () => { apriBozza(risultato); go('#/schede/nuova'); } }, icon('matita'), 'Apri nell\'editor'),
      groupF('Nell\'editor la bozza non è ancora salvata: puoi cambiare esercizi, serie, giorni e nome prima di salvarla.'));
    anteprima.querySelector('.sec')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  return page({ title: 'Crea con la guida', large: false, back: { href: '#/schede', label: 'Schede' } },
    h('p', { class: 'foot mt-2' }, 'Quattro scelte per una bozza di scheda. Parte dal tuo profilo (esperienza, attrezzatura, esercizi da evitare, giorni di partita), ma qui non lo modifichi. Puoi sempre creare una scheda a mano o chiederla a Claude.'),
    mancanti.length ? h('div', { class: 'notice warn mt-3' }, icon('attenzione'), h('div', null, `Nel profilo mancano: ${mancanti.join(' e ')}. La bozza sarà più generica. `, h('a', { href: '#/profilo/dati' }, 'Completa il profilo'))) : null,
    section('1. Sedute a settimana', {}, segmented([[1, '1'], [2, '2'], [3, '3'], [4, '4']], scelte.sedute, (v) => { scelte.sedute = v; azzera(); }, 'Sedute a settimana')),
    section('2. Tempo per seduta', {}, segmented(MINUTI, scelte.minuti, (v) => { scelte.minuti = v; azzera(); }, 'Minuti per seduta'), groupF('Riscaldamento compreso. Se non basta, la bozza toglie prima gli esercizi accessori.')),
    section(`3. Priorità (fino a ${PRIORITA_MAX})`, {}, h('div', { class: 'card' }, prioritaBox), groupF('Facoltative: una priorità aggiunge un esercizio che la allena e una serie in più dove serve.')),
    section('4. Giorni disponibili', {}, h('div', { class: 'card' }, giorniBox), groupF((profilo.giorniPartita || []).length ? 'Facoltativi. Dove possibile si evitano i giorni di partita e quelli prima.' : 'Facoltativi: se non li scegli, li indichi poi nell\'editor.')),
    h('button', { class: 'btn primary block mt-4', onClick: mostra }, 'Mostra la bozza'),
    anteprima);
}
