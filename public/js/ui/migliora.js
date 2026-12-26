// «Migliora questa scheda» (0.64): le stesse sedute, al massimo pochi cambi (core/migliora.js). In vista il titolo e il motivo di ogni
// cambio con il suo interruttore; «Che cosa sposta» si apre con un tocco. Nasce una versione nuova e «Annulla» la toglie.
import { h } from './dom.js';
import { openSheet, sheetBar, section, list, cell, switchEl, toast, apribile, askConfirm } from './kit.js';
import { undoToast } from './comuni.js';
import { ricorda } from './memoria.js';
import { chiaviAccettate, AVVISO_PREFERENZA } from '../core/memoria.js';
import { miglioraScheda } from '../core/migliora.js';
import { applicaVariazioni } from '../core/progressione.js';
import { controlliProgramma } from '../core/qualitaProgramma.js';
import { volumeSostenuto } from '../core/sostenuto.js';
import { gareVicine } from '../core/fase.js';
import { dateStr } from '../core/dates.js';

export async function apriMigliora(ctx, id) {
  const { repo } = ctx;
  const [prog, workouts, esercizi, profilo, settings, events, tempi] = await Promise.all([repo.getProgram(id), repo.listWorkouts(), repo.listExercises({ withArchived: true }), repo.getProfile(), repo.getSettings(), repo.listEvents(), repo.tempi()]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const oggi = dateStr();
  const misure = { ritmo: tempi.ritmo, oggi, gare: gareVicine(events, oggi), sostenuto: volumeSostenuto(workouts, exMap, oggi) };
  const { cambi, altri, nota } = miglioraScheda({ program: prog, exMap, workouts, profilo, events, settings, oggi, misure });
  const accesi = new Set(cambi.map((x) => x.id));
  openSheet((close, cancel) => {
    const salva = async () => {
      const scelti = cambi.filter((x) => accesi.has(x.id));
      if (!scelti.length) { close(); return; }
      const res = applicaVariazioni(prog.active, scelti.flatMap((x) => x.variazioni), exMap, new Date().toISOString());
      if (!res.ok) { toast(res.errors[0]); return; }
      // spegnendo un cambio gli altri possono non bastarsi più: si ricontrolla ciò che nasce davvero
      const controlla = (sessions) => controlliProgramma({ version: { ...prog.active, sessions }, exMap, profile: profilo, ignorati: prog.controlliIgnorati || [], recuperoPredefinito: settings.restDefaultSec, misure }).filter((c) => c.livello !== 'suggerimento');
      const prima = new Set(controlla(prog.active.sessions).map((c) => c.id));
      const nuovo = scelti.length < cambi.length ? controlla(res.sessions).find((c) => !prima.has(c.id)) : null;
      if (nuovo && !(await askConfirm({ title: 'Applicare comunque?', text: `Dopo i cambi: ${nuovo.testo}`, ok: 'Applica' }))) return;
      const v = await repo.saveProgramVersion(prog.id, { sessions: res.sessions, note: 'Scheda migliorata', origin: 'progressione', changeLog: res.changeLog });
      const { nuove, annulla } = await ricorda(ctx, { accettate: chiaviAccettate(scelti.flatMap((x) => x.variazioni), (peId) => prog.active.sessions.flatMap((s) => s.exercises).find((x) => x.id === peId)?.exerciseId), rifiutate: cambi.filter((x) => !accesi.has(x.id)).map((x) => x.rifiuto) }, { avvisa: false });
      close();
      undoToast(`Versione ${v.number} creata${nuove.length ? `. ${AVVISO_PREFERENZA}` : ''}`, async () => { const ok = await repo.annullaVersione(prog.id, v.id, prog.active.id); if (ok) await annulla(); toast(ok ? 'La scheda è quella di prima' : 'È già stata usata: torna indietro da Storia'); ctx.render(); });
      ctx.render();
    };
    return h('div', null, cambi.length ? sheetBar('Migliora la scheda', { onCancel: cancel, onDone: salva, doneLabel: 'Applica' }) : sheetBar('Migliora la scheda', { onClose: close }),
      cambi.length ? section(cambi.length === 1 ? 'Un cambio' : `${cambi.length} cambi`, { info: 'Sedute, giorni e lavori principali restano. Ogni cambio è stato provato sulla scheda: risolve ciò che dice, non allunga le sedute oltre il tuo tempo e non apre problemi nuovi. Spegni ciò che non ti convince.' },
        ...cambi.map((x) => h('div', { class: 'mt-2' },
          list(cell({ title: x.titolo, sub: x.perche, chevron: false, right: switchEl(true, (on) => { if (on) accesi.add(x.id); else accesi.delete(x.id); }, x.titolo) })),
          apribile('Che cosa sposta', () => list(...x.effetti.map((t) => { const [a, b] = t.split(': '); return cell({ title: a, sub: b, chevron: false }); }), cell({ title: 'Dati usati', sub: x.dati, chevron: false }), cell({ title: 'Affidabilità', value: x.affidabilita, chevron: false })))))) : null,
      altri ? h('p', { class: 'foot mt-3' }, `Ci sarebbe altro (${altri}): dopo qualche settimana riguardiamo. Pochi cambi per volta fanno capire che cosa funziona.`) : null,
      nota ? h('div', { class: 'card muted mt-3' }, nota) : null);
  }, { label: 'Migliora la scheda' });
}
