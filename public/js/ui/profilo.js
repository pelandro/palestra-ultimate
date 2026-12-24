// Profilo: dati atleta (vuoti finché non li inserisci), test, impostazioni, backup e ripristino.
import { creaEmergenza } from './emergenza.js';
import { creaCopie, copiaValida, GIORNI_COPIA } from '../data/copiaRipristino.js';
import { undoToast } from './comuni.js';
import { h, icon, page, section, list, cell, toast, openSheet, sheetBar, segmented, switchEl, notice, groupH, groupF, navButton, info, askConfirm } from './kit.js';
import { buildIcs, promemoriaEventi } from '../core/promemoria.js';
import { loadData, planFor } from './azioni.js';
import { PROFILE_FIELDS, PRIORITA, PRIORITA_MAX, isProfileEmpty, validaProfilo } from '../core/profile.js';
import { GIORNI_BREVI, GIORNI_NOMI, nomeMese } from '../core/dates.js';
import { pickExercise } from './elencoEsercizi.js';
import { ATTREZZI } from '../core/catalog.js';
import { validateBackup, migrateBackup, setsToCsv } from '../core/backup.js';
import { formatDate, dateStr, daysBetween, addDays } from '../core/dates.js';
import { applyTheme } from './tema.js';
import { schermoAccesoDisponibile } from './schermo.js';
import { BARRE, DISCHI_PREDEFINITI, normalizzaDischi } from '../core/dischi.js';
import { isInstalled } from './oggi.js';
import { autorizzaSalute, nativa, condividiFileNativo } from './piattaforma.js';
import { VERSIONE_APP } from '../core/versione.js';
import { FORMATO } from '../core/backup.js';
import { misureSchermo } from './vista.js';
import { collegamentoGarmin } from './garmin.js';
import { ultimoAggiornamento } from '../core/garmin.js';

// «Schermo» in Informazioni: misure per capire a distanza perché la pagina non arrivi in fondo (vedi vista.js)
function schermoTesto() {
  const m = misureSchermo();
  return `Pagina ${m.pagina} · schermo ${m.schermo} · area sicura ${m.areaSicura}${m.extra ? ` · estesa di ${m.extra}` : ''}${m.installata ? ' · installata' : ''}`;
}

// quante sezioni dei dati atleta hanno almeno un campo compilato (nessun campo è obbligatorio)
const sezioniCompilate = (f) => PROFILE_FIELDS.filter((g) => g.items.some((i) => (Array.isArray(f[i.key]) ? f[i.key].length : f[i.key] !== '' && f[i.key] != null))).length;

const initials = (name) => (name || '').trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

// Stato del collegamento per il sottotitolo del Profilo: non collegato, oppure collegato con l'ultimo aggiornamento dei dati salvati.
function statoGarmin(giorni) {
  if (!collegamentoGarmin()) return 'Non collegato: porta qui riposo, sonno e attività dell\'orologio';
  const u = ultimoAggiornamento(giorni);
  return u ? `Collegato · aggiornato il ${formatDate(u.slice(0, 10))}` : 'Collegato · ancora nessun dato scaricato';
}

export async function hub(ctx) {
  const { repo, app } = ctx;
  const [profile, settings, history, garminGiorni] = await Promise.all([repo.getProfile(), repo.getSettings(), repo.profileHistory(), repo.listGarminGiorni().catch(() => [])]);
  const days = settings.lastBackupAt ? daysBetween(settings.lastBackupAt.slice(0, 10), dateStr()) : null;
  const empty = isProfileEmpty(profile);
    const root = page({ title: 'Profilo' });
  root.append(h('a', { class: 'card tap gap-4', href: '#/profilo/dati', style: 'display:flex;align-items:center' },
    h('div', { class: 'fs-title2 fw-7', style: 'width:60px;height:60px;border-radius:50%;display:grid;place-items:center;background:var(--fill-2);color:var(--label);flex:none' }, initials(profile.nome) || icon('profilo')),
    h('div', { class: 'grow' }, h('div', { class: 'fs-title3 fw-7' }, profile.nome || 'Il tuo profilo'),
      h('div', { class: 'muted small' }, empty ? 'Esperienza, obiettivi, disponibilità: da compilare quando vuoi' : [`${sezioniCompilate(profile)} di ${PROFILE_FIELDS.length} sezioni`, history[0] ? `aggiornato il ${formatDate(history[0].at.slice(0, 10))}` : null].filter(Boolean).join(' · '))),
    icon('avanti', 'chev')));
  // test e diario del recupero stanno in Progressi (e in Oggi): qui non si ripetono
  root.append(groupH('App'), list(
    cell({ icon: 'regola', tint: 't-gray', title: 'Impostazioni', sub: `Tema, ${settings.effort.toUpperCase()}, recupero ${settings.restDefaultSec} s`, href: '#/profilo/impostazioni' }),
    cell({ icon: 'polso', tint: 't-info', title: 'Collegamento Garmin', sub: statoGarmin(garminGiorni), href: '#/profilo/garmin' }),
    cell({ icon: 'orologio', tint: 't-ultimate', title: 'Promemoria', sub: 'Sedute, tornei, test e backup nel Calendario del telefono', href: '#/profilo/promemoria' }),
    cell({ icon: 'archivio', tint: 't-gray', title: 'Backup e dati', sub: days === null ? 'Nessun backup ancora' : days === 0 ? 'Ultima esportazione oggi' : `Ultima esportazione ${days} giorni fa`, href: '#/profilo/backup' })));
  // «Chiedi una scheda a Claude» sta in Schede, accanto alle schede: non si ripete qui
  // Identificativo dei file in uso: lo comunica il service worker attivo (se c'è).
  const build = h('span', { class: 'num' }, '…');
  chiediBuild().then((b) => { build.textContent = b || (nativa() ? 'app per iPhone' : 'non disponibile'); });
  // i dettagli tecnici (file, formato, misure dello schermo) servono per una diagnosi: restano a un tocco, chiusi
  const tecnici = h('div', { class: 'mt-3', hidden: true, id: 'dettagli-tecnici' }, list(
    cell({ icon: 'lista', tint: 't-gray', title: 'Identificativo dei file', right: build }),
    cell({ icon: 'archivio', tint: 't-gray', title: 'Formato dei dati', value: String(FORMATO) }),
    cell({ icon: 'info', tint: 't-gray', title: 'Schermo', sub: schermoTesto() })));
  // «Dettagli tecnici» è una riga come le altre (si apre sotto): un testo in grassetto staccato dall'elenco non sembrava un comando
  const rigaTecnici = cell({ icon: 'lista', tint: 't-gray', title: 'Dettagli tecnici', value: 'Mostra', chevron: false, onClick: () => {
    tecnici.hidden = !tecnici.hidden;
    rigaTecnici.setAttribute('aria-expanded', String(!tecnici.hidden));
    rigaTecnici.querySelector('.v').textContent = tecnici.hidden ? 'Mostra' : 'Nascondi';
  } });
  rigaTecnici.setAttribute('aria-expanded', 'false');
  rigaTecnici.setAttribute('aria-controls', 'dettagli-tecnici');
  root.append(groupH('Informazioni'), list(
    cell({ icon: 'info', tint: 't-gray', title: 'Versione', value: VERSIONE_APP }),
    cell({ icon: 'carica', tint: 't-gray', title: 'Controlla aggiornamenti', onClick: () => controllaAggiornamenti() }),
    rigaTecnici),
  tecnici,
  groupF('Palestra Ultimate. I dati restano su questo dispositivo. Le indicazioni dell\'app non sostituiscono un medico, un fisioterapista o un allenatore qualificato.', { visibile: true }));
  if (app.persisted === false && !isInstalled()) root.append(groupF('Archiviazione non ancora protetta: aggiungi l\'app alla schermata Home e fai backup regolari.', { visibile: true }));
  return root;
}

