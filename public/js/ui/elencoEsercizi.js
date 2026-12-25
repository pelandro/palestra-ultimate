// Elenco di esercizi con ricerca, vista (tutti / preferiti / recenti) e filtri compatti. Lo usano il catalogo e il selettore
// delle schede e della seduta, così si comportano nello stesso modo. La logica dei filtri è in core/elenco.js.
import { h, icon, segmented, switchEl, tile, openSheet, sheetBar } from './kit.js';
import { replace } from './dom.js';
import { CATEGORIE, PATTERN, GRUPPI, AMBITI } from '../core/catalog.js';
import { applicaFiltri, filtriAttivi, attrezzaturaPresente, statoAttrezzatura, esercizioRecenti, preferitiValidi, FILTRI_VUOTI } from '../core/elenco.js';
import { equipmentText } from './comuni.js';
import { miniatura } from './mappaMuscoli.js';

const ETICHETTE = { ambito: AMBITI, gruppo: GRUPPI, categoria: CATEGORIE };

// `senzaGruppo`: sotto un'intestazione che dice già il gruppo (elenco completo a sezioni) resta solo il movimento
// (0.58) con l'attrezzatura, che è ciò che serve per scegliere: su una riga sola, il resto si legge aprendo l'esercizio
export const sottoTitolo = (e, { senzaGruppo = false } = {}) => [senzaGruppo ? null : GRUPPI[e.gruppo] || CATEGORIE[e.categoria], PATTERN[e.pattern], equipmentText(e) || null, e.source === 'personale' ? 'tuo' : null].filter(Boolean).join(' · ');

// Stella dei preferiti: un bottone vero (≥ 44 px di tocco), con stato letto anche da chi usa il lettore di schermo.
function stella(e, attivo, onClick) {
  return h('button', { class: 'starbtn', 'aria-pressed': String(attivo), 'aria-label': attivo ? `Togli ${e.name} dai preferiti` : `Aggiungi ${e.name} ai preferiti`, onClick }, icon('stella'));
}

// Riga di un esercizio: icona, testo (apre l'esercizio o lo sceglie) e stella.
// `apri`: { href } oppure { onClick }. La stella sta fuori dal link: un bottone dentro un link non è valido e non si tocca bene.
// `stelleVuote: false` (catalogo, 0.42.0): la stella compare solo sui preferiti; si aggiunge dalla pagina dell'esercizio.
function rigaEsercizio(e, { apri, preferito, onStella, nota = '', senzaGruppo = false, stelleVuote = true }) {
  const testo = h(apri.href ? 'a' : 'button', { class: 'grow rowmain', href: apri.href || null, onClick: apri.onClick || null },
    h('div', { class: 't' }, e.name), h('div', { class: 's' }, `${sottoTitolo(e, { senzaGruppo })}${nota}`));
  return h('div', { class: 'cell has-ico favrow' }, miniatura(e), testo, preferito || stelleVuote ? stella(e, preferito, onStella) : null);
}

/**
 * @param {object} o
 * @param {object[]} o.all            esercizi disponibili
 * @param {string[]} o.preferiti      ID con la stella
 * @param {string[]} o.recenti        ID usati di recente (dal più recente)
 * @param {string[]} o.profilo        attrezzatura indicata nel profilo (può essere vuota)
 * @param {(e)=>({href?:string,onClick?:Function})} o.apri  cosa fa toccare un esercizio
 * @param {(id:string, attivo:boolean)=>Promise} o.salvaPreferito
 * @param {string[]} [o.prefer]       ID da mostrare per primi («Equivalenti e alternative»)
 * @param {string} [o.vista]          vista iniziale
 * @param {string} [o.etichettaRicerca] nome accessibile del campo di ricerca
 * @param {boolean} [o.inCima]        nella vista «Tutti», senza ricerca né filtri: preferiti e recenti (pochi) sopra l'elenco completo
 */
