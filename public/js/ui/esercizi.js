// Catalogo esercizi: elenco, scheda dettagliata con video, esercizi personali.
import { h, icon, page, list, cell, navButton, toast, askConfirm, chooseAction, empty, openSheet, sheetBar, groupH, switchEl, segmented, apribile } from './kit.js';
import { replace } from './dom.js';
import { CATEGORIE, PATTERN, ATTREZZI, LIVELLI, MISURE, GRUPPI, cleanVideoUrl, senzaCodiciFonte } from '../core/catalog.js';
import { elencoEsercizi } from './elencoEsercizi.js';
import { esercizioRecenti, preferitiValidi, indiceMovimenti, nelMovimento, MOVIMENTI } from '../core/elenco.js';
import { alternativeTipizzate } from '../core/alternative.js';
import { datiEsercizio } from './progressi.js';
import { schedeTabs } from './schede.js';
import { rigaEsercizio, videoBlock, proposalBlock } from './comuni.js';
import { mappaEsercizio, tondoMuscolo } from './mappaMuscoli.js';

// Il tondo di ogni gruppo del catalogo: il muscolo che lo rappresenta, oppure un'icona dove conta il gesto e non un muscolo.
const TONDI = { squat: ['quadricipiti'], affondo: ['glutei'], anca: ['ischiocrurali'], spinta: ['petto'], tirata: ['dorsali'], spalle: ['spalle'], braccia: ['bicipiti'], core: ['core'], piccoli: ['polpacci'] };
const ICONE_MOVIMENTO = { salti: 'salto', mobilita: 'regola', condizionamento: 'cronometro' };

// Il catalogo si apre per movimento (0.50): una riga per gruppo con il numero di esercizi; ricerca e filtri valgono su tutti.
// `#/esercizi/per/<movimento>` mostra quel gruppo, `…/per/tutti` l'elenco completo.
// «Indietro» da un esercizio torna alla lista da cui si è partiti (con il punto di scorrimento).
let ultimaLista = { href: '#/esercizi', label: 'Schede' };
export async function list_(ctx, params = {}) {
  const { repo } = ctx;
  const [all, settings, workouts, profile] = await Promise.all([repo.listExercises(), repo.getSettings(), repo.listWorkouts(), repo.getProfile()]);
  const movimento = MOVIMENTI.find((m) => m.id === params.m);
  const voci = movimento ? all.filter((e) => nelMovimento(e, movimento.id)) : all;
  const ammessi = new Set(voci.map((e) => e.id));
  ultimaLista = params.m ? { href: `#/esercizi/per/${params.m}`, label: 'Esercizi' } : { href: '#/esercizi', label: 'Schede' };
  const indice = () => h('div', null,
    list(...indiceMovimenti(all).map((m) => cell({ icon: TONDI[m.id] ? tondoMuscolo(...TONDI[m.id]) : ICONE_MOVIMENTO[m.id], tint: 't-gym', title: m.nome, sub: m.esempi.join(', '), cls: 'una-riga', value: String(m.n), href: `#/esercizi/per/${m.id}`, label: `${m.nome}: ${m.n} esercizi` }))),
    h('div', { class: 'mt-3' }, list(cell({ title: 'Tutti gli esercizi', value: String(all.length), href: '#/esercizi/per/tutti' }))));
  const el = elencoEsercizi({
    all: voci, preferiti: preferitiValidi(settings.preferiti), recenti: esercizioRecenti(workouts).filter((id) => ammessi.has(id)), profilo: profile.attrezzatura || [],
    apri: (e) => ({ href: `#/esercizi/${e.id}` }),
    stelleVuote: false, // (0.42.0) nel catalogo solo le stelle piene: una stella vuota su ogni riga era rumore
    salvaPreferito: (id, attivo) => repo.setPreferito(id, attivo),
    indice: params.m ? null : indice,
    segnaposto: movimento ? `Cerca in ${movimento.nome.toLowerCase()}` : undefined,
  });
  if (params.m) return page({ title: movimento?.nome || 'Tutti gli esercizi', back: { href: '#/esercizi', label: 'Esercizi' } }, el.controlli, el.corpo);
  return page({ title: 'Schede', actions: [navButton('piu', { href: '#/esercizi/nuovo', label: 'Nuovo esercizio' })] }, schedeTabs('esercizi'), el.controlli, el.corpo);
}
export { list_ as list };