const campoCompilato = (f, k) => (Array.isArray(f[k]) ? f[k].length > 0 : f[k] !== '' && f[k] != null);

// «Dati atleta»: un indice delle sezioni (con quanti campi sono compilati) e, per ogni sezione, la sua pagina con il proprio «Salva»
export async function dati(ctx, params) {
  const { repo } = ctx;
  const profile = await repo.getProfile();
  const hist = await repo.profileHistory();
  const idx = params?.sezione != null ? Number(params.sezione) : null;
  if (idx == null || !Number.isInteger(idx) || !PROFILE_FIELDS[idx]) {
    const lab = Object.fromEntries(PROFILE_FIELDS.flatMap((g) => g.items.map((i) => [i.key, i.label])));
    const radice = page({ title: 'Dati atleta', back: { href: '#/profilo', label: 'Profilo' } });
    if (isProfileEmpty(profile)) radice.append(notice('info', 'Nessun campo è obbligatorio e nessun valore viene inventato: compila quello che vuoi, quando vuoi.'));
    const utili = [['esperienzaPalestra', 'esperienza'], ['giorniDisponibili', 'giorni disponibili'], ['attrezzatura', 'attrezzatura'], ['obiettivoPrimario', 'obiettivo principale']]
      .filter(([k]) => !campoCompilato(profile, k)).map(([, nome]) => nome);
    if (utili.length) radice.append(h('p', { class: 'foot mx-1 mb-3' }, 'Per personalizzare la prossima scheda puoi indicare ' + utili.join(', ') + '.'));
    radice.append(list(...PROFILE_FIELDS.map((g, i) => {
      const fatti = g.items.filter((f) => campoCompilato(profile, f.key)).length;
      return cell({ title: g.group, sub: fatti ? `${fatti} di ${g.items.length} compilati` : 'Da compilare', href: `#/profilo/dati/${i}` });
    })));
    // (0.42.0) ogni modifica in una riga corta («20 campi»); con un tocco si vede quali
    if (hist.length) radice.append(section('Storico delle modifiche', {}, list(...hist.slice(0, 15).map((e) => {
      const n = e.changes.length;
      const breve = `${n} ${n === 1 ? 'campo' : 'campi'}`;
      const tutti = e.changes.map((c) => lab[c.field] || c.field).join(', ');
      const r = cell({ title: formatDate(e.at.slice(0, 10)), sub: breve, chevron: false, onClick: () => {
        const aperta = r.getAttribute('aria-expanded') === 'true';
        r.setAttribute('aria-expanded', String(!aperta));
        r.querySelector('.s').textContent = aperta ? breve : tutti;
      } });
      r.setAttribute('aria-expanded', 'false');
      return r;
    }))));
    return radice;
  }
  const draft = { ...profile };
  // errori vicino ai campi: testo sotto il campo, aria-invalid e collegamento per i lettori di schermo
  const errEls = {};
  const inputEls = {};
  const showErrors = (errors) => {
    for (const k of Object.keys(errEls)) {
      const msg = errors[k] || '';
      errEls[k].textContent = msg;
      errEls[k].hidden = !msg;
      const inp = inputEls[k];
      if (inp) { if (msg) { inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', `err-${k}`); } else { inp.removeAttribute('aria-invalid'); inp.removeAttribute('aria-describedby'); } }
    }
  };
  const checkOne = (k) => { const e = validaProfilo(draft).errors[k] || ''; showErrors({ ...currentErrors, [k]: e }); currentErrors[k] = e; };
  const currentErrors = {};
  const save = async () => {
    const check = validaProfilo(draft);
    if (!check.ok) {
      Object.assign(currentErrors, Object.fromEntries(Object.keys(errEls).map((k) => [k, check.errors[k] || ''])));
      showErrors(check.errors);
      const first = Object.keys(check.errors)[0];
      (inputEls[first] || errEls[first])?.scrollIntoView?.({ block: 'center' });
      inputEls[first]?.focus?.({ preventScroll: true });
      toast(Object.keys(check.errors).length === 1 ? 'Un campo non è valido: controlla il messaggio' : `${Object.keys(check.errors).length} campi non sono validi: controlla i messaggi`);
      return;
    }
    try {
      const res = await repo.saveProfile(draft);
      toast(res.changes.length ? 'Profilo salvato' : 'Nessuna modifica');
      if (res.changes.length) ctx.go('#/profilo/dati');
    } catch (e) {
      if (e.errors) { showErrors(e.errors); toast('Controlla i campi evidenziati'); } else toast('Non sono riuscito a salvare. Riprova.');
    }
  };
  const fieldErr = (key) => { const e = h('div', { class: 'ferr', id: `err-${key}`, role: 'alert', hidden: true }); errEls[key] = e; return e; };
  const root = page({ title: PROFILE_FIELDS[idx].group, back: { href: '#/profilo/dati', label: 'Dati atleta' }, actions: [navButton('Salva', { onClick: save, strong: true })] });
  // Etichette brevi: sulla stessa riga del campo (come Impostazioni di iOS). Etichette lunghe: sopra il campo.
  const LUNGA = innerWidth < 360 ? 12 : 24; // sugli schermi stretti anche le etichette medie vanno sopra il campo
  for (const g of [PROFILE_FIELDS[idx]]) {
    const cells = [];
    for (const f of g.items) {
      const lunga = f.label.length > LUNGA;
      const unita = f.unit ? ` (${f.unit})` : '';
      if (f.type === 'priorities') {
        const box = h('div', { class: 'checks', style: 'padding:var(--sp-2) 0', role: 'group', 'aria-label': f.label });
        const disegna = () => {
          const pieno = draft.priorita.length >= PRIORITA_MAX;
          box.replaceChildren(...Object.entries(PRIORITA).map(([k, v]) => {
            const attivo = draft.priorita.includes(k);
            return h('label', null, h('input', { type: 'checkbox', checked: attivo, disabled: pieno && !attivo, onChange: (e) => { draft.priorita = e.target.checked ? [...draft.priorita, k] : draft.priorita.filter((x) => x !== k); checkOne(f.key); disegna(); } }), v);
          }));
        };
        disegna();
        cells.push(h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, f.label), box, fieldErr(f.key)));
      } else if (f.type === 'multi') {
        const box = h('div', { class: 'checks', style: 'padding:var(--sp-2) 0', role: 'group', 'aria-label': f.label });
        const disegna = () => {
          const scelti = draft[f.key] || [];
          const pieno = f.max && scelti.length >= f.max;
          box.replaceChildren(...Object.entries(f.options).map(([k, v]) => {
            const attivo = scelti.includes(k);
            return h('label', null, h('input', { type: 'checkbox', checked: attivo, disabled: pieno && !attivo, onChange: (e) => { draft[f.key] = e.target.checked ? [...scelti, k] : scelti.filter((x) => x !== k); checkOne(f.key); disegna(); } }), v);
          }));
        };
        disegna();
        cells.push(h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, f.label), box, fieldErr(f.key)));
      } else if (f.type === 'weekdays') {
        const box = h('div', { class: 'daypick', role: 'group', 'aria-label': f.label, style: 'padding:var(--sp-2) 0' });
        const disegna = () => box.replaceChildren(...GIORNI_BREVI.map((g, gi) => {
          const wd = gi + 1;
          const attivo = (draft[f.key] || []).includes(wd);
          return h('button', { type: 'button', 'aria-pressed': String(attivo), 'aria-label': GIORNI_NOMI[gi], onClick: () => { draft[f.key] = attivo ? draft[f.key].filter((x) => x !== wd) : [...(draft[f.key] || []), wd].sort((a, b) => a - b); disegna(); } }, g);
        }));
        disegna();
        cells.push(h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, f.label), box, fieldErr(f.key)));
      } else if (f.type === 'months') {
        const box = h('div', { class: 'chips', role: 'group', 'aria-label': f.label, style: 'flex-wrap:wrap;padding:var(--sp-2) 0' });
        const disegna = () => box.replaceChildren(...Array.from({ length: 12 }, (_, i) => {
          const m = i + 1;
          const attivo = (draft[f.key] || []).includes(m);
          return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(attivo), 'aria-label': nomeMese(i), onClick: () => { draft[f.key] = attivo ? draft[f.key].filter((x) => x !== m) : [...(draft[f.key] || []), m].sort((a, b) => a - b); checkOne(f.key); disegna(); } }, nomeMese(i).slice(0, 3));
        }));
        disegna();
        cells.push(h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, f.label), box, fieldErr(f.key)));
      } else if (f.type === 'exercises') {
        const box = h('div', { class: 'chips', style: 'flex-wrap:wrap;padding:var(--sp-2) 0' });
        const nomi = new Map((await ctx.repo.listExercises({ withArchived: true })).map((e) => [e.id, e.name]));
        const disegna = () => box.replaceChildren(
          ...(draft[f.key] || []).map((id) => h('button', { type: 'button', class: 'chip', 'aria-label': `Togli ${nomi.get(id) || id} ${f.togliDa || 'dagli esercizi da evitare'}`, onClick: () => { draft[f.key] = draft[f.key].filter((x) => x !== id); disegna(); } }, `${nomi.get(id) || id} ✕`)),
          f.max && (draft[f.key] || []).length >= f.max ? '' : h('button', { type: 'button', class: 'chip', 'aria-label': `Aggiungi: ${f.titoloScelta || 'Esercizio da evitare'}`, onClick: async () => {
            const e = await pickExercise(ctx.repo, { title: f.titoloScelta || 'Esercizio da evitare', exclude: draft[f.key] || [] });
            if (e) { nomi.set(e.id, e.name); draft[f.key] = [...(draft[f.key] || []), e.id]; checkOne(f.key); disegna(); }
          } }, '+ Aggiungi'));
        disegna();
        cells.push(h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, f.label), box, fieldErr(f.key)));
      } else if (f.type === 'equipment') {
        cells.push(h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, f.label),
          h('div', { class: 'checks', style: 'padding:var(--sp-2) 0' }, Object.entries(ATTREZZI).map(([k, v]) => h('label', null, h('input', { type: 'checkbox', checked: draft.attrezzatura.includes(k), onChange: (e) => { draft.attrezzatura = e.target.checked ? [...draft.attrezzatura, k] : draft.attrezzatura.filter((x) => x !== k); } }), v)))));
      } else if (f.type === 'select') {
        cells.push(h('div', { class: `formcell${lunga ? ' col' : ''}` }, h('label', null, f.label), h('select', { 'aria-label': f.label, onChange: (e) => { draft[f.key] = e.target.value; } }, f.options.map((o) => h('option', { value: o, selected: draft[f.key] === o }, o || 'Non indicato')))));
      } else if (f.type === 'textarea') {
        const ta = h('textarea', { 'aria-label': f.label, placeholder: f.hint || '', onInput: (e) => { draft[f.key] = e.target.value; if (currentErrors[f.key]) checkOne(f.key); }, onChange: () => checkOne(f.key) }, draft[f.key] || '');
        inputEls[f.key] = ta;
        cells.push(h('div', { class: 'formcell col' }, h('label', null, f.label), ta, fieldErr(f.key)));
      } else if (f.type === 'number') {
        // l'unità sta accanto al valore (o nell'etichetta se è lunga): il segnaposto è solo un trattino
        // si tiene quello che l'utente scrive (con la virgola o il punto): lo controlla il core, qui e al salvataggio
        const shown = draft[f.key] === '' || draft[f.key] == null ? '' : String(draft[f.key]).replace('.', ',');
        draft[f.key] = shown;
        const input = h('input', { type: 'text', inputmode: f.int ? 'numeric' : 'decimal', value: shown, placeholder: '—', 'aria-label': f.label + unita, autocomplete: 'off', onInput: (e) => { draft[f.key] = e.target.value; if (currentErrors[f.key]) checkOne(f.key); }, onChange: () => checkOne(f.key) });
        inputEls[f.key] = input;
        cells.push(h('div', { class: `formcell${lunga ? ' col' : ''}` }, h('label', null, lunga ? f.label + unita : f.label), input, !lunga && f.unit ? h('span', { class: 'unit' }, f.unit) : null, fieldErr(f.key)));
      } else {
        { const inp = h('input', { type: 'text', value: draft[f.key] || '', placeholder: 'facoltativo', 'aria-label': f.label, onInput: (e) => { draft[f.key] = e.target.value; if (currentErrors[f.key]) checkOne(f.key); }, onChange: () => checkOne(f.key) }); inputEls[f.key] = inp; cells.push(h('div', { class: `formcell${lunga ? ' col' : ''}` }, h('label', null, f.label), inp, fieldErr(f.key))); }
      }
    }
    root.append(h('div', { class: 'list' }, cells));
    const hints = g.items.filter((f) => f.hint && f.type !== 'textarea').map((f) => f.hint); // i campi a scelta mettono la spiegazione sotto il gruppo
    if (hints.length) root.append(groupF(hints.join(' ')));
  }
  root.append(h('button', { class: 'btn primary block mt-5', onClick: save }, 'Salva profilo'));
  return root;
}

