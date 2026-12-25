// Il recupero resta visibile anche fuori dalla seduta: se si va a guardare il calendario o i progressi mentre il timer
// corre, una piccola pillola in basso mostra il tempo e riporta alla seduta con un tocco.
import { h } from './dom.js';
import { anello } from './anelli.js';

let stato = null; // {workoutId, endsAt, durationSec, nome}
let tick = null;
let rotta = '';
let ascolta = false;

const mm = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function disegna() {
  let el = document.getElementById('restmini');
  const sulSeduta = stato && rotta === `seduta/${stato.workoutId}`;
  const left = stato ? Date.parse(stato.endsAt) - Date.now() : 0;
  // finito da più di un minuto, o già sulla seduta (che ha il suo timer): niente pillola
  if (!stato || sulSeduta || left < -60000) {
    el?.remove();
    document.body.classList.remove('has-restmini');
    clearInterval(tick); tick = null;
    if (stato && left < -60000) stato = null;
    return;
  }
  if (!el) {
    el = h('a', { id: 'restmini', class: 'restmini', href: `#/seduta/${stato.workoutId}`, 'aria-label': 'Torna alla seduta' }, h('span', { class: 'giro' }, anello(1, { spesso: 13 })), h('span', { class: 'lab' }), h('span', { class: 'time num' }));
    document.body.append(el);
  }
  el.setAttribute('href', `#/seduta/${stato.workoutId}`);
  el.classList.toggle('done', left <= 0);
  el.querySelector('.anello').imposta(left > 0 && stato.durationSec ? left / (stato.durationSec * 1000) : 1);
  el.querySelector('.lab').textContent = left > 0 ? `Recupero · ${stato.nome}` : `Recupero finito · ${stato.nome}`;
  el.querySelector('.time').textContent = left > 0 ? mm(left) : `+${mm(-left)}`;
  document.body.classList.add('has-restmini');
  if (!tick) tick = setInterval(disegna, 500);
}

export const restMini = {
  imposta(s) { stato = s && s.endsAt ? s : null; disegna(); },
  aggiorna(key) { rotta = key; disegna(); },
  // all'avvio: se una seduta in corso ha un recupero attivo (per esempio dopo aver chiuso e riaperto l'app)
  async avvia(app) {
    // Al ritorno in primo piano (schermo sbloccato, cambio di app) la pillola si ricalcola subito dagli orari, senza aspettare il
    // prossimo giro. Si registra una volta sola all'avvio (qui, non all'importazione del modulo, che si prova anche da Node).
    if (!ascolta) {
      ascolta = true;
      document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') disegna(); });
      window.addEventListener('pageshow', () => disegna());
    }
    try {
      const w = (await app.repo.listWorkouts()).find((x) => x.status === 'in_corso' && x.rest?.endsAt);
      if (w && !stato) this.imposta({ workoutId: w.id, endsAt: w.rest.endsAt, durationSec: w.rest.durationSec, nome: w.name });
    } catch { /* è solo un aiuto */ }
  },
};