// Pagina unica dell'esercizio (0.34.0): due viste, «Come si fa» (video, istruzioni, errori, alternative, nota) e «I tuoi dati»
// (record, massimali, andamento, sedute). Si apre sulla vista utile: dal catalogo su «Come si fa», da Progressi e dalle schermate
// che parlano di numeri su «I tuoi dati». Gli indirizzi `#/esercizi/:id` e `#/progressi/esercizio/:id` mostrano la stessa pagina.
export const detail = (ctx, params) => pagina(ctx, params, 'come');
export const dettaglioDati = (ctx, params) => pagina(ctx, params, 'dati');

async function pagina(ctx, { id, query }, vistaIniziale) {
  const { repo } = ctx;
  const daProgressi = vistaIniziale === 'dati';
  const indietro = daProgressi ? { href: '#/progressi/esercizi', label: 'Progressi' } : ultimaLista;
  const all = await repo.listExercises({ withArchived: true });
  const ex = all.find((e) => e.id === id);
  if (!ex) return page({ title: 'Esercizio', back: indietro }, empty('info', 'Non trovato', 'Questo esercizio non è nel catalogo.'));
  let preferito = preferitiValidi((await repo.getSettings()).preferiti).includes(ex.id);
  const stellaNav = h('button', { class: 'navbtn starnav', 'aria-pressed': String(preferito), 'aria-label': preferito ? 'Togli dai preferiti' : 'Aggiungi ai preferiti', onClick: async () => {
    preferito = !preferito;
    stellaNav.setAttribute('aria-pressed', String(preferito));
    stellaNav.setAttribute('aria-label', preferito ? 'Togli dai preferiti' : 'Aggiungi ai preferiti');
    try { await repo.setPreferito(ex.id, preferito); toast(preferito ? 'Aggiunto ai preferiti' : 'Tolto dai preferiti'); } catch { preferito = !preferito; stellaNav.setAttribute('aria-pressed', String(preferito)); toast('Non riesco a salvare: riprova'); }
  } }, icon('stella'));
  const root = page({ title: ex.name, sub: ex.capacita || undefined, back: indietro, actions: [stellaNav, navButton('menu', { onClick: () => menuEsercizio(), label: 'Altre azioni' })] });
  // (0.59.0) le azioni rare stanno in «⋯», come in attività e sedute: «Archivia» in rosso in fondo alla pagina sembrava un invito
  async function menuEsercizio() {
    const v = await chooseAction(ex.name, [
      ex.source === 'personale' ? { label: 'Modifica', value: 'modifica', icon: 'matita' } : null,
      ex.archived ? { label: 'Ripristina esercizio', value: 'archivio', icon: 'ripristina' } : { label: 'Archivia esercizio', value: 'archivio', icon: 'archivio', danger: true },
    ].filter(Boolean), ex.archived ? '' : 'Un esercizio archiviato non compare nelle ricerche, ma resta nello storico.');
    if (v === 'modifica') ctx.go(`#/esercizi/${ex.id}/modifica`);
    if (v === 'archivio') { await repo.setArchived(ex.id, !ex.archived); toast(ex.archived ? 'Ripristinato' : 'Archiviato'); ctx.render(); }
  }
  const come = h('div', { class: 'vista-esercizio' });
  come.append(rigaEsercizio(ex));
  // (0.42.0) la mappa subito sotto l'intestazione, più piccola: dice a colpo d'occhio che cosa lavora; il testo resta accanto
  const mappa = mappaEsercizio(ex);
  if (mappa) come.append(h('div', { class: 'card evidenza mappa-alta mt-3' }, mappa, ex.muscoli ? h('p', { class: 'foot mt-3' }, `In dettaglio: ${ex.muscoli}`) : null));
  const videoSlot = h('div');
  // una card sola per la tecnica: si legge di seguito, senza quattro riquadri con lo stesso peso
  const parte = (title, text) => (text ? h('div', null, h('h3', null, title), h('p', null, text)) : null);
  const tecnica = [parte('Come si esegue', ex.instructions), parte('Errori comuni', ex.errors), parte('Quando fermarsi', ex.stop)].filter(Boolean);
  if (tecnica.length) come.append(h('div', { class: 'card tecnica mt-3' }, tecnica));
  if (!mappa && ex.muscoli) come.append(h('p', { class: 'foot', style: 'margin:var(--sp-3) var(--sp-1) 0' }, `Muscoli coinvolti: ${ex.muscoli}`));
  if (ex.proposta) come.append(groupH('Dose di partenza', ex.proposta.fonte === 'documento' ? 'Valori dalla fascia del documento di partenza: adattali a livello, obiettivo e fase.' : 'Valori scelti dall\'app: adattali a livello, obiettivo e fase.'), proposalBlock(ex, { nota: false }));
  if (ex.caution) come.append(h('div', { class: 'notice warn mt-3' }, icon('attenzione'), h('div', null, senzaCodiciFonte(ex.caution))));
  come.append(videoSlot);
  // Alternative tipizzate (core/alternative.js): ogni gruppo dice perché quegli esercizi possono prenderne il posto
  const profilo = await repo.getProfile();
  const gruppiAlt = alternativeTipizzate(ex, all, { attrezzi: profilo.attrezzatura || [], evita: profilo.eserciziEvitati || [] });
  // un solo gruppo chiuso: serve a chi cerca un'alternativa, non a chi vuole solo sapere come si fa
  if (gruppiAlt.length) {
    const totale = new Set(gruppiAlt.flatMap((g) => g.esercizi.map((e) => e.id))).size;
    const alternative = () => h('div', { class: 'alternative' }, gruppiAlt.map((g) => [
      h('div', { class: 'group-h' }, g.titolo),
      list(...g.esercizi.map((e) => cell({ title: e.name, href: `#/esercizi/${e.id}` }))),
      h('p', { class: 'group-f' }, g.perche)]));
    come.append(h('div', { class: 'mt-3' }, apribile('Alternative', alternative, { sub: 'Più facili, più difficili, con altri attrezzi', valore: String(totale) })));
  }

  // ---- video
  const vbox = h('div');
  let gestisci = false;
  // I link curati si possono togliere (restano in `videosHidden` e si possono ripristinare); i tuoi si tolgono davvero.
  // Per gli esercizi personali la lista `videos` è tutta tua.
  const save = (videos, hidden) => repo.patchExercise(ex.id, ex.source === 'personale' ? { videos } : { videos, videosHidden: hidden });
  const ownList = () => (ex.source === 'personale' ? ex.videos || [] : (ex.videos || []).filter((v) => v.own));
  const drawVideos = () => {
    replace(vbox, videoBlock(ex));
    const manage = (ex.videos || []).map((v) => cell({ title: `Togli «${v.label || 'video'}»`, sub: v.own ? 'Se il link non funziona o non mostra l\'esercizio giusto' : 'Link curato dall\'app: se non funziona o non è quello giusto, toglilo e aggiungi il tuo', cls: 'danger', chevron: false, onClick: async () => {
      if (!(await askConfirm({ title: 'Togliere questo link?', text: `«${v.label || v.url}» non verrà più mostrato${v.own ? '' : ' (potrai ripristinare i link curati)'}.`, ok: 'Togli', danger: true }))) return;
      const before = { videos: ex.videos, hidden: ex.videosHidden || [] };
      const nuovoOwn = ownList().filter((x) => x.url !== v.url);
      const nascosti = v.own || ex.source === 'personale' ? before.hidden : [...new Set([...before.hidden, v.url])];
      await save(nuovoOwn, nascosti);
      ex.videos = ex.videos.filter((x) => x.url !== v.url); ex.videosHidden = nascosti;
      drawVideos();
      toast('Link tolto', { action: { label: 'Annulla', fn: async () => { await save(ex.source === 'personale' ? before.videos : before.videos.filter((x) => x.own), before.hidden); ex.videos = before.videos; ex.videosHidden = before.hidden; drawVideos(); } } });
    } }));
    const ripristina = (ex.videosHidden || []).length ? cell({ icon: 'ripristina', tint: 't-gray', title: 'Ripristina i link curati', sub: `${ex.videosHidden.length} tolti`, cls: 'accent', chevron: false, onClick: async () => { await save(ownList(), []); toast('Link curati ripristinati'); ctx.render(); } }) : null;
    // togliere, ripristinare e aggiungere link sta dietro «Gestisci i link»
    const gestione = h('div', { class: 'mt-3', hidden: !gestisci }, list(...manage, ripristina, cell({ icon: 'piu', tint: 't-gray', title: 'Aggiungi un tuo link', onClick: addVideo, cls: 'accent' })));
    // (0.42.0) «Modifica i link» è l'ultima riga dell'elenco dei video, non una scritta sotto
    const riga = cell({ icon: 'matita', tint: 't-gray', title: gestisci ? 'Fine' : 'Modifica i link', cls: 'altre', chevron: false, onClick: () => {
      gestisci = !gestisci; gestione.hidden = !gestisci;
      riga.setAttribute('aria-expanded', String(gestisci));
      riga.querySelector('.t').textContent = gestisci ? 'Fine' : 'Modifica i link';
    } });
    riga.setAttribute('aria-expanded', String(gestisci));
    vbox.firstChild.append(riga);
    vbox.append(gestione);
  };
  function addVideo() {
    openSheet((close, cancel) => {
      const label = h('input', { type: 'text', placeholder: 'Per esempio: tecnica base', 'aria-label': 'Etichetta' });
      const url = h('input', { type: 'url', inputmode: 'url', placeholder: 'https://…', 'aria-label': 'Indirizzo del video', autocapitalize: 'off' });
      const err = h('p', { class: 'foot', style: 'color:var(--danger);min-height:20px' });
      const save = async () => {
        const clean = cleanVideoUrl(url.value);
        if (!clean) { err.textContent = 'Indirizzo non valido: deve iniziare con https://'; return; }
        let host = ''; try { host = new URL(clean).hostname.replace(/^www\./, ''); } catch { /* già validato */ }
        const nuovo = { url: clean, label: label.value.trim() || 'Video', source: host, own: true, addedAt: new Date().toISOString().slice(0, 10) };
        await save([...ownList(), nuovo], ex.videosHidden || []);
        ex.videos = [...(ex.videos || []), nuovo];
        close(); toast('Link aggiunto'); drawVideos();
      };
      return h('div', null, sheetBar('Aggiungi un video', { onCancel: cancel, onDone: save, doneLabel: 'Aggiungi' }),
        h('label', { class: 'field' }, h('span', null, 'Indirizzo'), url), h('label', { class: 'field' }, h('span', null, 'Etichetta'), label), err,
        h('p', { class: 'foot' }, 'Solo indirizzi https. Controlla tu che il video mostri l\'esercizio giusto.'));
    }, { label: 'Aggiungi un video', guard: true });
  }
  videoSlot.append(groupH('Video'), vbox);
  drawVideos();

  const note = h('textarea', { placeholder: 'Appunti tuoi (impostazioni, sensazioni, varianti…)', 'aria-label': 'Nota personale', onChange: async (e) => { await repo.patchExercise(ex.id, { userNote: e.target.value.trim() }); toast('Nota salvata'); } }, ex.userNote || '');
  come.append(groupH('La tua nota'), note);

  // ---- le due viste: l'avviso dell'archivio sta sopra, comune a entrambe; la vista dei dati si costruisce solo quando serve
  const corpo = h('div', { class: 'corpo-esercizio' });
  const dati = h('div', { class: 'vista-esercizio' });
  let datiPronti = null;
  let vista = vistaIniziale;
  const mostra = async (v) => {
    vista = v;
    if (v === 'dati' && !datiPronti) datiPronti = datiEsercizio(ctx, ex, query).then((nodo) => { dati.append(nodo); });
    if (v === 'dati') { await datiPronti; if (vista !== 'dati') return; }
    replace(corpo, v === 'dati' ? dati : come);
  };
  root.append(h('div', { class: 'mt-3' }, segmented([['come', 'Come si fa'], ['dati', 'I tuoi dati']], vista, (v) => { mostra(v); }, 'Vista dell\'esercizio')));
  if (ex.archived) root.append(h('div', { class: 'notice warn mt-3' }, icon('archivio'), h('div', null, 'Esercizio archiviato: non compare nelle ricerche, ma resta nello storico.')));
  root.append(corpo);
  await mostra(vista);
  return root;
}

