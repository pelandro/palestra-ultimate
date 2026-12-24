// Fase del calendario: dove ci si trova rispetto a tornei e partite REALI dell'utente, non a blocchi di settimane fissi.
// Si deduce dalle date degli eventi in calendario e dal carico che l'utente ha registrato (RPE × minuti, giornata per
// giornata nei tornei). Senza eventi in calendario la fase non si può dedurre e lo si dice.
// Le indicazioni sono qualitative («valuta di…»): nessuna durata e nessuna percentuale universali, perché il documento di
// partenza non le dà (MB17, MB18). La fase decide solo se NON è il momento di aumentare i carichi; il resto resta all'utente.
// Il diario del recupero è solo contesto (regola del progetto: nessuna soglia né consiglio automatico).
import { addDays, daysBetween, formatDate, nomeMese } from './dates.js';
import { isActive, eventTitle, eventDays } from './eventi.js';
import { caricoMobile } from './carico.js';
import { isCounted, countedSets, rpeSerie } from './calc.js';
import { p } from './parametri.js';

export const FASI = {
  lontano: 'Lontano dalle gare',
  avvicinamento: 'Avvicinamento a una gara',
  'settimana-gara': 'Settimana di gara',
  torneo: 'Giorno di gara',
  'vigilia-partita': 'Prima di una partita',
  'dopo-torneo': 'Dopo una gara',
  'senza-calendario': 'Nessuna gara in calendario',
};

const gara = (e) => isActive(e) && ['torneo', 'partita'].includes(e.type) && e.priority !== 'C';
// Gare «grandi»: tornei e partite segnate come Principale. Aprono avvicinamento, settimana di gara e rientro; le altre partite
// (campionato) contano solo nei giorni immediatamente prima.
const grande = (e) => e.type === 'torneo' || e.priority === 'A';
const fine = (e) => e.endDate || e.date;
export const FASI_SENZA_AUMENTI = ['avvicinamento', 'settimana-gara', 'torneo', 'dopo-torneo', 'vigilia-partita'];

// Indicazioni per fase: testi qualitativi, con il perché. `ruoli`: che cosa vale per ogni ruolo di esercizio.
const INDICAZIONI = {
  lontano: {
    testo: 'Periodo adatto a costruire: puoi progredire dove le sedute vanno bene, cambiando una variabile alla volta.',
    perche: 'Lontano dalle gare c\'è più spazio per forza e potenza; il documento descrive prima la base, poi la forza, poi la conversione in potenza (MB17).',
    ruoli: {},
  },
  avvicinamento: {
    testo: 'Gara vicina: mantieni forza e potenza di qualità, evita di aggiungere volume o esercizi nuovi.',
    perche: 'Prima della gara il documento indica più enfasi sulla potenza e meno volume massimale (MB17); quanto ridurre dipende da te e dal calendario.',
    ruoli: { complementare: 'Valuta di ridurre o togliere qualche serie.', mobilita: 'Come sempre.' },
  },
  'settimana-gara': {
    testo: 'Settimana di gara: poche serie di qualità, nessuna novità e niente cedimento. Evita forza pesante e salti intensi nelle 48 ore prima della gara. La palestra non deve togliere energie al campo.',
    perche: 'Con la gara vicina conta arrivare freschi: tra i tecnici la pratica più comune è lasciare 48 ore tra forza o potenza e gara (MB25); non c\'è una regola dimostrata per l\'Ultimate (MB18).',
    ruoli: { principale: 'Mantieni, con poche serie e carichi che non stancano; non farlo nelle 48 ore prima della gara.', potenza: 'Mantieni la qualità: poche ripetizioni, massima intenzione, non nelle 48 ore prima della gara.', complementare: 'Valuta di saltarlo o ridurlo.', prevenzione: 'Mantienilo, è leggero.' },
  },
  'vigilia-partita': {
    testo: 'Partita tra poco: non aumentare i carichi, poche serie pesanti per le gambe e niente salti intensi. Il resto della settimana si progredisce normalmente.',
    perche: 'Tra forza o potenza per le gambe e una partita i tecnici lasciano di solito 48 ore (MB25). Con una partita a settimana conta la distanza dalla seduta, non tutta la settimana: è una scelta dell\'app.',
    ruoli: { principale: 'Poche serie, carichi che non stancano.', potenza: 'Poche ripetizioni di qualità.', complementare: 'Valuta di ridurlo.', prevenzione: 'Mantienilo, è leggero.' },
  },
  torneo: {
    testo: 'Gara in corso: il carico di gioco è alto. In palestra, se c\'è, solo mantenimento breve; guarda il carico reale di ogni giornata.',
    perche: 'Durante una gara il carico viene dalle partite; aggiungere palestra pesante peggiora il recupero tra una giornata e l\'altra (MB17).',
    ruoli: { principale: 'Solo se serve, molto leggero.', complementare: 'Salta.', prevenzione: 'Mantienilo se non pesa.' },
  },
  'dopo-torneo': {
    testo: 'Dopo una gara: rientro graduale. Riparti con meno volume e senza aumentare i carichi finché non ti senti recuperato.',
    perche: 'Dopo una gara il recupero completo può richiedere più di 72 ore (calcio; MB25) e dopo un torneo di più giorni non c\'è un protocollo stabilito per l\'Ultimate: dipende dal torneo e da come stai (MB18).',
    ruoli: { principale: 'Riparti leggero e osserva come vanno le serie.', complementare: 'Valuta di rimandarlo.' },
  },
  'senza-calendario': {
    testo: 'Non ci sono gare in calendario: la fase non si può dedurre. Aggiungi tornei e partite per avere indicazioni su avvicinamento e rientro.',
    perche: 'Senza il calendario l\'app non indovina la stagione: lo dice il documento di partenza, che chiede di conoscere stagione e partite (MB17).',
    ruoli: {},
  },
};

