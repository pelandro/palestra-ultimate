// «Chiedi a Claude»: preparazione della richiesta, lettura della risposta, revisione e approvazione.
// Niente cambia nelle schede finché l'utente non approva: ogni proposta si controlla, si confronta con
// la scheda attuale e si può rifiutare.
import { h, icon, page, section, list, cell, notice, groupH, groupF, switchEl, segmented, badge, openSheet, sheetBar, toast, empty, cardHead } from './kit.js';
import { replace } from './dom.js';
import { fornitore } from '../core/assistente.js';
import { buildSummary, riassuntoContenuto, confrontaConAttuale, OPZIONI_PREDEFINITE } from '../core/proposteAI.js';
import { BASE, baseById, EVIDENZE } from '../core/baseMetodologica.js';
import { LIVELLI_CONTROLLO as LIVELLI_TESTO } from '../core/qualitaProgramma.js';
import { describePlan } from '../core/programs.js';
import { formatDate, dateStr, GIORNI_NOMI } from '../core/dates.js';
import { nonProporre } from '../core/memoria.js';
import { VERSIONE_APP } from '../core/versione.js';
import { undoToast } from './comuni.js';

const ETICHETTA_STATO = { in_revisione: ['programmata', 'Da rivedere'], approvata: ['completata', 'Approvata'], rifiutata: ['saltata', 'Rifiutata'] };
const statoBadge = (s) => badge(...ETICHETTA_STATO[s]);
const giorniTesto = (wd) => (wd?.length ? wd.map((d) => GIORNI_NOMI[d - 1].slice(0, 3)).join(', ') : 'giorni non indicati');

