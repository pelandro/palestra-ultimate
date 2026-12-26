// Analisi di una scheda, massimali, controlli, e il perché di un carico proposto.
import { controlliProgramma, LIVELLI_CONTROLLO, AREE, riassuntoControlli } from '../../../public/js/core/qualitaProgramma.js';
import { formatDate, dateStr, addDays, weekStart } from '../../../public/js/core/dates.js';
import { kgFmt } from '../../../public/js/core/calc.js';
import { GRUPPI, CATEGORIE } from '../../../public/js/core/catalog.js';
import { volumePrevisto, volumeSvolto, volumeSettimane, volumePrevistoSettimana, previsteVsSvolte } from '../../../public/js/core/volume.js';
import { conflittiCalendario, faseDelGiorno, gareVicine } from '../../../public/js/core/fase.js';
import { adattamentoScheda } from '../../../public/js/core/adattamento.js';
import { volumeFrazionario } from '../../../public/js/core/muscoli.js';
import { volumeSostenuto } from '../../../public/js/core/sostenuto.js';
import { planInRange } from '../../../public/js/core/pianificazione.js';
import { p } from '../../../public/js/core/parametri.js';
import { unisci } from '../vista/base.js';
import { settimanaDiversa } from './azioni.js';
import { mappaVolume, NOTA_SCHEDA, fmt } from './progressi.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

const kg = (n) => `${kgFmt(n)} kg`;
export const NOTA_RIFERIMENTI = 'Il massimale testato è un dato misurato (da una prova di forza). Quello stimato è un calcolo dalle serie normali, con la riserva indicata da RPE o RIR: è una stima, mai un massimale. Conta la fonte più recente e affidabile; nessun valore è definitivo e puoi sempre cambiare il carico a mano.';

export function riferimenti(s) {
  const guida = !s.riferimento?.datato && s.riferimento?.affidabilita !== 'bassa' ? s.riferimento?.fonte : null;
  return B.lista(
    s.prova ? { titolo: s.prova.reps === 1 ? 'Massimale testato' : `Prova di forza · ${s.prova.reps} ripetizioni`, sotto: unisci(formatDate(s.prova.data), 'misurato in una prova di forza', s.prova.datata ? 'datato' : null, guida === 'prova' ? 'guida i calcoli' : null), valore: `${s.prova.reps} rip · ${kg(s.prova.kg)}` } : null,
    s.stima ? { titolo: 'Massimale stimato', sotto: unisci(`dalle ultime ${s.stima.sedute} ${s.stima.sedute === 1 ? 'seduta' : 'sedute'} (${formatDate(s.stima.data)})`, `affidabilità ${s.stima.affidabilita}`, s.stima.datata ? 'datata' : null, guida === 'stima' ? 'guida i calcoli' : null), valore: kg(s.stima.e1rm) } : null,
    s.ultimo ? { titolo: 'Ultimo carico usato', sotto: unisci(s.ultimo.data ? formatDate(s.ultimo.data) : 'seduta precedente', s.ultimo.rpe ? `RPE medio ${String(s.ultimo.rpe).replace('.', ',')}` : null), valore: `${s.ultimo.reps ? `${s.ultimo.reps} rip · ` : ''}${kg(s.ultimo.kg)}` } : null,
  ) || B.testo('Ancora nessun dato: né una prova di forza né sedute con carico.', 'secondario');
}