export const indicazioneFase = (fase) => INDICAZIONI[fase]?.testo || '';

export function indicazioneRuolo(fase, ruolo) {
  return INDICAZIONI[fase]?.ruoli?.[ruolo] || null;
}

// Fase in un certo giorno. `events`: tutti gli eventi; `workouts`: per lo sforzo recente; `recovery`: solo contesto.
// Gare (tornei e partite non saltati) vicine a una data: quante nei prossimi `motore.stagioneFuturaGiorni` giorni e quante
// negli ultimi `motore.stagionePassataGiorni`. Serve a STIMARE la fase della stagione quando l'utente non la indica.
export function gareVicine(events = [], today) {
  const valide = events.filter((e) => gara(e) && e.status !== 'saltato');
  const future = valide.filter((e) => e.date >= today && daysBetween(today, e.date) <= p('motore.stagioneFuturaGiorni')).length;
  const passate = valide.filter((e) => fine(e) < today && daysBetween(fine(e), today) <= p('motore.stagionePassataGiorni')).length;
  return { future, passate };
}

// Fase della stagione dai MESI in cui l'atleta gioca le gare (profilo `mesiStagione`, 1 = gennaio): in uno di quei mesi «in stagione»;
// se uno di quei mesi inizia entro `motore.stagioneFuturaGiorni` giorni «preparazione»; altrimenti «fuori stagione». Serve quando in
// calendario non ci sono ancora gare vicine. È una STIMA da dichiarare tale: la risposta dell'utente vince sempre.
export function faseDaMesi(mesi = [], today) {
  const set = new Set((mesi || []).map(Number).filter((m) => Number.isInteger(m) && nomeMese(m - 1)));
  if (!set.size || !today) return null;
  const mese = (d) => Number(d.slice(5, 7));
  if (set.has(mese(today))) return 'in';
  for (let n = 1; n <= p('motore.stagioneFuturaGiorni'); n++) if (set.has(mese(addDays(today, n)))) return 'pre';
  return 'off';
}

