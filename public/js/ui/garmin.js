// Collegamento Garmin: si inseriscono l'indirizzo del Worker e il token, si vede quali dati arrivano davvero e si possono salvare nell'app
// (un record per giorno, mostrato nella card «Recupero» di Progressi). Indirizzo e token restano su questo dispositivo (localStorage,
// fuori dall'archivio che si esporta); i dati dei giorni salvati sì, sono nel backup come il resto. La logica è in core/garmin.js.
import { h, icon, page, section, list, cell, notice, groupF, toast, askConfirm, switchEl, chooseAction } from './kit.js';
import { replace } from './dom.js';
import { normalizzaIndirizzo, validaToken, intervalloProva, messaggioErrore, leggiRisposta, strutturaSenzaValori, giorniDaRisposta, ultimoAggiornamento, GIORNI_PROVA, tipiAttivita, nomeTipo, categoriaTipo, CATEGORIE_OROLOGIO } from '../core/garmin.js';
import { p } from '../core/parametri.js';
import { dateStr } from '../core/dates.js';

const CHIAVE = 'pu-garmin-collegamento';
const leggi = () => { try { const v = JSON.parse(localStorage.getItem(CHIAVE) || 'null'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const scrivi = (v) => { try { localStorage.setItem(CHIAVE, JSON.stringify(v)); return true; } catch { return false; } };
export const collegamentoGarmin = () => { const c = leggi(); return c.url && c.token ? { url: c.url, token: c.token, ultimaProva: c.ultimaProva || null, auto: c.auto !== false } : null; };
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

// Scarica gli ultimi giorni e li salva nell'app (un record per giorno: riscaricare aggiorna, non duplica).
// Restituisce { ok:true, giorni } oppure { ok:false, errore }.
export async function aggiornaDaGarmin(ctx, giorni = p('garmin.giorniAggiornamento')) {
  const config = collegamentoGarmin();
  if (!config) return { ok: false, errore: 'Garmin non è collegato: apri Profilo → Collegamento Garmin.' };
  const r = await sincronizza(config, intervalloProva(dateStr(), giorni));
  if (!r.ok) return r;
  const letta = leggiRisposta(r.risposta);
  if (!letta.ok) return { ok: false, errore: letta.errore };
  const elenco = giorniDaRisposta(r.risposta);
  try { await ctx.repo.saveGarminGiorni(elenco); } catch { return { ok: false, errore: 'Non riesco a salvare i dati nell\'app: riprova.' }; }
  const registrate = await registraAttivita(ctx);
  return { ok: true, giorni: elenco.length, registrate };
}

// Dopo ogni salvataggio dei giorni (e all'apertura dell'app): le attività riconosciute entrano nel calendario da sole.
// Restituisce quante ne ha aggiunte o completate; un errore non ferma nulla (resta il suggerimento in Oggi).
export async function registraAttivita(ctx) {
  try { const r = await ctx.repo.registraDaOrologio(); return r.creati.length + r.collegati.length; } catch { return 0; }
}

// Aggiornamento automatico: all'apertura dell'app e al ritorno in primo piano. Parte solo se Garmin è collegato, l'opzione è attiva, c'è rete,
// l'ultimo aggiornamento è vecchio (garmin.oreAggiornamento) e l'ultimo tentativo non è recente (garmin.minutiTraTentativi). Mai un avviso se fallisce.
let inCorso = false;
export async function aggiornaSeServe(ctx, { dopo = null } = {}) {
  const config = collegamentoGarmin();
  if (!config || !config.auto || inCorso || navigator.onLine === false) return null;
  const s = leggi();
  if (s.ultimoTentativo && Date.now() - Date.parse(s.ultimoTentativo) < p('garmin.minutiTraTentativi') * 60000) return null;
  inCorso = true;
  try {
    const giorni = await ctx.repo.listGarminGiorni();
    const ultimo = ultimoAggiornamento(giorni);
    if (ultimo && Date.now() - Date.parse(ultimo) < p('garmin.oreAggiornamento') * 3600000) return null;
    scrivi({ ...leggi(), ultimoTentativo: new Date().toISOString() });
    const r = await aggiornaDaGarmin(ctx);
    if (r.ok) dopo?.();
    return r;
  } catch { return null; } finally { inCorso = false; }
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

  root.append(notice('info', h('span', null, 'Qui vedi quali dati arrivano da Garmin e puoi salvarli nell\'app: li ritrovi nella card «Recupero» di Progressi. L\'indirizzo e il token restano su questo dispositivo e non vanno nel backup; i dati dei giorni salvati sì.')));

  const url = h('input', { type: 'url', inputmode: 'url', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'https://…workers.dev', value: stato.url, 'aria-label': 'Indirizzo del Worker', onInput: (e) => { stato.url = e.target.value; } });
  const token = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'Il token scelto nel Worker', value: stato.token, 'aria-label': 'Token', onInput: (e) => { stato.token = e.target.value; } });
  const formBox = h('div');
  let modifica = false;
  const formSezione = section('Collegamento', {},
    h('label', { class: 'field' }, h('span', null, 'Indirizzo del Worker'), url),
    h('label', { class: 'field' }, h('span', null, 'Token'), token), errore,
    h('button', { class: 'btn gray block', onClick: () => { if (controlla()) { toast('Salvato su questo dispositivo'); disegnaStato(); } } }, 'Salva'),
    groupF('Il token non è la chiave Garmin: è la password che hai scelto tu nel Worker (GARMIN_APP_TOKEN).'));
  root.append(formBox);

  function controlla() {
    const a = normalizzaIndirizzo(stato.url); const t = validaToken(stato.token);
    errore.textContent = !a.ok ? a.errore : !t.ok ? t.errore : '';
    if (!a.ok || !t.ok) return null;
    const config = { url: a.url, token: t.token, ultimaProva: leggi().ultimaProva || null, auto: leggi().auto !== false, ultimoTentativo: leggi().ultimoTentativo || null };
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
    dettagliAperti = true; // il risultato della prova resta in vista
    disegnaStato();
    const ricevute = letta.categorie.filter((c) => c.stato === 'ricevuto').length;
    replace(esito,
      notice(ricevute ? 'info' : 'warn', ricevute ? `Ricevute ${ricevute} categorie su ${letta.categorie.length}, dal ${letta.da} al ${letta.a}. I valori restano solo su questo schermo.` : 'Nessuna categoria con dati: controlla gli errori qui sotto.'),
      ricevute ? h('button', { class: 'btn primary block mt-3', onClick: async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        const n = await ctx.repo.saveGarminGiorni(giorniDaRisposta(r.risposta)).catch(() => -1);
        b.disabled = false;
        if (n < 0) { toast('Non riesco a salvare: riprova'); return; }
        const reg = await registraAttivita(ctx);
        toast(`Salvati ${n} ${n === 1 ? 'giorno' : 'giorni'}${reg ? ` · ${reg} ${reg === 1 ? 'attività aggiunta' : 'attività aggiunte'} al calendario` : ''}`); disegnaStato();
      } }, 'Salva questi giorni nell\'app') : null,
      h('div', { class: 'stack mt-3' }, letta.categorie.map(schedaCategoria)),
      h('button', { class: 'btn gray block mt-3', onClick: async () => {
        const testo = JSON.stringify({ da: letta.da, a: letta.a, struttura: Object.fromEntries(letta.categorie.map((c) => [c.id, { stato: c.stato, errore: c.errore, struttura: c.stato === 'ricevuto' ? strutturaSenzaValori(c.valore) : null }])) }, null, 1);
        try { await navigator.clipboard.writeText(testo); toast('Struttura copiata (senza valori)'); } catch { toast('Non riesco a copiare: il browser non lo permette'); }
      } }, icon('copia'), 'Copia la struttura (senza valori)'),
      groupF('La copia contiene solo i nomi dei campi e il loro tipo (numero, testo…), mai i valori: si può incollare in chat senza condividere dati personali.'));
  } }, `Prova: ultimi ${GIORNI_PROVA} giorni`);

  const statoBox = h('div');
  const salvatiBox = h('div');
  // Attività dell'orologio: per ogni tipo di Garmin che cosa è (Ultimate, corsa, niente). Finché l'utente non sceglie, l'app suppone dal nome
  // (dichiarato). Con «Aggiungi le attività al calendario» le attività riconosciute entrano nel calendario con le misure dell'orologio; la fatica la scrive l'utente.
  const tipiBox = h('div');
  async function disegnaTipi(giorni) {
    const tipi = tipiAttivita(giorni);
    if (!tipi.length) { replace(tipiBox, null); return; }
    const imp = await ctx.repo.getSettings();
    const scegli = async (t) => {
      const v = await chooseAction(nomeTipo(t.tipo), Object.entries(CATEGORIE_OROLOGIO).map(([k, l]) => ({ label: l, value: k, icon: k === 'ultimate' ? 'disco' : k === 'corsa' ? 'corsa' : 'chiudi' })));
      if (!v) return;
      const attuali = await ctx.repo.getSettings();
      await ctx.repo.saveSettings({ garminCategorie: { ...(attuali.garminCategorie || {}), [t.tipo]: v } });
      const reg = v !== 'ignora' ? await registraAttivita(ctx) : 0;
      if (reg) toast(`${reg} ${reg === 1 ? 'attività aggiunta' : 'attività aggiunte'} al calendario`);
      disegnaTipi(giorni);
    };
    const righe = tipi.map((t) => {
      const c = categoriaTipo(t.tipo, imp);
      const nome = c.categoria ? CATEGORIE_OROLOGIO[c.categoria] : 'Non registrare';
      return cell({ title: nomeTipo(t.tipo), sub: `${t.volte === 1 ? 'Una volta' : `${t.volte} volte`} nei giorni salvati${c.supposta && c.categoria ? ' · supposto dal nome' : ''}`, value: nome, onClick: () => scegli(t) });
    });
    const supposti = tipi.some((t) => { const c = categoriaTipo(t.tipo, imp); return c.supposta && c.categoria; });
    replace(tipiBox, h('div', { class: 'mt-3' },
      h('div', { class: 'fw-6' }, 'Attività dell\'orologio'),
      h('p', { class: 'foot mt-1 mb-2' }, 'Scegli che cosa è ogni tipo di attività registrata con l\'orologio. Ultimate e corsa entrano nel calendario con durata, distanza e battito misurati; la fatica la scrivi tu.'),
      list(...righe),
      supposti ? groupF('«Supposto dal nome»: l\'app l\'ha riconosciuto dalla chiave di Garmin (per esempio «running»). Tocca per confermare o cambiare.') : null,
      h('div', { class: 'mt-3' }, list(h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Aggiungi le attività al calendario'), h('div', { class: 's' }, 'Se spento, Oggi te le propone e le aggiungi con un tocco')),
        switchEl(imp.garminRegistraAuto !== false, async (v) => {
          await ctx.repo.saveSettings({ garminRegistraAuto: v });
          const reg = v ? await registraAttivita(ctx) : 0;
          if (reg) toast(`${reg} ${reg === 1 ? 'attività aggiunta' : 'attività aggiunte'} al calendario`);
        }, 'Aggiungi le attività al calendario'))))));
  }
  const ultimoBox = h('p', { class: 'foot mt-2' });
  async function disegnaSalvati() {
    const giorni = await ctx.repo.listGarminGiorni().catch(() => []);
    const u = ultimoAggiornamento(giorni);
    ultimoBox.textContent = u ? `Ultimo aggiornamento: ${oraBreve(u)}` : 'Ancora nessun dato salvato nell\'app.';
    disegnaTipi(giorni);
    replace(salvatiBox, giorni.length ? [h('p', { class: 'foot mt-3' }, `Nell'app: ${giorni.length} ${giorni.length === 1 ? 'giorno' : 'giorni'} di dati Garmin (dal ${giorni[0].date} al ${giorni[giorni.length - 1].date}).`),
      list(cell({ title: 'Cancella i dati Garmin salvati', sub: 'Toglie solo i giorni salvati nell\'app, non il collegamento', cls: 'danger', chevron: false, onClick: async () => {
        if (!(await askConfirm({ title: 'Cancellare i dati Garmin?', text: 'I giorni salvati nell\'app vengono tolti. Su Garmin non cambia nulla e potrai riscaricarli.', ok: 'Cancella', danger: true }))) return;
        await ctx.repo.deleteGarminGiorni(); toast('Dati Garmin cancellati'); disegnaSalvati();
      } }))] : null);
  }
  // due stati: non collegato (si vedono i campi) e collegato (una riga con «Modifica»: i campi restano a un tocco)
  function disegnaForm() {
    const s = leggi();
    if (s.url && s.ultimaProva && !modifica) {
      let host = s.url; try { host = new URL(s.url).host; } catch { /* resta l'indirizzo intero */ }
      replace(formBox, h('div', { class: 'sec' }, list(cell({ icon: 'polso', tint: 't-info', title: 'Collegato', sub: host, right: h('span', { class: 'muted' }, 'Modifica'), onClick: () => { modifica = true; disegnaForm(); } }))));
    } else replace(formBox, formSezione);
  }
  // Due stati. Non collegato: modulo e «Prova». Collegato: stato e «Aggiorna ora», tipi di attività, automatismi; la prova tecnica
  // (campi ricevuti, copia della struttura) sta sotto «Dettagli tecnici», perché serve solo per una diagnosi.
  const corpo = h('div');
  let dettagliAperti = false;
  const aggiorna = h('button', { class: 'btn primary block', onClick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Scarico…';
    const r = await aggiornaDaGarmin(ctx);
    b.disabled = false; b.textContent = 'Aggiorna ora';
    if (!r.ok) { toast(r.errore); return; }
    toast(`Aggiornato${r.registrate ? ` · ${r.registrate} ${r.registrate === 1 ? 'attività aggiunta' : 'attività aggiunte'} al calendario` : ''}`);
    scrivi({ ...leggi(), ultimoTentativo: new Date().toISOString() });
    disegnaStato();
  } }, 'Aggiorna ora');
  function disegnaStato() {
    disegnaForm();
    disegnaSalvati();
    const s = leggi();
    const collegato = !!(s.url && s.ultimaProva && !modifica);
    prova.className = collegato ? 'btn gray block' : 'btn primary block';
    aggiorna.className = dettagliAperti ? 'btn gray block' : 'btn primary block'; // un solo principale: con i dettagli aperti lo è «Salva questi giorni»
    const scollega = s.url ? list(cell({ title: 'Scollega', sub: 'Toglie indirizzo e token da questo dispositivo', cls: 'danger', chevron: false, onClick: async () => {
      if (!(await askConfirm({ title: 'Scollegare Garmin?', text: 'Indirizzo e token vengono tolti da questo dispositivo. Il Worker e i dati su Garmin non cambiano.', ok: 'Scollega', danger: true }))) return;
      cancella(); stato.url = ''; stato.token = ''; url.value = ''; token.value = ''; modifica = false; replace(esito); disegnaStato(); toast('Scollegato');
    } })) : null;
    const automatico = s.url ? h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Scarica i dati quando apri l\'app'), h('div', { class: 's' }, `Se l'ultimo aggiornamento ha più di ${p('garmin.oreAggiornamento')} ore. Con l'app chiusa non è possibile.`)),
      switchEl(s.auto !== false, (v) => { scrivi({ ...leggi(), auto: v }); }, 'Scarica i dati quando apri l\'app')) : null;
    if (collegato) {
      const dettagli = h('div', { hidden: !dettagliAperti, id: 'garmin-dettagli' }, prova, esito);
      replace(corpo,
        section('Dati dell\'orologio', {}, aggiorna, ultimoBox, salvatiBox),
        tipiBox,
        section('Aggiornamento', {}, list(automatico)),
        scollega ? h('div', { class: 'mt-3' }, scollega) : null,
        h('button', { class: 'btn sm plain pl-1 mt-3', 'aria-expanded': String(dettagliAperti), 'aria-controls': 'garmin-dettagli', onClick: (ev) => { dettagliAperti = !dettagliAperti; dettagli.hidden = !dettagliAperti; aggiorna.className = dettagliAperti ? 'btn gray block' : 'btn primary block'; ev.currentTarget.setAttribute('aria-expanded', String(dettagliAperti)); } }, 'Dettagli tecnici'),
        dettagli);
    } else {
      replace(corpo, section('Prova', {}, prova, s.ultimaProva ? h('p', { class: 'foot mt-2' }, `Ultima prova: ${oraBreve(s.ultimaProva)}`) : null, esito, scollega ? h('div', { class: 'mt-3' }, scollega) : null));
    }
  }
  disegnaStato();
  root.append(corpo);
  root.append(groupF('I dati di salute sono sensibili. Garmin li fornisce solo a te, tramite la tua chiave: non condividere token e indirizzo del Worker.', { visibile: true }));
  return root;
}
