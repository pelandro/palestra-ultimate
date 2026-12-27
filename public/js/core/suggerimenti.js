// Suggerimenti sulla programmazione: SOLO proposte, con il perché e il grado di incertezza.
// Nessuna modifica automatica: ogni azione richiede un tocco e una conferma dell'utente.
// Non si usano regole rigide («niente palestra X giorni prima»): si invita a valutare.
import { DOMANDE } from './restaIndietro.js';
import { addDays, daysBetween, formatDate, isoWeekday, GIORNI_NOMI } from './dates.js';
import { p } from './parametri.js';
import { eventTitle, isActive, TIPI_EVENTO } from './eventi.js';
import { passoSecKm, passoTesto, kmTesto } from './garmin.js';
import { isCounted, countedSets, rpeSerie } from './calc.js';
import { inPausa } from './campo.js';
import { percheSettimana } from './orizzonte.js';
import { statoRientro } from './settimana.js';
import { chiaveDecisione } from './memoria.js';

const VICINA = p('suggerimenti.giorniGara');
const RIENTRO = p('suggerimenti.giorniRientro');
const MOTIVI = [
  { nome: 'Impegni', testo: 'Quasi sempre erano impegni: meno giorni, ma sicuri, valgono più di tanti giorni saltati. Puoi sistemare la settimana o cambiare i giorni nella scheda.', azioni: [{ label: 'Sistema la settimana', kind: 'settimana' }] },
  { nome: 'Stanchezza', testo: 'Quasi sempre era stanchezza: una settimana con meno serie può servire più di altre sedute.', azioni: [{ label: 'Settimana più leggera', kind: 'settimana', leggera: true }] },
  { nome: 'Dolore', testo: 'Quasi sempre era un fastidio. L\'app non fa diagnosi: se continua, parlane con un professionista prima di riprendere quei lavori.', azioni: [] },
];
const giorni = (n) => (n === 0 ? 'oggi' : n === 1 ? 'domani' : `tra ${n} giorni`);

