// Collegamento Garmin (in prova): si inseriscono l'indirizzo del Worker e il token, e si vede quali dati arrivano davvero.
// Nessun dato di Garmin viene salvato e nulla va nel backup. Indirizzo e token restano su questo dispositivo (localStorage, fuori
// dall'archivio che si esporta). La logica è in core/garmin.js.
import { h, icon, page, section, list, cell, notice, groupF, toast, askConfirm } from './kit.js';
import { replace } from './dom.js';
import { normalizzaIndirizzo, validaToken, intervalloProva, messaggioErrore, leggiRisposta, strutturaSenzaValori, GIORNI_PROVA } from '../core/garmin.js';
import { dateStr } from '../core/dates.js';

const CHIAVE = 'pu-garmin-collegamento';
const leggi = () => { try { const v = JSON.parse(localStorage.getItem(CHIAVE) || 'null'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const scrivi = (v) => { try { localStorage.setItem(CHIAVE, JSON.stringify(v)); return true; } catch { return false; } };
const cancella = () => { try { localStorage.removeItem(CHIAVE); } catch { /* facoltativo */ } };

const STATO = {
  ricevuto: ['✓ Ricevuto', 't-gym'],
  errore: ['✕ Errore', 't-danger'],
  'senza-dati': ['– Nessun dato', 't-gray'],
  assente: ['? Non arrivato', 't-gray'],
};

const mostra = (v) => (typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v));
const oraBreve = (iso) => { try { return new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }); } catch { return ''; } };

// Una chiamata al Worker. Restituisce { ok:true, risposta } oppure { ok:false, errore }.
async function sincronizza(config, intervallo) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(`${config.url}/api/garmin/sync`, {
      method: 'POST', cache: 'no-store', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(intervallo),
    });
    if (!r.ok) return { ok: false, errore: messaggioErrore(r.status) };
    let json;
    try { json = await r.json(); } catch { return { ok: false, errore: 'La risposta del Worker non è leggibile.' }; }
    return { ok: true, risposta: json };
  } catch (e) {
    return { ok: false, errore: e?.name === 'AbortError' ? 'Il Worker non ha risposto in tempo.' : 'Non riesco a raggiungere il Worker: controlla l\'indirizzo e la connessione. Se l\'indirizzo è giusto, controlla che APP_ORIGIN nel Worker sia l\'indirizzo esatto di questa app.' };
  } finally { clearTimeout(timer); }
}

function schedaCategoria(c) {
  const [etichetta, cls] = STATO[c.stato];
  const dettaglio = c.stato === 'errore' ? c.errore : c.stato === 'ricevuto' ? `${c.campi.length} campi${c.giorniConErrore ? ` · ${c.giorniConErrore} giorni con errore` : ''}` : c.stato === 'senza-dati' ? 'Garmin non ha restituito valori per questo periodo.' : 'Il Worker non l\'ha restituito.';
  const box = h('div', { hidden: true, class: 'mt-2' },
    c.campi.length ? h('div', { class: 'list' }, ...c.campi.map((k) => cell({ title: k.percorso, sub: `${k.tipo} · in ${k.conValore} su ${k.n}${k.esempio !== null && k.esempio !== undefined ? ` · esempio: ${mostra(k.esempio)}` : ''}`, chevron: false }))) : null);
  const apri = c.campi.length ? h('button', { class: 'btn sm plain pl-0', 'aria-expanded': 'false', onClick: (ev) => { box.hidden = !box.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!box.hidden)); ev.currentTarget.textContent = box.hidden ? 'Mostra i campi' : 'Nascondi i campi'; } }, 'Mostra i campi') : null;
  return h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('h3', null, c.nome), h('span', { class: `tag tagwrap ${cls}` }, etichetta)),
    h('p', { class: 'foot mt-1' }, dettaglio), apri, box);
}

