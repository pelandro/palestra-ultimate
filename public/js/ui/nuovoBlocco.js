// «Nuovo blocco»: la stessa scheda riparte. Si legge che cosa resta, si accendono o spengono i pochi cambi proposti (ognuno con il
// perché) e si sceglie la durata. Nasce una versione nuova solo se qualcosa cambia; carichi e storia seguono gli esercizi.
import { h } from './dom.js';
import { ricorda } from './memoria.js';
import { chiaviAccettate, AVVISO_PREFERENZA } from '../core/memoria.js';
import { openSheet, sheetBar, section, list, cell, segmented, switchEl, toast } from './kit.js';
import { interventiDi } from '../core/contestoDecisione.js';
import { preparaNuovoBlocco } from '../core/nuovoBlocco.js';
import { applicaVariazioni } from '../core/progressione.js';
import { BLOCCHI_SETTIMANE, bloccoValido } from '../core/blocco.js';
import { p } from '../core/parametri.js';
import { dateStr } from '../core/dates.js';

export async function apriNuovoBlocco(ctx, id) {
  const { repo } = ctx;
  const [prog, workouts, esercizi, profilo, settings, events] = await Promise.all([repo.getProgram(id), repo.listWorkouts(), repo.listExercises({ withArchived: true }), repo.getProfile(), repo.getSettings(), repo.listEvents()]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const today = dateStr();
  const { proposte, restano, nota } = preparaNuovoBlocco({
    version: prog.active, programId: prog.id, exMap, workouts, today, interventi: interventiDi(prog),
    attrezzi: profilo.attrezzatura || [], evita: [...(profilo.eserciziEvitati || []), ...esercizi.filter((e) => e.archived).map((e) => e.id)], preferiti: settings.preferiti || [], events, settings,
  });
  const accese = new Set(proposte.map((x) => x.id));
  let settimane = bloccoValido(prog.blocco) ? prog.blocco.settimane : p('blocco.settimanePredefinite');
  openSheet((close, cancel) => {
    const salva = async () => {
      const scelte = proposte.filter((x) => accese.has(x.id));
      let testo = 'Nuovo blocco iniziato: la scheda resta la stessa.';
      if (scelte.length) {
        const res = applicaVariazioni(prog.active, scelte.map((x) => x.variazione), exMap, new Date().toISOString());
        if (!res.ok) { toast(res.errors[0]); return; }
        const v = await repo.saveProgramVersion(prog.id, { sessions: res.sessions, note: 'Nuovo blocco', origin: 'progressione', changeLog: res.changeLog });
        testo = `Nuovo blocco iniziato con la versione ${v.number}. La precedente resta.`;
      }
      await repo.impostaBlocco(prog.id, { settimane, scarico: !!prog.blocco?.scarico, inizio: today }, prog.chiusura?.tipo === 'blocco' ? { chiusura: { tipo: 'blocco' } } : {});
      const { nuove } = await ricorda(ctx, { accettate: chiaviAccettate(scelte.map((x) => x.variazione), (peId) => prog.active.sessions.flatMap((s) => s.exercises).find((x) => x.id === peId)?.exerciseId), rifiutate: proposte.filter((x) => !accese.has(x.id)).map((x) => x.rifiuto) }, { avvisa: false });
      close(); toast(nuove.length ? `${testo} ${AVVISO_PREFERENZA}` : testo); ctx.render();
    };
    return h('div', null, sheetBar('Nuovo blocco', { onCancel: cancel, onDone: salva, doneLabel: 'Inizia' }),
      section('Quanto dura?', {}, segmented(BLOCCHI_SETTIMANE.map((n) => [n, `${n} sett.`]), settimane, (v) => { settimane = v; }, 'Durata del blocco')),
      section('Che cosa cambia', { info: 'Si cambia poco e con un motivo: un esercizio che progredisce resta, anche per mesi. Spegni ciò che non ti convince.' },
        proposte.length ? list(...proposte.map((x) => cell({ title: x.titolo, sub: `${x.seduta} · ${x.perche}`, chevron: false, right: switchEl(true, (on) => { if (on) accese.add(x.id); else accese.delete(x.id); }, x.titolo) })))
          : h('div', { class: 'card muted' }, nota || 'Niente: non ci sono esercizi fermi da cambiare. Riparte la stessa scheda.')),
      restano.length ? section('Che cosa resta', {}, h('div', { class: 'card' }, h('p', null, restano.join(', ')), h('p', { class: 'foot mt-2' }, 'Carichi, note e storia continuano da dove sei.'))) : null);
  }, { label: 'Nuovo blocco' });
}