export function elencoEsercizi({ all, preferiti, recenti, profilo, apri, salvaPreferito, prefer = [], vista = 'tutti', etichettaRicerca = 'Cerca un esercizio', inCima = false, stelleVuote = true, indice = null, segnaposto }) {
  const f = { ...FILTRI_VUOTI, vista };
  let fav = [...preferiti];
  let pannelloAperto = false;
  const haAttrezzatura = attrezzaturaPresente(profilo);

  const cerca = h('input', { type: 'search', enterkeyhint: 'search', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', placeholder: segnaposto || 'Cerca: nome, muscolo (schiena, bicipiti…), movimento', 'aria-label': etichettaRicerca, onInput: (ev) => { f.query = ev.target.value; disegna(); } });
  const vistaBox = h('div');
  const filtriBtn = h('button', { class: 'btn sm gray filtribtn', onClick: () => { pannelloAperto = !pannelloAperto; disegna(); } });
  const barra = h('div', { class: 'filtribar nowrap' }, vistaBox, filtriBtn); // vista e «Filtri» sulla stessa riga
  const chipsBox = h('div', { class: 'filtribar' }); // i filtri attivi, ognuno si toglie con un tocco
  const pannello = h('div', { class: 'card filtripanel', hidden: true });
  const conteggio = h('p', { class: 'foot filtricount', role: 'status', 'aria-live': 'polite' });
  const corpo = h('div');

  const vuoti = () => { f.ambito = ''; f.gruppo = ''; f.categoria = ''; f.attrezzatura = false; };
  const azzeraTutto = () => { vuoti(); f.query = ''; cerca.value = ''; f.vista = 'tutti'; disegna(); };

  function toggleStella(e) {
    const attivo = !fav.includes(e.id);
    fav = attivo ? [...fav, e.id] : fav.filter((x) => x !== e.id);
    disegna(); // subito: il salvataggio non blocca il tocco
    Promise.resolve(salvaPreferito(e.id, attivo)).catch(() => { fav = attivo ? fav.filter((x) => x !== e.id) : [...fav, e.id]; disegna(); });
  }
  const riga = (e, { senzaGruppo = false } = {}) => rigaEsercizio(e, {
    apri: apri(e), preferito: fav.includes(e.id), onStella: () => toggleStella(e), senzaGruppo, stelleVuote,
    nota: f.attrezzatura && statoAttrezzatura(e, profilo) === 'parziale' ? ' · forse serve altra attrezzatura' : '',
  });

  function disegnaPannello() {
    pannello.hidden = !pannelloAperto;
    if (!pannelloAperto) return;
    const chipsDi = (chiave, voci, vuota) => h('div', { class: 'chips wrap' },
      h('button', { class: 'chip', 'aria-pressed': String(!f[chiave]), onClick: () => { f[chiave] = ''; disegna(); } }, vuota),
      ...Object.entries(voci).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(f[chiave] === k), onClick: () => { f[chiave] = f[chiave] === k ? '' : k; if (chiave === 'ambito' && k === 'generale') f.categoria = ''; disegna(); } }, v)));
    replace(pannello,
      h('div', { class: 'flabel ml-0' }, 'Tipo di esercizi'), chipsDi('ambito', AMBITI, 'Tutti'),
      h('div', { class: 'flabel ml-0' }, 'Muscoli'), chipsDi('gruppo', GRUPPI, 'Tutti i muscoli'),
      f.ambito === 'generale' ? null : h('div', { class: 'flabel ml-0' }, 'Categoria'),
      f.ambito === 'generale' ? null : chipsDi('categoria', CATEGORIE, 'Ogni categoria'),
      h('div', { class: 'row between mt-2 filtrattr' },
        h('div', { class: 'grow' }, h('div', { class: 'fw-6' }, 'Con la mia attrezzatura'),
          h('div', { class: 'foot' }, haAttrezzatura ? 'Nasconde solo gli esercizi che richiedono attrezzi che non hai indicato nel Profilo. Se un esercizio richiede più attrezzi, resta in elenco.' : 'Indica l\'attrezzatura nel Profilo (Dati atleta) per usare questo filtro. Finché è vuota, nessun esercizio viene escluso.')),
        switchEl(f.attrezzatura && haAttrezzatura, (v) => { f.attrezzatura = v; disegna(); }, 'Con la mia attrezzatura')),
      h('div', { class: 'row mt-3' }, h('button', { class: 'btn sm gray', onClick: () => { vuoti(); disegna(); } }, 'Azzera i filtri'), h('button', { class: 'btn sm plain', onClick: () => { pannelloAperto = false; disegna(); } }, 'Chiudi')));
    // il pannello non contiene il campo di ricerca: ridisegnarlo non fa perdere il focus né la tastiera
    const sw = pannello.querySelector('.filtrattr input'); if (sw && !haAttrezzatura) sw.disabled = true;
  }

  function disegna() {
    const risultato = applicaFiltri(all, f, { preferiti: fav, recenti, profilo });
    const attivi = filtriAttivi(f, { profilo, etichette: ETICHETTE });
    // vista
    replace(vistaBox, segmented([['tutti', 'Tutti'], ['preferiti', '★ Preferiti'], ['recenti', 'Recenti']], f.vista, (v) => { f.vista = v; disegna(); }, 'Quali esercizi vedere'));
    // il pulsante «Filtri» apre il pannello; sotto, i filtri attivi
    filtriBtn.setAttribute('aria-expanded', String(pannelloAperto));
    replace(filtriBtn, icon('regola'), attivi.length ? `Filtri (${attivi.length})` : 'Filtri');
    chipsBox.hidden = !attivi.length;
    replace(chipsBox,
      ...attivi.map((a) => h('button', { class: 'chip', 'aria-label': `Togli il filtro ${a.testo}`, onClick: () => { if (a.chiave === 'attrezzatura') f.attrezzatura = false; else f[a.chiave] = ''; disegna(); } }, a.testo, icon('chiudi'))),
      attivi.length ? h('button', { class: 'btn sm plain', onClick: () => { vuoti(); disegna(); } }, 'Azzera') : null);
    disegnaPannello();
    // conteggio e spiegazioni: nessun esercizio sparisce senza dirlo
    const n = risultato.items.length;
    const nome = f.query.trim() ? '' : f.vista === 'preferiti' ? ' tra i preferiti' : f.vista === 'recenti' ? ' tra i recenti' : '';
    const parti = [`${n} ${n === 1 ? 'esercizio' : 'esercizi'}${nome}`];
    // il conteggio compare solo quando c'è una ricerca, un filtro o una vista ristretta (o ci sono esercizi nascosti)
    conteggio.hidden = !(f.query.trim() || attivi.length || f.vista !== 'tutti' || risultato.nascostiAttrezzatura);
    replace(conteggio, parti.join(' · '),
      risultato.nascostiAttrezzatura ? [' · ', h('button', { class: 'linkbtn', onClick: () => { f.attrezzatura = false; disegna(); } }, `${risultato.nascostiAttrezzatura} nascosti dall'attrezzatura: mostrali`)] : null,
      f.vista !== 'tutti' && f.query.trim() ? ' · la ricerca vale su tutti gli esercizi' : null);
    // elenco
    const filtrato = attivi.length > 0 || !!f.query;
    if (!n) {
      const msg = f.vista === 'preferiti' && !fav.length ? ['Nessun preferito', stelleVuote ? 'Tocca la stella accanto a un esercizio per ritrovarlo qui.' : 'Apri un esercizio e tocca la stella in alto per ritrovarlo qui.']
        : f.vista === 'recenti' && !recenti.length ? ['Nessun esercizio recente', 'Qui compaiono gli ultimi esercizi usati nelle sedute.']
          : ['Nessun esercizio trovato', filtrato ? 'Prova a togliere un filtro o a cambiare la ricerca.' : 'Non ci sono esercizi in questa vista.'];
      replace(corpo, h('div', { class: 'card muted', style: 'text-align:center' }, h('div', { class: 'fw-6' }, msg[0]), h('p', { class: 'foot mt-1' }, msg[1]),
        filtrato || f.vista !== 'tutti' ? h('button', { class: 'btn sm gray mt-3', onClick: azzeraTutto }, 'Mostra tutti gli esercizi') : null));
      return;
    }
    // vista «Tutti» senza ricerca né filtri: prima gli equivalenti (se si cerca un'alternativa), i preferiti e i recenti (pochi),
    // poi l'elenco COMPLETO (nulla è nascosto: gli stessi esercizi compaiono anche in basso)
    const completo = f.vista === 'tutti' && !f.query.trim() && !attivi.length;
    // nell'ordine di `prefer` (dal più vicino al meno vicino), non in quello alfabetico
    const inElenco = new Map(risultato.items.map((e) => [e.id, e]));
    const suggeriti = completo ? prefer.map((id) => inElenco.get(id)).filter(Boolean) : [];
    const byId = new Map(all.map((e) => [e.id, e]));
    const blocchi = [];
    if (suggeriti.length) blocchi.push(['Equivalenti e alternative', suggeriti]);
    if (completo && inCima) {
      const stelle = fav.map((id) => byId.get(id)).filter(Boolean).slice(0, 5);
      const rec = recenti.map((id) => byId.get(id)).filter(Boolean).slice(0, 5);
      if (stelle.length) blocchi.push(['Preferiti', stelle]);
      if (rec.length) blocchi.push(['Recenti', rec]);
    }
    // catalogo (0.50): senza ricerca né filtri si parte dall'indice per movimento, non dall'elenco di tutti
    if (completo && indice) { replace(corpo, indice()); return; }
    const resto = suggeriti.length ? risultato.items.filter((e) => !suggeriti.includes(e)) : risultato.items;
    replace(corpo,
      blocchi.map(([titolo, voci]) => [h('div', { class: 'group-h' }, titolo), h('div', { class: 'list' }, ...voci.map(riga))]),
      blocchi.length ? h('div', { class: 'group-h' }, 'Tutti gli esercizi') : null,
      completo && resto.length > 12 ? perGruppo(resto) : h('div', { class: 'list' }, ...resto.map(riga)));
  }
  // l'elenco completo, a sezioni per gruppo muscolare (nell'ordine dei gruppi del catalogo, poi alfabetico come prima)
  function perGruppo(voci) {
    const ordine = Object.keys(GRUPPI);
    const mappa = new Map();
    for (const e of voci) { const k = GRUPPI[e.gruppo] ? e.gruppo : 'altro'; if (!mappa.has(k)) mappa.set(k, []); mappa.get(k).push(e); }
    const chiavi = [...mappa.keys()].sort((a, b) => (ordine.indexOf(a) < 0 ? 99 : ordine.indexOf(a)) - (ordine.indexOf(b) < 0 ? 99 : ordine.indexOf(b)));
    return chiavi.map((k) => [h('div', { class: 'group-h' }, GRUPPI[k] || 'Altro'), h('div', { class: 'list' }, ...mappa.get(k).map((e) => riga(e, { senzaGruppo: true })))]);
  }
  disegna();

  return {
    controlli: h('div', null, h('div', { class: 'field' }, cerca), barra, chipsBox, pannello, conteggio),
    corpo,
    ricarica: disegna,
  };
}


