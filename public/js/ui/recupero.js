// Diario del recupero: scheda in «Oggi», foglio di registrazione e riepilogo nei progressi.
// Sono sensazioni dell'utente (1–5): nessun punteggio complessivo, nessun consiglio automatico, nessuna diagnosi.
import { h, icon, openSheet, sheetBar, askConfirm, toast, cell, cardHead, page, section, segmented, elencoConResto, elencoApribile, apribile, info } from './kit.js';
import { replace } from './dom.js';
import { CAMPI_RECUPERO, MAX_NOTA_RECUPERO, recoverySummary } from '../core/recupero.js';
import { formatDate, formatShort, dateStr, addDays, capitalize } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { sparkline, lineChart, graficiInsieme } from './chart.js';
import { serieInsieme } from '../core/insieme.js';
import { confrontoRecupero, ultimoAggiornamento, testoGiorno, METRICHE, serieMetrica, riferimentoPersonale } from '../core/garmin.js';
import { collegamentoGarmin, aggiornaDaGarmin } from './garmin.js';
import { p } from '../core/parametri.js';
import { progressiTabs } from './progressi.js';

// «Non oggi» vale solo per oggi e solo su questo telefono: non è un dato da conservare né da esportare.
const nascosto = (date) => { try { return localStorage.getItem('pu-recupero-no') === date; } catch { return false; } };
const nascondi = (date) => { try { localStorage.setItem('pu-recupero-no', date); } catch { /* facoltativo */ } };

// Foglio di registrazione di un giorno (nuovo o da modificare).
export async function recoverySheet(ctx, date, esistente = null) {
  const cur = esistente || (await ctx.repo.getRecovery(date)) || {};
  const a = { note: cur.note || '' };
  for (const c of CAMPI_RECUPERO) a[c.key] = cur[c.key] ?? null;
  // i numeri dell'orologio di quel giorno, accanto alle sensazioni (solo se Garmin li ha mandati)
  const dellOrologio = testoGiorno((await ctx.repo.listGarminGiorni().catch(() => [])).find((g) => g.date === date));
  // stanno sotto le domande: letti prima, i numeri guiderebbero le risposte
  const orologioBox = dellOrologio ? h('div', { class: 'con-info foot mb-3' }, h('span', { class: 'num' }, h('b', { class: 'fw-6' }, 'Orologio '), dellOrologio), info('Dall\'orologio', 'Sono numeri misurati quel giorno. Le tue sensazioni sono un\'altra cosa e possono non coincidere.')) : null;
  return new Promise((resolve) => {
    openSheet((close, cancel) => {
      const err = h('p', { class: 'foot', role: 'alert', style: 'color:var(--danger);min-height:18px' });
      const rows = CAMPI_RECUPERO.map((c) => {
        const grp = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': `${c.label}: da 1 (${c.min.toLowerCase()}) a 5 (${c.max.toLowerCase()})` });
        const draw = () => grp.replaceChildren(...[1, 2, 3, 4, 5].map((v) => h('button', { 'aria-pressed': String(a[c.key] === v), 'aria-label': `${c.label} ${v}`, onClick: () => { a[c.key] = a[c.key] === v ? null : v; draw(); } }, String(v))));
        draw();
        return h('div', { class: 'scala' }, h('div', { class: 'scala-h' }, h('span', null, c.label), h('span', { class: 'foot' }, `1 ${c.min.toLowerCase()} · 5 ${c.max.toLowerCase()}`)), grp);
      });
      const note = h('textarea', { 'aria-label': 'Nota', maxlength: String(MAX_NOTA_RECUPERO), rows: 1, class: 'campo-nota', placeholder: 'Nota', onInput: (e) => { a.note = e.target.value; } }, a.note);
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
        h('div', { class: 'con-info foot mb-2' }, h('span', null, 'Rispondi solo a ciò che vuoi'), info('Come stai', 'Tutto facoltativo. Sono tue sensazioni, non misure: servono a leggere il tuo andamento accanto al carico, non sono una diagnosi.')),
        ...rows, h('div', { class: 'mb-3' }, note), orologioBox, err,
        cur.id && !cur.deletedAt ? h('button', { class: 'btn danger block', onClick: remove }, 'Togli questa registrazione') : null);
    }, { label: 'Diario del recupero', guard: true, onClose: () => resolve(null) });
  });
}

