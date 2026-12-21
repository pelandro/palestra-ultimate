// Diario del recupero: scheda in «Oggi», foglio di registrazione e riepilogo nei progressi.
// Sono sensazioni dell'utente (1–5): nessun punteggio complessivo, nessun consiglio automatico, nessuna diagnosi.
import { h, icon, openSheet, sheetBar, askConfirm, toast, cell, cardHead, page, section, segmented, groupF, info, elencoConResto } from './kit.js';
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
  const orologioBox = dellOrologio ? h('div', { class: 'card mb-3' }, h('div', { class: 'flabel ml-0' }, 'Dall\'orologio quel giorno'), h('p', { class: 'num' }, dellOrologio), h('p', { class: 'foot mt-1' }, 'Numeri misurati: le tue sensazioni sotto sono un\'altra cosa e possono non coincidere.')) : null;
  return new Promise((resolve) => {
    openSheet((close, cancel) => {
      const err = h('p', { class: 'foot', role: 'alert', style: 'color:var(--danger);min-height:18px' });
      const rows = CAMPI_RECUPERO.map((c) => {
        const grp = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': `${c.label}: da 1 (${c.min.toLowerCase()}) a 5 (${c.max.toLowerCase()})` });
        const draw = () => grp.replaceChildren(...[1, 2, 3, 4, 5].map((v) => h('button', { 'aria-pressed': String(a[c.key] === v), 'aria-label': `${c.label} ${v}`, onClick: () => { a[c.key] = a[c.key] === v ? null : v; draw(); } }, String(v))));
        draw();
        return h('div', { class: 'mb-3' }, h('div', { class: 'flabel mb-2' }, c.label), grp,
          h('div', { class: 'row between foot', style: 'margin:var(--sp-1) var(--sp-2) 0' }, h('span', null, `1 · ${c.min}`), h('span', null, `5 · ${c.max}`)));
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
        orologioBox,
        h('p', { class: 'foot', style: 'margin:0 var(--sp-1) var(--sp-3)' }, 'Tutto facoltativo. Sono tue sensazioni, non misure: servono a leggere il tuo andamento accanto al carico, non sono una diagnosi.'),
        ...rows, h('label', { class: 'field' }, h('span', null, 'Nota'), note), err,
        cur.id && !cur.deletedAt ? h('button', { class: 'btn danger block', onClick: remove }, 'Togli questa registrazione') : null);
    }, { label: 'Diario del recupero', guard: true, onClose: () => resolve(null) });
  });
}

const BREVE = { sonno: 'Sonno', stanchezza: 'Stanchezza', indolenzimento: 'Indolenzimento', recupero: 'Recupero' };
const riga = (r, scala = '/5') => CAMPI_RECUPERO.filter((c) => r[c.key] != null).map((c) => `${BREVE[c.key]} ${r[c.key]}${scala}`).join(' · ');

// Scheda per «Oggi»: se oggi non c'è nulla, un invito discreto (si può rimandare); se c'è, una riga di riepilogo.
export function recoveryToday(ctx, data) {
  if (data.settings.recoveryPrompt === false) return null;
  const today = dateStr();
  const rec = (data.recovery || []).find((r) => r.date === today && !r.deletedAt);
  const orologio = testoGiorno((data.garmin || []).find((g) => g.date === today));
  if (rec) {
    return cell({ icon: 'cuore', tint: 't-gym', title: 'Recupero di oggi', sub: [riga(rec) || 'Solo una nota', orologio ? `Orologio: ${orologio}` : null].filter(Boolean).join(' · '), onClick: () => recoverySheet(ctx, today, rec) });
  }
  if (nascosto(today)) return null;
  // una riga sola: l'invito a registrare le sensazioni (facoltativo) e «Non oggi»; i numeri dell'orologio si vedono nel foglio
  // (0.42.0) una riga d'elenco come le altre di Oggi, non un pulsante dentro una card: la ✕ resta accanto, piccola
  return h('div', { class: 'list invito' },
    cell({ icon: 'cuore', tint: 't-gym', title: 'Come stai oggi?', chevron: false, onClick: () => recoverySheet(ctx, today) }),
    h('button', { class: 'iconbtn ghost neutro sm mr-2', 'aria-label': 'Non oggi', title: 'Non oggi', onClick: () => { nascondi(today); ctx.render(); } }, icon('chiudi')));
}

