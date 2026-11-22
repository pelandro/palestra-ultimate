// Profilo: dati atleta (vuoti finché non li inserisci), impostazioni, backup e ripristino.
import { h, icon, topBar, toast, askConfirm, openSheet, empty } from './kit.js';
import { replace } from './dom.js';
import { PROFILE_FIELDS, PROFILE_KEYS, isProfileEmpty } from '../core/profile.js';
import { ATTREZZI } from '../core/catalog.js';
import { validateBackup, setsToCsv } from '../core/backup.js';
import { formatDate, dateStr, daysBetween } from '../core/dates.js';
import { applyTheme } from './tema.js';
import { isInstalled } from './oggi.js';

const card = (href, title, sub) => h('a', { class: 'item', href }, h('div', { class: 'grow' }, h('div', { class: 't' }, title), h('div', { class: 'muted small' }, sub)), icon('avanti', 'chev'));

export async function hub(ctx) {
  const { repo, app } = ctx;
  const [profile, settings] = [await repo.getProfile(), await repo.getSettings()];
  const days = settings.lastBackupAt ? daysBetween(settings.lastBackupAt.slice(0, 10), dateStr()) : null;
  return h('div', null, topBar('Profilo'),
    h('div', { class: 'list' },
      card('#/profilo/dati', 'Dati atleta', isProfileEmpty(profile) ? 'Da compilare quando vuoi' : profile.nome || 'Compilato'),
      card('#/profilo/impostazioni', 'Impostazioni', `Tema ${settings.theme} · ${settings.effort.toUpperCase()} · passo ${String(settings.weightStep).replace('.', ',')} kg`),
      card('#/profilo/backup', 'Backup e dati', days === null ? 'Nessun backup ancora' : days === 0 ? 'Ultimo backup oggi' : `Ultimo backup ${days} giorni fa`)),
    h('div', { class: 'eyebrow' }, 'Programmazione con Claude'),
    h('div', { class: 'card' }, h('p', null, 'In arrivo nel prossimo aggiornamento: l\'app preparerà un riepilogo dei tuoi dati da incollare in Claude e importerà la proposta solo dopo il controllo e la tua approvazione.'),
      h('p', { class: 'muted small', style: 'margin-top:8px' }, 'Nessun dato lascia questo telefono se non lo copi tu.')),
    h('div', { class: 'eyebrow' }, 'Informazioni'),
    h('div', { class: 'card muted small' }, 'Palestra Ultimate · versione 0.1. I dati restano su questo dispositivo. Le schede e i consigli di questa app non sostituiscono un medico, un fisioterapista o un allenatore qualificato.',
      app.persisted === false && !isInstalled() ? h('p', { style: 'margin-top:8px' }, 'Archiviazione non ancora protetta dal browser: aggiungi l\'app alla schermata Home e fai backup regolari.') : null));
}

export async function dati(ctx) {
  const { repo } = ctx;
  const profile = await repo.getProfile();
  const hist = await repo.profileHistory();
  const draft = { ...profile };
  const labelOf = Object.fromEntries(PROFILE_FIELDS.flatMap((g) => g.items.map((i) => [i.key, i.label])));
  const root = h('div', null, topBar('Dati atleta', { back: '#/profilo' }));
  if (isProfileEmpty(profile)) root.append(h('div', { class: 'notice' }, 'Il profilo è vuoto. Nessun campo è obbligatorio e nessun valore viene inventato: compila quello che vuoi, quando vuoi.'));
  for (const g of PROFILE_FIELDS) {
    const c = h('div', { class: 'card' }, h('h2', { style: 'margin-bottom:12px' }, g.group));
    for (const f of g.items) {
      let input;
      if (f.type === 'equipment') {
        input = h('div', { class: 'checks' }, Object.entries(ATTREZZI).map(([k, v]) => h('label', null, h('input', { type: 'checkbox', checked: draft.attrezzatura.includes(k), onChange: (e) => { draft.attrezzatura = e.target.checked ? [...draft.attrezzatura, k] : draft.attrezzatura.filter((x) => x !== k); } }), v)));
      } else if (f.type === 'select') {
        input = h('select', { 'aria-label': f.label, onChange: (e) => { draft[f.key] = e.target.value; } }, f.options.map((o) => h('option', { value: o, selected: draft[f.key] === o }, o || '—')));
      } else if (f.type === 'textarea') {
        input = h('textarea', { 'aria-label': f.label, onInput: (e) => { draft[f.key] = e.target.value; } }, draft[f.key] || '');
      } else if (f.type === 'number') {
        input = h('input', { type: 'text', inputmode: 'decimal', value: draft[f.key] ?? '', placeholder: f.unit || '', 'aria-label': f.label, onInput: (e) => { const v = parseFloat(e.target.value.replace(',', '.')); draft[f.key] = Number.isFinite(v) ? v : ''; } });
      } else input = h('input', { type: 'text', value: draft[f.key] || '', 'aria-label': f.label, onInput: (e) => { draft[f.key] = e.target.value; } });
      c.append(h('div', { class: 'field' }, h('span', null, f.label, f.unit ? ` (${f.unit})` : ''), input, f.hint ? h('small', null, f.hint) : null));
    }
    root.append(c);
  }
  root.append(h('button', { class: 'btn primary big block', style: 'margin-top:16px', onClick: async () => {
    const res = await repo.saveProfile(draft);
    toast(res.changes.length ? 'Profilo salvato' : 'Nessuna modifica');
    if (res.changes.length) ctx.render();
  } }, 'Salva profilo'));
  if (hist.length) root.append(h('div', { class: 'eyebrow' }, 'Storico delle modifiche'), h('div', { class: 'list' }, hist.slice(0, 15).map((e) => h('div', { class: 'item', style: 'cursor:default' }, h('div', { class: 'grow' }, h('div', { class: 't' }, formatDate(e.at.slice(0, 10))), h('div', { class: 'muted small' }, e.changes.map((c) => labelOf[c.field] || c.field).join(', '))))))); 
  return root;
}