const BREVE = { sonno: 'Sonno', stanchezza: 'Stanchezza', indolenzimento: 'Indolenzimento', recupero: 'Recupero' };
const riga = (r, scala = '/5') => CAMPI_RECUPERO.filter((c) => r[c.key] != null).map((c) => `${BREVE[c.key]} ${r[c.key]}${scala}`).join(' · ');

// Un giorno in una riga: le tue sensazioni e, sotto, l'orologio (Calendario → giorno, Recupero → giorno per giorno).
// La riga di un giorno, cercata nei dati già letti (Calendario → giorno).
export const rigaRecuperoDi = (ctx, d, data) => rigaRecupero(ctx, d, (data.recovery || []).find((r) => r.date === d && !r.deletedAt), (data.garmin || []).find((g) => g.date === d));

export function rigaRecupero(ctx, d, r, g, { data = false } = {}) {
  const orologio = g ? testoGiorno(g) : '';
  const sensazioni = r ? riga(r, '') || 'Solo una nota' : null;
  return cell({ icon: data ? null : 'cuore', tint: 't-cuore', title: data ? capitalize(formatDate(d, { weekday: true })) : sensazioni || (d === dateStr() ? 'Come stai oggi?' : 'Come stavi?'), sub: h('span', null,
    // «Sonno 2» è una sensazione, «Sonno 7 h» una misura: nell'elenco ogni riga dice che cos'è
    data && sensazioni ? h('span', { class: 'd-block' }, h('b', { class: 'fw-6' }, 'Sensazioni '), sensazioni) : null,
    orologio ? h('span', { class: 'd-block' }, data ? h('b', { class: 'fw-6' }, 'Orologio ') : null, orologio) : null,
    !sensazioni && !data ? h('span', { class: 'd-block' }, 'Tocca per scrivere le tue sensazioni') : null), onClick: () => recoverySheet(ctx, d, r || null) });
}

// Scheda per «Oggi»: se oggi non c'è nulla, un invito discreto (si può rimandare); se c'è, una riga di riepilogo.
export function recoveryToday(ctx, data) {
  if (data.settings.recoveryPrompt === false) return null;
  const today = dateStr();
  const rec = (data.recovery || []).find((r) => r.date === today && !r.deletedAt);
  const orologio = testoGiorno((data.garmin || []).find((g) => g.date === today));
  if (rec) {
    return cell({ icon: 'cuore', tint: 't-cuore', title: 'Recupero di oggi', sub: [riga(rec) || 'Solo una nota', orologio ? `Orologio: ${orologio}` : null].filter(Boolean).join(' · '), onClick: () => recoverySheet(ctx, today, rec) });
  }
  if (nascosto(today)) return null;
  // una riga sola: l'invito a registrare le sensazioni (facoltativo) e «Non oggi»; i numeri dell'orologio si vedono nel foglio
  // (0.42.0) una riga d'elenco come le altre di Oggi, non un pulsante dentro una card: la ✕ resta accanto, piccola
  return h('div', { class: 'list invito' },
    cell({ icon: 'cuore', tint: 't-cuore', title: 'Come stai oggi?', chevron: false, onClick: () => recoverySheet(ctx, today) }),
    h('button', { class: 'iconbtn ghost neutro sm mr-2', 'aria-label': 'Non oggi', title: 'Non oggi', onClick: () => { nascondi(today); ctx.render(); } }, icon('chiudi')));
}

const fmtN = (v, dec = 0) => String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',');
const ESITO = { 'in-linea': 'In linea con la tua media', 'piu-alta': 'Più alta della tua media', 'piu-bassa': 'Più bassa della tua media' };
const ESITO_BREVE = { 'in-linea': 'In linea', 'piu-alta': 'Più alta', 'piu-bassa': 'Più bassa' }; // nelle righe, accanto alla propria media
const SEGNO = { 'in-linea': '=', 'piu-alta': '↑', 'piu-bassa': '↓' };