export function buildSuggestions({ today, plan, events, workouts, profileEmpty = false, scheduleSet = true, dismissed = [], giorniCampo = [], ultimateOrologio = [], campoInCalendario = null, campoPause = [], settimane = [], fermo = null }) {
  const out = [];
  const gare = events.filter((e) => isActive(e) && ['torneo', 'partita'].includes(e.type) && e.status === 'programmato');
  const future = plan.filter((o) => o.status === 'programmata' && o.date >= today);

  // 0. Come sistemare i giorni attorno a una gara (core/orizzonte.js): una proposta pronta al posto dei consigli generici
  const sistemate = new Set();
  for (const s of settimane) {
    if (!s.piano || !s.gara) continue;
    const dg = daysBetween(today, s.gara.date);
    if (s.tipo === 'gara' ? dg > p('orizzonte.giorniAvviso') : s.tipo === 'rientro' ? s.inizio > today : dg > VICINA) continue;
    sistemate.add(s.gara.id);
    out.push({
      id: `piano:${s.gara.id}:${s.gara.date}:${[s.piano.date].flat().join(',')}`,
      level: s.conflitto ? 'attenzione' : 'info',
      title: s.tipo === 'rientro' ? `Rientro dopo «${s.gara.nome}»` : dg < 0 ? s.gara.nome : `${s.gara.nome} ${giorni(dg)}`,
      text: s.piano.testo,
      why: percheSettimana(s).testo,
      uncertainty: s.tipo === 'rientro' ? 'alta' : 'media',
      actions: [{ label: 'Vedi e applica', kind: 'piano', piano: s }],
    });
  }

  // 1. Sedute di palestra a ridosso di una gara senza una proposta pronta: un solo suggerimento per gara
  for (const g of gare) {
    if (sistemate.has(g.id)) continue;
    const dg = daysBetween(today, g.date);
    if (dg < 0 || dg > VICINA) continue;
    const vicine = future.filter((o) => o.date >= addDays(g.date, -p('suggerimenti.giorniPrimaGara')) && o.date <= (g.endDate || g.date));
    if (!vicine.length) continue;
    const elenco = vicine.map((o) => `«${o.sessionName}» il ${formatDate(o.date)}`).join(' e ');
    const o = vicine[0];
    // torneo o gara principale: di solito si riduce tutta la settimana, non una seduta sola (core/settimana.js)
    const settimana = (g.type === 'torneo' || g.priority === 'A') && !vicine.some((x) => x.settimana) ? [{ label: 'Alleggerisci la settimana', kind: 'settimana', leggera: true }] : [];
    out.push({
      id: `gara:${g.id}:${vicine.map((x) => x.key).join(',')}`,
      level: 'attenzione',
      title: `${eventTitle(g)} ${giorni(dg)}`,
      text: `Hai in programma ${elenco}. Valuta se mantenere, alleggerire o spostare ${vicine.length > 1 ? 'queste sedute' : 'la seduta'}: dipende da quanto sono impegnative e da come ti senti.`,
      why: 'Le fonti raccolte suggeriscono di gestire il carico prima delle gare, ma non indicano una regola valida per tutti.',
      uncertainty: 'alta',
      actions: vicine.length > 1
        ? [...settimana, { label: 'Vedi nel calendario', kind: 'nav', href: `#/calendario/settimana/${o.date}` }, { label: `Sposta ${formatDate(o.date)}`, kind: 'occ-move', occ: o }]
        : [...(settimana.length ? settimana : [{ label: 'Apri la seduta', kind: 'occ-open', occ: o }]), { label: 'Sposta', kind: 'occ-move', occ: o }, { label: 'Segna saltata', kind: 'occ-skip', occ: o }],
    });
  }

  // 2. Rientro dopo un torneo impegnativo
  for (const t of events.filter((e) => isActive(e) && e.type === 'torneo')) {
    const fine = t.endDate || t.date;
    const dopo = daysBetween(fine, today);
    if (dopo < 0 || dopo > VICINA) continue;
    if (t.status === 'programmato' && dopo > 0) {
      out.push({
        id: 'esito-torneo:' + t.id, level: 'info',
        title: 'Hai giocato «' + eventTitle(t) + '»?',
        text: 'Registra l’esito e le giornate giocate per vedere il carico della settimana.',
        why: 'Senza esito il calendario conosce solo le date previste.',
        actions: [{ label: 'Apri il torneo', kind: 'nav', href: '#/attivita/' + t.id }],
      });
    }
    if (t.status !== 'svolto' || sistemate.has(t.id)) continue;
    const prossima = future.find((o) => o.date > fine && daysBetween(fine, o.date) <= RIENTRO);
    if (!prossima) continue;
    out.push({
      id: `rientro:${t.id}:${prossima.key}`,
      level: 'info',
      title: `Rientro dopo «${eventTitle(t)}»`,
      text: `La prossima seduta è «${prossima.sessionName}» il ${formatDate(prossima.date)}. Valuta un rientro graduale, tenendo conto di quante partite hai giocato e di come ti senti.`,
      why: 'Dopo tornei con più partite le fonti indicano di considerare il recupero prima di riprendere i carichi. Quanto recupero serve dipende da te e dal torneo.',
      uncertainty: 'alta',
      actions: [{ label: 'Apri la seduta', kind: 'occ-open', occ: prossima }, { label: 'Sposta', kind: 'occ-move', occ: prossima }],
    });
  }

  // 2b. Rientro dopo una pausa lunga: una prima settimana più leggera, proposta una volta
  const ultimaSvolta = workouts.filter((w) => isCounted(w) && w.date <= today).map((w) => w.date).sort().pop();
  const pausa = ultimaSvolta ? daysBetween(ultimaSvolta, today) : 0;
  if (!fermo && pausa >= p('rientro.giorni') && future.length && !future[0].settimana) {
    out.push({
      id: `pausa:${ultimaSvolta}`,
      level: 'info',
      title: 'Riprendi con calma',
      text: `L'ultima seduta è di ${pausa} giorni fa. Puoi fare una prima settimana con circa metà delle serie e una seconda con tre quarti; in seduta i carichi proposti ripartono più bassi.`,
      why: 'Dopo una pausa forza e abitudine allo sforzo tornano in fretta, ma non subito. Le ricerche non fissano di quanto ridurre: è una partenza prudente. Se ti sei fermato per un infortunio, chiedi a chi ti segue.',
      uncertainty: 'media',
      actions: [{ label: 'Prepara la settimana', kind: 'settimana' }],
    });
  }
  const ripresa = statoRientro(workouts, today);
  if (ripresa.rientro > 1 && ripresa.dal && future.length && !future[0].settimana) {
    out.push({
      id: `ripresa:${ripresa.dal}`,
      level: 'info',
      title: 'Seconda settimana dopo la pausa',
      text: 'Puoi fare circa tre quarti delle serie; dalla prossima torna la scheda intera.',
      why: `Hai ripreso il ${formatDate(ripresa.dal)} dopo ${ripresa.pausa} giorni. I muscoli non sono ancora abituati a tutto il lavoro: le ricerche non fissano una dose, è una scelta prudente.`,
      uncertainty: 'media',
      actions: [{ label: 'Prepara la settimana', kind: 'settimana' }],
    });
  }

  // 3. Sedute passate senza esito o saltate: niente recupero automatico
  const da = addDays(today, -p('suggerimenti.giorniSaltate'));
  const recenti = plan.filter((o) => o.date >= da && o.date < today);
  const senzaEsito = recenti.filter((o) => o.status === 'non_registrata');
  const saltate = recenti.filter((o) => o.status === 'saltata');
  if (senzaEsito.length) {
    out.push({
      // id legato all'ultima seduta senza esito: chiuso, ricompare solo se se ne aggiunge una nuova
      id: `esito:${senzaEsito[senzaEsito.length - 1].key}`,
      level: 'info',
      title: senzaEsito.length === 1 ? 'Una seduta senza esito' : `${senzaEsito.length} sedute senza esito`,
      text: 'Nel calendario puoi segnarle come svolte (registrandole) o saltate. Non vanno recuperate: l\'app propone semplicemente la prossima.',
      why: 'La costanza si calcola sul lavoro realmente svolto: una seduta senza esito non viene contata né come fatta né come saltata.',
      uncertainty: 'bassa',
      actions: [{ label: 'Apri il calendario', kind: 'nav', href: `#/calendario/giorno/${senzaEsito[0].date}` }],
    });
  }
  // il motivo che hai scritto più spesso decide che cosa ha senso proporre
  const motivo = MOTIVI.find((m) => { const n = saltate.filter((o) => (o.reason || '').startsWith(m.nome)).length; return n > saltate.length - n; });
  if (saltate.length >= 1 && saltate.length + senzaEsito.length >= p('suggerimenti.saltateMin')) {
    out.push({
      id: `saltate:${today.slice(0, 7)}:${saltate.length + senzaEsito.length}`,
      level: 'info',
      title: 'Diverse sedute non svolte nelle ultime 2 settimane',
      text: `Non serve recuperarle. ${motivo?.testo || 'Se capita spesso, valuta di ridurre i giorni previsti o di cambiarli: quali sono i motivi? Puoi annotarli quando segni una seduta come saltata.'}`,
      why: 'Accumulare le sedute arretrate aumenta il carico senza criterio. Il motivo (impegni, stanchezza, dolore, altro) cambia la scelta giusta, e l\'app non lo presume: usa quello che hai scritto tu.',
      uncertainty: 'media',
      actions: motivo?.azioni || [],
    });
  }

  // 3b. Allenamento di Ultimate abituale (giorni di campo del profilo) non ancora registrato: nei giorni dopo, un promemoria per
  // scrivere minuti e fatica (il carico è solo RPE × minuti registrati: niente stime al posto dell'utente). Uno per giorno, chiudibile.
  // Se l'orologio ha registrato un'attività di Ultimate (`ultimateOrologio`, preparato da Oggi con `pianoRegistrazione`), il promemoria porta già
  // i minuti misurati: l'utente aggiunge solo la fatica. Vale anche per oggi e per i giorni che non sono di campo.
  const copre = (d, tipi) => events.some((e) => isActive(e) && tipi.includes(e.type) && e.date <= d && (e.endDate || e.date) >= d);
  const conOrologio = new Set();
  // Dalla 0.35.0 la stessa proposta vale per la corsa (`tipo: 'corsa'`, con la distanza se c'è): serve quando la registrazione automatica
  // è spenta (con quella accesa le attività sono già nel calendario e qui non compaiono).
  for (const o of ultimateOrologio) {
    const tipo = o.tipo === 'corsa' ? 'corsa' : 'ultimate';
    if (o.date > today || daysBetween(o.date, today) >= p('garmin.giorniAttivita')) continue;
    if (tipo === 'ultimate' && copre(o.date, ['ultimate', 'torneo', 'partita', 'altro'])) continue;
    if (tipo === 'ultimate') conOrologio.add(o.date);
    const q = new URLSearchParams({ data: o.date, tipo, min: String(o.minuti), ...(o.ora ? { ora: o.ora } : {}), garmin: o.ids.join(',') });
    const km = tipo === 'corsa' ? kmTesto(o.distanzaM) : '';
    out.push({
      id: `orologio:${o.date}:${o.ids.join(',')}`,
      level: 'info',
      title: `${tipo === 'corsa' ? 'Corsa' : 'Ultimate'} di ${o.date === today ? 'oggi' : `${GIORNI_NOMI[isoWeekday(o.date) - 1]} ${formatDate(o.date)}`}: ${o.minuti} minuti dall'orologio${km ? `, ${km}` : ''}`,
      text: `Garmin ha misurato ${km ? 'durata e distanza' : 'la durata'}${o.n > 1 ? ` (${o.n} attività)` : ''}. Aggiungi quanto è ${tipo === 'corsa' ? 'stata faticosa' : 'stato faticoso'}: entra nel carico della settimana insieme alla palestra.`,
      why: 'Il carico è fatica × minuti: i minuti li misura l\'orologio, la fatica (RPE) la scrivi tu. L\'app non usa punteggi di Garmin al posto della tua sensazione.',
      uncertainty: 'bassa',
      actions: [{ label: 'Registra', kind: 'nav', href: `#/attivita/nuova?${q}` }],
    });
  }
  // 3c. Attività aggiunte dall'orologio (registrazione automatica) a cui manca la fatica: le misure ci sono, l'RPE lo scrive l'utente.
  // Una per attività, chiudibile, per i giorni della registrazione automatica.
  for (const e of events) {
    if (!isActive(e) || e.status !== 'svolto' || !e.orologio || e.actual?.rpe || (e.endDate && e.endDate !== e.date)) continue;
    if (e.date > today || daysBetween(e.date, today) >= p('garmin.giorniRegistrazione')) continue;
    const o = e.orologio;
    const passo = e.type === 'corsa' ? passoSecKm(o.distanzaM, o.durataMin) : null;
    const misure = [`${o.durataMin} min`, kmTesto(o.distanzaM), passo ? passoTesto(passo) : '', o.fcMedia ? `battito medio ${o.fcMedia}` : ''].filter(Boolean).join(' · ');
    const quando = e.date === today ? 'oggi' : daysBetween(e.date, today) === 1 ? 'ieri' : `${GIORNI_NOMI[isoWeekday(e.date) - 1].toLowerCase()} ${formatDate(e.date)}`;
    out.push({
      id: `fatica:${e.id}`,
      level: 'info',
      title: `${TIPI_EVENTO[e.type]?.breve || 'Attività'} di ${quando}: quanto è stata faticosa?`,
      text: `Aggiunta ${e.origine === 'salute' ? 'da Apple Salute' : 'dall\'orologio'}: ${misure}. Scrivi la fatica (RPE): entra nel carico della settimana insieme alla palestra.`,
      why: 'Il carico è fatica × minuti: i minuti sono misurati, la fatica la scrivi tu. L\'app non la deduce dal battito né da punteggi.',
      uncertainty: 'bassa',
      actions: [{ label: 'Scrivi la fatica', kind: 'nav', href: `#/attivita/${e.id}?registra=1` }],
    });
  }
  const campo = new Set(giorniCampo.filter(Number.isInteger));
  for (let n = 1; campo.size && n <= p('campo.giorniPromemoria'); n++) {
    const d = addDays(today, -n);
    if (!campo.has(isoWeekday(d)) || conOrologio.has(d)) continue;
    if (copre(d, ['ultimate', 'torneo', 'partita', 'riposo']) || inPausa(campoPause, d)) continue;
    out.push({
      id: `campo:${d}`,
      level: 'info',
      title: `Allenamento di Ultimate di ${GIORNI_NOMI[isoWeekday(d) - 1].toLowerCase()} ${formatDate(d)}`,
      text: 'Se l\'hai fatto, registra quanti minuti e quanto è stato faticoso: entra nel carico della settimana insieme alla palestra. Se non l\'hai fatto, chiudi il promemoria.',
      why: 'Il carico complessivo si calcola da fatica × minuti che scrivi tu: senza registrazione l\'allenamento di campo manca e la settimana sembra più leggera di com\'è. Il promemoria segue i giorni di campo del profilo.',
      uncertainty: 'bassa',
      actions: [campoInCalendario ? { label: 'Registra', kind: 'campo', date: d } : { label: 'Registra', kind: 'nav', href: `#/attivita/nuova?data=${d}&tipo=ultimate` }],
    });
  }

  // 4. Sforzo percepito alto nelle ultime sedute
  const ultime = workouts.filter(isCounted).sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt)).slice(0, p('fase.caricoAltoSedute'));
  const rpe = ultime.flatMap((w) => w.entries.flatMap((e) => countedSets(e).map(rpeSerie).filter((v) => v != null)));
  if (ultime.length === p('fase.caricoAltoSedute') && rpe.length >= p('fase.minSerieRpe')) {
    const media = rpe.reduce((a, b) => a + b, 0) / rpe.length;
    if (media >= p('fase.rpeAlto')) {
      out.push({
        id: `rpe:${ultime[0].id}`,
        level: 'attenzione',
        title: 'Sforzo percepito molto alto',
        text: `Nelle ultime ${ultime.length} sedute l'RPE medio delle serie è ${String(Math.round(media * 10) / 10).replace('.', ',')}. Valuta di non aumentare i carichi nelle prossime sedute, o di ridurre una variabile.`,
        why: 'Le fonti suggeriscono di evitare il cedimento sistematico quando la priorità è la qualità esplosiva.',
        uncertainty: 'media',
        actions: [],
      });
    }
  }

  if (!scheduleSet) {
    out.push({
      id: 'giorni-scheda',
      level: 'info',
      title: 'Scegli i giorni della scheda',
      text: 'Indicando in quali giorni fai ogni seduta, il calendario mostra le sedute previste e puoi vedere la tua costanza.',
      why: 'Senza giorni previsti l\'app conta solo le sedute svolte, senza un obiettivo.',
      uncertainty: 'bassa',
      actions: [{ label: 'Imposta i giorni', kind: 'nav', href: '#/schede' }],
    });
  }
  if (profileEmpty) {
    out.push({
      id: 'profilo-vuoto',
      level: 'info',
      title: 'Profilo ancora vuoto',
      text: 'Per proporre una programmazione personale servono i tuoi dati: esperienza, disponibilità, attrezzatura, obiettivi.',
      why: 'Senza dati la programmazione sarebbe generica: l\'app non inventa valori.',
      uncertainty: 'bassa',
      actions: [{ label: 'Compila il profilo', kind: 'nav', href: '#/profilo/dati' }],
    });
  }
  // una proposta a bassa priorità: con i giorni di campo nel profilo il calendario può compilarsi da solo
  if (campoInCalendario === false && campo.size) {
    out.push({
      id: 'campo-calendario',
      level: 'info',
      title: 'Allenamenti di campo nel calendario',
      text: 'Compaiono nei giorni di campo del profilo, da confermare con un tocco: non devi inserirli uno per uno.',
      why: 'Sono solo previsti: contano nel carico quando li confermi.',
      uncertainty: 'bassa',
      actions: [{ label: 'Aggiungili', kind: 'attiva-campo' }],
    });
  }
  return out.filter((s) => !suggerimentoChiuso(s.id, dismissed, today));
}

