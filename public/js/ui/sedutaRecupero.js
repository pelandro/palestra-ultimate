// Vista grande del recupero: si apre solo toccando il timer. Tempo in cifre grandi dentro l'anello che si svuota, la serie che viene per intero con i dischi,
// la fatica della serie appena fatta e −15 / +15 / Salta. Fondo pieno (non vetro): si legge da lontano, con il telefono sulla panca.
import { h, openSheet, sheetBar } from './kit.js';
import { anello } from './anelli.js';

// `dati()`: { endsAt, durationSec, prossima: { nome, serie, valori, dischi }, sforzo: { etichetta, opzioni, scelto, scegli } | null }
// oppure null se il recupero non c'è più (la vista si chiude). `clock`: formato del tempo della seduta.
export function apriRecupero({ dati, clock, sposta, salta }) {
  let tick = null;
  let chiudi = null;
  let aggiorna = () => {};
  let titolo = null;
  openSheet((close) => {
    chiudi = close;
    const tempo = h('div', { class: 'rec-tempo num', role: 'timer', 'aria-label': 'Tempo di recupero' });
    const giro = anello(1, { spesso: 6 });
    const prossima = h('div', { class: 'rec-prossima' });
    const cerchio = h('div', { class: 'rec-anello' }, giro, tempo);
    const sforzo = h('div');
    const disegnaTesto = () => {
      const d = dati();
      if (!d) return;
      const p = d.prossima;
      prossima.replaceChildren(...[
        p?.nome ? h('p', { class: 'foot' }, p.serie ? `Poi ${p.nome}, ${p.serie}` : `Poi ${p.nome}`) : null,
        p?.valori ? h('p', { class: 'rec-valori num' }, p.valori) : null,
        p?.dischi ? h('p', { class: 'foot' }, p.dischi) : null,
      ].filter(Boolean));
      sforzo.replaceChildren(...(d.sforzo ? [
        h('div', { class: 'group-h' }, d.sforzo.etichetta),
        h('div', { class: 'rpe', role: 'group', 'aria-label': d.sforzo.etichetta }, d.sforzo.opzioni.map((v) => h('button', {
          'aria-pressed': String(d.sforzo.scelto === v), onClick: () => { d.sforzo.scegli(d.sforzo.scelto === v ? null : v); disegnaTesto(); },
        }, String(v)))),
      ] : []));
    };
    aggiorna = () => {
      const d = dati();
      if (!d) { close(); return; }
      const resta = Date.parse(d.endsAt) - Date.now();
      const tot = (d.durationSec || 0) * 1000;
      giro.imposta(resta > 0 && tot ? resta / tot : 1); // si svuota come il Timer di iPhone; finito, torna intero e cambia colore
      cerchio.classList.toggle('finito', resta <= 0);
      if (titolo) titolo.textContent = resta > 0 ? 'Recupero' : 'Recupero finito';
      tempo.textContent = resta > 0 ? clock(resta) : `+${clock(-resta)}`;
    };
    const barraTitolo = sheetBar('Recupero', { onClose: close });
    titolo = barraTitolo.querySelector('.ttl');
    disegnaTesto();
    aggiorna();
    tick = setInterval(aggiorna, 500);
    return h('div', { class: 'rec' },
      barraTitolo, cerchio, prossima, sforzo,
      h('div', { class: 'row gap-2 rec-azioni' },
        h('button', { class: 'btn gray grow', 'aria-label': 'Togli 15 secondi', onClick: () => { sposta(-15); aggiorna(); } }, '−15'),
        h('button', { class: 'btn gray grow', 'aria-label': 'Aggiungi 15 secondi', onClick: () => { sposta(15); aggiorna(); } }, '+15'),
        h('button', { class: 'btn gray grow', onClick: () => { close(); salta(); } }, 'Salta')));
  }, { label: 'Recupero', classe: 'pieno', onClose: () => clearInterval(tick) });
  return { aggiorna: () => aggiorna(), chiudi: () => chiudi?.() };
}