// Le righe «Recupero» di Progressi → Riepilogo: le medie del periodo in una riga ciascuna, il resto nella schermata Recupero.
export function righeRecupero(data, from, to) {
  const rs = (data.recovery || []).filter((r) => !r.deletedAt && r.date >= from && r.date <= to);
  const righe = [];
  if (rs.length) {
    const sum = recoverySummary(rs, from, to);
    righe.push(cell({ icon: 'cuore', tint: 't-cuore', title: 'Le tue sensazioni', href: '#/progressi/recupero',
      sub: CAMPI_RECUPERO.filter((c) => sum[c.key].giorni).map((c) => `${BREVE[c.key]} ${kgFmt(sum[c.key].media)}`).join(' · ') || 'Solo note' }));
  }
  if (data.garmin?.length) {
    const conf = confrontoRecupero(data.garmin, dateStr()).filter((c) => c.stato === 'confronto');
    const fuori = conf.filter((c) => c.esito !== 'in-linea');
    righe.push(cell({ icon: 'polso', tint: 't-ultimate', title: 'Dall\'orologio', href: '#/progressi/recupero',
      sub: !conf.length ? 'Ancora pochi giorni per un confronto con la tua media' : fuori.length ? fuori.map((c) => `${c.nome}: ${ESITO[c.esito].toLowerCase()}`).join(' · ') : 'Ultimi giorni in linea con la tua media' }));
  }
  return righe;
}

// Le tue sensazioni nel periodo: media di ogni voce e andamento dei giorni registrati, senza interpretazioni.
function cardSensazioni(recovery, da, a) {
  const rs = recovery.filter((r) => !r.deletedAt && r.date >= da && r.date <= a).sort((x, y) => x.date.localeCompare(y.date));
  if (!rs.length) return null;
  const sum = recoverySummary(rs, da, a);
  return h('div', { class: 'card' }, cardHead('cuore', 'Le tue sensazioni', { tint: 't-cuore', when: `${sum.giorni} ${sum.giorni === 1 ? 'giorno' : 'giorni'}`,
    info: ['Media dei giorni registrati, da 1 a 5. Sono percezioni tue, non una diagnosi.', `${CAMPI_RECUPERO.map((c) => `${c.label}: 1 = ${c.min.toLowerCase()}, 5 = ${c.max.toLowerCase()}`).join('. ')}.`, 'La linea mostra i giorni registrati, dal più vecchio al più recente.'] }),
  CAMPI_RECUPERO.filter((c) => sum[c.key].giorni).map((c) => {
    const vals = rs.map((r) => r[c.key]).filter((v) => v != null);
    return h('div', { class: 'riga-dato' }, h('span', { class: 'grow' }, BREVE[c.key]), vals.length >= 2 ? sparkline(vals, 'var(--c-cuore)') : null, h('b', { class: 'num' }, kgFmt(sum[c.key].media), h('span', { class: 'muted fw-5' }, '/5')));
  }));
}

// ---------------------------------------------------------------- schermata «Recupero»: grafici dei dati dell'orologio e giorno per giorno
const PERIODI_REC = [['14', '14 giorni'], ['30', '30 giorni'], ['90', '3 mesi']];

export const haDatiOrologio = (data) => !!data.garmin?.length;

// Un colore per ogni misura dell'orologio, come le categorie di Salute.
const ICONE_METRICHE = { riposo: ['cuore', 't-cuore'], hrv: ['progressi', 't-test'], sonno: ['luna', 't-riposo'], stress: ['fiamma', 't-torneo'], bb: ['fulmine', 't-gym'] };
let insiemeAperto = false; // resta aperto anche cambiando periodo