export function spiegaProposta(ctx, entry, nome) {
  const c = entry.caricoProposto;
  if (!c) return null;
  const T = { aumenta: 'Pronto per salire', riduci: 'Meglio scendere', mantieni: 'Resta a questo carico', varia: 'Fermo da qualche seduta', rientro: 'Riparti con calma', chiedi: 'Perché lo salti?' };
  return ctx.foglio(() => ({ ...B.barra(nome || entry.exerciseName), blocchi: [
    c.decisione ? B.sezione('Dalle tue sedute', {}, B.scheda(B.testo(T[c.decisione.azione] || 'Decisione', 'forte'), B.testo(c.decisione.motivo, 'corpo'), c.decisione.dettagli?.length ? B.punti(c.decisione.dettagli) : null)) : null,
    c.formula ? B.sezione('Stima teorica dal massimale', {}, B.scheda(B.testo(kg(c.formula.kg), 'forte'), B.testo(c.formula.motivo, 'corpo'), B.testo(`Arrotondato al salto di ${kgFmt(c.passo)} kg.`))) : c.formulaNota ? B.sezione('Dal massimale', {}, B.testo(c.formulaNota, 'secondario')) : null,
    B.sezione('Massimali e carichi', { info: NOTA_RIFERIMENTI }, riferimenti(c)),
    entry.plan?.loadCriterion ? B.sezione('Come scegliere il carico', {}, B.scheda(B.testo(entry.plan.loadCriterion, 'corpo'))) : null,
    ...(c.riferimento?.note || []).map((n) => B.avviso('info', n)),
    c.fase && !['lontano', 'senza-calendario'].includes(c.fase) ? B.avviso('attenzione', 'La fase del calendario può consigliare di non salire: è già considerata nella proposta.', { tono: 'attenzione' }) : null] }));
}

// ---- controlli: livello con icona ed etichetta, perché, fonte, soluzione; si ignorano solo con un motivo
const ICONA = { importante: ['attenzione', 'pericolo'], avviso: ['attenzione', 'attenzione'], suggerimento: ['info', 'info'] };
const motivoIgnora = (ctx, c) => ctx.foglio((f) => {
  const st = f.stato; const minimo = p('variazione.motivoMinCaratteri');
  return { ...B.barra('Ignora il controllo', { etichetta: 'Ignora', salva: () => { const t = (st.t || '').trim(); if (t.length < minimo) { st.err = `Scrivi il motivo (almeno ${minimo} caratteri).`; return f.render(); } return f.chiudi(t); } }),
    blocchi: [B.testo(c.testo, 'secondario'), B.nota(st.t, (v) => { st.t = v; }, { segnaposto: 'Per esempio: voluto, scheda solo per la parte alta', righe: 3, nome: 'Perché lo ignori?' }), B.errore(st.err), B.testo('Il controllo resta nell\'elenco degli ignorati, con il motivo: puoi ripristinarlo quando vuoi.')] };
}, {}, { misura: 'media' });

export function controlli(ctx, elenco, { programId = null } = {}) {
  const { repo } = ctx;
  const ignora = async (c) => { const m = await motivoIgnora(ctx, c); if (!m) return; await repo.ignoraControllo(programId, c.id, m); ctx.avviso('Controllo ignorato', { fn: () => repo.ignoraControllo(programId, c.id, null).then(ctx.render) }); ctx.render(); };
  const una = (c) => ({ tipo: 'controllo', icona: c.ignorato ? 'spunta' : (ICONA[c.livello] || ICONA.suggerimento)[0], tono: c.ignorato ? null : (ICONA[c.livello] || ICONA.suggerimento)[1], etichetta: `${LIVELLI_CONTROLLO[c.livello] || 'Nota'} · ${AREE[c.area] || 'Scheda'}`, titolo: c.testo,
    testi: [c.perche, c.soluzione ? `Che cosa fare: ${c.soluzione}` : null, c.voluto, c.affidabilita ? `Da dove viene: ${c.affidabilita}` : null, c.ignorato ? `Ignorato: ${c.ignorato.motivo}` : null].filter(Boolean),
    blocchi: !programId ? null : [c.ignorato ? B.bottone('Ripristina', async () => { await repo.ignoraControllo(programId, c.id, null); ctx.avviso('Controllo ripristinato'); ctx.render(); }, { piccolo: true }) : B.bottone('Ignora…', () => ignora(c), { stile: 'testo', piccolo: true })] });
  const attivi = elenco.filter((c) => !c.ignorato); const ignorati = elenco.filter((c) => c.ignorato);
  return [B.testo(attivi.length ? Object.entries(riassuntoControlli(elenco)).filter(([, n]) => n).map(([l, n]) => `${n} ${LIVELLI_CONTROLLO[l].toLowerCase()}`).join(' · ') : 'Nessuna incongruenza nei controlli disponibili.'),
    ...attivi.map(una), ignorati.length ? B.apribile(`Controlli ignorati (${ignorati.length})`, {}, ignorati.map(una)) : null];
}