// Gli allenamenti di campo previsti (core/campo.js): interruttore e pause. Si accendono da oggi, mai all'indietro.
function campoImpostazioni(s, giorni, set, ridisegna) {
  const sotto = giorni.length ? `Nei giorni ${giorni.map((d) => GIORNI_NOMI[d - 1].slice(0, 3).toLowerCase()).join(', ')} del profilo, da confermare con un tocco`
    : 'Prima scegli i giorni di allenamento in Profilo → Dati atleta';
  const pause = s.campoPause || [];
  return [
    list(h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Mostrali nel calendario'), h('div', { class: 's' }, sotto)),
      switchEl(!!s.campoInCalendario, (v) => set(v ? { campoInCalendario: true, campoDal: dateStr() } : { campoInCalendario: false }), 'Mostra gli allenamenti di campo nel calendario'))),
    pause.length ? h('div', { class: 'mt-3' }, list(...pause.map((x, i) => h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, x.al ? `In pausa dal ${formatDate(x.dal)} al ${formatDate(x.al)}` : `In pausa dal ${formatDate(x.dal)}`)),
      h('button', { class: 'btn sm plain pr-0', onClick: async () => { await set({ campoPause: pause.filter((_, j) => j !== i) }); ridisegna(); } }, 'Togli'))))) : null,
  ].filter(Boolean);
}