function sezioneOrologio(ctx, garmin, da, oggi) {
  const collegato = !!collegamentoGarmin();
  if (!garmin.length) {
    return section('Dall\'orologio', {}, h('div', { class: 'card' }, h('p', { class: 'muted' }, collegato ? 'Nessun giorno salvato: scaricalo da Garmin.' : 'Collega Garmin per vedere qui frequenza a riposo, HRV, sonno, stress e Body Battery.'),
      collegato ? aggiornaBtn(ctx, 'Scarica i dati da Garmin') : h('a', { class: 'btn gray block mt-3', href: '#/profilo/garmin' }, 'Collega Garmin')));
  }
  const conf = new Map(confrontoRecupero(garmin, oggi).map((c) => [c.id, c]));
  const recenti = p('garmin.giorniRecenti');
  const voci = METRICHE.map((m) => {
    const c = conf.get(m.id);
    const u = m.unita ? ` ${m.unita}` : '';
    const sub = !c || c.stato === 'pochi-dati' ? (c?.recenti ? `${c.recenti} ${c.recenti === 1 ? 'giorno' : 'giorni'} su ${recenti}: ne servono almeno ${p('garmin.minimoRecenti')}` : 'Nessun dato recente')
      : c.stato === 'senza-confronto' ? `Per il confronto ne servono almeno ${p('garmin.minimoBase')} precedenti (finora ${c.base})` : `${SEGNO[c.esito]} ${ESITO_BREVE[c.esito]} · media ${fmtN(c.mediaBase, m.dec)}`;
    return [m.nome, () => graficoOrologio(garmin, m, c, da, oggi), { sub, icon: ICONE_METRICHE[m.id]?.[0], tint: ICONE_METRICHE[m.id]?.[1], valore: c && c.stato !== 'pochi-dati' ? `${fmtN(c.mediaRecente, m.dec)}${u}` : null, aperto: metricaAperta === m.id, onCambio: (si) => { if (si) metricaAperta = m.id; else if (metricaAperta === m.id) metricaAperta = null; } }];
  });
  const aggiornato = ultimoAggiornamento(garmin);
  return section('Dall\'orologio', { info: [`Numeri misurati dal tuo orologio (Garmin): la media degli ultimi ${recenti} giorni, confrontata con la tua media dei ${p('garmin.giorniBase')} giorni precedenti. «In linea» vuol dire dentro la tua variazione abituale (± 1 deviazione standard).`, 'Non dicono se stai bene o male né come allenarti.', 'Tocca una riga per vedere il grafico.'] },
    elencoApribile(voci),
    h('div', { class: 'row between mt-2' }, h('p', { class: 'foot grow', style: 'padding-left:var(--sp-4)' }, `Media degli ultimi ${recenti} giorni.${aggiornato ? ` Aggiornato il ${formatDate(aggiornato.slice(0, 10))}.` : ''}`), collegato ? aggiornaBtn(ctx, 'Aggiorna') : null));
}
let metricaAperta = null;

function graficoOrologio(garmin, m, c, da, oggi) {
  const punti = serieMetrica(garmin, m.id, da, oggi).map((x) => ({ date: x.date, label: formatShort(x.date), y: Math.round(x.y * 10) / 10 }));
  const rif = riferimentoPersonale(garmin, m.id, oggi);
  const ultimo = punti[punti.length - 1];
  const grafico = lineChart(punti, { unit: m.unita, color: 'var(--c-ultimate)', riferimento: rif ? { media: rif.media, da: rif.da, a: rif.a } : null, fmt: (v) => fmtN(v, m.dec === 0 ? 0 : 1),
    summary: { k: 'Ultimo valore', v: fmtN(ultimo?.y ?? 0, m.dec), unit: m.unita, d: ultimo ? formatDate(ultimo.date) : '' }, describe: `${m.nome}: ${punti.length} giorni` });
  return [grafico || h('p', { class: 'muted small' }, `Servono almeno 3 giorni con il dato nel periodo per mostrare un grafico (finora ${punti.length}).`),
    grafico && !rif ? h('p', { class: 'foot mt-2' }, `Per la tua media servono almeno ${p('garmin.minimoBase')} giorni precedenti con il dato.`) : null,
    grafico && rif ? h('p', { class: 'foot' }, `La fascia è la tua variazione abituale, dai ${rif.giorni} giorni prima degli ultimi ${p('garmin.giorniRecenti')}.`) : null].filter(Boolean);
}

function aggiornaBtn(ctx, testo) {
  return h('button', { class: `btn ${testo === 'Aggiorna' ? 'sm gray' : 'gray block mt-3'}`, 'aria-label': testo === 'Aggiorna' ? 'Aggiorna da Garmin' : null, onClick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Scarico…';
    const r = await aggiornaDaGarmin(ctx);
    if (!r.ok) { toast(r.errore, { duration: 5200 }); b.disabled = false; b.textContent = testo; return; }
    toast(`Aggiornati ${r.giorni} ${r.giorni === 1 ? 'giorno' : 'giorni'}`); ctx.render();
  } }, testo);
}

