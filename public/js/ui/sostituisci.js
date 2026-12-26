// «Sostituisci»: prima il perché (quattro scelte), poi poche alternative con una riga di confronto. Il motivo cambia che cosa si
// conserva (core/sostituzione.js). «Cerca in tutto il catalogo» resta sempre disponibile.
import { h, replace } from './dom.js';
import { openSheet, sheetBar, list, cell, notice, section } from './kit.js';
import { MOTIVI_SOSTITUZIONE, alternativePerMotivo } from '../core/sostituzione.js';
import { pickExercise } from './elencoEsercizi.js';

// Restituisce {ex, motivo} oppure null. `presenti`: ID già nella seduta; `prefer`: ID messi in cima nel catalogo completo;
// `nonProposti`: rifiutati più volte (core/memoria.js), restano solo nel catalogo.
export function scegliSostituto(repo, { ex, esercizi, profilo = {}, presenti = [], preferiti = [], nonProposti = [], prefer = [], motivo = 'occupato', conOccupato = true }) {
  return new Promise((resolve) => {
    let scelto = null;
    let catalogo = false;
    const motivi = MOTIVI_SOSTITUZIONE.filter((m) => conOccupato || m.id !== 'occupato');
    let m = motivi.some((x) => x.id === motivo) ? motivo : motivi[0].id;
    openSheet((close, cancel) => {
      const chips = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Perché lo cambi?' });
      const corpo = h('div');
      const scegli = (e) => { scelto = { ex: e, motivo: m }; close(); };
      const disegna = () => {
        replace(chips, ...motivi.map((x) => h('button', { class: 'chip', 'aria-pressed': String(x.id === m), onClick: () => { m = x.id; disegna(); } }, x.label)));
        const alternative = alternativePerMotivo({ ex, esercizi, motivo: m, attrezzi: profilo.attrezzatura || [], evita: [...(profilo.eserciziEvitati || []), ...nonProposti], presenti, preferiti });
        replace(corpo,
          h('p', { class: 'foot mt-2' }, MOTIVI_SOSTITUZIONE.find((x) => x.id === m).conserva),
          (profilo.eserciziObiettivo || []).includes(ex.id) && m !== 'occupato' ? notice('info', 'È un tuo esercizio obiettivo: la forza cresce soprattutto nel gesto che alleni.') : null,
          section('Alternative', {}, alternative.length ? list(...alternative.map((a) => cell({ title: a.ex.name, sub: a.confronto, chevron: false, onClick: () => scegli(a.ex) }))) : h('p', { class: 'muted' }, m === 'disagio' ? 'Nel catalogo non c\'è un\'alternativa che carichi meno le stesse zone: oggi puoi saltarlo.' : 'Nessuna alternativa chiara per questo motivo.')),
          section(null, {}, list(cell({ icon: 'cerca', tint: 't-gray', title: 'Cerca in tutto il catalogo', onClick: () => { catalogo = true; close(); } }))));
      };
      disegna();
      return h('div', null, sheetBar('Cambia esercizio', { onCancel: cancel }), h('p', { class: 'muted mb-3' }, ex.name), chips, corpo);
    }, {
      label: `Sostituisci ${ex.name}`,
      onClose: async () => {
        if (!catalogo) { resolve(scelto); return; }
        const pick = await pickExercise(repo, { title: 'Sostituisci con…', prefer, exclude: [ex.id] });
        resolve(pick ? { ex: pick, motivo: m } : null);
      },
    });
  });
}