export async function form(ctx, { id }) {
  const { repo, go } = ctx;
  const cur = id ? (await repo.listExercises({ withArchived: true })).find((e) => e.id === id) : null;
  if (id && (!cur || cur.source !== 'personale')) return page({ title: 'Esercizio', back: { href: '#/esercizi', label: 'Esercizi' } }, empty('info', 'Esercizio del catalogo', 'Gli esercizi del catalogo non si modificano: puoi aggiungere link video e una nota personale dalla loro scheda, oppure crearne uno tuo.'));
  const d = cur ? { ...cur } : { name: '', aliases: [], categoria: 'forza', gruppo: 'gambe', muscoli: '', pattern: 'squat', measure: 'kg_reps', laterality: 'bilaterale', level: 1, equipment: [], instructions: '', errors: '', caution: '', capacita: '' };
  const txt = (label, key, ph = '', area = false) => h('label', { class: 'field' }, h('span', null, label), h(area ? 'textarea' : 'input', { type: 'text', value: d[key] || '', placeholder: ph, onInput: (e) => { d[key] = e.target.value; } }, area ? d[key] || '' : null));
  const sel = (label, key, opts, num = false) => h('label', { class: 'field' }, h('span', null, label),
    h('select', { onChange: (e) => { d[key] = num ? Number(e.target.value) : e.target.value; } }, Object.entries(opts).map(([k, v]) => h('option', { value: k, selected: String(d[key]) === k }, v))));
  const eq = h('div', { class: 'checks' }, Object.entries(ATTREZZI).map(([k, v]) => h('label', null, h('input', { type: 'checkbox', checked: d.equipment.includes(k), onChange: (e) => { d.equipment = e.target.checked ? [...d.equipment, k] : d.equipment.filter((x) => x !== k); } }), v)));
  const save = async () => {
    if (!d.name.trim()) { toast('Serve un nome'); return; }
    const rec = await repo.saveCustomExercise({ ...d, name: d.name.trim(), equipment: d.equipment.length ? d.equipment : ['corpo-libero'] });
    toast('Esercizio salvato'); go(`#/esercizi/${rec.id}`);
  };
  return page({ title: cur ? 'Modifica esercizio' : 'Nuovo esercizio', large: false, back: { href: cur ? `#/esercizi/${cur.id}` : '#/esercizi', label: 'Annulla' }, actions: [navButton('Salva', { onClick: save, strong: true })] },
    h('div', { style: 'height:8px' }),
    txt('Nome', 'name', 'Per esempio: Split squat con elastico'),
    h('div', { class: 'grid2' }, sel('Categoria', 'categoria', CATEGORIE), sel('Movimento', 'pattern', PATTERN)),
    sel('Gruppo muscolare', 'gruppo', GRUPPI),
    sel('Cosa registri in ogni serie', 'measure', MISURE),
    h('div', { class: 'grid2' }, sel('Lavoro', 'laterality', { bilaterale: 'Bilaterale', unilaterale: 'Unilaterale (Dx/Sx)' }), sel('Livello tecnico', 'level', LIVELLI, true)),
    h('div', { class: 'field' }, h('span', null, 'Attrezzatura'), eq),
    h('div', { class: 'list' }, h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Usa il peso corporeo'), h('div', { class: 's' }, 'Se non indichi un carico, vale il tuo peso corporeo (per trazioni, parallele…)')), switchEl(!!d.pesoCorporeo, (v) => { d.pesoCorporeo = v; }, 'Usa il peso corporeo'))),
    // il resto è facoltativo e sta dietro un tocco: per usare un esercizio bastano i campi sopra
    h('div', { class: 'mt-3' }, apribile('Descrizione', () => [
      h('label', { class: 'field' }, h('span', null, 'Altri nomi (separati da virgola)'), h('input', { type: 'text', value: (d.aliases || []).join(', '), onInput: (e) => { d.aliases = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); } })),
      txt('Capacità allenata', 'capacita'), txt('Come si esegue', 'instructions', '', true), txt('Errori comuni', 'errors', '', true), txt('Cautele', 'caution', '', true),
      h('p', { class: 'group-f' }, 'Le indicazioni sono tue: l\'app non le verifica.')], { sub: 'Tecnica, errori, cautele, altri nomi (facoltativi)', aperto: !!(d.instructions || d.errors || d.caution || d.capacita || d.aliases?.length) })));
}