export async function schermata(ctx, { query }) {
  const { repo } = ctx;
  const [recovery, garmin, workouts, events] = await Promise.all([repo.listRecovery(), repo.listGarminGiorni(), repo.listWorkouts(), repo.listEvents()]);
  let giorni = ['14', '30', '90'].includes(query?.get('g')) ? Number(query.get('g')) : 30;
  const root = page({ title: 'Progressi', tono: 'cuore' }, progressiTabs('c'));
  const corpo = h('div');
  root.append(h('button', { class: 'btn gray block mb-3', onClick: () => recoverySheet(ctx, dateStr()) }, icon('cuore', 't-cuore', { piena: true }), 'Come stai oggi?'),
    segmented(PERIODI_REC, String(giorni), (v) => { giorni = Number(v); history.replaceState(null, '', `#/progressi/recupero?g=${v}`); disegna(); }, 'Periodo', { piccolo: true }), corpo);

  function disegna() {
    const oggi = dateStr();
    const da = addDays(oggi, -(giorni - 1));
    const blocchi = [];
    // 1. le tue sensazioni
    const sensazioni = cardSensazioni(recovery, da, oggi);
    if (sensazioni) blocchi.push(sensazioni);
    // 2. i numeri dell'orologio: una riga per misura, confrontata con la MEDIA PERSONALE (core/garmin.js); toccandola si apre il
    // grafico con la propria media e la fascia di variazione abituale. Mai un valore solo, mai un giudizio.
    blocchi.push(sezioneOrologio(ctx, garmin, da, oggi));
    // 3. tutto insieme: carico del giorno e numeri dell'orologio sugli stessi giorni (nessuna correlazione calcolata)
    const ins = serieInsieme({ workouts, events, garmin, from: da, to: oggi });
    if (ins.conDati >= 2) blocchi.push(h('div', { class: 'mt-3' }, apribile('Tutto insieme', () => h('div', { class: 'card' },
      graficiInsieme(ins.giorni, ins.righe, { describe: `Carico e dati dell'orologio, ${giorni} giorni`,
        legenda: ins.righe.some((r) => r.tipo === 'barre') ? h('div', { class: 'legend' }, h('span', { class: 'status t-gym' }, h('i'), 'Palestra'), h('span', { class: 'status t-ultimate' }, h('i'), 'Fuori'), h('span', { class: 'muted fs-foot' }, 'più chiaro: stimato')) : null }),
      h('p', { class: 'foot mt-3' }, 'Gli stessi giorni uno sotto l\'altro. L\'app non calcola correlazioni: con pochi giorni e tanti fattori insieme (sonno, lavoro, stress) un numero sembrerebbe una prova senza esserlo.')),
    { icon: 'tendenza', tint: 't-gray', sub: 'Carico e orologio, giorno per giorno', aperto: insiemeAperto, onCambio: (si) => { insiemeAperto = si; } })));
    // 4. giorno per giorno: sensazioni e numeri dell'orologio nello stesso posto (tocca per scrivere o correggere le sensazioni)
    const date = new Set([...recovery.filter((r) => !r.deletedAt && r.date >= da).map((r) => r.date), ...garmin.filter((g) => g.date >= da).map((g) => g.date)]);
    const righe = [...date].sort((a, b) => b.localeCompare(a)).slice(0, 14).map((d) => rigaRecupero(ctx, d, recovery.find((x) => x.date === d && !x.deletedAt), garmin.find((x) => x.date === d), { data: true }));
    blocchi.push(section('Giorno per giorno', { info: 'Le sensazioni vanno da 1 a 5: tocca un giorno per scriverle o correggerle. I numeri dell\'orologio arrivano da Garmin e non si modificano qui.' }, righe.length ? elencoConResto(righe, 'Tutti i giorni', 5) : h('div', { class: 'card muted' }, 'Nessun giorno nel periodo.')));
    replace(corpo, ...blocchi);
  }
  disegna();
  return root;
}