export async function impostazioni(ctx) {
  const { repo, app } = ctx;
  let s = await repo.getSettings();
  const box = h('div');
  const set = async (patch) => { s = await repo.saveSettings(patch); app.settings = s; if ('theme' in patch) applyTheme(s.theme); draw(); };
  const seg = (label, key, opts) => h('div', { class: 'field' }, h('span', null, label), h('div', { class: 'seg', style: 'margin:0' }, opts.map(([v, t]) => h('button', { 'aria-pressed': String(s[key] === v), onClick: () => set({ [key]: v }) }, t))));
  function draw() {
    replace(box,
      seg('Tema', 'theme', [['scuro', 'Scuro'], ['chiaro', 'Chiaro'], ['auto', 'Automatico']]),
      seg('Sforzo percepito', 'effort', [['rpe', 'RPE'], ['rir', 'RIR']]),
      h('p', { class: 'muted small', style: 'margin:-6px 0 14px' }, s.effort === 'rpe' ? 'RPE: quanto è stata dura la serie, da 6 a 10.' : 'RIR: quante ripetizioni avresti ancora potuto fare, da 0 a 4.'),
      seg('Passo dei kg nei pulsanti + e −', 'weightStep', [[1, '1'], [1.25, '1,25'], [2.5, '2,5'], [5, '5']]),
      seg('Promemoria backup dopo', 'backupReminderDays', [[7, '7 giorni'], [14, '14 giorni'], [30, '30 giorni']]),
      h('p', { class: 'muted small' }, 'Unità: chilogrammi.'));
  }
  draw();
  return h('div', null, topBar('Impostazioni', { back: '#/profilo' }), box);
}

// ---- Salvataggio file: su iPhone la condivisione è l'unico modo affidabile dall'app installata.
// Il file va costruito PRIMA del tocco: la condivisione deve partire subito dal gesto dell'utente.
// Restituisce 'condiviso', 'scaricato' (solo dove la condivisione non esiste), 'annullato' o 'errore'.
async function saveFile(file) {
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
      h('p', { class: 'muted' }, 'Il telefono non ha aperto la finestra di condivisione. Riprova con il pulsante qui sotto. Il backup NON è stato segnato come fatto.'),
      h('div', { class: 'stack', style: 'margin-top:14px' },
        h('button', { class: 'btn primary block', onClick: async () => { const r2 = await saveFile(file); if (r2 === 'condiviso' || r2 === 'scaricato') { close(); if (segna) { await ctx.repo.markBackupDone(); toast('Backup salvato'); ctx.render(); } } } }, icon('scarica'), 'Condividi il file'),
        h('button', { class: 'btn ghost block', onClick: () => { scarica(file); } }, 'Scarica invece'),
        h('button', { class: 'btn ghost block', onClick: () => close() }, 'Chiudi'))));
  }
}

