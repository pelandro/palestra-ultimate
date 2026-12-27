// «Oggi»: cosa fare oggi, un suggerimento, il resto della giornata, la settimana in breve.
import { orizzonte, argomenti } from '../../../public/js/core/orizzonte.js';
import { formatDate, dateStr, daysBetween, addDays, weekStart, capitalize, GIORNI_NOMI, isoWeekday } from '../../../public/js/core/dates.js';
import { nextSessionIndex, describePlan } from '../../../public/js/core/programs.js';
import { nextPlanned, sedutaPrevista, settimanaDel } from '../../../public/js/core/pianificazione.js';
import { eventTitle, TIPI_EVENTO, isActive } from '../../../public/js/core/eventi.js';
import { buildSuggestions, propostaScheda } from '../../../public/js/core/suggerimenti.js';
import { contestoScheda } from '../../../public/js/core/contestoDecisione.js';
import { miglioraScheda } from '../../../public/js/core/migliora.js';
import { misureScheda } from '../pagine/migliora.js';
import { momentoScheda } from '../../../public/js/core/adattaFase.js';
import { isProfileEmpty } from '../../../public/js/core/profile.js';
import { isCounted } from '../../../public/js/core/calc.js';
import { conteggioSeduta } from '../../../public/js/core/lati.js';
import { anteprimaObiettivi } from '../../../public/js/data/sessione.js';
import { tenutaScheda } from '../../../public/js/core/tenuteProposte.js';
import { nonProporre } from '../../../public/js/core/memoria.js';
import { durataSeduta } from '../../../public/js/core/durata.js';
import { pianoRegistrazione, kmTesto } from '../../../public/js/core/garmin.js';
import { pesoDaProporre, attivitaDaProporre, eventoDaSalute } from '../../../public/js/core/salute.js';
import { GRUPPI } from '../../../public/js/core/catalog.js';
import { p } from '../../../public/js/core/parametri.js';
import { statoBlocco, dataChiusura } from '../../../public/js/core/blocco.js';
import { volumeFrazionario } from '../../../public/js/core/muscoli.js';
import { numeroIt } from '../../../public/js/core/calc.js';
import { loadData, planFor, dayAgenda, scheduleSet, campoDelGiorno } from '../../../public/js/ui/azioni.js';
import { variantiDiOggi, testoObiettivo } from '../../../public/js/ui/sedutaPrevista.js';
import { etichetteSuperset } from '../../../public/js/ui/comuni.js';
import { rigaAgenda, settimanaCalendario } from './agenda.js';
import { recuperoOggi } from './recupero.js';
import { fermoIl, MOTIVI_FERMO } from '../../../public/js/core/fermo.js';
import { propostaGiornata } from '../../../public/js/core/giornata.js';
import { gradini, miniatura, unisci, vai } from './base.js';

const giornoNome = (d) => GIORNI_NOMI[isoWeekday(d) - 1];

// Di che cosa parla la seduta: i gruppi muscolari principali.
function scopo(exs, exMap) {
  const g = [
    ...new Set(
      exs
        .map((pe) => exMap.get(pe.exerciseId))
        .filter((e) => e && !['mobilita', 'prevenzione'].includes(e.categoria))
        .map((e) => GRUPPI[e.gruppo] || null)
        .filter(Boolean),
    ),
  ];
  return g.slice(0, 3).join(', ') || null;
}

export function testaSeduta(nome, seduta, exMap, tempi) {
  const exs = seduta?.exercises || [];
  return {
    nome,
    scopo: scopo(exs, exMap),
    esercizi: exs.length,
    minuti: exs.length ? durataSeduta(seduta, exMap, tempi).minuti : null,
    muscoli: exs.length ? gradini(volumeFrazionario({ sessions: [seduta] }, exMap, { perSeduta: true }).muscoli) : null,
  };
}