export function faseDelGiorno({ today, events = [], workouts = [], recovery = [] }) {
  const attive = events.filter(isActive);
  const gare = attive.filter(gara);
  const motivi = [];
  let fase = 'lontano';
  let evento = null;
  let giorni = null;

  const inCorso = gare.find((e) => e.date <= today && fine(e) >= today && e.status !== 'saltato');
  const prossime = gare.filter((e) => e.date > today && e.status === 'programmato').sort((a, b) => a.date.localeCompare(b.date));
  const grandeProssima = prossime.find(grande);
  const partitaVicina = prossime.find((e) => !grande(e) && daysBetween(today, e.date) <= p('fase.giorniPrimaPartita'));
  const appenaFinito = gare.filter((e) => grande(e) && fine(e) < today && e.status === 'svolto' && daysBetween(fine(e), today) <= p('fase.giorniDopoTorneo')).sort((a, b) => fine(b).localeCompare(fine(a)))[0];
  const tra = (e) => daysBetween(today, e.date);
  if (inCorso) { fase = 'torneo'; evento = inCorso; giorni = 0; }
  else if (grandeProssima && tra(grandeProssima) <= p('fase.giorniSettimanaGara')) { fase = 'settimana-gara'; evento = grandeProssima; giorni = tra(grandeProssima); }
  else if (appenaFinito) { fase = 'dopo-torneo'; evento = appenaFinito; giorni = daysBetween(fine(appenaFinito), today); }
  else if (grandeProssima && tra(grandeProssima) <= p('fase.giorniAvvicinamento')) { fase = 'avvicinamento'; evento = grandeProssima; giorni = tra(grandeProssima); }
  else if (partitaVicina) { fase = 'vigilia-partita'; evento = partitaVicina; giorni = tra(partitaVicina); }
  else if (!attive.some((e) => ['torneo', 'partita', 'ultimate'].includes(e.type))) fase = 'senza-calendario';

  // sforzo percepito delle ultime sedute: se molto alto non è il momento di aumentare
  const ultime = workouts.filter((w) => isCounted(w) && w.date <= today).sort((a, b) => (b.date + (b.startedAt || '')).localeCompare(a.date + (a.startedAt || ''))).slice(0, p('fase.caricoAltoSedute'));
  const rpe = ultime.flatMap((w) => (w.entries || []).flatMap((e) => countedSets(e).map(rpeSerie).filter((v) => v != null)));
  const rpeMedio = rpe.length >= p('fase.minSerieRpe') && ultime.length >= p('fase.caricoAltoSedute') ? Math.round((rpe.reduce((a, b) => a + b, 0) / rpe.length) * 10) / 10 : null;
  const rpeAlto = rpeMedio != null && rpeMedio >= p('fase.rpeAlto');

  // carico dello sport degli ultimi giorni rispetto ai periodi uguali precedenti (solo se registrato dall'utente). Finestra mobile:
  // di lunedì, dopo un fine settimana duro, la settimana di calendario sarebbe ancora vuota e non direbbe nulla.
  const mobile = caricoMobile({ workouts, events, today });
  const ultima = mobile.ultima;
  const media = mobile.mediaSport;
  const sportAlto = !!(media && !ultima.sportMancanti && ultima.sport > media * p('fase.saltoCarico'));

  const giornate = giornateDelTorneo(evento, fase);
  const consenti = !FASI_SENZA_AUMENTI.includes(fase) && !rpeAlto && !sportAlto;
  if (FASI_SENZA_AUMENTI.includes(fase)) motivi.push(`${FASI[fase]}${evento ? `: «${eventTitle(evento)}»` : ''}.`);
  if (rpeAlto) motivi.push(`Sforzo medio molto alto nelle ultime ${ultime.length} sedute (RPE ${String(rpeMedio).replace('.', ',')}).`);
  if (sportAlto) motivi.push('Il carico dello sport registrato negli ultimi giorni è più alto del solito.');

  const ind = INDICAZIONI[fase];
  const note = [];
  if (sportAlto) note.push('Il carico dello sport degli ultimi giorni è più alto di quello dei periodi precedenti: valuta di ridurre il volume in palestra.');
  if (rpeAlto) note.push('Lo sforzo percepito è molto alto: non aumentare i carichi, e valuta di ridurre una variabile.');
  return {
    fase,
    etichetta: FASI[fase],
    evento: evento ? { id: evento.id, titolo: eventTitle(evento), date: evento.date, endDate: evento.endDate || '', tipo: evento.type, priorita: evento.priority || '' } : null,
    giorni,
    indicazione: ind.testo,
    perche: ind.perche,
    note,
    consentiAumenti: consenti,
    motivi,
    giornate,
    carico: { rpeMedio, sportUltimaSettimana: ultima.sport, sportMediaPrecedenti: media != null ? Math.round(media) : null, sportStimato: ultima.stimato > 0, sportMancanti: ultima.sportMancanti },
    datiInsufficienti: fase === 'senza-calendario',
    recupero: contestoRecupero(recovery, today),
  };
}