export async function backup(ctx) {
  const { repo, app } = ctx;
  const settings = await repo.getSettings();
  const workouts = await repo.listWorkouts();
  const programs = await repo.listPrograms({ withArchived: true });
  const days = settings.lastBackupAt ? daysBetween(settings.lastBackupAt.slice(0, 10), dateStr()) : null;
  const root = h('div', null, topBar('Backup e dati', { back: '#/profilo' }));
  root.append(h('div', { class: 'card' },
    h('p', null, `${workouts.length} sedute · ${programs.length} schede`),
    h('p', { class: 'muted small', style: 'margin-top:4px' }, days === null ? 'Non hai ancora fatto nessun backup.' : `Ultimo backup: ${formatDate(settings.lastBackupAt.slice(0, 10))}${days ? ` (${days} giorni fa)` : ' (oggi)'}.`),
    h('p', { class: 'muted small', style: 'margin-top:8px' }, 'I dati sono salvati solo su questo dispositivo. Il backup è un file che puoi conservare dove vuoi (File, iCloud Drive, e-mail).')));
  if (app.warn) root.append(h('div', { class: 'notice danger', style: 'margin-top:10px' }, app.warn));
  // File costruiti all'apertura della schermata (i dati non cambiano mentre la si guarda): i pulsanti partono subito.
  const backupJson = JSON.stringify(await repo.exportBackup(), null, 2);
  const fileBackup = new File([backupJson], `palestra-ultimate-${dateStr()}.json`, { type: 'application/json' });
  const fileCsv = new File([setsToCsv(workouts)], `palestra-ultimate-serie-${dateStr()}.csv`, { type: 'text/csv' });
  root.append(h('div', { class: 'stack', style: 'margin-top:12px' },
    h('button', { class: 'btn primary big block', onClick: () => esportaFile(fileBackup, ctx) }, icon('scarica'), 'Esporta backup completo'),
    h('button', { class: 'btn block', onClick: () => esportaFile(fileCsv, ctx, { segna: false }) }, icon('scarica'), 'Esporta serie in CSV (per fogli di calcolo)'),
    h('label', { class: 'btn ghost block', style: 'cursor:pointer' }, icon('carica'), 'Ripristina da backup',
      h('input', { type: 'file', accept: '.json,application/json', class: 'sr', 'aria-label': 'Scegli il file di backup', onChange: (e) => restore(e.target.files[0], ctx, fileBackup) }))));
  root.append(h('div', { class: 'eyebrow' }, 'Conservazione dei dati'),
    h('div', { class: 'card small' },
      h('p', null, `Archivio: ${repo.backend.kind === 'indexeddb' ? 'IndexedDB del dispositivo' : 'temporaneo (non permanente)'}.`),
      h('p', { style: 'margin-top:6px' }, app.persisted === true ? 'Il browser ha concesso l\'archiviazione persistente.' : isInstalled() ? 'App installata sulla schermata Home.' : 'Per proteggere i dati su iPhone: Condividi → Aggiungi alla schermata Home, poi apri l\'app da lì. Safari può cancellare i dati dei siti non usati per giorni.')));
  return root;
}

async function restore(file, ctx, fileAttuali) {
  if (!file) return;
  const { repo } = ctx;
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { openSheet((close) => h('div', null, h('h2', null, 'File non valido'), h('p', { class: 'muted' }, 'Il file non è un backup leggibile. Nessun dato è stato modificato.'), h('button', { class: 'btn primary block', style: 'margin-top:14px', onClick: () => close() }, 'Chiudi'))); return; }
  const check = validateBackup(obj);
  if (!check.ok) {
    openSheet((close) => h('div', null, h('h2', null, 'Backup non valido'), h('ul', { style: 'padding-left:18px' }, check.errors.map((e) => h('li', null, e))), h('p', { class: 'muted small' }, 'Nessun dato è stato modificato.'), h('button', { class: 'btn primary block', style: 'margin-top:14px', onClick: () => close() }, 'Chiudi')));
    return;
  }
  const c = check.counts;
  openSheet((close) => h('div', null, h('h2', null, 'Ripristinare questo backup?'),
    h('p', null, `Contiene ${c.workouts || 0} sedute e ${c.programs || 0} schede${obj.exportedAt ? `, esportate il ${formatDate(obj.exportedAt.slice(0, 10))}` : ''}.`),
    h('div', { class: 'notice danger', style: 'margin-top:12px' }, 'I dati attuali di questo dispositivo verranno SOSTITUITI da quelli del backup.'),
    h('div', { class: 'stack', style: 'margin-top:12px' },
      h('button', { class: 'btn block', onClick: () => esportaFile(new File([fileAttuali], `palestra-ultimate-prima-del-ripristino-${dateStr()}.json`, { type: 'application/json' }), ctx, { segna: false }) }, icon('scarica'), 'Esporta prima i dati attuali'),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost grow', onClick: () => close() }, 'Annulla'),
        h('button', { class: 'btn danger grow', onClick: async () => {
          const res = await repo.importBackup(obj);
          close();
          if (res.ok) { toast('Backup ripristinato'); ctx.app.settings = await repo.getSettings(); applyTheme(ctx.app.settings.theme); ctx.render(); } else toast('Ripristino non riuscito');
        } }, 'Sostituisci')))));
}