// I suggerimenti chiusi restano chiusi; le proposte sulla scheda (`scheda:…`) si segnano con la data (`@AAAA-MM-GG`) e possono
// tornare dopo due settimane, se il motivo c'è ancora.
export const segnaChiuso = (id, today) => (id.startsWith('scheda:') || id.startsWith('tieni:') ? `${id}@${today}` : id);
export function suggerimentoChiuso(id, dismissed = [], today) {
  if (!id.startsWith('scheda:')) return dismissed.includes(id);
  return dismissed.some((x) => { const [base, data] = x.split('@'); return base === id && !!data && daysBetween(data, today) < p('suggerimenti.giorniRifiuto'); });
}

// Al massimo UNA proposta sulla scheda in Oggi: prima ciò che cala, poi ciò che è fermo, partendo dagli esercizi principali. Se più
// esercizi sono fermi o in calo insieme il consiglio è uno solo e riguarda la settimana, non un esercizio. Chiusa una, per due settimane non ne arriva un'altra
// al suo posto (le indicazioni restano tutte in «Progressione»). Porta alla revisione, non applica nulla.
const ORDINE_RUOLI = ['principale', 'potenza', 'complementare'];
// `momento`: il passaggio di stagione o di esperienza (core/adattaFase.js, momentoScheda). Chiuso una volta, non torna per quel passaggio.
export function propostaScheda({ decisioni, programId, dismissed = [], today, tenuta = null, momento = null }) {
  if (dismissed.some((x) => x.startsWith('scheda:') && suggerimentoChiuso(x.split('@')[0], dismissed, today))) return null;
  const posto = (d) => { const i = ORDINE_RUOLI.indexOf(d.ruolo); return i === -1 ? ORDINE_RUOLI.length : i; };
  const ordinati = (azione) => decisioni.filter((x) => x.azione === azione && (x.stallo || x.calo)).sort((a, b) => posto(a) - posto(b));
  const insieme = decisioni.filter((x) => x.causa === 'troppa-fatica' && x.proposta?.tipo === 'leggera' && x.diffusa);
  if (insieme.length > 1) {
    return { id: 'scheda:insieme', level: 'info', title: 'Più esercizi fermi o in calo insieme', text: `${insieme.map((x) => x.nome).join(', ')}: valuta una settimana più leggera, senza cambiare esercizi.`,
      why: `${insieme[0].motivo} Quando si fermano in tanti insieme è più probabile la stanchezza che un problema dei singoli esercizi.`, uncertainty: 'media',
      actions: [{ label: 'Alleggerisci la settimana', kind: 'settimana', leggera: true }, { label: 'Guarda gli esercizi', kind: 'nav', href: `#/schede/${programId}/progressione` }] };
  }
  if (momento && !ordinati('cala').length && !dismissed.some((x) => x.split('@')[0] === `scheda:${momento.chiave}`)) {
    return { id: `scheda:${momento.chiave}`, level: 'info', title: momento.titolo, text: momento.testo, why: momento.perche, uncertainty: 'media', actions: [{ label: 'Guarda i cambi', kind: 'momento', programId }] };
  }
  // prima un calo, poi uno stallo, poi un esercizio che resta sempre indietro, poi (se non ce ne sono) la crescita dei salti
  const indietro = [...decisioni].filter((x) => x.domanda).sort((a, b) => posto(a) - posto(b))[0];
  if (indietro && !ordinati('cala').length && !ordinati('varia').length) {
    return { id: `scheda:${indietro.peId}`, level: 'info', title: indietro.nome, text: DOMANDE[indietro.domanda.tipo], why: indietro.motivo, uncertainty: 'media',
      actions: [{ label: 'Rispondi', kind: 'nav', href: `#/schede/${programId}/progressione?p=${indietro.peId}` }] };
  }
  const d = ordinati('cala')[0] || ordinati('varia')[0] || decisioni.find((x) => x.contatti);
  // per ultima, la tenuta adatta alla situazione (core/tenuteProposte.js)
  if (!d && tenuta) {
    return { rifiuto: `nuovo:${tenuta.exerciseId}`, id: `scheda:tenuta-${tenuta.situazione}`, level: 'info', title: `Una tenuta da aggiungere: ${tenuta.titolo.toLowerCase()}`, text: tenuta.testo, why: tenuta.sostegno, uncertainty: 'alta',
      actions: [{ label: 'Guarda la proposta', kind: 'nav', href: `#/schede/${programId}/progressione` }] };
  }
  if (!d) return null;
  return {
    rifiuto: chiaveDecisione(d),
    id: `scheda:${d.peId}`, level: 'info', title: d.contatti ? `${d.nome}: puoi fare qualche salto in più` : `${d.nome}: ${d.calo ? 'in calo' : 'fermo'} da ${Math.round((d.andamento?.giorni || 0) / 7) || 'qualche'} settimane`, text: d.proposta?.testo || d.motivo,
    why: d.motivo, uncertainty: d.sicurezza === 'media' ? 'media' : 'alta',
    actions: [{ label: 'Guarda la proposta', kind: 'nav', href: `#/schede/${programId}/progressione` }],
  };
}