// Riepilogo per i progressi: medie dei giorni registrati e andamento giornaliero, senza interpretazioni.
const fmtN = (v, dec = 0) => String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',');
const ESITO = { 'in-linea': ['= In linea con', 'la tua media'], 'piu-alta': ['↑ Più alta della', 'tua media'], 'piu-bassa': ['↓ Più bassa della', 'tua media'] };

// Dati dell'orologio (Garmin): cinque numeri misurati, confrontati con la MEDIA PERSONALE (core/garmin.js). Mai un valore solo, mai un giudizio.
function bloccoGarmin(ctx, data) {
  const collegato = !!collegamentoGarmin();
  const giorni = data.garmin || [];
  if (!collegato && !giorni.length) return null;
  const conf = giorni.length ? confrontoRecupero(giorni, dateStr()) : [];
  const righe = conf.map((c) => {
    const u = c.unita ? ` ${c.unita}` : '';
    let sub; let destra = null;
    if (c.stato === 'pochi-dati') sub = c.recenti ? `Solo ${c.recenti} ${c.recenti === 1 ? 'giorno' : 'giorni'} con il dato negli ultimi ${p('garmin.giorniRecenti')}: ne servono almeno ${p('garmin.minimoRecenti')}.` : 'Nessun dato recente.';
    else if (c.stato === 'senza-confronto') { sub = `Per confrontarla con la tua media servono almeno ${p('garmin.minimoBase')} giorni precedenti con il dato (finora ${c.base}).`; destra = `${fmtN(c.mediaRecente, c.dec)}${u}`; }
    // (0.44.0) una riga sola: l'esito e la tua media; variazione abituale e giorni con il dato stanno dietro «ⓘ» in fondo
    else { sub = `${ESITO[c.esito][0]} ${ESITO[c.esito][1]} (${fmtN(c.mediaBase, c.dec)}${u})`; destra = `${fmtN(c.mediaRecente, c.dec)}${u}`; }
    return h('div', { class: 'row between', style: 'padding:var(--sp-2) 0' },
      h('div', { class: 'grow' }, h('div', { class: 'fw-6' }, c.nome), h('div', { class: 'foot' }, sub)),
      c.serie.length >= 2 ? sparkline(c.serie) : null,
      destra ? h('b', { class: 'num', style: 'min-width:64px;text-align:right' }, destra) : null);
  });
  const aggiornato = ultimoAggiornamento(giorni);
  const bottone = collegato ? h('button', { class: 'btn sm gray mt-2', onClick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Scarico…';
    const r = await aggiornaDaGarmin(ctx);
    if (!r.ok) { toast(r.errore, { duration: 5200 }); b.disabled = false; b.textContent = 'Aggiorna da Garmin'; return; }
    toast(`Aggiornati ${r.giorni} ${r.giorni === 1 ? 'giorno' : 'giorni'}`); ctx.render();
  } }, giorni.length ? 'Aggiorna da Garmin' : 'Scarica i dati da Garmin') : h('a', { class: 'btn sm gray mt-2', href: '#/profilo/garmin' }, 'Collega Garmin');
  return h('div', { class: 'mt-3' },
    h('div', { class: 'flabel ml-0' }, 'Dall\'orologio (Garmin)'),
    ...righe,
    giorni.length ? h('div', { class: 'row gap-1 mt-2' }, h('p', { class: 'foot grow' }, `Media degli ultimi ${p('garmin.giorniRecenti')} giorni rispetto alla tua media. Non dicono se stai bene o male né come allenarti.${aggiornato ? ` Aggiornato il ${formatDate(aggiornato.slice(0, 10))}.` : ''}`),
      info('Dall\'orologio', `Numeri misurati dal tuo orologio: la media degli ultimi ${p('garmin.giorniRecenti')} giorni è confrontata con la tua media dei ${p('garmin.giorniBase')} giorni precedenti. «In linea» vuol dire dentro la tua variazione abituale (± 1 deviazione standard).`,
        ...conf.filter((c) => c.stato !== 'pochi-dati').map((c) => `${c.nome}: ${c.recenti}/${p('garmin.giorniRecenti')} giorni recenti e ${c.base}/${p('garmin.giorniBase')} precedenti con il dato${c.deviazione != null ? `, variazione abituale ± ${fmtN(c.deviazione, c.dec)}${c.unita ? ` ${c.unita}` : ''}` : ''}${c.deviazione === 0 ? ' (nessuna variazione nei giorni di riferimento)' : ''}.`)))
      : h('p', { class: 'foot' }, 'Nessun giorno salvato: scaricalo da Garmin.'),
    bottone);
}

