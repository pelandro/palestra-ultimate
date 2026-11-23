// Diario del recupero: scheda in «Oggi», foglio di registrazione e riepilogo nei progressi.
// Sono sensazioni dell'utente (1–5): nessun punteggio complessivo, nessun consiglio automatico, nessuna diagnosi.
import { h, icon, openSheet, sheetBar, askConfirm, toast, cell } from './kit.js';
import { CAMPI_RECUPERO, MAX_NOTA_RECUPERO, recoverySummary } from '../core/recupero.js';
import { formatDate, dateStr } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { sparkline } from './chart.js';

// «Non oggi» vale solo per oggi e solo su questo telefono: non è un dato da conservare né da esportare.
const nascosto = (date) => { try { return localStorage.getItem('pu-recupero-no') === date; } catch { return false; } };
const nascondi = (date) => { try { localStorage.setItem('pu-recupero-no', date); } catch { /* facoltativo */ } };

// Foglio di registrazione di un giorno (nuovo o da modificare).
export async function recoverySheet(ctx, date, esistente = null) {
  const cur = esistente || (await ctx.repo.getRecovery(date)) || {};
  const a = { note: cur.note || '' };
  for (const c of CAMPI_RECUPERO) a[c.key] = cur[c.key] ?? null;
  return new Promise((resolve) => {
    openSheet((close, cancel) => {
      const err = h('p', { class: 'foot', role: 'alert', style: 'color:var(--danger);min-height:18px' });
      const rows = CAMPI_RECUPERO.map((c) => {
        const grp = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': `${c.label}: da 1 (${c.min.toLowerCase()}) a 5 (${c.max.toLowerCase()})` });
        const draw = () => grp.replaceChildren(...[1, 2, 3, 4, 5].map((v) => h('button', { 'aria-pressed': String(a[c.key] === v), 'aria-label': `${c.label} ${v}`, onClick: () => { a[c.key] = a[c.key] === v ? null : v; draw(); } }, String(v))));
        draw();
        return h('div', { style: 'margin-bottom:12px' }, h('div', { class: 'flabel', style: 'margin-bottom:6px' }, c.label), grp,
          h('div', { class: 'row between foot', style: 'margin:4px 6px 0' }, h('span', null, `1 · ${c.min}`), h('span', null, `5 · ${c.max}`)));
      });
      const note = h('textarea', { 'aria-label': 'Nota', maxlength: String(MAX_NOTA_RECUPERO), placeholder: 'Facoltativa: per esempio come hai dormito o dove senti fatica', onInput: (e) => { a.note = e.target.value; } }, a.note);
      const write = async (fields, msg) => {
        try { const rec = await ctx.repo.saveRecovery({ date, ...fields }); close(rec); toast(msg); ctx.render(); resolve(rec); } catch (x) { err.textContent = x.message; }
      };
      const remove = async () => {
        if (!(await askConfirm({ title: 'Togliere questa registrazione?', text: 'Potrai annullare subito dopo.', ok: 'Togli', danger: true }))) return;
        await ctx.repo.deleteRecovery(date);
        close(null);
        toast('Registrazione tolta', { action: { label: 'Annulla', fn: async () => { await ctx.repo.restoreRecovery(date); ctx.render(); } } });
        ctx.render(); resolve(null);
      };
      return h('div', null, sheetBar(date === dateStr() ? 'Come stai oggi?' : formatDate(date), { onCancel: () => { cancel(); }, onDone: () => write({ ...Object.fromEntries(CAMPI_RECUPERO.map((c) => [c.key, a[c.key]])), note: a.note }, 'Registrato'), doneLabel: 'Salva' }),
        h('p', { class: 'foot', style: 'margin:0 4px 12px' }, 'Tutto facoltativo. Sono tue sensazioni, non misure: servono a leggere il tuo andamento accanto al carico, non sono una diagnosi.'),
        ...rows, h('label', { class: 'field' }, h('span', null, 'Nota'), note), err,
        cur.id && !cur.deletedAt ? h('button', { class: 'btn danger block', onClick: remove }, 'Togli questa registrazione') : null);
    }, { label: 'Diario del recupero', guard: true, onClose: () => resolve(null) });
  });
}

const BREVE = { sonno: 'Sonno', stanchezza: 'Stanchezza', indolenzimento: 'Indolenzimento', recupero: 'Recupero' };
const riga = (r) => CAMPI_RECUPERO.filter((c) => r[c.key] != null).map((c) => `${BREVE[c.key]} ${r[c.key]}/5`).join(' · ');

// Scheda per «Oggi»: se oggi non c'è nulla, un invito discreto (si può rimandare); se c'è, una riga di riepilogo.
export function recoveryToday(ctx, data) {
  if (data.settings.recoveryPrompt === false) return null;
  const today = dateStr();
  const rec = (data.recovery || []).find((r) => r.date === today && !r.deletedAt);
  if (rec) {
    return cell({ icon: 'cuore', tint: 't-gym', title: 'Recupero di oggi', sub: riga(rec) || 'Solo una nota', onClick: () => recoverySheet(ctx, today, rec) });
  }
  if (nascosto(today)) return null;
  return h('div', { class: 'card' },
    h('div', { class: 'card-h t-ultimate' }, icon('cuore'), h('span', null, 'Come stai oggi?')),
    h('p', { class: 'muted small' }, 'Sonno, stanchezza, indolenzimento: pochi tocchi, facoltativo. Ti aiuta a leggere l\'andamento accanto agli allenamenti.'),
    h('div', { class: 'row', style: 'margin-top:12px' },
      h('button', { class: 'btn sm primary grow', onClick: () => recoverySheet(ctx, today) }, 'Registra'),
      h('button', { class: 'btn sm gray', onClick: () => { nascondi(today); ctx.render(); } }, 'Non oggi')));
}

// Riepilogo per i progressi: medie dei giorni registrati e andamento giornaliero, senza interpretazioni.
export function recoveryProgress(ctx, data, from, to) {
  const rs = (data.recovery || []).filter((r) => !r.deletedAt && r.date >= from && r.date <= to);
  if (!rs.length) return null;
  const sum = recoverySummary(rs, from, to);
  const ordered = [...rs].sort((a, b) => a.date.localeCompare(b.date));
  const rows = CAMPI_RECUPERO.filter((c) => sum[c.key].giorni).map((c) => {
    const vals = ordered.map((r) => r[c.key]).filter((v) => v != null);
    return h('div', { class: 'row between', style: 'padding:6px 0' },
      h('div', { class: 'grow' }, h('div', { style: 'font-weight:600' }, c.label), h('div', { class: 'foot' }, `${sum[c.key].giorni} ${sum[c.key].giorni === 1 ? 'giorno' : 'giorni'} · 1 = ${c.min.toLowerCase()}, 5 = ${c.max.toLowerCase()}`)),
      vals.length >= 2 ? sparkline(vals) : null,
      h('b', { class: 'num', style: 'min-width:44px;text-align:right' }, kgFmt(sum[c.key].media), h('span', { class: 'muted', style: 'font-weight:500' }, '/5')));
  });
  return h('div', { class: 'card' }, h('div', { class: 'card-h t-ultimate' }, icon('cuore'), h('span', null, 'Recupero (le tue sensazioni)')),
    ...rows,
    h('p', { class: 'foot', style: 'margin-top:8px' }, `Media dei ${sum.giorni} ${sum.giorni === 1 ? 'giorno registrato' : 'giorni registrati'} nel periodo. Sono percezioni tue: servono a leggere l'andamento accanto al carico, non sono una diagnosi e non indicano cosa fare.`));
}