// Carico reale di ogni giornata di un torneo svolto (o in corso): mai un valore ripartito presentato come reale.
function giornateDelTorneo(evento, fase) {
  if (!evento || !['torneo', 'dopo-torneo'].includes(fase)) return [];
  return eventDays(evento).map((date) => {
    const r = evento.dailyActual?.[date];
    const load = r && r.rpe > 0 && r.durationMin > 0 ? Math.round(r.rpe * r.durationMin) : null;
    return { date, registrata: !!r, load, partite: r?.games ?? null };
  });
}

// Il diario del recupero è solo contesto: si riportano le medie dei giorni compilati, senza soglie né giudizi.
function contestoRecupero(recovery, today) {
  const da = addDays(today, -6);
  const rs = recovery.filter((r) => !r.deletedAt && r.date >= da && r.date <= today);
  return { giorni: rs.length };
}

// Sedute di palestra con lavoro pesante per le gambe nello stesso giorno di un allenamento di Ultimate (o di una gara):
// segnalazione informativa, mai una regola.
// Quanto prima di una gara tenere lontani salti e gambe pesanti (0.57): di più per chi non è abituato.
export const orePrimaGara = (principiante) => p(principiante ? 'gara.orePrimaNonAbituato' : 'qualita.orePrimaGara');

export function conflittiCalendario({ occs = [], events = [], exMap, versioni = new Map(), principiante = false }) {
  const out = [];
  for (const o of occs) {
    const sess = o.seduta || versioni.get(o.versionId)?.sessions?.find((s) => s.id === o.sessionId);
    if (!sess) continue;
    const pesante = (sess.exercises || []).some((pe) => { const ex = exMap.get(pe.exerciseId); return ex && (['pliometria', 'potenza'].includes(ex.categoria) || (ex.gruppo === 'gambe' && ex.categoria === 'forza' && (pe.ruolo || ex.ruolo) === 'principale')); });
    if (!pesante) continue;
    const giorniGara = Math.ceil(orePrimaGara(principiante) / 24);
    for (const e of events.filter((x) => isActive(x) && x.status !== 'saltato' && ['partita', 'torneo'].includes(x.type)
      && eventDays(x).some((d) => d >= o.date && daysBetween(o.date, d) < giorniGara))) {
      out.push({ id: `prima-gara:${o.key}:${e.id}`, livello: 'attenzione', date: o.date, testo: `${formatDate(o.date)}: «${o.sessionName}» (forza gambe, salti o potenza) a ridosso di «${eventTitle(e)}».`, perche: 'Tra forza o potenza e una gara i tecnici lasciano di solito almeno 48 ore (indicazione pratica, non una soglia sperimentale).' });
    }
    const stessoGiorno = events.filter((e) => isActive(e) && e.type === 'ultimate' && e.status !== 'saltato' && e.date === o.date);
    for (const e of stessoGiorno) {
      out.push({ id: `stesso-giorno:${o.key}:${e.id}`, livello: 'info', date: o.date, testo: `${formatDate(o.date)}: «${o.sessionName}» (lavoro pesante per le gambe) e «${eventTitle(e)}» nello stesso giorno.`, perche: 'Forza pesante e campo nello stesso giorno si sommano: valuta di separarli, di alleggerire la palestra o di spostarla. Dipende da quanto è impegnativo il campo.' });
    }
  }
  return out;
}