export function recoveryProgress(ctx, data, from, to) {
  const rs = (data.recovery || []).filter((r) => !r.deletedAt && r.date >= from && r.date <= to);
  const garmin = bloccoGarmin(ctx, data);
  if (!rs.length && !garmin) return null;
  let diario = [];
  if (rs.length) {
    const sum = recoverySummary(rs, from, to);
    const ordered = [...rs].sort((a, b) => a.date.localeCompare(b.date));
    const rows = CAMPI_RECUPERO.filter((c) => sum[c.key].giorni).map((c) => {
      const vals = ordered.map((r) => r[c.key]).filter((v) => v != null);
      return h('div', { class: 'row between', style: 'padding:var(--sp-2) 0' },
        // (0.42.0) la scala si dice una volta sola, nella nota sotto: ripetuta su ogni riga appesantiva la card
        h('div', { class: 'grow fw-6' }, c.label),
        vals.length >= 2 ? sparkline(vals) : null,
        h('b', { class: 'num', style: 'min-width:44px;text-align:right' }, kgFmt(sum[c.key].media), h('span', { class: 'muted fw-5' }, '/5')));
    });
    diario = [garmin ? h('div', { class: 'flabel ml-0' }, 'Le tue sensazioni') : null, ...rows,
      // (0.44.0) la scala di ogni voce sta dietro «ⓘ»: in chiaro solo quanti giorni e che cosa sono questi numeri
      h('div', { class: 'row gap-1 mt-2' }, h('p', { class: 'foot grow' }, `Media di ${sum.giorni} ${sum.giorni === 1 ? 'giorno registrato' : 'giorni registrati'}, da 1 a 5. Sono percezioni tue, non una diagnosi.`),
        info('Le tue sensazioni', `Da 1 a 5: ${CAMPI_RECUPERO.map((c) => `${c.label.toLowerCase()}, 5 = ${c.max.toLowerCase()}`).join('; ')}.`, 'La linea accanto a ogni voce mostra i giorni registrati, dal più vecchio al più recente.'))];
  }
  return h('div', { class: 'card' }, cardHead('cuore', garmin ? 'Recupero' : 'Recupero (le tue sensazioni)', { tint: 't-ultimate' }), ...diario, garmin,
    h('a', { class: 'btn sm gray mt-3', href: '#/progressi/recupero' }, icon('tendenza'), 'Grafici e giorno per giorno'));
}


// ---------------------------------------------------------------- schermata «Recupero»: grafici dei dati dell'orologio e giorno per giorno
const ETICHETTA_BREVE = { riposo: 'Riposo', hrv: 'HRV', sonno: 'Sonno', stress: 'Stress', bb: 'Batteria' };
const PERIODI_REC = [['14', '14 giorni'], ['30', '30 giorni'], ['90', '3 mesi']];

export const haDatiOrologio = (data) => !!data.garmin?.length;