// Copia negli appunti: prima l'API moderna, poi il metodo di ripiego (alcuni browser lo richiedono).
export async function copiaNegliAppunti(testo) {
  try { await navigator.clipboard.writeText(testo); return true; } catch { /* si prova il ripiego */ }
  const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0', readonly: true }, testo);
  document.body.append(ta);
  ta.focus(); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

async function dati(repo) {
  const [profile, programs, workouts, events, tests, testTypes, exercises, recovery, garmin, tempi] = await Promise.all([
    repo.getProfile(), repo.listProgramsFull(), repo.listWorkouts(), repo.listEvents(), repo.listTests(), repo.testTypes(), repo.listExercises(), repo.listRecovery(), repo.listGarminGiorni(), repo.tempi(),
  ]);
  return { today: dateStr(), nonProporre: nonProporre(await repo.getSettings()), profile, programs, workouts, events, tests, testTypes, exercises, recovery, garmin, tempi, versioneApp: VERSIONE_APP };
}

// ================================================================== schermata principale
export async function hub(ctx) {
  const { repo, go } = ctx;
  const prov = fornitore('manuale');
  const input = await dati(repo);
  const settings = await repo.getSettings();
  const opz = { ...OPZIONI_PREDEFINITE, ...(settings.assistente || {}) };
  const proposte = await repo.listProposals();
  const noteRichiesta = { v: opz.richiestaUtente || '' };

  const root = page({ title: 'Chiedi a Claude', sub: 'Una scheda proposta, che approvi tu', back: { href: '#/schede', label: 'Schede' } });
  // le proposte già ricevute stanno in cima (prima quelle da rivedere): sono la cosa da fare, se ce ne sono
  if (proposte.length) {
    const ordinate = [...proposte].sort((a, b) => (b.status === 'in_revisione') - (a.status === 'in_revisione'));
    root.append(section('Le tue proposte', {}, list(...ordinate.map((p) => cell({
      icon: 'lampadina', tint: 't-ultimate', title: p.proposal.name, sub: `${formatDate(p.createdAt.slice(0, 10))}${p.result ? ` · versione ${p.result.versionNumber}` : ''}`,
      href: `#/schede/claude/proposta/${p.id}`, right: statoBadge(p.status),
    })))));
  }
  // «Come funziona»: la prima volta in vista, poi dietro «ⓘ» (si ricorda nelle impostazioni)
  const comeFunziona = [
    h('ol', { class: 'pl-5', style: 'margin:0;line-height:1.5' },
      h('li', null, 'L\'app prepara un riepilogo dei tuoi dati: vedi esattamente cosa contiene.'),
      h('li', null, 'Lo copi e lo incolli in una conversazione con Claude.'),
      h('li', null, 'Copi la sua risposta e la incolli qui: l\'app la controlla.'),
      h('li', null, 'Rivedi il confronto con la scheda attuale e, solo se vuoi, approvi.')),
    h('p', { class: 'foot mt-2' }, `${prov.nota} Nulla viene inviato da questa app.`)];
  const giaVisto = !!settings.claudeComeVisto;
  if (!giaVisto) {
    root.append(h('div', { class: 'card' }, cardHead('lampadina', 'Come funziona', { tint: 't-ultimate' }), ...comeFunziona));
    repo.saveSettings({ claudeComeVisto: true }).catch(() => {});
  }

  // ---------------------------------------------------------------- 1. richiesta
  // (0.42.0) avviso, «Cosa viene copiato» e pulsanti con lo stesso respiro di 16 px (prima erano attaccati in modi diversi)
  const anteprima = h('div', { class: 'colonna-4 mt-4' });
  const bottoni = h('div', { class: 'stack mt-4' });
  const stato = { testo: '', summary: null };

  function aggiorna() {
    const summary = buildSummary(input, { ...opz, richiestaUtente: noteRichiesta.v });
    const { testo } = prov.preparaRichiesta(summary, { base: opz.base });
    stato.testo = testo; stato.summary = summary;
    const ri = riassuntoContenuto(summary, testo, { base: opz.base });
    const completo = h('textarea', { class: 'fs-foot', readonly: true, 'aria-label': 'Testo completo della richiesta', style: 'min-height:260px;font-family:ui-monospace,Menlo,monospace;line-height:1.4', spellcheck: 'false' }, testo);
    completo.hidden = !(stato.mostra && stato.dettagli);
    replace(anteprima,
      summary.criticalMissing?.length ? notice('warn', h('span', null, 'Nel profilo mancano dati importanti (', summary.criticalMissing.join(', '), '). Claude ti farà delle domande invece di inventarli. ', h('a', { class: 'fw-6', href: '#/profilo/dati' }, 'Compila il profilo'))) : null,
      // una sola riga: si apre solo per vedere che cosa contiene la richiesta
      list(cell({ icon: 'lista', title: 'Cosa viene copiato', sub: 'Mai il tuo nome', value: stato.dettagli ? 'Chiudi' : 'Mostra', onClick: () => { stato.dettagli = !stato.dettagli; aggiorna(); } })),
      stato.dettagli ? h('div', { class: 'card' },
        h('div', { class: 'stack small' }, ri.righe.map((x) => h('div', null, x))),
        h('p', { class: 'foot mt-3' }, `${ri.caratteri.toLocaleString('it-IT')} caratteri, circa ${ri.tokenApprossimati.toLocaleString('it-IT')} token.`),
        h('button', { class: 'btn sm gray mt-3', 'aria-expanded': String(!!stato.mostra), onClick: () => { stato.mostra = !stato.mostra; aggiorna(); } }, stato.mostra ? 'Nascondi il testo' : 'Mostra il testo completo'),
        completo) : completo);
  }
  async function copia() {
    const ok = await copiaNegliAppunti(stato.testo);
    if (ok) { toast('Copiato: incollalo in Claude'); passo2.classList.add('attivo'); stato.copiato = true; primari(); }
    else { stato.mostra = true; stato.dettagli = true; aggiorna(); toast('Non riesco a copiare da solo: seleziona il testo e copialo'); }
  }
  // un solo pulsante principale per volta: prima «Copia», poi «Controlla» quando c'è una risposta
  const btnCopia = h('button', { class: 'btn primary block', onClick: copia }, icon('copia'), 'Copia la richiesta');
  const btnControlla = h('button', { class: 'btn gray block mt-3', onClick: () => controlla() }, 'Controlla la proposta');
  function primari() {
    const haRisposta = ta.value.trim().length > 0;
    btnCopia.className = `btn block ${haRisposta || stato.copiato ? 'gray' : 'primary'}`;
    btnControlla.className = `btn block mt-3 ${haRisposta ? 'primary' : 'gray'}`;
  }
  replace(bottoni,
    btnCopia,
    navigator.share ? h('button', { class: 'btn gray block', onClick: async () => { try { await navigator.share({ text: stato.testo, title: 'Richiesta di scheda' }); } catch { /* annullato */ } } }, 'Condividi…') : null);

  const salva = () => repo.saveSettings({ assistente: { ...opz, richiestaUtente: noteRichiesta.v } });
  const passo2 = section('2. Incolla la risposta di Claude', {}); // si evidenzia dopo la copia
  const sw = (chiave, titolo, sotto) => h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, titolo), sotto ? h('div', { class: 's' }, sotto) : null),
    switchEl(!!opz[chiave], async (v) => { opz[chiave] = v; await salva(); aggiorna(); }, titolo));
  const CHIAVI = ['profilo', 'limitazioni', 'note', 'testoLibero', 'storico', 'resoconto', 'recupero', 'eventi', 'test', 'generali', 'base'];
  const rigaInclude = h('div');
  const disegnaInclude = () => replace(rigaInclude, list(cell({ title: 'Cosa includi', sub: 'Dati e base metodologica', value: `${CHIAVI.filter((k) => opz[k]).length} di ${CHIAVI.length}`, onClick: apriInclude })));
  // gli interruttori stanno in un pannello: sono una scelta che si fa una volta, non una colonna sempre aperta
  function apriInclude() {
    openSheet((close) => h('div', null, sheetBar('Cosa includere', { onDone: close, doneLabel: 'Fine' }),
      groupH('Dati'),
      list(
        sw('profilo', 'Dati atleta', 'Esperienza, disponibilità, attrezzatura, obiettivi (senza nome)'),
        sw('limitazioni', 'Limitazioni, infortuni e zone delicate', 'Solo se li hai scritti nel profilo: servono a evitare esercizi'),
        sw('note', 'Note libere del profilo', 'Di solito non servono'),
        sw('testoLibero', 'Testi delle registrazioni', 'Titoli di attività, motivi di assenza e testo dei protocolli'),
        sw('storico', 'Sedute recenti', 'Nel periodo scelto: carichi, serie, sforzo, sedute saltate'),
        sw('resoconto', 'Com\'è andata la scheda attuale', 'Sedute fatte e previste, volume, sforzo, come sono cambiati i carichi, test: un riassunto, non i dati grezzi'),
        sw('recupero', 'Recupero e orologio', 'Sensazioni scritte da te e numeri dell\'orologio (battito a riposo, HRV, sonno, stress), confrontati con la tua media: solo numeri, nessuna nota'),
        sw('eventi', 'Tornei e attività', 'Calendario di gare e allenamenti di Ultimate'),
        sw('test', 'Test atletici', 'Risultati con protocollo e lato')),
      groupH('Metodo'),
      list(sw('generali', 'Anche esercizi generali', 'Schiena, braccia, petto, spalle: di norma no, così la scheda resta specifica per l\'Ultimate')),
      list(sw('base', 'Base metodologica', `${BASE.length} punti dalle tue ricerche (Consensus e Perplexity) e da fonti verificate su PubMed, con il livello di evidenza di ciascuno`)),
      groupF('Meno dati invii, meno precisa sarà la proposta. La base metodologica non contiene dati personali: senza, Claude si affida solo alle sue conoscenze generali. Le informazioni di salute non vengono mai interpretate dall\'app.', { visibile: true })), { label: 'Cosa includere nella richiesta', onClose: disegnaInclude });
  }
  disegnaInclude();
  root.append(section('1. Prepara la richiesta', { info: giaVisto ? comeFunziona : undefined },
    h('label', { class: 'field' }, h('span', null, 'Che cosa vuoi? (facoltativo)'),
      h('textarea', { placeholder: 'Per esempio: più potenza in vista dei Nazionali', maxlength: '500', 'aria-label': 'La tua richiesta a Claude', style: 'min-height:72px', onChange: async (e) => { noteRichiesta.v = e.target.value; await salva(); aggiorna(); } }, noteRichiesta.v)),
    groupH('Periodo da analizzare', 'Sedute, volume e resoconto riguardano questo periodo. «Dalla scheda» parte da quando segui la scheda attuale (da 4 settimane a un anno).'),
    segmented([['28', '4 sett.'], ['56', '8 sett.'], ['84', '12 sett.'], ['scheda', 'Dalla scheda']], opz.periodoScheda ? 'scheda' : String(opz.periodoGiorni), async (v) => { if (v === 'scheda') opz.periodoScheda = true; else { opz.periodoScheda = false; opz.periodoGiorni = Number(v); } await salva(); aggiorna(); }, 'Periodo da analizzare', { piccolo: true }),
    h('div', { class: 'mt-3' }, rigaInclude),
    anteprima, bottoni));
  aggiorna();

  // ---------------------------------------------------------------- 2. risposta
  const esito = h('div', { class: 'mt-3' });
  const ta = h('textarea', { class: 'fs-sub incolla-json', placeholder: 'Incolla qui la risposta di Claude', 'aria-label': 'Risposta di Claude', spellcheck: 'false' });
  async function controlla() {
    // si accettano gli esercizi offerti nella richiesta (se non sono stati inclusi quelli generali, non si accettano)
    const offerti = (stato.summary?.allowedExercises || input.exercises).map((e) => e.id);
    const known = new Set(offerti);
    const attuale = (() => { const c = input.programs.find((x) => x.isCurrent && !x.archived); return c ? c.versions.find((v) => v.id === c.activeVersionId) || c.versions[c.versions.length - 1] : null; })();
    const r = prov.leggiRisposta(ta.value, { ritmo: input.tempi.ritmo, knownIds: known, profile: input.profile, esercizi: new Map(input.exercises.map((e) => [e.id, e])), attuale });
    if (r.ok && r.tipo === 'plan') {
      const rec = await repo.createProposal({ proposal: r.proposta, controlli: r.controlli, meta: { base: !!opz.base, richiesta: { caratteri: stato.testo.length, schemaVersion: stato.summary.schemaVersion, generatedOn: stato.summary.generatedOn }, fornitore: prov.id } });
      toast('Proposta letta: controllala prima di decidere');
      go(`#/schede/claude/proposta/${rec.id}`);
      return;
    }
    if (r.ok && r.tipo === 'questions') {
      replace(esito, h('div', { class: 'card' }, cardHead('lampadina', 'Claude ha bisogno di chiarimenti', { tint: 't-ultimate' }),
        h('ol', { class: 'pl-5', style: 'margin:0;line-height:1.5' }, r.domande.map((d) => h('li', null, d))),
        h('p', { class: 'foot mt-3' }, 'Rispondi in Claude, nella stessa conversazione. Quando ti propone la scheda, copia la risposta e incollala qui.')));
      return;
    }
    replace(esito, h('div', { class: 'notice danger', role: 'alert' }, icon('attenzione'), h('div', { class: 'grow' }, h('b', null, 'Non posso usare questa risposta'),
      h('ul', { class: 'pl-4', style: 'margin:var(--sp-2) 0 0' }, r.errors.map((e) => h('li', null, e))),
      r.erroriTotali > r.errors.length ? h('p', { class: 'foot' }, `…e altri ${r.erroriTotali - r.errors.length} errori.`) : null,
      h('p', { class: 'foot mt-2' }, 'Nulla è stato importato. Puoi chiedere a Claude di correggere questi punti e incollare di nuovo la risposta.'))));
  }
  ta.addEventListener('input', primari);
  passo2.append(ta, btnControlla, esito);
  root.append(passo2);

  return root;
}