// Selettore di esercizio (schede, seduta, test). Parte da «Tutti», con in cima gli equivalenti (se si cerca un'alternativa),
// i preferiti e i recenti. `prefer`: ID suggeriti mostrati per primi (per esempio gli equivalenti).
export function pickExercise(repo, { title = 'Scegli esercizio', prefer = [], exclude = [] } = {}) {
  return new Promise(async (resolve) => {
    const [tutti, settings, workouts, profile] = await Promise.all([repo.listExercises(), repo.getSettings(), repo.listWorkouts(), repo.getProfile()]);
    const all = tutti.filter((e) => !exclude.includes(e.id));
    const ammessi = new Set(all.map((e) => e.id));
    const recenti = esercizioRecenti(workouts).filter((id) => ammessi.has(id));
    let decided = false;
    openSheet((close) => {
      const el = elencoEsercizi({
        all, preferiti: preferitiValidi(settings.preferiti), recenti, profilo: profile.attrezzatura || [], prefer,
        etichettaRicerca: 'Cerca esercizio', inCima: true,
        apri: (e) => ({ onClick: () => { decided = true; resolve(e); close(); } }),
        salvaPreferito: (id, attivo) => repo.setPreferito(id, attivo),
      });
      return h('div', null, sheetBar(title, { onCancel: () => close() }), el.controlli, el.corpo);
    }, { onClose: () => { if (!decided) resolve(null); }, label: title });
  });
}