// Apple Salute (solo app nativa): tre interruttori spenti di default; accendendone uno si chiede il permesso di iOS.
function saluteImpostazioni(s, set, sw) {
  const voce = (label, key, sub, permesso, spiega) => h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, label, spiega ? info(label, spiega) : null), h('div', { class: 's' }, sub)),
    switchEl(!!s[key], async (v) => {
      await set({ [key]: v });
      if (!v) return;
      const r = await autorizzaSalute(permesso);
      if (!r.disponibile) toast('Apple Salute non è disponibile su questo dispositivo', { duration: 5200 });
    }, label));
  return [
    groupH('Apple Salute'),
    list(
      voce('Scrivi gli allenamenti', 'saluteScrivi', 'Forza, con inizio e fine', { scrivi: true }, 'A seduta chiusa scrive in Salute l\'allenamento di forza con inizio e fine, senza calorie (l\'app non le misura). Se un\'altra app, per esempio l\'orologio, ha già lo stesso allenamento, non lo scrive due volte. Le sedute di prima non si aggiungono.'),
      voce('Proponi il peso di Salute', 'salutePeso', 'Lo confermi tu in Oggi', { peso: true }),
      voce('Proponi corse e Ultimate', 'saluteAttivita', 'Registrati da altre app', { attivita: true }, 'In Oggi compaiono le corse e gli allenamenti di frisbee degli ultimi giorni registrati in Salute da altre app: li aggiungi con un tocco, poi scrivi la fatica. Con Garmin collegato le attività di Garmin non si ripropongono.')),
    groupF('Se non vedi niente, controlla i permessi nell\'app Salute → Condivisione → App → Palestra. I dati restano sul telefono.'),
  ];
}