// ================================================================== revisione di una proposta
const SIMBOLI = { aggiunto: ['piu', 't-accent', 'aggiunto'], tolto: ['chiudi', 't-danger', 'tolto'], modificato: ['scambia', 't-info', 'modificato'], uguale: ['spunta', 't-gray', 'uguale'] };

function dettaglioEsercizio(pe, ex, exMap) {
  openSheet((close) => h('div', null, sheetBar(ex?.name || pe.exerciseId, { onClose: close }),
    h('p', { class: 'num mb-2 fw-6' }, describePlan(pe, ex?.measure)),
    h('div', { class: 'group-h ml-0' }, 'Perché questo esercizio'), h('p', { style: 'line-height:1.45' }, pe.rationale),
    pe.intent ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Esecuzione'), h('p', null, pe.intent)) : null,
    pe.loadCriterion ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Come scegliere il carico'), h('p', null, pe.loadCriterion)) : null,
    pe.progression ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Progressione'), h('p', null, pe.progression)) : null,
    pe.note ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Note'), h('p', null, pe.note)) : null,
    pe.basis?.length ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Base metodologica'),
      list(...pe.basis.map((b) => { const x = baseById(b); return x ? cell({ title: `${x.id} · ${x.tema}`, sub: `${x.fonte} · ${EVIDENZE[x.ev]}`, chevron: false }) : null; }).filter(Boolean))) : null,
    pe.alternatives?.length ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Alternative'), h('p', null, pe.alternatives.map((a) => exMap.get(a)?.name || a).join(', '))) : null), { label: ex?.name });
}

export async function proposta(ctx, { id }) {
  const { repo, go } = ctx;
  const rec = await repo.getProposal(id);
  if (!rec) return page({ title: 'Proposta', back: { href: '#/schede/claude', label: 'Claude' } }, empty('info', 'Proposta non trovata', 'Forse è stata eliminata.'));
  const p = rec.proposal;
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const programs = (await repo.listProgramsFull()).filter((x) => !x.archived);
  const corrente = programs.find((x) => x.isCurrent) || null;
  const versioneAtt = corrente ? corrente.versions.find((v) => v.id === corrente.activeVersionId) || corrente.versions[corrente.versions.length - 1] : null;
  const root = page({ title: p.name, sub: p.goal || undefined, back: { href: '#/schede/claude', label: 'Claude' } });

  root.append(h('div', { class: 'row mb-3' }, statoBadge(rec.status), h('span', { class: 'foot' }, `Ricevuta il ${formatDate(rec.createdAt.slice(0, 10))}`)));
  if (rec.deletedAt) root.append(notice('warn', h('span', null, 'Proposta eliminata. ', h('button', { class: 'btn sm gray', onClick: async () => { await repo.restoreProposal(id); ctx.render(); } }, 'Ripristina'))));
  if (rec.status === 'approvata') root.append(notice('info', h('span', null, `Approvata il ${formatDate(rec.decidedAt.slice(0, 10))}: `, (await repo.getProgram(rec.result.programId))?.eliminata ? 'la scheda è stata eliminata (le sedute svolte restano)' : h('a', { class: 'fw-6', href: `#/schede/${rec.result.programId}` }, `apri la scheda (versione ${rec.result.versionNumber})`), '.')));
  if (rec.status === 'rifiutata') root.append(notice('info', 'Rifiutata: non ha cambiato nulla nelle tue schede.'));

  // ---- 1. Sintesi: perché questa scheda (poche righe) e quattro numeri; la decisione è il compito della schermata
  const confronto = versioneAtt ? confrontaConAttuale(versioneAtt.sessions, p.sessions, exMap) : null;
  const daGuardare = rec.controlli.filter((c) => ['importante', 'avviso', 'attenzione'].includes(c.livello)).length;
  const nEsercizi = p.sessions.reduce((t, x) => t + x.exercises.length, 0);
  const razionale = h('p', { class: `mt-1${p.rationale.length > 200 ? ' clamp3' : ''}`, style: 'line-height:1.45' }, p.rationale);
  const contatori = confronto
    ? [`+${confronto.riepilogo.aggiunti} esercizi`, `−${confronto.riepilogo.tolti}`, `${confronto.riepilogo.modificati} modificati`]
    : [`${nEsercizi} ${nEsercizi === 1 ? 'esercizio' : 'esercizi'}`, `${p.sessions.length} ${p.sessions.length === 1 ? 'seduta' : 'sedute'}`];
  contatori.push(`${daGuardare} ${daGuardare === 1 ? 'controllo da guardare' : 'controlli da guardare'}`);
  root.append(h('div', { class: 'card' }, cardHead('lampadina', 'Perché questa scheda', { tint: 't-ultimate' }), razionale,
    p.rationale.length > 200 ? h('button', { class: 'btn sm plain pl-0', 'aria-expanded': 'false', onClick: (ev) => { const aperto = razionale.classList.toggle('clamp3'); ev.currentTarget.setAttribute('aria-expanded', String(!aperto)); ev.currentTarget.textContent = aperto ? 'Leggi tutto' : 'Mostra meno'; } }, 'Leggi tutto') : null,
    h('div', { class: 'tags mt-3' }, contatori.map((t) => h('span', { class: 'tag' }, t)))));

  // ---- 2. Cosa cambia rispetto alla scheda attuale (è ciò che si decide)
  if (confronto) {
    const r = confronto.riepilogo;
    root.append(section(`Cosa cambia rispetto a «${corrente.name}»`, {}, h('div', { class: 'tags mb-3' },
      h('span', { class: 'tag' }, `${r.aggiunti} aggiunti`), h('span', { class: 'tag' }, `${r.tolti} tolti`), h('span', { class: 'tag' }, `${r.modificati} modificati`),
      r.seduteNuove ? h('span', { class: 'tag' }, `${r.seduteNuove} sedute nuove`) : null, r.seduteRimosse ? h('span', { class: 'tag' }, `${r.seduteRimosse} sedute tolte`) : null),
    ...confronto.sedute.map((s) => h('div', { class: 'mb-3' },
      h('div', { class: 'group-h', style: 'margin:0 var(--sp-1) var(--sp-2)' }, s.nome, ' · ', { nuova: 'seduta nuova', rimossa: 'seduta tolta', modificata: 'modificata', uguale: 'invariata' }[s.stato], s.da ? ` (prima «${s.da}»)` : ''),
      s.giorni && s.giorni.da && s.giorni.a?.length && s.giorni.da.join() !== s.giorni.a.join() ? h('p', { class: 'foot', style: 'margin:0 var(--sp-1) var(--sp-2)' }, `Giorni: ${giorniTesto(s.giorni.da)} → ${giorniTesto(s.giorni.a)}`) : null,
      list(...s.esercizi.map((e) => { const [ic, tint, parola] = SIMBOLI[e.stato]; return cell({ icon: ic, tint, title: e.nome, sub: e.stato === 'modificato' ? `${e.da} → ${e.a}` : e.stato === 'tolto' ? `era: ${e.da}` : e.a, chevron: false, right: h('span', { class: 'foot' }, parola) }); })))),
    p.changes.length ? h('div', { class: 'card' }, cardHead('lista', 'Spiegazione di Claude'), h('div', { class: 'stack' }, p.changes.map((x) => h('div', null, h('b', null, x.what), h('div', { class: 'muted small' }, x.why))))) : null));
  }

  // ---- 3. La scheda proposta
  root.append(section('La scheda proposta', {}, ...p.sessions.map((s) => h('div', { class: 'mb-3' },
    h('div', { class: 'group-h', style: 'margin:0 var(--sp-1) var(--sp-2)' }, s.name, ' · ', giorniTesto(s.weekdays)),
    list(...s.exercises.map((pe) => { const ex = exMap.get(pe.exerciseId); return cell({ icon: 'schede', tint: 't-gym', title: ex?.name || pe.exerciseId, sub: describePlan(pe, ex?.measure), onClick: () => dettaglioEsercizio(pe, ex, exMap) }); })))),
  groupF('Tocca un esercizio per vedere perché è stato scelto, la progressione e le alternative.')));

  // ---- 4. Dettagli chiusi con contatore: i controlli importanti e le avvertenze si aprono da soli
  const chiusa = (titolo, n, contenuto, aperta = false) => {
    const box = h('div', { class: 'mt-2', hidden: !aperta }, contenuto);
    const b = h('button', { class: 'cell', 'aria-expanded': String(aperta), onClick: () => { box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); b.querySelector('svg:last-child')?.replaceWith(icon(box.hidden ? 'giu' : 'su', 'chev')); } },
      h('span', { class: 't grow' }, `${titolo} (${n})`), icon(aperta ? 'su' : 'giu', 'chev'));
    return h('div', { class: 'sec' }, list(b), box);
  };

  // controlli dell'app (indipendenti da ciò che dice la proposta)
  // livelli nuovi (importante, avviso, suggerimento) e quelli delle proposte archiviate prima della 0.19 (attenzione, info)
  const ico = { ok: ['spunta', 't-gym'], suggerimento: ['info', 't-info'], info: ['info', 't-info'], avviso: ['attenzione', 't-torneo'], attenzione: ['attenzione', 't-danger'], importante: ['attenzione', 't-danger'] };
  const importanti = rec.controlli.some((c) => ['importante', 'attenzione'].includes(c.livello));
  root.append(chiusa('Controlli dell\'app', rec.controlli.length, h('div', null,
    list(...rec.controlli.map((c) => { const [ic, tint] = ico[c.livello] || ico.info; return cell({ icon: ic, tint, title: `${LIVELLI_TESTO[c.livello] ? `${LIVELLI_TESTO[c.livello]} · ` : ''}${c.testo}`, sub: c.soluzione ? `Cosa fare: ${c.soluzione}` : undefined, chevron: false }); })),
    groupF('Confronto automatico con i dati del tuo profilo. Sono segnalazioni, non divieti.', { visibile: true })), importanti));

  const lv = { bassa: 'lv-bassa', media: 'lv-media', alta: 'lv-alta' };
  root.append(chiusa('Incertezze', p.uncertainties.length, h('div', null, list(...p.uncertainties.map((u) => cell({ title: u.topic, sub: u.note || undefined, chevron: false, right: h('span', { class: `tag ${lv[u.level]}` }, `${u.level}`) }))),
    groupF('Quanto è incerta ogni scelta, secondo Claude. «Alta» significa che dipende molto da cose che l\'app non può sapere.', { visibile: true }))));
  const elenco = (titolo, voci, ic, tint) => (voci.length ? [h('div', { class: 'group-h' }, titolo), list(...voci.map((v) => cell({ icon: ic, tint, title: v, chevron: false })))] : []);
  const nAltri = p.assumptions.length + p.missingData.length + p.warnings.length;
  if (nAltri) root.append(chiusa('Ipotesi, dati mancanti e avvertenze', nAltri, h('div', null, ...elenco('Avvertenze', p.warnings, 'attenzione', 't-danger'), ...elenco('Ipotesi fatte', p.assumptions, 'info', 't-gray'), ...elenco('Dati che mancano', p.missingData, 'lista', 't-gray')), p.warnings.length > 0));

  // su quali punti della base si appoggia la proposta (o la dichiarazione che non cita la base)
  const citati = new Map();
  for (const sed of p.sessions) for (const pe of sed.exercises) for (const b of pe.basis || []) citati.set(b, (citati.get(b) || 0) + 1);
  if (citati.size) {
    root.append(chiusa('Su cosa si appoggia', citati.size, h('div', null, list(...[...citati].sort().map(([b, n]) => { const x = baseById(b); return x ? cell({ icon: 'lista', tint: 't-gray', title: `${x.id} · ${x.tema}`, sub: `${x.fonte} · ${EVIDENZE[x.ev]}`, value: n > 1 ? `${n} esercizi` : undefined, chevron: false }) : null; }).filter(Boolean)),
      groupF('Punti della base metodologica (dalle tue ricerche) citati da Claude. Il livello di evidenza dice quanto è solido ciascun punto.', { visibile: true }))));
  } else if (rec.meta?.base) {
    root.append(notice('info', 'Questa proposta non cita punti della base metodologica, anche se è stata inclusa nella richiesta: chiedi a Claude da quali punti si appoggia.'));
  }

  // ---- 5. Decisione: barra in fondo (resta in vista mentre si scorre) con «Rifiuta» e «Approva…»; la scelta dove salvarla sta nel pannello
  async function approva() {
    const scelta = { modo: corrente ? 'versione' : 'nuova', impostaAttuale: !corrente };
    openSheet((close, cancel) => {
      const dest = h('div');
      const drawDest = () => replace(dest,
        corrente ? segmented([['versione', 'Nuova versione'], ['nuova', 'Scheda separata']], scelta.modo, (v) => { scelta.modo = v; drawDest(); }, 'Dove salvarla') : null,
        h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) var(--sp-3)' }, scelta.modo === 'versione'
          ? `Diventa la versione ${corrente.versions.length + 1} di «${corrente.name}». La versione attuale e le sedute già registrate non cambiano.`
          : 'Diventa una scheda nuova, accanto alle altre. Le tue schede esistenti non cambiano.'),
        scelta.modo === 'nuova' && corrente ? list(h('div', { class: 'cell' }, h('div', { class: 'grow t' }, 'Imposta come scheda attuale'), switchEl(scelta.impostaAttuale, (v) => { scelta.impostaAttuale = v; }, 'Imposta come scheda attuale'))) : null);
      drawDest();
      return h('div', null, sheetBar('Approvare la proposta?', { onCancel: cancel }), dest,
        h('button', { class: 'btn primary block mt-3', onClick: async () => {
          try {
            const res = await repo.approveProposal(id, { modo: scelta.modo, programId: corrente?.id, impostaAttuale: scelta.impostaAttuale });
            close();
            toast(scelta.modo === 'versione' ? `Creata la versione ${res.version.number}` : 'Scheda creata');
            go(`#/schede/${res.program.id}`);
          } catch (e) { toast(e.message || 'Non sono riuscito ad approvarla'); }
        } }, icon('spunta'), 'Approva'));
    }, { label: 'Approvare la proposta' });
  }
  if (rec.status === 'in_revisione') {
    root.append(h('div', { class: 'barra-decisione' },
      h('button', { class: 'btn gray grow', onClick: async () => { await repo.rejectProposal(id); go('#/schede/claude'); undoToast('Proposta rifiutata', async () => { await repo.reopenProposal(id); go(`#/schede/claude/proposta/${id}`); }); } }, 'Rifiuta'),
      h('button', { class: 'btn primary grow', onClick: approva }, icon('spunta'), 'Approva…')));
  } else if (rec.status === 'rifiutata') {
    root.append(h('button', { class: 'btn gray block mt-4', onClick: async () => { await repo.reopenProposal(id); ctx.render(); } }, icon('ripristina'), 'Riconsidera la proposta'));
  }
  if (!rec.deletedAt) root.append(section(null, {}, list(cell({ title: 'Elimina la proposta', cls: 'danger', chevron: false, onClick: async () => {
    await repo.deleteProposal(id); go('#/schede/claude');
    undoToast('Proposta eliminata', async () => { await repo.restoreProposal(id); go(`#/schede/claude/proposta/${id}`); });
  } }))));
  return root;
}