export async function view(ctx) {
  const root = page({ title: 'Collegamento Garmin', back: { href: '#/profilo', label: 'Profilo' } });
  const salvata = leggi();
  const stato = { url: salvata.url || '', token: salvata.token || '' };
  const esito = h('div', { class: 'mt-3' });
  const errore = h('p', { class: 'foot', role: 'alert', style: 'color:var(--danger);min-height:18px' });

  root.append(notice('info', h('span', null, h('b', null, 'In prova. '), 'Questa schermata mostra solo quali dati arrivano da Garmin. Nulla viene salvato nell\'app né nel backup. L\'indirizzo e il token restano su questo dispositivo.')));

  const url = h('input', { type: 'url', inputmode: 'url', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'https://…workers.dev', value: stato.url, 'aria-label': 'Indirizzo del Worker', onInput: (e) => { stato.url = e.target.value; } });
  const token = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'Il token scelto nel Worker', value: stato.token, 'aria-label': 'Token', onInput: (e) => { stato.token = e.target.value; } });
  root.append(section('Collegamento', {},
    h('label', { class: 'field' }, h('span', null, 'Indirizzo del Worker'), url),
    h('label', { class: 'field' }, h('span', null, 'Token'), token), errore,
    h('button', { class: 'btn gray block', onClick: () => { if (controlla()) { toast('Salvato su questo dispositivo'); disegnaStato(); } } }, 'Salva'),
    groupF('Il token non è la chiave Garmin: è la password che hai scelto tu nel Worker (GARMIN_APP_TOKEN).')));

  function controlla() {
    const a = normalizzaIndirizzo(stato.url); const t = validaToken(stato.token);
    errore.textContent = !a.ok ? a.errore : !t.ok ? t.errore : '';
    if (!a.ok || !t.ok) return null;
    const config = { url: a.url, token: t.token, ultimaProva: leggi().ultimaProva || null };
    if (!scrivi(config)) { errore.textContent = 'Non riesco a salvare su questo dispositivo.'; return null; }
    url.value = config.url; stato.url = config.url;
    return config;
  }

  const prova = h('button', { class: 'btn primary block', onClick: async () => {
    const config = controlla(); if (!config) return;
    prova.disabled = true; prova.textContent = 'Scarico…';
    replace(esito);
    const r = await sincronizza(config, intervalloProva(dateStr(), GIORNI_PROVA));
    prova.disabled = false; prova.textContent = `Prova: ultimi ${GIORNI_PROVA} giorni`;
    if (!r.ok) { replace(esito, notice('danger', r.errore)); return; }
    const letta = leggiRisposta(r.risposta);
    if (!letta.ok) { replace(esito, notice('danger', letta.errore)); return; }
    scrivi({ ...config, ultimaProva: new Date().toISOString() });
    disegnaStato();
    const ricevute = letta.categorie.filter((c) => c.stato === 'ricevuto').length;
    replace(esito,
      notice(ricevute ? 'info' : 'warn', ricevute ? `Ricevute ${ricevute} categorie su ${letta.categorie.length}, dal ${letta.da} al ${letta.a}. I valori restano solo su questo schermo.` : 'Nessuna categoria con dati: controlla gli errori qui sotto.'),
      h('div', { class: 'stack mt-3' }, letta.categorie.map(schedaCategoria)),
      h('button', { class: 'btn gray block mt-3', onClick: async () => {
        const testo = JSON.stringify({ da: letta.da, a: letta.a, struttura: Object.fromEntries(letta.categorie.map((c) => [c.id, { stato: c.stato, errore: c.errore, struttura: c.stato === 'ricevuto' ? strutturaSenzaValori(c.valore) : null }])) }, null, 1);
        try { await navigator.clipboard.writeText(testo); toast('Struttura copiata (senza valori)'); } catch { toast('Non riesco a copiare: il browser non lo permette'); }
      } }, icon('copia'), 'Copia la struttura (senza valori)'),
      groupF('La copia contiene solo i nomi dei campi e il loro tipo (numero, testo…), mai i valori: si può incollare in chat senza condividere dati personali.'));
  } }, `Prova: ultimi ${GIORNI_PROVA} giorni`);

  const statoBox = h('div');
  function disegnaStato() {
    const s = leggi();
    replace(statoBox, s.ultimaProva ? h('p', { class: 'foot' }, `Ultima prova: ${oraBreve(s.ultimaProva)}`) : null,
      s.url ? list(cell({ title: 'Scollega', sub: 'Toglie indirizzo e token da questo dispositivo', cls: 'danger', chevron: false, onClick: async () => {
        if (!(await askConfirm({ title: 'Scollegare Garmin?', text: 'Indirizzo e token vengono tolti da questo dispositivo. Il Worker e i dati su Garmin non cambiano.', ok: 'Scollega', danger: true }))) return;
        cancella(); stato.url = ''; stato.token = ''; url.value = ''; token.value = ''; replace(esito); disegnaStato(); toast('Scollegato');
      } })) : null);
  }
  disegnaStato();
  root.append(section('Prova', {}, prova, statoBox, esito));
  root.append(groupF('I dati di salute sono sensibili. Garmin li fornisce solo a te, tramite la tua chiave: non condividere token e indirizzo del Worker.'));
  return root;
}