export async function impostazioni(ctx) {
  const { repo, app } = ctx;
  let s = await repo.getSettings();
  const giorniCampo = (await repo.getProfile()).giorniCampo || [];
  const set = async (patch) => { s = await repo.saveSettings(patch); app.settings = s; if ('theme' in patch) applyTheme(s.theme); document.dispatchEvent(new Event('pu-impostazioni')); };
  // (0.42.0) `spiega`: la spiegazione lunga sta dietro «ⓘ» accanto al titolo; sotto resta una riga sola
  const sw = (label, key, sub, spiega) => h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, label, spiega ? info(label, spiega) : null), sub ? h('div', { class: 's' }, sub) : null), switchEl(!!s[key], (v) => set({ [key]: v }), label));
  return page({ title: 'Impostazioni', back: { href: '#/profilo', label: 'Profilo' } },
    groupH('Aspetto'), segmented([['scuro', 'Scuro'], ['chiaro', 'Chiaro'], ['auto', 'Automatico']], s.theme, (v) => set({ theme: v }), 'Tema'),
    groupH('Registrazione delle serie'),
    h('div', { class: 'ctl-t' }, 'Come misuri lo sforzo'),
    segmented([['rpe', 'RPE'], ['rir', 'RIR']], s.effort, (v) => set({ effort: v }), 'Sforzo percepito'),
    h('div', { class: 'group-f' }, 'RPE: quanto è stata dura la serie, da 6 a 10. RIR: quante ripetizioni avresti ancora potuto fare, da 0 a 4.'),
    h('div', { class: 'ctl-t mt-3' }, 'Passo dei kg nei pulsanti + e −'),
    segmented([[1, '1'], [1.25, '1,25'], [2.5, '2,5'], [5, '5']], s.weightStep, (v) => set({ weightStep: v }), 'Passo dei kg nei pulsanti + e −'),
    h('div', { class: 'ctl-t mt-3' }, 'Bilanciere'),
    segmented(BARRE.map((x) => [x, `${x} kg`]), Number(s.barraKg) || 20, (v) => set({ barraKg: v }), 'Peso del bilanciere'),
    h('div', { class: 'ctl-t mt-3' }, 'Dischi che hai (kg, uno per lato)'),
    h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Dischi disponibili in kg, separati da virgole', value: (normalizzaDischi(s.dischiKg).length ? normalizzaDischi(s.dischiKg) : DISCHI_PREDEFINITI).map((x) => String(x).replace('.', ',')).join('; '),
      onChange: (ev) => set({ dischiKg: normalizzaDischi(String(ev.target.value).split(/[;\s]+/).map((x) => parseFloat(x.replace(',', '.')))) }) }),
    h('div', { class: 'group-f' }, 'In seduta, sotto il carico dei lavori con il bilanciere, vedi quali dischi mettere per lato. Separa i valori con un punto e virgola.'),
    nativa() ? h('div', { class: 'mt-3' }, list(h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Barra delle schede di iOS'), h('div', { class: 's' }, 'Usa la barra in vetro liquido del sistema (iOS 26). Se la preferisci com\'era, spegnila: torna quella dell\'app.')), switchEl(s.barraNativa !== false, (v) => set({ barraNativa: v }), 'Barra delle schede di iOS')))) : null,
    nativa() ? h('div', { class: 'mt-3' }, list(
      h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Recupero a schermo bloccato', info('Recupero a schermo bloccato', 'Con il telefono bloccato o in un\'altra app vedi il tempo che manca e la prossima serie, anche nella Dynamic Island. Serve iOS 16.2; si può spegnere anche dalle Impostazioni di iPhone.')), h('div', { class: 's' }, 'Tempo e prossima serie (iOS 16.2)')), switchEl(s.recuperoBloccoSchermo !== false, (v) => set({ recuperoBloccoSchermo: v }), 'Recupero a schermo bloccato')),
      sw('Avviso a fine recupero', 'avvisoRecupero', 'Notifica anche con lo schermo bloccato', 'Una notifica del telefono quando il recupero finisce, anche con lo schermo bloccato o in un\'altra app. La prima volta iOS chiede il permesso.'),
      sw('Copia automatica dei dati', 'backupAutomatico', 'Una al giorno, sullo stesso telefono', 'Una volta al giorno salva una copia dei dati nella cartella «File» dell\'app (ultime 7 copie). È sullo stesso telefono: non sostituisce il backup salvato altrove.'))) : null,
    ...(nativa() ? saluteImpostazioni(s, set, sw) : []),
    h('div', { class: 'mt-3' }, list(sw('Comandi della serie fissi in basso', 'comandiFissi', '«Fatta» sempre nello stesso punto', 'In seduta carico, ripetizioni e «Fatta» restano fissi in fondo allo schermo, sempre nello stesso punto, e sopra scorre l\'elenco. Se li spegni tornano dentro l\'esercizio.'))),
    groupH('Recupero e schermo'),
    list(sw('Il timer parte da solo dopo «Fatta»', 'restAuto'), sw('Suono alla fine', 'restSound', 'Su iPhone non suona con il silenzioso attivo'),
      sw('Schermo sempre acceso in seduta', 'schermoAcceso', schermoAccesoDisponibile() ? 'Usa un po\' più di batteria' : 'Questo browser non lo consente', schermoAccesoDisponibile()
        ? 'Mentre la seduta è aperta il telefono non si blocca, così tra una serie e l\'altra non devi sbloccarlo. Usa un po\' più di batteria.'
        : 'Questo browser non lo consente: su iPhone serve iOS 16.4 in Safari, iOS 18.4 con l\'app sulla schermata Home.')),
    h('div', { class: 'ctl-t mt-3' }, 'Recupero predefinito'),
    segmented([[60, '1′'], [90, '1′30'], [120, '2′'], [180, '3′']], s.restDefaultSec, (v) => set({ restDefaultSec: v }), 'Recupero predefinito'),
    h('div', { class: 'group-f' }, 'Si usa quando la scheda non indica il recupero dell\'esercizio.'),
    groupH('Allenamenti di campo'),
    ...campoImpostazioni(s, giorniCampo, set, async () => ctx.render()),
    groupH('Promemoria e diario'),
    list(sw('Proponi «Come stai oggi?» in Oggi', 'recoveryPrompt', 'Facoltativo: sonno, stanchezza, indolenzimento')),
    h('div', { class: 'ctl-t mt-3' }, 'Promemoria del backup'),
    segmented([[7, '7 giorni'], [14, '14 giorni'], [30, '30 giorni']], s.backupReminderDays, (v) => set({ backupReminderDays: v }), 'Promemoria backup'),
    h('div', { class: 'group-f' }, 'Ogni quanti giorni ricordarti di fare il backup.'),
    groupH('Suggerimenti'),
    list(cell({ icon: 'ripristina', tint: 't-gray', title: 'Mostra di nuovo i suggerimenti chiusi', cls: 'accent', chevron: false, onClick: async () => { await set({ dismissedHints: [] }); toast('Suggerimenti ripristinati'); } })),
  );
}