// ---- la vista «Analisi» di una scheda
export async function analisiScheda(ctx, prog, v, exMap) {
  const { repo } = ctx; const oggi = dateStr(); const out = [];
  const [workouts, settings, profilo, events, full] = await Promise.all([repo.listWorkouts(), repo.getSettings(), repo.getProfile(), repo.listEvents(), repo.listProgramsFull()]);
  const nome = (k) => GRUPPI[k] || (k === 'altro' ? 'Altro' : k);
  const vol = volumePrevisto(v, exMap);
  const gruppi = Object.entries(vol.gruppi).filter(([, g]) => g.dirette > 0 || g.indirette > 0).sort((a, b) => b[1].dirette - a[1].dirette);
  if (gruppi.length) {
    out.push(B.sezione('Volume della settimana tipo', { info: 'Serie dirette per gruppo muscolare, previste dalla scheda. Nei lavori unilaterali sono per lato; il riscaldamento non è incluso. Le serie «indirette» sono quelle di altri esercizi che coinvolgono anche quel gruppo (per esempio le tirate per le braccia) e non si sommano alle dirette. Non c\'è un volume giusto per tutti: dipende da obiettivo, fase e recupero.' },
      B.scheda(B.testo('Serie dirette a settimana', 'titoletto'), G.orizzontali(gruppi.map(([k, g]) => ({ nome: nome(k), valore: g.dirette, testo: fmt(g.dirette), sotto: g.indirette ? `+ ${fmt(g.indirette)} indirette, da altri esercizi` : null })), 'Serie dirette previste in una settimana, per gruppo')),
      vol.contattiPlio ? B.lista({ titolo: 'Contatti pliometrici', sotto: 'ripetizioni di salto in una settimana, tutti i lati', valore: String(vol.contattiPlio) }) : null,
      B.testo(`Per capacità: ${Object.entries(vol.capacita).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${CATEGORIE[k] || k} ${fmt(n)}`).join(' · ')}.`)));
    if (prog.isCurrent) {
      const scorsa = addDays(weekStart(oggi), -7);
      const fatto = volumeSvolto(workouts, exMap, scorsa);
      if (fatto.sedute) {
        const prev = volumePrevistoSettimana(full, exMap, scorsa, workouts); const con = prev.serie > 0;
        const righe = previsteVsSvolte(con ? prev : { gruppi: {} }, fatto).filter((r) => r.previste > 0 || r.svolte > 0 || r.indirette > 0);
        out.push(B.sezione('Settimana scorsa: svolte e previste', { info: 'Serie dirette svolte su quelle previste dalla scheda per quella settimana: la traccia grigia è il previsto, la barra piena lo svolto. Una seduta saltata non si recupera: si riparte dalla successiva.' }, B.scheda(
          B.misure(B.misura(con ? `Serie su ${fmt(prev.serie)}` : 'Serie', fmt(fatto.serie))), B.testo(`${fatto.sedute} ${fatto.sedute === 1 ? 'seduta' : 'sedute'} · riscaldamento escluso${fatto.riscaldamento ? ` (${fatto.riscaldamento} serie)` : ''}`),
          G.orizzontali(righe.map((r) => ({ nome: nome(r.gruppo), valore: r.svolte, previsto: con ? r.previste : null, testo: con ? `${fmt(r.svolte)} su ${fmt(r.previste)}` : fmt(r.svolte), sotto: unisci(con ? (r.diff < 0 ? `${fmt(-r.diff)} in meno` : r.diff > 0 ? `${fmt(r.diff)} in più` : 'come previsto') : null, r.indirette ? `+ ${fmt(r.indirette)} indirette` : null) || null })), 'Serie svolte e previste la settimana scorsa, per gruppo')),
        con ? null : B.testo('Quella settimana la scheda non prevedeva sedute (nessun giorno scelto, oppure non era la scheda attuale): si mostrano solo le serie svolte.')));
      }
    }
    const m = mappaVolume(volumeFrazionario(v, exMap).muscoli, { nota: NOTA_SCHEDA });
    if (m) out.push(B.sezione('Muscoli della settimana tipo', {}, B.scheda(m)));
  }
  const c = controlliProgramma({ version: v, exMap, profile: profilo, settimane: volumeSettimane(workouts, exMap, oggi, 6), ignorati: prog.controlliIgnorati || [], recuperoPredefinito: settings.restDefaultSec, sostenuto: volumeSostenuto(workouts, exMap, oggi), misure: { oggi, gare: gareVicine(events, oggi) } });
  const pf = full.find((x) => x.id === prog.id);
  if (prog.isCurrent && pf) {
    const occs = planInRange([pf], workouts, oggi, addDays(oggi, 14), oggi).items.filter((o) => ['programmata', 'in_corso'].includes(o.status));
    const ign = new Map((prog.controlliIgnorati || []).map((x) => [x.id, x]));
    c.push(...conflittiCalendario({ occs, events, exMap, versioni: new Map(pf.versions.map((x) => [x.id, x])) }).map((x) => { const forte = x.livello === 'attenzione'; return { id: x.id, livello: forte ? 'avviso' : 'suggerimento', area: 'calendario', testo: x.testo, perche: x.perche, affidabilita: forte ? 'documento di partenza (MB25)' : 'scelta applicata',
      soluzione: forte ? 'Sposta la seduta prima o alleggerisci le gambe in quella seduta.' : 'Separa palestra e campo di qualche ora, alleggerisci le gambe in palestra o sposta la seduta.', ...(ign.has(x.id) ? { ignorato: ign.get(x.id) } : {}) }; }));
  }
  out.push(B.sezione('Controlli sulla scheda', { info: 'Sono segnalazioni, non divieti: la scheda è tua. Puoi ignorarne una scrivendo il motivo.' }, controlli(ctx, c, { programId: prog.id })));
  if (prog.isCurrent && pf) {
    const ad = adattamentoScheda({ program: pf, workouts, exMap, profile: profilo, today: oggi, fase: faseDelGiorno({ today: oggi, events, workouts, recovery: await repo.listRecovery() }) });
    out.push(B.sezione('Andamento della scheda', { info: `Ultime settimane (dal ${formatDate(ad.periodo.from)}). Le proposte non si applicano da sole e non nascono da una seduta sola: se ti convincono, modifica la scheda.` },
      B.lista(ad.segnali.map((x) => ({ icona: 'info', titolo: x.testo, sotto: `${x.perche} · ${x.affidabilita}` })), ad.proposte.map((x) => ({ icona: 'lampadina', tinta: 'ultimate', titolo: `Proposta: ${x.testo}`, sotto: `${x.perche} · ${x.affidabilita}`, azione: x.id === 'leggera' ? () => settimanaDiversa(ctx, { leggera: true }) : null })))
      || B.testo(ad.datiInsufficienti ? 'Ancora pochi dati per valutare la scheda intera: servono alcune settimane di sedute.' : 'Nessun segnale che chieda di rivedere la scheda.')));
  }
  return { blocchi: out, importanti: c.filter((x) => x.livello === 'importante' && !x.ignorato).length };
}