export async function schermata(ctx, { query }) {
  const { repo } = ctx;
  const [recovery, garmin, workouts, events] = await Promise.all([repo.listRecovery(), repo.listGarminGiorni(), repo.listWorkouts(), repo.listEvents()]);
  let giorni = ['14', '30', '90'].includes(query?.get('g')) ? Number(query.get('g')) : 30;
  const root = page({ title: 'Progressi' }, progressiTabs('c'));
  const corpo = h('div');
  let metricaScelta = null; // un solo grafico dell'orologio alla volta
  root.append(h('button', { class: 'btn primary block mb-3', onClick: () => recoverySheet(ctx, dateStr()) }, icon('cuore'), 'Come stai oggi?'),
    h('p', { class: 'foot', style: 'margin:0 var(--sp-1) var(--sp-3)' }, 'Sensazioni e orologio, uno accanto all\'altro: descrivono, non giudicano. ', info('Recupero', 'Le tue sensazioni e i numeri dell\'orologio, uno accanto all\'altro. Descrivono come stanno cambiando: non dicono se stai bene o male né come allenarti.')),
    segmented(PERIODI_REC, String(giorni), (v) => { giorni = Number(v); history.replaceState(null, '', `#/progressi/recupero?g=${v}`); disegna(); }, 'Periodo', { piccolo: true }), corpo);

  function disegna() {
    const oggi = dateStr();
    const da = addDays(oggi, -(giorni - 1));
    const blocchi = [];
    // 0. tutto insieme: carico del giorno e numeri dell'orologio sugli stessi giorni (nessuna correlazione calcolata)
    const ins = serieInsieme({ workouts, events, garmin, from: da, to: oggi });
    if (ins.conDati >= 2) {
      blocchi.push(section('Tutto insieme', { info: 'Gli stessi giorni uno sotto l\'altro, per vedere che cosa succede negli stessi periodi. L\'app non calcola correlazioni: con pochi giorni e tanti fattori insieme (sonno, lavoro, stress, malattie) un numero sembrerebbe una prova senza esserlo.' }, h('div', { class: 'card' },
        graficiInsieme(ins.giorni, ins.righe, { describe: `Carico e dati dell'orologio, ${giorni} giorni` }),
        ins.righe.some((r) => r.tipo === 'barre') ? h('div', { class: 'legend mt-2' }, h('span', { class: 'status t-gym' }, h('i'), 'Palestra'), h('span', { class: 'status t-torneo' }, h('i'), 'Fuori palestra'), h('span', { class: 'muted fs-foot' }, 'più chiaro: stimato')) : null),
        ));
    }
    // 1. grafici dell'orologio, con la propria media (riga) e la fascia di variazione abituale
    if (!garmin.length) {
      blocchi.push(h('div', { class: 'card' }, cardHead('polso', 'Dall\'orologio (Garmin)', { tint: 't-ultimate' }),
        h('p', { class: 'muted' }, 'Nessun dato dell\'orologio salvato. Collega Garmin in Profilo e salva i giorni: qui compariranno i grafici.'),
        h('a', { class: 'btn gray block mt-3', href: '#/profilo/garmin' }, 'Collegamento Garmin')));
    } else {
      const confronto = new Map(confrontoRecupero(garmin, oggi).map((c) => [c.id, c]));
      const grafici = METRICHE.map((m) => {
        const punti = serieMetrica(garmin, m.id, da, oggi).map((x) => ({ date: x.date, label: formatShort(x.date), y: Math.round(x.y * 10) / 10 }));
        const rif = riferimentoPersonale(garmin, m.id, oggi);
        const c = confronto.get(m.id);
        const grafico = lineChart(punti, { unit: m.unita, color: 'var(--c-ultimate)', riferimento: rif ? { media: rif.media, da: rif.da, a: rif.a } : null, fmt: (v) => fmtN(v, m.dec === 0 ? 0 : 1),
          summary: { k: 'Ultimo valore', v: fmtN(punti[punti.length - 1]?.y ?? 0, m.dec), unit: m.unita, d: punti.length ? formatDate(punti[punti.length - 1].date) : '' }, describe: `${m.nome}: ${punti.length} giorni` });
        return h('div', { class: 'card' }, cardHead('polso', m.nome, { tint: 't-ultimate', when: m.unita || '' }),
          grafico || h('p', { class: 'muted small' }, `Servono almeno 3 giorni con il dato nel periodo per mostrare un grafico (finora ${punti.length}).`),
          // la riga della media ha già il suo nome sul grafico: qui solo da dove viene e che cosa è la fascia
          grafico && rif ? h('p', { class: 'foot mt-2' }, `La tua media viene dai ${rif.giorni} giorni prima degli ultimi ${p('garmin.giorniRecenti')}; la fascia è la tua variazione abituale (± 1 deviazione standard).`) : null,
          grafico && !rif ? h('p', { class: 'foot mt-2' }, `Per la tua media servono almeno ${p('garmin.minimoBase')} giorni precedenti con il dato.`) : null,
          c && c.stato === 'confronto' ? h('p', { class: 'foot mt-1' }, `Ultimi ${p('garmin.giorniRecenti')} giorni: ${fmtN(c.mediaRecente, m.dec)}${m.unita ? ` ${m.unita}` : ''}, ${ESITO[c.esito][0].replace(/^[=↑↓] /, '').toLowerCase()} ${ESITO[c.esito][1]}.`) : null);
      });
      if (!METRICHE.some((m) => m.id === metricaScelta)) metricaScelta = METRICHE[0].id;
      const grafico = h('div');
      const mostra = () => replace(grafico, grafici[METRICHE.findIndex((m) => m.id === metricaScelta)]);
      mostra();
      blocchi.push(section('Dall\'orologio (Garmin)', {}, segmented(METRICHE.map((m) => [m.id, ETICHETTA_BREVE[m.id] || m.nome]), metricaScelta, (v) => { metricaScelta = v; mostra(); }, 'Che cosa mostrare', { piccolo: true }), h('div', { class: 'mt-3' }, grafico)));
    }
    // 2. giorno per giorno: sensazioni e numeri dell'orologio nello stesso posto (tocca per scrivere o correggere le sensazioni)
    const date = new Set([...recovery.filter((r) => !r.deletedAt && r.date >= da).map((r) => r.date), ...garmin.filter((g) => g.date >= da).map((g) => g.date)]);
    const righe = [...date].sort((a, b) => b.localeCompare(a)).slice(0, 14).map((d) => {
      const r = recovery.find((x) => x.date === d && !x.deletedAt);
      const g = garmin.find((x) => x.date === d);
      // (0.42.0) righe brevi: i valori e basta; «Orologio» compare solo quando l'orologio ha dati (prima «nessun dato» su ogni riga)
      // (0.44.0) due righe con il loro nome (le tue sensazioni, poi l'orologio) al posto di una frase unica: si leggono in colonna, giorno dopo giorno
      const orologio = g ? testoGiorno(g) : '';
      return cell({ title: capitalize(formatDate(d, { weekday: true })), sub: h('span', null,
        h('span', { class: 'd-block' }, h('b', { class: 'fw-6' }, 'Sensazioni '), r ? riga(r, '') || 'solo una nota' : 'non registrate'),
        orologio ? h('span', { class: 'd-block' }, h('b', { class: 'fw-6' }, 'Orologio '), orologio) : null), onClick: () => recoverySheet(ctx, d, r || null) });
    });
    blocchi.push(section('Giorno per giorno', {}, righe.length ? elencoConResto(righe, 'Tutti i giorni', 7) : h('div', { class: 'card muted' }, 'Nessun giorno nel periodo.'),
      groupF('Valori da 1 a 5. Tocca un giorno per scrivere o correggere le tue sensazioni. I numeri dell\'orologio arrivano da Garmin e non si modificano qui.')));
    replace(corpo, ...blocchi);
  }
  disegna();
  return root;
}