// ---- Salvataggio file: su iPhone la condivisione è l'unico modo affidabile dall'app installata.
// Il file va costruito PRIMA del tocco: la condivisione deve partire subito dal gesto dell'utente.
// Restituisce 'condiviso', 'scaricato' (solo dove la condivisione non esiste), 'annullato' o 'errore'.
async function saveFile(file) {
  const nativo = await condividiFileNativo(file); // app iOS per TestFlight: foglio di condivisione nativo
  if (nativo) return nativo;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name }); return 'condiviso'; } catch (e) { return e.name === 'AbortError' ? 'annullato' : 'errore'; }
  }
  scarica(file);
  return 'scaricato';
}

function scarica(file) {
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name, style: 'display:none' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Salva e, solo se il file è davvero uscito, segna il backup come fatto.
async function esportaFile(file, ctx, { segna = true } = {}) {
  const r = await saveFile(file);
  if (r === 'condiviso' || r === 'scaricato') {
    if (segna) { await ctx.repo.markBackupDone(); toast(r === 'condiviso' ? 'Backup salvato' : 'Backup scaricato: controlla la cartella Download'); ctx.render(); }
    else toast('File pronto');
  } else if (r === 'errore') {
    openSheet((close) => h('div', null, h('h2', null, 'Non sono riuscito a salvare il file'),
      h('p', { class: 'muted mb-4' }, 'Il telefono non ha aperto la finestra di condivisione. Riprova con il pulsante qui sotto. Il backup NON è stato segnato come fatto.'),
      h('div', { class: 'stack' },
        h('button', { class: 'btn primary block', onClick: async () => { const r2 = await saveFile(file); if (r2 === 'condiviso' || r2 === 'scaricato') { close(); if (segna) { await ctx.repo.markBackupDone(); toast('Backup salvato'); ctx.render(); } } } }, icon('scarica'), 'Condividi il file'),
        h('button', { class: 'btn gray block', onClick: () => { scarica(file); } }, 'Scarica invece'),
        h('button', { class: 'btn plain block', onClick: () => close() }, 'Chiudi'))));
  }
}

export async function backup(ctx) {
  const { repo, app } = ctx;
  const settings = await repo.getSettings();
  const workouts = await repo.listWorkouts();
  const [programs, events, tests] = await Promise.all([repo.listPrograms({ withArchived: true }), repo.listEvents(), repo.listTests()]);
  const days = settings.lastBackupAt ? daysBetween(settings.lastBackupAt.slice(0, 10), dateStr()) : null;
  // File costruiti all'apertura della schermata (i dati non cambiano mentre la si guarda): i pulsanti partono subito.
  const backupJson = JSON.stringify(await repo.exportBackup(), null, 2);
  const fileBackup = new File([backupJson], `palestra-ultimate-${dateStr()}.json`, { type: 'application/json' });
  const fileCsv = new File([setsToCsv(workouts)], `palestra-ultimate-serie-${dateStr()}.csv`, { type: 'text/csv' });
  const root = page({ title: 'Backup e dati', back: { href: '#/profilo', label: 'Profilo' } });
  if (app.warn) root.append(notice('danger', app.warn));
  const carta = await cartaCopia(ctx);
  if (carta) root.append(carta);
  root.append(h('div', { class: 'card' },
    h('div', { class: 'grid2', style: 'grid-template-columns:repeat(4,1fr);text-align:center' },
      ...[[workouts.length, 'sedute'], [programs.filter((p) => !p.eliminata).length, 'schede'], [events.length, 'attività'], [tests.length, 'test']].map(([n, l]) => h('div', null, h('div', { class: 'mid' }, String(n)), h('div', { class: 'foot' }, l)))),
    h('p', { class: 'foot mt-3', style: 'text-align:center' }, days === null ? 'Nessuna esportazione del backup registrata.' : `Ultima esportazione · ${formatDate(settings.lastBackupAt.slice(0, 10))}${days ? ` (${days} giorni fa)` : ' (oggi)'}.`)));
  root.append(h('div', { class: 'stack mt-4' },
    h('button', { class: 'btn primary block', onClick: () => esportaFile(fileBackup, ctx) }, icon('scarica'), 'Esporta backup completo'),
    h('button', { class: 'btn gray block', onClick: () => esportaFile(fileCsv, ctx, { segna: false }) }, icon('scarica'), 'Esporta serie in CSV')));
  root.append(groupF('Il backup JSON contiene anche dati personali. Conservalo in una posizione privata e verifica che il file si apra. Il CSV contiene le serie per i fogli di calcolo.'));
  // il ripristino sostituisce i dati: sta separato dalle esportazioni, in una sezione sua
  root.append(groupH('Ripristino'), h('div', { class: 'stack' },
    h('label', { class: 'btn gray block', style: 'cursor:pointer' }, icon('carica'), 'Ripristina da backup',
      h('input', { type: 'file', accept: '.json,application/json', class: 'sr', 'aria-label': 'Scegli il file di backup', onChange: (e) => restore(e.target.files[0], ctx, fileBackup) }))),
    groupF(`Sostituisce i dati di questo dispositivo con quelli del file. Quelli attuali vengono tenuti da parte per ${GIORNI_COPIA} giorni, così puoi annullare.`));
  root.append(groupH('Conservazione dei dati'), list(
    cell({ title: 'Archivio', value: repo.backend.kind === 'indexeddb' ? 'Sul dispositivo' : 'Temporaneo' }),
    cell({ title: 'Protezione del browser', value: app.persisted === true ? 'Attiva' : isInstalled() ? 'App installata' : 'Non garantita' })));
  if (app.persisted !== true && !isInstalled()) root.append(groupF('Per proteggere i dati su iPhone: Condividi → Aggiungi alla schermata Home, poi apri l\'app da lì. Safari può cancellare i dati dei siti non usati per giorni.', { visibile: true }));
  return root;
}

async function restore(file, ctx, fileAttuali) {
  if (!file) return;
  const { repo } = ctx;
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { openSheet((close) => h('div', null, sheetBar('File non valido', { onDone: close, doneLabel: 'Chiudi' }), h('p', { class: 'muted' }, 'Il file non è un backup leggibile. Nessun dato è stato modificato.')), { label: 'File non valido' }); return; }
  const check = validateBackup(migrateBackup(obj));
  if (!check.ok) {
    openSheet((close) => h('div', null, sheetBar('Backup non valido', { onDone: close, doneLabel: 'Chiudi' }), h('ul', { class: 'pl-4' }, check.errors.map((e) => h('li', null, e))), h('p', { class: 'foot' }, 'Nessun dato è stato modificato.')), { label: 'Backup non valido' });
    return;
  }
  const c = check.counts;
  const attuali = validateBackup(JSON.parse(await fileAttuali.text())).counts;
  openSheet((close) => h('div', null, sheetBar('Ripristinare questo backup?', { onCancel: close }),
    h('p', null, `Contiene ${c.workouts || 0} sedute, ${c.programs || 0} schede, ${c.events || 0} attività e ${c.tests || 0} test${obj.exportedAt ? `, esportati il ${formatDate(obj.exportedAt.slice(0, 10))}` : ''}.`),
    h('div', { class: 'list mt-3' }, ...[['workouts', 'Sedute'], ['programs', 'Schede'], ['events', 'Attività'], ['tests', 'Test']].map(([key, title]) =>
      cell({ title, sub: 'Sul dispositivo → nel backup', value: (attuali?.[key] || 0) + ' → ' + (c[key] || 0), chevron: false }))),
    obj.formato === 1 ? h('p', { class: 'foot mt-2' }, 'Backup di una versione precedente: viene convertito senza perdere nulla.') : null,
    h('div', { class: 'notice danger mt-3' }, icon('attenzione'), h('div', null, 'I dati attuali di questo dispositivo verranno SOSTITUITI da quelli del backup.')),
    h('div', { class: 'stack mt-3' },
      h('button', { class: 'btn gray block', onClick: () => esportaFile(new File([fileAttuali], `palestra-ultimate-prima-del-ripristino-${dateStr()}.json`, { type: 'application/json' }), ctx, { segna: false }) }, icon('scarica'), 'Esporta prima i dati attuali'),
      h('button', { class: 'btn danger block', onClick: async () => {
        // prima si mette da parte ciò che c'è: senza copia non si sostituisce nulla
        try { await creaCopie().salva({ at: new Date().toISOString(), backup: JSON.parse(await fileAttuali.text()) }); }
        catch { toast('Non riesco a mettere da parte i dati attuali: esportali prima con il pulsante sopra'); return; }
        const res = await repo.importBackup(obj);
        close();
        if (res.ok) {
          creaEmergenza().togli(); await dopoRipristino(ctx);
          undoToast('Backup ripristinato', () => annullaRipristino(ctx));
        } else toast('Ripristino non riuscito');
      } }, 'Sostituisci'))), { label: 'Ripristinare questo backup?' });
}

async function dopoRipristino(ctx) {
  ctx.app.settings = await ctx.repo.getSettings();
  applyTheme(ctx.app.settings.theme);
  ctx.render();
}

async function annullaRipristino(ctx) {
  const copie = creaCopie();
  const c = await copie.leggi().catch(() => null);
  if (!c) { toast('La copia non c\'è più'); return; }
  const res = await ctx.repo.importBackup(c.backup);
  if (!res.ok) { toast('Non riesco a tornare indietro'); return; }
  await copie.togli().catch(() => {});
  toast('Ripristino annullato: ci sono di nuovo i dati di prima');
  await dopoRipristino(ctx);
}

// «Annulla il ripristino»: la copia dei dati precedenti resta per qualche giorno.
async function cartaCopia(ctx) {
  const copie = creaCopie();
  const c = await copie.leggi().catch(() => null);
  if (!c) return null;
  if (!copiaValida(c, dateStr())) { await copie.togli().catch(() => {}); return null; }
  const n = validateBackup(c.backup).counts || {};
  return h('div', { class: 'card mt-4' },
    h('p', null, `Hai ripristinato un backup il ${formatDate(c.at.slice(0, 10))}.`),
    h('p', { class: 'foot mt-1' }, `I dati di prima (${n.workouts || 0} sedute, ${n.programs || 0} schede) sono ancora su questo telefono per ${GIORNI_COPIA} giorni.`),
    h('button', { class: 'btn gray block mt-3', onClick: async () => {
      if (!(await askConfirm({ title: 'Annullare il ripristino?', text: 'Tornano i dati di prima del ripristino. Quello che hai registrato dopo si perde.', ok: 'Annulla il ripristino', danger: true }))) return;
      await annullaRipristino(ctx);
    } }, 'Annulla il ripristino'));
}

// Chiede al service worker attivo l'impronta dei file in uso.
function chiediBuild() {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return Promise.resolve(null);
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(null), 1500);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data); };
    sw.postMessage('versione', [ch.port2]);
  });
}