// Con che cosa si comincia, quando non è già uno degli esercizi mostrati: serve a preparare spazio e attrezzi.
function inizio(seduta, exMap, mostrati) {
  const nomi = (seduta?.exercises || []).map((pe) => exMap.get(pe.exerciseId)?.name).filter(Boolean);
  const primo = nomi.findIndex((n) => mostrati.includes(n));
  return (primo < 0 ? [] : nomi.slice(0, primo)).slice(0, 3).join(', ') || null;
}

async function obiettivi(repo, dove, totale, seduta, exMap) {
  const righe = await anteprimaObiettivi(repo, dove).catch(() => []);
  return {
    inizio: inizio(
      seduta,
      exMap,
      righe.map((x) => x.nome),
    ),
    obiettivi: righe.map((x) => ({ nome: x.nome, valore: testoObiettivo(x) || describePlan(x.plan, x.misura) })),
    altri: righe.length ? Math.max(0, totale - righe.length) : 0,
  };
}

// La domanda del giorno (core/giornata.js) e la risposta già data: `scelta` è 'si', 'no' o null.
export function giornata(data, occ, seduta, exMap, today) {
  if (occ.date !== today || occ.settimana) return null;
  const g = propostaGiornata({ recovery: data.recovery, oggi: today, seduta, exMap });
  if (!g) return null;
  const r = data.settings.sceltaGiornata;
  return { ...g, scelta: r?.data === today && r.seduta === occ.key ? r.scelta : null };
}

async function cardPrincipale(repo, { today, plan, data, exMap, rotazione }) {
  const todays = plan.items.filter((o) => o.date === today && o.status !== 'spostata');
  const daFare = todays.find((o) => ['programmata', 'non_registrata'].includes(o.status));
  const fatte = todays.filter((o) => ['completata', 'parziale'].includes(o.status));
  if (daFare) {
    const intera = sedutaPrevista(data.programs, daFare);
    const prog = data.programs.find((q) => q.id === daFare.programId);
    const blocco = prog ? statoBlocco({ program: prog, today }) : null;
    const { varianti, nota } = variantiDiOggi({ occ: daFare, seduta: intera, data, exMap, today });
    // se c'è già un motivo per ridurre (una gara, il blocco) non si fa una seconda domanda
    const g = varianti.length ? null : giornata(data, daFare, intera, exMap, today);
    const meno = g?.scelta === 'si';
    const seduta = meno ? g.session : intera;
    const apri = { tipo: 'seduta-prevista', occ: daFare };
    return {
      mostrate: [daFare.key],
      domanda: g && !g.scelta ? { occ: daFare, testo: g.testo, perche: g.perche } : null,
      card: {
        tipo: 'seduta',
        titolo: 'Seduta di oggi',
        quando: unisci(daFare.programName, blocco && !blocco.finito ? blocco.testo : null),
        ...testaSeduta(daFare.sessionName, seduta, exMap, data.tempi),
        ...(await obiettivi(repo, daFare, seduta?.exercises?.length || 0, seduta, exMap)),
        nota: meno ? 'Una serie in meno negli esercizi secondari, solo oggi.' : nota,
        comando: varianti.length ? 'Rivedi seduta' : 'Inizia la seduta',
        azione: varianti.length ? apri : { tipo: 'inizia-prevista', occ: daFare, ...(meno ? { menoUna: true } : {}) },
        altro: apri,
      },
    };
  }
  const next = nextPlanned(plan.items, addDays(today, 1));
  const prossima = next ? `Prossima seduta: ${next.sessionName}, ${giornoNome(next.date)} ${formatDate(next.date)}.` : null;
  if (fatte.length) {
    const serie = fatte.reduce((t, o) => {
      const w = data.workouts.find((x) => x.id === o.workoutId);
      return t + (w ? conteggioSeduta(w).fatte : 0);
    }, 0);
    return {
      mostrate: fatte.map((o) => o.key),
      card: {
        tipo: 'fatto',
        titolo: 'Fatto per oggi',
        nome: fatte.map((o) => o.sessionName).join(' · '),
        testo: `${fatte.some((o) => o.status === 'parziale') ? 'Seduta parziale' : 'Seduta completata'}${serie ? ` · ${serie} serie` : ''}.`,
        nota: prossima,
        altro: fatte.length === 1 && fatte[0].workoutId ? vai(`#/seduta/${fatte[0].workoutId}`) : null,
      },
    };
  }
  const fermo = fermoIl(data.settings.ferme, today);
  if (fermo)
    return {
      mostrate: [],
      card: {
        tipo: 'riposo',
        titolo: 'Sei in pausa',
        testo: `${MOTIVI_FERMO[fermo.motivo] || 'Altro'} · ${fermo.al ? `fino al ${formatDate(fermo.al)}` : 'finché non riprendi'}`,
        nota: 'Niente è previsto e niente risulta saltato.',
        comando: 'Riprendo oggi',
        azione: { tipo: 'riprendo' },
        altro: { tipo: 'fermo', fermo },
      },
    };
  if (todays.some((o) => o.status === 'saltata'))
    return { mostrate: todays.map((o) => o.key), card: { tipo: 'saltata', titolo: 'Seduta saltata', nome: todays[0].sessionName, nota: prossima } };
  if (rotazione) return { mostrate: [], card: rotazione };
  if (data.programs.some((x) => x.isCurrent && !x.archived)) {
    const tra = next ? daysBetween(today, next.date) : null;
    const vicina = next && tra <= p('pianificazione.anticipoMaxGiorni') && ['programmata', 'non_registrata'].includes(next.status);
    return {
      mostrate: [],
      card: {
        tipo: 'riposo',
        titolo: campoDelGiorno(data, today) ? 'Oggi niente palestra' : 'Oggi riposo',
        testo: next ? `${tra === 1 ? 'Domani' : capitalize(giornoNome(next.date))}: ${next.sessionName}` : null,
        altro: next ? { tipo: 'seduta-prevista', occ: next } : null,
        ...(vicina ? { comando: `Anticipa «${next.sessionName}»`, azione: { tipo: 'anticipa', occ: next } } : {}),
      },
    };
  }
  return { mostrate: [], card: null };
}