async function controllaAggiornamenti() {
  if (nativa()) { toast('Questa app si aggiorna da TestFlight: apri TestFlight per l\'ultima versione'); return; }
  const reg = await navigator.serviceWorker?.getRegistration?.();
  if (!reg) { toast('Aggiornamenti automatici non disponibili qui'); return; }
  toast('Controllo…');
  try { await reg.update(); } catch { toast('Non riesco a controllare: sei connesso a internet?'); return; }
  // la nuova versione, se c'è, si scarica in background e compare l'avviso «Aggiornamento disponibile»
  await new Promise((r) => setTimeout(r, 2500));
  if (reg.waiting || reg.installing) toast('Aggiornamento trovato: tocca «Aggiorna» nell\'avviso in alto');
  else toast('Hai già l\'ultima versione');
}

// ---- Promemoria: un file di calendario (.ics) per l'app Calendario del telefono. Le notifiche dell'app non sono
// affidabili su iPhone (una PWA le riceve solo da un server, che qui non c'è), il calendario invece avvisa sempre.
export async function promemoria(ctx) {
  const { repo } = ctx;
  const today = dateStr();
  const data = await loadData(repo);
  const plan = planFor(data, today, addDays(today, 28), today);
  const opz = { sedute: true, attivita: true, test: false, backup: false };
  const eventi = () => promemoriaEventi({ plan, events: data.events, settings: data.settings, today, opzioni: opz });
  const conta = (o) => promemoriaEventi({ plan, events: data.events, settings: data.settings, today, opzioni: { [o]: true } }).length;
  let file = null;
  const build = () => { file = new File([buildIcs(eventi(), new Date().toISOString())], `promemoria-palestra-${today}.ics`, { type: 'text/calendar' }); };
  build();
  const btn = h('button', { class: 'btn primary block mt-4' });
  const info = h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0', 'aria-live': 'polite' });
  const refresh = () => {
    const n = eventi().length;
    btn.replaceChildren(icon('carica'), n ? `Aggiungi al Calendario (${n} ${n === 1 ? 'evento' : 'eventi'})` : Object.values(opz).some(Boolean) ? 'Niente da aggiungere per ora' : 'Scegli almeno un promemoria');
    btn.disabled = !n;
    info.textContent = n ? 'Si apre la condivisione del telefono: scegli «Calendario» (o apri il file) e conferma.' : '';
  };
  const sw = (label, sub, key, n) => h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, label), h('div', { class: 's' }, sub)),
    switchEl(!!opz[key], (v) => { opz[key] = v; build(); refresh(); }, label));
  btn.addEventListener('click', async () => {
    const r = await saveFile(file);
    if (r === 'condiviso') toast('File pronto: confermalo nel Calendario');
    else if (r === 'scaricato') toast('File scaricato: aprilo per aggiungere gli eventi');
    else if (r === 'errore') toast('Non sono riuscito ad aprire la condivisione. Riprova.');
  });
  refresh();
  const nSed = conta('sedute');
  const nAtt = conta('attivita');
  return page({ title: 'Promemoria', back: { href: '#/profilo', label: 'Profilo' } },
    h('div', { class: 'notice' }, icon('info'), h('div', null, 'Gli avvisi li dà il Calendario del telefono, anche con l\'app chiusa. L\'app da sola non può mandarti notifiche affidabili su iPhone senza un server, e qui i dati restano sul telefono.')),
    groupH('Cosa aggiungere'),
    list(
      sw('Sedute previste', nSed ? `Le prossime 4 settimane (${nSed}). Avviso la mattina alle 8.` : 'Nessuna seduta prevista nelle prossime 4 settimane.', 'sedute'),
      sw('Tornei e attività', nAtt ? `In programma (${nAtt}). Avviso il giorno prima alle 18.` : 'Nessuna attività in programma.', 'attivita'),
      sw('Ripeti i test atletici', 'Ogni 6 settimane, come promemoria ricorrente.', 'test'),
      sw('Fai il backup', `Ogni ${data.settings.backupReminderDays || 14} giorni, come promemoria ricorrente.`, 'backup')),
    btn, info,
    groupF('È una copia di oggi: se cambi scheda o date, esporta di nuovo e controlla nel Calendario gli eventi già importati. Nel file ci sono solo nomi di sedute e attività, date e brevi frasi.'));
}