export const gareVicine = (data, today) =>
  data.events
    .filter(
      (e) => isActive(e) && e.status === 'programmato' && ['torneo', 'partita', 'test'].includes(e.type) && e.date > today && e.date <= addDays(today, 45),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
export const traGiorni = (n) => (n === 1 ? 'domani' : `tra ${n} giorni`);

export function rigaSettimanaModificata(data, date) {
  const prog = data.programs.find((x) => x.isCurrent && !x.archived);
  const s = prog ? settimanaDel(prog, date) : null;
  return s
    ? {
        id: s.id,
        cambi: s.cambi,
        riga: {
          id: s.id,
          icona: 'calendario',
          tinta: 'gym',
          titolo: 'Settimana modificata',
          sotto: `${s.sessions.length === 1 ? 'Una seduta' : `${s.sessions.length} sedute`}, poi torna la scheda`,
          azione: { tipo: 'settimana-modificata', data: date },
        },
      }
    : null;
}

// `dispositivo`: ciò che sa solo il telefono: { recuperoNascosto, garmin (collegato), pesoSalute, attivitaSalute }
export async function oggi(repo, dispositivo = {}) {
  const today = dateStr();
  const data = await loadData(repo);
  const [programs, exercises] = await Promise.all([repo.listPrograms(), repo.listExercises({ withArchived: true })]);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const ws = weekStart(today);
  const we = addDays(ws, 6);
  const plan = planFor(data, addDays(today, -21), addDays(today, 14), today);
  const inCorso = data.workouts.filter((w) => w.status === 'in_corso');
  const chiusi = data.settings.dismissedHints || [];
  const out = {
    data: today,
    occhiello: capitalize(formatDate(today, { weekday: true })),
    vuoto: !(data.workouts.length + programs.length + data.events.length),
  };
  if (out.vuoto) return out;

  const giorni = data.settings.lastBackupAt ? daysBetween(data.settings.lastBackupAt.slice(0, 10), today) : null;
  // con la copia in una cartella tua (per esempio iCloud Drive) non serve ricordarlo; e prima di una settimana di dati è troppo presto
  const alSicuro = dispositivo.cartella && !dispositivo.cartellaErrore;
  const primo = data.workouts.filter(isCounted).reduce((a, w) => (w.date < a ? w.date : a), today);
  if (!alSicuro && (giorni === null ? daysBetween(primo, today) >= 7 : giorni >= data.settings.backupReminderDays))
    out.backup = giorni === null ? 'Non ne hai ancora fatti: i dati sono solo su questo telefono' : `L\'ultimo è di ${giorni} giorni fa`;

  out.inCorso = inCorso.map((w) => {
    const c = conteggioSeduta(w);
    return {
      id: w.id,
      nome: w.name,
      quando: formatDate(w.date),
      programma: inCorso.length > 1 ? w.source?.programName || null : null,
      testo: `${c.fatte} serie svolte${c.previste ? ` su ${c.previste}` : ''}`,
      quota: c.previste ? c.fatte / c.previste : null,
    };
  });
  const running = inCorso.length > 0;

  const current = programs.find((x) => x.isCurrent) || null;
  out.haScheda = !!current;
  let rotazione = null;
  if (current && !running && !fermoIl(data.settings.ferme, today) && !plan.items.some((o) => o.programId === current.id)) {
    const prog = await repo.getProgram(current.id);
    const v = prog.active;
    const nx = v.sessions[nextSessionIndex(v, data.workouts, prog.id)];
    if (nx) {
      const dove = { programId: prog.id, versionId: v.id, sessionId: nx.id };
      rotazione = {
        tipo: 'seduta',
        titolo: 'Seduta di oggi',
        quando: prog.name,
        ...testaSeduta(nx.name, nx, exMap, data.tempi),
        ...(await obiettivi(repo, dove, nx.exercises.length, nx, exMap)),
        comando: 'Inizia la seduta',
        azione: { tipo: 'inizia-seduta', ...dove },
        altro: vai(`#/schede/${prog.id}?s=${nx.id}`),
      };
    }
  }
  const { card, mostrate, domanda = null } = running ? { card: null, mostrate: [] } : await cardPrincipale(repo, { today, plan, data, exMap, rotazione });
  out.principale = card;
  out.domanda = domanda;

  if (!current && !running) {
    const ultima = programs.filter((x) => x.conclusa).sort((a, b) => b.conclusa.localeCompare(a.conclusa))[0];
    const id = ultima ? `chiusa-${ultima.id}-${ultima.conclusa}` : null;
    if (ultima && !chiusi.includes(id)) out.conclusa = { id, programma: ultima.id, nome: ultima.name, quando: formatDate(ultima.conclusa) };
  }
  if (current && !running) {
    const st = statoBlocco({ program: current, today });
    const fine = dataChiusura(current);
    const tra = fine ? daysBetween(today, fine) : null;
    if (tra != null && tra >= 0 && tra < p('chiusura.avvisoGiorni'))
      out.chiusura = {
        id: 'chiusura',
        icona: 'calendario',
        tinta: 'grigio',
        titolo:
          tra === 0 ? 'La scheda si chiude oggi' : tra === 1 ? 'La scheda si chiude domani' : `La scheda si chiude ${formatDate(fine, { weekday: true })}`,
        sotto: 'Tocca per spostare la data',
        azione: { tipo: 'durata', programma: current.id },
      };
    const id = st ? `blocco-${current.id}-${st.inizio}` : null;
    if (st?.finito && !fine && !chiusi.includes(id)) out.fineBlocco = { id, programma: current.id, nome: current.name, settimane: st.settimane };
  }

  // il resto di oggi: la seduta già mostrata in cima non si ripete
  const giaSu = (it) =>
    (it.kind === 'plan' && (mostrate.includes(it.occ.key) || inCorso.some((r) => it.occ.workoutId === r.id))) ||
    (it.kind === 'workout' && inCorso.some((r) => it.w.id === r.id));
  const agenda = dayAgenda(data, plan, today).filter((it) => !giaSu(it));
  const next = nextPlanned(plan.items, addDays(today, 1));
  out.oggi = {
    titolo: !agenda.length && (card || running) ? null : card || running ? 'Anche oggi' : 'In programma oggi',
    righe: agenda.map((it) => rigaAgenda(it)),
    niente:
      !agenda.length && !card && !running
        ? {
            testo: 'Niente in programma oggi.',
            prossima: next ? `Prossima seduta: ${next.sessionName}, ${giornoNome(next.date)} ${formatDate(next.date)}.` : null,
          }
        : null,
    recupero: recuperoOggi(data, dispositivo.recuperoNascosto),
  };

  const nella = (d) => d >= ws && d <= we;
  const previste = plan.items.filter((o) => nella(o.date) && o.status !== 'spostata').length;
  const svolte =
    plan.items.filter((o) => nella(o.date) && ['completata', 'parziale'].includes(o.status)).length +
    plan.extra.filter((w) => isCounted(w) && nella(w.date)).length +
    data.workouts.filter((w) => nella(w.date) && isCounted(w) && !w.source).length;
  const fuori = data.events.filter((e) => isActive(e) && e.type !== 'riposo' && nella(e.date));
  const gara = gareVicine(data, today).find((e) => e.type !== 'test' && e.date <= addDays(today, 14)) || null;
  out.settimana = {
    inizio: ws,
    svolte,
    previste,
    attivita: fuori.length,
    attivitaSvolte: fuori.filter((e) => e.status === 'svolto').length,
    giorni: settimanaCalendario(data, plan, ws),
    gara: gara
      ? {
          id: gara.id,
          icona: TIPI_EVENTO[gara.type].icona,
          tinta: gara.type,
          titolo: eventTitle(gara),
          sotto: `${formatDate(gara.date, { weekday: true })} · ${traGiorni(daysBetween(today, gara.date))}`,
          azione: vai(`#/attivita/${gara.id}`),
        }
      : null,
  };
  out.modificata = rigaSettimanaModificata(data, today);

  out.daAbbinare = [];
  out.suggerimenti = [];
  const conEliminati = await repo.listEvents({ withDeleted: true });
  const piano = data.garmin.length ? pianoRegistrazione({ giorni: data.garmin, events: conEliminati, impostazioni: data.settings, today }) : [];
  const ultimateOrologio =
    data.settings.garminRegistraAuto === false
      ? piano
          .filter((a) => a.azione === 'crea')
          .map(({ evento: e }) => ({
            tipo: e.type,
            date: e.date,
            ids: e.garminIds,
            minuti: e.orologio.durataMin,
            ora: e.time,
            n: e.garminIds.length,
            distanzaM: e.orologio.distanzaM,
          }))
      : [];
  out.daAbbinare = piano
    .filter((a) => a.azione === 'da-abbinare')
    .map((a) => ({
      id: a.ids.join(','),
      data: a.date,
      ids: a.ids,
      titolo: 'Ultimate da Garmin',
      sotto: unisci(formatDate(a.date), a.ora, a.minuti ? `${a.minuti} min` : null),
      candidati: a.candidati.map((id) => ({ id, titolo: eventTitle(data.events.find((e) => e.id === id)) })),
    }));

  const hints = buildSuggestions({
    today,
    plan: plan.items,
    events: data.events,
    workouts: data.workouts,
    profileEmpty: isProfileEmpty(data.profile),
    scheduleSet: scheduleSet(data),
    dismissed: chiusi,
    giorniCampo: data.profile.giorniCampo || [],
    ultimateOrologio,
    campoInCalendario: !!data.settings.campoInCalendario,
    campoPause: [...(data.settings.campoPause || []), ...(data.settings.ferme || [])],
    fermo: fermoIl(data.settings.ferme, today),
    settimane: orizzonte(argomenti(data, exMap, today)),
  });
  if (current && !running) {
    const prog = data.programs.find((x) => x.id === current.id);
    const versione = prog.versions.find((v) => v.id === prog.activeVersionId);
    const velocita = await repo.listVelocita();
    const contesto = versione
      ? contestoScheda({
          program: prog,
          version: versione,
          exMap,
          workouts: data.workouts,
          events: data.events,
          settings: data.settings,
          oggi: today,
          profilo: data.profile,
          ritmo: data.tempi.ritmo,
          velocita,
        })
      : null;
    const storico = { profilo: data.profile, modifiche: await repo.profileHistory() };
    const momento = versione
      ? momentoScheda({
          program: prog,
          version: versione,
          interventi: contesto.interventi,
          exMap,
          profilo: data.profile,
          storico,
          events: data.events,
          workouts: data.workouts,
          oggi: today,
        })
      : null;
    // si mostra solo se c'è davvero qualcosa da cambiare: la stessa prova di «Migliora questa scheda»
    const utile =
      momento &&
      miglioraScheda({
        program: prog,
        version: versione,
        exMap,
        workouts: data.workouts,
        profilo: data.profile,
        events: data.events,
        settings: data.settings,
        oggi: today,
        storico,
        solo: { momento: true },
        misure: misureScheda({ workouts: data.workouts, events: data.events, tempi: data.tempi, exMap, oggi: today, velocita }),
      }).cambi.length > 0;
    const tenuta = versione
      ? tenutaScheda({
          version: versione,
          programId: prog.id,
          exMap,
          profile: data.profile,
          workouts: data.workouts,
          interventi: contesto.interventi,
          novita: contesto.fase.consentiAumenti !== false,
          ritmo: data.tempi.ritmo,
          rifiutati: nonProporre(data.settings),
        })
      : null;
    const proposta = propostaScheda({
      decisioni: contesto?.decisioni || [],
      programId: prog.id,
      dismissed: chiusi,
      today,
      tenuta,
      momento: utile ? momento : null,
    });
    if (proposta) hints.push(proposta);
  }
  hints.push(...(await daSalute(repo, { data, dispositivo, today, events: conEliminati, chiusi })));
  out.suggerimenti = hints.map((s) => ({
    id: s.id,
    rifiuto: s.rifiuto || null,
    attenzione: s.level === 'attenzione',
    titolo: s.title,
    testo: s.text,
    perche: s.why,
    incertezza: s.uncertainty,
    azioni: s.actions.map((a) => ({ etichetta: a.label, azione: azioneSuggerimento(a) })),
  }));
  return out;
}

const TIPI = {
  'occ-open': 'apri-prevista',
  'occ-move': 'sposta',
  'occ-skip': 'salta',
  campo: 'campo',
  settimana: 'settimana',
  piano: 'piano',
  'attiva-campo': 'attiva-campo',
};
function azioneSuggerimento(a) {
  if (a.kind === 'nav') return vai(a.href);
  const { kind, label, date, ...resto } = a;
  return { tipo: TIPI[kind] || kind, ...(date ? { data: date } : {}), ...resto };
}

// Peso e attività letti da Apple Salute: proposte, mai applicate senza un tocco.
async function daSalute(repo, { data, dispositivo, today, events, chiusi }) {
  const out = [];
  if (data.settings.salutePeso && dispositivo.pesoSalute) {
    const aggiornatoIl = (await repo.profileHistory()).find((v) => v.changes?.some((c) => c.field === 'pesoKg'))?.at || '';
    const x = pesoDaProporre({ salute: dispositivo.pesoSalute, pesoProfilo: data.profile.pesoKg, aggiornatoIl, today });
    const id = x && `salute-peso:${x.data}:${x.kg}`;
    if (x && !chiusi.includes(id))
      out.push({
        id,
        level: 'info',
        uncertainty: 'bassa',
        title: `Peso in Salute: ${numeroIt(x.kg)} kg del ${formatDate(x.data)}`,
        text: data.profile.pesoKg
          ? `Nel profilo ci sono ${numeroIt(Number(data.profile.pesoKg))} kg. Vuoi aggiornarlo?`
          : 'Il profilo non ha il peso. Vuoi usarlo?',
        why: 'Il peso serve ai lavori a corpo libero con carico (per esempio le trazioni). Cambia solo se lo confermi; le serie già registrate non cambiano.',
        actions: [{ label: 'Aggiorna', kind: 'peso-salute', kg: x.kg }],
      });
  }
  if (data.settings.saluteAttivita && dispositivo.attivitaSalute?.length) {
    for (const a of attivitaDaProporre({ attivita: dispositivo.attivitaSalute, events, ignorate: chiusi, today, garminAttivo: data.garmin.length > 0 })) {
      const nome = a.tipo === 'corsa' ? 'Corsa' : 'Ultimate';
      const n = daysBetween(a.date, today);
      const km = kmTesto(a.distanzaM);
      out.push({
        id: `salute:${a.id}`,
        level: 'info',
        uncertainty: 'bassa',
        title: `${nome} di ${n === 0 ? 'oggi' : n === 1 ? 'ieri' : formatDate(a.date)}: ${a.minuti} minuti da Apple Salute${km ? `, ${km}` : ''}`,
        text: `Registrata da ${a.fonte || "un'altra app"}. Aggiungila al calendario: poi scrivi quanto è stata faticosa.`,
        why: "Il carico è fatica × minuti: i minuti li prende da Salute, la fatica la scrivi tu. Se l'hai già registrata, chiudi il suggerimento.",
        actions: [{ label: 'Aggiungi', kind: 'evento-salute', evento: eventoDaSalute(a) }],
      });
    }
  }
  return out;
}

// Il pannello di una seduta prevista: esercizi, quanto dura, che cosa se ne può fare.
export async function pannelloPrevista(repo, occ) {
  const today = dateStr();
  const [data, esercizi, ob] = await Promise.all([
    loadData(repo),
    repo.listExercises({ withArchived: true }),
    anteprimaObiettivi(repo, {
      programId: occ.programId,
      versionId: occ.versionId,
      sessionId: occ.sessionId,
      settimana: occ.settimana,
      quanti: Infinity,
    }).catch(() => []),
  ]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const seduta = sedutaPrevista(data.programs, occ);
  const exs = seduta?.exercises || [];
  const sup = etichetteSuperset(exs);
  const per = new Map(ob.map((x) => [x.plan.id, testoObiettivo(x)]));
  const { varianti, nota } = variantiDiOggi({ occ, seduta, data, exMap, today });
  const futura = occ.date > today;
  return {
    occ,
    titolo: occ.sessionName,
    sotto: unisci(
      capitalize(formatDate(occ.date, { weekday: true })),
      exs.length ? `${exs.length} ${exs.length === 1 ? 'esercizio' : 'esercizi'}` : null,
      exs.length ? `≈\u00a0${durataSeduta(seduta, exMap, data.tempi).minuti}\u00a0min` : null,
    ),
    nota,
    futura,
    comando: futura ? 'Falla oggi' : occ.date < today ? 'Registra la seduta svolta' : 'Inizia la seduta',
    azione: { tipo: futura ? 'fai-oggi' : 'apri-prevista', occ },
    // le spinte brevi al posto di metà squat sono una funzione: al motore si chiede con un nome (`spinte`)
    varianti: varianti.map((x) => ({
      titolo: x.titolo,
      testo: x.testo,
      icona: x.icona,
      azione: { tipo: 'inizia-prevista', occ, alleggerita: typeof x.alleggerita === 'function' ? 'spinte' : x.alleggerita === true ? 'serie' : 'salti' },
    })),
    esercizi: exs.map((pe, i) => {
      const ex = exMap.get(pe.exerciseId);
      return {
        id: pe.id,
        esercizio: pe.exerciseId,
        nome: ex?.name || pe.exerciseId,
        sotto: unisci(sup[i]?.etichetta, describePlan({ ...pe, abbinato: false, rpe: null, restSec: null }, ex?.measure)),
        valore: per.get(pe.id) || null,
        mini: miniatura(ex),
        superset: sup[i]?.posto || null,
      };
    }),
  };
}
