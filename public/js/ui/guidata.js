// Creazione guidata di una scheda (facoltativa, senza AI): cinque passi brevi con l'avanzamento visibile (Indietro / Avanti),
// poi tutte le risposte insieme, ognuna con «Modifica». Se il profilo ha già i dati principali si parte dalle risposte (non si
// richiede ciò che si sa). Le domande si adattano alle risposte; poi un riepilogo
// dei dati con la loro origine (dichiarato, misurato, scelta dell'app, mancante) e un'anteprima della bozza con il perché.
// Niente si salva qui: «Apri nell'editor» porta la bozza nell'editor normale, dove si cambia tutto e si salva.
// Le risposte partono dal profilo e lo aggiornano solo con «Salva le risposte nel profilo».
// Le sostituzioni fatte a mano restano anche quando si chiedono altri esercizi o si cambia una risposta.
import { miniatura } from './mappaMuscoli.js';
import { h, icon, page, section, segmented, groupF, cardHead, list, cell, chooseAction, toast, apribile } from './kit.js';
import { replace } from './dom.js';
import { generaBozza, alternativePosto, sostituisciInBozza } from '../core/generatore.js';
import { PRIMARIO_DA_TESTO, SPORT_DA_TESTO, sportDiCampo, seduteConsentite } from '../core/obiettivi.js';
import { NOMI_CONTRASTI } from '../core/priorita.js';
import { livelloAtleta } from '../core/prescrizione.js';
import { volumeSostenuto } from '../core/sostenuto.js';
import { opzioniMemoria } from '../core/memoria.js';
import { pickExercise } from './elencoEsercizi.js';
import { PRIORITA, PRIORITA_MAX, ESERCIZI_OBIETTIVO_MAX, OBIETTIVI_SECONDARI, SECONDARI_MAX, ZONE_DELICATE, FATTO_ALTROVE, MUSCOLI_CRESCITA, MUSCOLI_MAX, PROFILE_FIELDS } from '../core/profile.js';
import { GIORNI_BREVI, GIORNI_NOMI, dateStr, nomeMese, addDays, formatDate } from '../core/dates.js';
import { conflittiCalendario, gareVicine } from '../core/fase.js';
import { occurrences } from '../core/pianificazione.js';
import { describePlan } from '../core/programs.js';
import { durataSeduta, NOTA_DURATA } from '../core/durata.js';
import { elencoControlli } from './controlli.js';
import { apriBozza } from './schede.js';

const MINUTI = [[45, '45′'], [60, '60′'], [75, '75′'], [90, '90′']];
const SEDUTE = [1, 2, 3, 4, 5, 6].map((n) => [n, String(n)]);
const CAMPI = Object.fromEntries(PROFILE_FIELDS.flatMap((g) => g.items).map((f) => [f.key, f]));
const opzioniDi = (k) => CAMPI[k]?.options || [''];
const ESPERIENZA_INIZIO = 'Nessuna o quasi';
const SENZA_STAGIONE = 'Nessuno sport';
const CHIAVI = ['obiettivoPrimario', 'obiettiviSecondari', 'muscoliCrescere', 'muscoliMantenere', 'eserciziObiettivo', 'priorita', 'sport', 'faseStagione', 'mesiStagione', 'giorniCampo', 'giorniPartita',
  'giorniSettimana', 'minutiSeduta', 'giorniDisponibili', 'esperienzaPalestra', 'familiaritaRpe', 'zoneDelicate', 'fattoAltrove'];
const ORIGINE = { dichiarato: 'dichiarato', misurato: 'misurato', stimato: 'stimato', predefinito: 'scelta dell\'app', mancante: 'mancante' };

const ICONE_PASSI = ['stella', 'disco', 'orologio', 'medaglia', 'scudo']; // obiettivo, sport, tempo, esperienza, attenzioni

export async function view(ctx) {
  const { repo, go } = ctx;
  const profilo = await repo.getProfile();
  const esercizi = await repo.listExercises();
  const impostazioni = await repo.getSettings();
  const test = await repo.listTests().catch(() => []);
  const misure = test.length ? { test: `${test.length}`, oggi: dateStr() } : { oggi: dateStr() };
  // fase della stagione stimata dal calendario (solo se l'utente non la indica) e continuità con la scheda attuale
  const eventi = await repo.listEvents().catch(() => []);
  const gare = gareVicine(eventi, dateStr());
  if (gare.future) misure.gare = gare;
  const attuale = (await repo.listPrograms().catch(() => [])).find((x) => x.isCurrent);
  const versioneAttuale = attuale ? (await repo.getProgram(attuale.id))?.active : null;
  const continuita = [...new Set((versioneAttuale?.sessions || []).flatMap((x) => x.exercises.map((pe) => pe.exerciseId)))];
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  // che cosa si riesce a fare di solito: limita il salto di volume e apre a 5–6 sedute (core/sostenuto.js); mai salvato
  const workouts = await repo.listWorkouts().catch(() => []);
  const memoria = opzioniMemoria({ settings: impostazioni, workouts, exMap, oggi: dateStr() });
  const sostenuto = volumeSostenuto(workouts, exMap, dateStr());
  if (sostenuto) misure.sostenuto = sostenuto;
  const tempi = await repo.tempi();
  misure.ritmo = tempi.ritmo;
  const vicino = (v, lista) => lista.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

  // risposte con le stesse chiavi e gli stessi formati del profilo
  const r = {};
  for (const k of CHIAVI) r[k] = Array.isArray(profilo[k]) ? [...profilo[k]] : (profilo[k] ?? '');
  r.giorniSettimana = vicino(Number(profilo.giorniSettimana) || 2, SEDUTE.map((s) => s[0]));
  r.minutiSeduta = profilo.minutiSeduta ? vicino(Number(profilo.minutiSeduta), MINUTI.map((m) => m[0])) : 60;
  const toccate = new Set(); // solo queste si possono salvare nel profilo
  let variante = 0;
  let struttura = null; // struttura scelta tra le alternative (null = quella proposta)
  let manuali = []; // [{seduta, posto, exerciseId, nome}]: sostituzioni fatte a mano, da rimettere a ogni rigenerazione
  let risultato = null;

  const sportCampo = () => sportDiCampo(SPORT_DA_TESTO[r.sport] || 'ultimate');
  const conStagione = () => r.sport !== SENZA_STAGIONE;
  const chiediRpe = () => !!r.esperienzaPalestra && r.esperienzaPalestra !== ESPERIENZA_INIZIO;
  // il profilo usato per la bozza: le domande nascoste non decidono nulla
  const profiloBozza = () => ({
    ...profilo, ...r,
    faseStagione: conStagione() ? r.faseStagione : '',
    mesiStagione: sportCampo() ? r.mesiStagione : [],
    giorniCampo: sportCampo() ? r.giorniCampo : [],
    giorniPartita: sportCampo() ? r.giorniPartita : [],
    familiaritaRpe: chiediRpe() ? r.familiaritaRpe : '',
  });

  const domande = h('div');
  const anteprima = h('div');
  function azzera() { if (risultato) risultato = null; struttura = null; }
  const sedutePossibili = () => seduteConsentite({ sport: SPORT_DA_TESTO[r.sport] || 'ultimate', livello: livelloAtleta(r), sostenuto });
  const cambia = (k, v, { ridisegna = false } = {}) => {
    r[k] = v; toccate.add(k);
    // l'obiettivo principale non può essere anche secondario
    const prim = PRIMARIO_DA_TESTO[r.obiettivoPrimario];
    if (k === 'obiettivoPrimario' && prim && (r.obiettiviSecondari || []).includes(prim)) { r.obiettiviSecondari = r.obiettiviSecondari.filter((x) => x !== prim); toccate.add('obiettiviSecondari'); }
    azzera(); if (ridisegna) disegnaDomande();
  };

  // ---- controlli del questionario (stessi componenti del profilo)
  const scelta = (k, label, { ridisegna = false } = {}) => h('div', { class: 'formcell col' }, h('label', null, label),
    h('select', { 'aria-label': label, onChange: (e) => cambia(k, e.target.value, { ridisegna }) }, opzioniDi(k).map((o) => h('option', { value: o, selected: r[k] === o }, o || 'Non indicato'))));
  const spunte = (k, label, voci, max, { escludi = [] } = {}) => {
    const box = h('div', { class: 'checks', style: 'padding:var(--sp-2) 0', role: 'group', 'aria-label': label });
    const disegna = () => {
      const scelti = (r[k] || []).filter((x) => !escludi.includes(x));
      const pieno = max && scelti.length >= max;
      box.replaceChildren(...Object.entries(voci).filter(([v]) => !escludi.includes(v)).map(([v, l]) => {
        const attivo = scelti.includes(v);
        return h('label', null, h('input', { type: 'checkbox', checked: attivo, disabled: pieno && !attivo, onChange: (e) => { cambia(k, e.target.checked ? [...scelti, v] : scelti.filter((x) => x !== v)); disegna(); } }), l);
      }));
    };
    disegna();
    return h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, label), box);
  };
  // muscoli da far crescere o da mantenere (0.64): dietro un tocco, perché è facoltativo; un muscolo sta in un solo elenco
  const muscoli = () => {
    const quanti = () => [(r.muscoliCrescere || []).length ? `${r.muscoliCrescere.length} da far crescere` : null, (r.muscoliMantenere || []).length ? `${r.muscoliMantenere.length} da mantenere` : null].filter(Boolean).join(', ');
    const corpo = h('div');
    const gruppo = (k, altro, label, max) => {
      const scelti = r[k] || [];
      return h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, label), h('div', { class: 'chips wrap', role: 'group', 'aria-label': label }, Object.entries(MUSCOLI_CRESCITA).map(([m, nome]) => {
        const attivo = scelti.includes(m);
        return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(attivo), 'aria-label': `${nome}: ${label.replace(/ \(.*\)$/, '').toLowerCase()}`, disabled: !!max && scelti.length >= max && !attivo, onClick: () => {
          cambia(k, attivo ? scelti.filter((x) => x !== m) : [...scelti, m]);
          if (!attivo && (r[altro] || []).includes(m)) cambia(altro, r[altro].filter((x) => x !== m));
          disegna();
        } }, nome);
      })));
    };
    const disegna = () => { replace(corpo, h('div', { class: 'list' }, gruppo('muscoliCrescere', 'muscoliMantenere', `Da far crescere (fino a ${MUSCOLI_MAX})`, MUSCOLI_MAX), gruppo('muscoliMantenere', 'muscoliCrescere', 'Basta mantenerli', 0)),
      groupF('Chi cresce riceve più serie nello stesso tempo: la bozza dice chi cede.')); };
    disegna();
    return apribile('Muscoli da far crescere', corpo, { sub: quanti() || 'Facoltativo: dove mettere più serie', aperto: !!quanti() });
  };
  const giorni = (k, label, { segna = [] } = {}) => {
    const box = h('div', { class: 'daypick', role: 'group', 'aria-label': label, style: 'padding:var(--sp-2) 0' });
    const disegna = () => box.replaceChildren(...GIORNI_BREVI.map((g, gi) => {
      const wd = gi + 1;
      const attivo = (r[k] || []).includes(wd);
      const nota = segna.find(([, lista]) => lista.includes(wd));
      return h('button', { type: 'button', 'aria-pressed': String(attivo), 'aria-label': `${GIORNI_NOMI[gi]}${nota ? ` (${nota[0]})` : ''}`, onClick: () => { cambia(k, attivo ? r[k].filter((x) => x !== wd) : [...(r[k] || []), wd].sort((a, b) => a - b)); disegna(); } }, g);
    }));
    disegna();
    return h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, label), box);
  };

  // esercizi obiettivo: si scelgono dallo stesso elenco del catalogo, al massimo due
  const esercizioObiettivo = () => {
    const box = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Esercizi obiettivo' });
    const disegna = () => {
      const scelti = r.eserciziObiettivo || [];
      box.replaceChildren(...scelti.map((id) => h('button', { type: 'button', class: 'chip', 'aria-label': `Togli ${exMap.get(id)?.name || id} dagli esercizi obiettivo`, onClick: () => { cambia('eserciziObiettivo', scelti.filter((x) => x !== id)); disegna(); } }, `${exMap.get(id)?.name || id} ✕`)),
        ...(scelti.length >= ESERCIZI_OBIETTIVO_MAX ? [] : [h('button', { type: 'button', class: 'chip', 'aria-label': 'Aggiungi un esercizio obiettivo', onClick: async () => {
          const e = await pickExercise(repo, { title: 'Esercizio obiettivo', exclude: scelti });
          if (e) { exMap.set(e.id, e); cambia('eserciziObiettivo', [...scelti, e.id]); disegna(); }
        } }, '+ Aggiungi')]));
    };
    disegna();
    return h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, `Esercizi in cui vuoi migliorare (fino a ${ESERCIZI_OBIETTIVO_MAX})`), box);
  };

  // mesi della stagione: dodici pulsanti come nel profilo (facoltativo)
  const mesi = (k, label) => {
    const box = h('div', { class: 'chips wrap', role: 'group', 'aria-label': label });
    const disegna = () => box.replaceChildren(...Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const attivo = (r[k] || []).includes(m);
      return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(attivo), 'aria-label': nomeMese(i), onClick: () => { cambia(k, attivo ? r[k].filter((x) => x !== m) : [...(r[k] || []), m].sort((a, b) => a - b)); disegna(); } }, nomeMese(i).slice(0, 3));
    }));
    disegna();
    return h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, label), box);
  };

  // ---- i cinque passi: ognuno ha un titolo, le domande (solo quelle che servono) e una nota breve
  const PASSI = [
    {
      titolo: 'Obiettivo',
      domande: () => {
        const primarioK = PRIMARIO_DA_TESTO[r.obiettivoPrimario];
        const campo = sportCampo();
        return [h('div', { class: 'list' },
          scelta('obiettivoPrimario', 'Obiettivo principale', { ridisegna: true }),
          spunte('obiettiviSecondari', `Obiettivi secondari (fino a ${SECONDARI_MAX})`, OBIETTIVI_SECONDARI, SECONDARI_MAX, { escludi: primarioK ? [primarioK] : [] }),
          esercizioObiettivo(),
          spunte('priorita', `Capacità su cui insistere (fino a ${PRIORITA_MAX})`, PRIORITA, PRIORITA_MAX),
          spunte('fattoAltrove', 'Che cosa fai già altrove', FATTO_ALTROVE, 0)),
        muscoli(),
        groupF(`L'obiettivo principale decide volume, ripetizioni, sforzo e recuperi; i secondari ricevono metà del volume di riferimento (scelta dell'app). ${primarioK ? '' : `Se non lo indichi, la bozza punta su ${campo ? 'la prestazione nello sport' : 'la forma fisica generale'}. `}Un esercizio in cui vuoi migliorare va per primo, in due sedute. Le capacità aggiungono un esercizio e una serie dove servono. Ciò che fai già altrove (sprint in campo, mobilità e riscaldamento) non viene inserito né contato nel tempo.`)];
      },
      risposte: () => [r.obiettivoPrimario || 'Obiettivo non indicato',
        (r.obiettiviSecondari || []).length ? `anche ${r.obiettiviSecondari.map((v) => OBIETTIVI_SECONDARI[v] || v).join(', ')}` : null,
        (r.muscoliCrescere || []).length ? `far crescere ${r.muscoliCrescere.map((m) => MUSCOLI_CRESCITA[m].toLowerCase()).join(', ')}` : null,
        (r.muscoliMantenere || []).length ? `mantenere ${r.muscoliMantenere.map((m) => MUSCOLI_CRESCITA[m].toLowerCase()).join(', ')}` : null,
        (r.eserciziObiettivo || []).length ? `migliorare in ${r.eserciziObiettivo.map((id) => exMap.get(id)?.name || id).join(' e ')}` : null,
        (r.priorita || []).length ? `insisti su ${r.priorita.map((v) => PRIORITA[v] || v).join(', ')}` : null,
        (r.fattoAltrove || []).length ? `già fatti altrove: ${r.fattoAltrove.map((v) => (FATTO_ALTROVE[v] || v).replace(/ \(.*\)$/, '').toLowerCase()).join(', ')}` : null],
    },
    {
      titolo: 'Sport e stagione',
      domande: () => {
        const campo = sportCampo();
        return [h('div', { class: 'list' },
          scelta('sport', 'Sport praticato', { ridisegna: true }),
          conStagione() ? scelta('faseStagione', 'Fase della stagione') : null,
          campo ? mesi('mesiStagione', 'Mesi in cui giochi le gare (facoltativo)') : null,
          campo ? giorni('giorniCampo', 'Giorni di allenamento in campo') : null,
          campo ? giorni('giorniPartita', 'Giorni di partita abituali') : null),
        groupF(campo
          ? `Con uno sport di campo${r.sport ? '' : ' (se non lo indichi, l\'Ultimate)'} la bozza comprende salti, frenate e prevenzione per chi corre e tiene gambe pesanti e salti lontano dalle partite. In stagione il volume scende al mantenimento (MB43). Se non indichi la fase, l\'app la stima dalle gare in calendario o dai mesi della stagione, e lo dice.`
          : 'Senza corsa né salti la bozza non comprende lavoro di salto e frenata.')];
      },
      risposte: () => [r.sport || 'Sport non indicato (Ultimate)',
        conStagione() && r.faseStagione ? r.faseStagione : null,
        sportCampo() && (r.mesiStagione || []).length ? `gare in ${r.mesiStagione.map((m) => nomeMese(m - 1).slice(0, 3)).join(', ')}` : null,
        sportCampo() && (r.giorniCampo || []).length ? `campo ${elencoGiorni(r.giorniCampo)}` : null,
        sportCampo() && (r.giorniPartita || []).length ? `partita ${elencoGiorni(r.giorniPartita)}` : null],
    },
    {
      titolo: 'Tempo',
      domande: () => {
        const campo = sportCampo();
        return [h('div', { class: 'list' },
          h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, 'Sedute di palestra a settimana'), segmented(SEDUTE.filter(([n]) => n <= Math.max(sedutePossibili(), 1)), Math.min(r.giorniSettimana, sedutePossibili()), (v) => cambia('giorniSettimana', v), 'Sedute a settimana')),
          h('div', { class: 'formcell col' }, h('span', { class: 'lab' }, 'Tempo per seduta'), segmented(MINUTI, r.minutiSeduta, (v) => cambia('minutiSeduta', v), 'Minuti per seduta')),
          giorni('giorniDisponibili', 'Giorni in cui puoi andare in palestra', { segna: campo ? [['partita', r.giorniPartita || []], ['campo', r.giorniCampo || []]] : [] })),
        groupF(`Riscaldamento compreso. ${sedutePossibili() < SEDUTE.length ? 'Cinque o sei sedute si possono scegliere senza uno sport di campo, con almeno un anno di esperienza e dopo alcune settimane con quattro sedute svolte. ' : ''}Se il tempo non basta, la bozza toglie prima gli esercizi accessori e mai la prevenzione. I giorni sono facoltativi: se non li scegli, li indichi poi nell'editor.`)];
      },
      risposte: () => [`${r.giorniSettimana} ${Number(r.giorniSettimana) === 1 ? 'seduta' : 'sedute'} a settimana`, `${r.minutiSeduta} minuti`,
        (r.giorniDisponibili || []).length ? `palestra ${elencoGiorni(r.giorniDisponibili)}` : null],
    },
    {
      titolo: 'Esperienza',
      domande: () => [h('div', { class: 'list' },
        scelta('esperienzaPalestra', 'Esperienza in palestra', { ridisegna: true }),
        chiediRpe() ? scelta('familiaritaRpe', 'Usi RPE o ripetizioni in riserva?') : null),
      groupF(chiediRpe()
        ? 'L\'esperienza decide il livello degli esercizi e il metodo di progressione. RPE: quanto è stata dura una serie da 1 a 10; ripetizioni in riserva: quante ne avresti fatte ancora. Se non li usi, la scheda si regola sulle ripetizioni.'
        : 'L\'esperienza decide il livello degli esercizi e il metodo di progressione. Per iniziare segui le ripetizioni e cura la tecnica. Per proporti un aumento, l’app avrà bisogno anche dello sforzo registrato.')],
      risposte: () => [r.esperienzaPalestra || 'Esperienza non indicata', chiediRpe() && r.familiaritaRpe ? `RPE: ${r.familiaritaRpe}` : null],
    },
    {
      titolo: 'Attenzioni',
      domande: () => {
        const evitati = (profilo.eserciziEvitati || []).length;
        return [h('div', { class: 'list' },
          spunte('zoneDelicate', 'Zone delicate', ZONE_DELICATE, 0),
          cell({ title: 'Esercizi da evitare', sub: evitati ? `${evitati} nel profilo: esclusi dalla bozza` : 'Nessuno indicato: si scelgono nel profilo', href: '#/profilo/dati', chevron: true })),
        groupF('Facoltativo e senza diagnosi: la bozza preferisce esercizi che caricano meno quelle zone e segnala quelli che le caricano molto, così decidi tu (anche con chi ti segue). Con dolore, rivolgiti a un professionista sanitario.', { visibile: true })];
      },
      risposte: () => {
        const evitati = (profilo.eserciziEvitati || []).length;
        return [(r.zoneDelicate || []).length ? `zone delicate: ${r.zoneDelicate.map((v) => ZONE_DELICATE[v] || v).join(', ')}` : 'Nessuna zona delicata',
          evitati ? `${evitati} ${evitati === 1 ? 'esercizio da evitare' : 'esercizi da evitare'}` : null];
      },
    },
  ];
  const RIEPILOGO = PASSI.length; // dopo l'ultimo passo: le risposte, tutte insieme, ognuna modificabile
  const BOZZA = PASSI.length + 1;
  // Se il profilo ha già i dati principali non si richiedono: si parte dalle risposte, da controllare e cambiare solo se serve.
  const profiloCompleto = ['obiettivoPrimario', 'sport', 'giorniSettimana', 'minutiSeduta', 'esperienzaPalestra'].every((k) => profilo[k]);
  let passo = profiloCompleto ? RIEPILOGO : 0;
  let daRiepilogo = false; // si è entrati in un passo con «Modifica»: il pulsante principale riporta alle risposte

  const vaiA = (n, { daRiep = false } = {}) => {
    passo = n; daRiepilogo = daRiep;
    if (n === BOZZA) risultato = genera();
    disegna();
    domande.closest('#view')?.scrollTo({ top: 0 });
    // il titolo del passo prende il fuoco: chi usa VoiceOver sente dove si trova
    const t = domande.querySelector('h2');
    if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
  };

  function disegnaPasso() {
    const ps = PASSI[passo];
    const ultimo = passo === PASSI.length - 1;
    const pct = Math.round(((passo + 1) / PASSI.length) * 100);
    replace(domande,
      h('div', { class: 'passi mt-3' },
        h('div', { class: 'row between' }, h('span', { class: 'fs-foot muted' }, `Passo ${passo + 1} di ${PASSI.length}`), h('span', { class: 'fs-foot muted' }, 'Tutto facoltativo')),
        h('div', { class: 'progress', role: 'progressbar', 'aria-label': `Passo ${passo + 1} di ${PASSI.length}`, 'aria-valuenow': String(passo + 1), 'aria-valuemin': '1', 'aria-valuemax': String(PASSI.length) }, h('i', { style: `width:${pct}%` }))),
      section(ps.titolo, {}, ...ps.domande()),
      h('div', { class: 'row mt-4' },
        passo > 0 || daRiepilogo ? h('button', { class: 'btn gray', onClick: () => vaiA(daRiepilogo && passo === 0 ? RIEPILOGO : passo - 1, { daRiep: daRiepilogo }) }, icon('indietro'), 'Indietro') : null,
        h('button', { class: 'btn primary grow', onClick: () => vaiA(daRiepilogo || ultimo ? RIEPILOGO : passo + 1) }, daRiepilogo ? 'Torna alle risposte' : ultimo ? 'Controlla le risposte' : 'Avanti', daRiepilogo || ultimo ? null : icon('avanti'))));
    replace(anteprima);
  }

  // Le risposte di tutti i passi, ognuna con «Modifica»: si vede subito che cosa userà la bozza.
  function disegnaRiepilogo() {
    replace(domande,
      section('Le tue risposte', {},
        list(...PASSI.map((ps, i) => cell({ icon: ICONE_PASSI[i], tint: 't-gym', title: `${i + 1}. ${ps.titolo}`, sub: ps.risposte().filter(Boolean).join(' · '), onClick: () => vaiA(i, { daRiep: true }), label: `Modifica: ${ps.titolo}` })))), // la freccia basta: niente «Modifica» scritto su ogni riga
      h('button', { class: 'btn primary block mt-4', onClick: () => vaiA(BOZZA) }, 'Mostra la bozza'),
      profiloCompleto ? null : h('button', { class: 'btn plain block mt-2', onClick: () => vaiA(PASSI.length - 1) }, icon('indietro'), 'Indietro'));
    replace(anteprima);
  }

  const intro = h('p', { class: 'foot mt-2' }, 'Cinque passi per una bozza da modificare, senza AI. Si parte dal tuo profilo, che cambia solo se salvi le risposte.');
  const mancanti = [!profilo.esperienzaPalestra && 'esperienza in palestra', !(profilo.attrezzatura || []).length && 'attrezzatura'].filter(Boolean);
  const avviso = h('div', null, mancanti.length ? h('div', { class: 'notice warn mt-3' }, icon('attenzione'), h('div', null, `Nel profilo mancano: ${mancanti.join(' e ')}. La bozza sarà più generica. `, h('a', { href: '#/profilo/dati' }, 'Completa il profilo'))) : null);
  function disegna() {
    // introduzione e avviso si leggono una volta, all'inizio o nel riepilogo: nei passi e sopra la bozza allontanavano solo le domande
    intro.hidden = avviso.hidden = !(passo === RIEPILOGO || (passo === 0 && !daRiepilogo));
    if (passo < PASSI.length) return disegnaPasso();
    if (passo === RIEPILOGO) return disegnaRiepilogo();
    replace(domande, h('button', { class: 'btn sm plain pl-1 mt-2', onClick: () => vaiA(RIEPILOGO) }, icon('indietro'), 'Modifica le risposte'));
    return disegnaAnteprima();
  }
  const disegnaDomande = disegna; // le domande che ne nascondono altre ridisegnano il passo

  // ---- bozza
  const genera = () => {
    const pb = profiloBozza();
    const predefiniti = ['giorniSettimana', 'minutiSeduta'].filter((k) => !toccate.has(k) && !profilo[k]);
    let ris = generaBozza({ profilo: pb, esercizi, opzioni: { preferiti: impostazioni.preferiti || [], ...memoria, variante, predefiniti, continuita, struttura }, misure });
    const nonRimesse = [];
    for (const m of manuali) {
      const s = ris.draft.sessions[m.seduta];
      const pe = s?.exercises.find((x) => ris.meta.posti[x.id] === m.posto);
      if (pe?.exerciseId === m.exerciseId) continue;
      const ex = exMap.get(m.exerciseId);
      // si rimette solo se è ancora un'alternativa valida per quel posto (stessi filtri del profilo, non già nella seduta)
      if (!pe || !ex || !alternativePosto(ris, pe.id, { profilo: pb, esercizi: [ex] }).length) { nonRimesse.push(m.nome); continue; }
      ris = sostituisciInBozza(ris, pe.id, ex, { profilo: pb, esercizi });
    }
    return { ...ris, nonRimesse };
  };

  // nel testo i giorni hanno tre lettere: con una sola «M» vorrebbe dire sia martedì sia mercoledì
  const elencoGiorni = (lista) => lista.map((g) => GIORNI_NOMI[g - 1].slice(0, 3)).join(', ');
  const testoValore = (d) => (Array.isArray(d.valore) ? elencoGiorni(d.valore) : String(d.valore));

  async function sostituisci(pe, si) {
    const alternative = alternativePosto(risultato, pe.id, { profilo: profiloBozza(), esercizi });
    if (!alternative.length) { toast('Nessuna alternativa adatta per questo posto'); return; }
    const pari = risultato.meta.equivalenti?.[pe.id];
    const scelto = await chooseAction(`Al posto di ${exMap.get(pe.exerciseId)?.name || pe.exerciseId}`, alternative.map((e) => ({ label: e.name, value: e.id })), pari ? `Per i criteri dell'app equivale a ${pari.join(', ')}: scegli quello che preferisci.` : 'Stesso scopo nella seduta, con i filtri del tuo profilo.');
    const ex = scelto && exMap.get(scelto);
    if (!ex || !risultato) return;
    const posto = risultato.meta.posti[pe.id];
    manuali = manuali.filter((m) => !(m.seduta === si && m.posto === posto)).concat({ seduta: si, posto, exerciseId: ex.id, nome: ex.name });
    risultato = { ...sostituisciInBozza(risultato, pe.id, ex, { profilo: profiloBozza(), esercizi }), nonRimesse: [] };
    disegnaAnteprima();
  }

  function disegnaAnteprima() {
    const { draft, spiegazione, correzioni, controlli, contesto, volume, avvisiZone, sedute, nonRimesse, sintesi, alternative, contrasti = [] } = risultato;
    const focus = new Map(sedute.map((s) => [s.id, s.focus]));
    const oggi = dateStr();
    const versione = { id: 'bozza', number: 1, createdAt: oggi, sessions: draft.sessions };
    const calendario = occurrences([{ id: 'bozza', name: draft.name, versions: [versione], planPeriods: [{ start: oggi }] }], oggi, addDays(oggi, 6));
    const conflitti = conflittiCalendario({ occs: calendario, events: eventi, exMap, versioni: new Map([[versione.id, versione]]) });
    const daSalvare = [...toccate].filter((k) => JSON.stringify(r[k]) !== JSON.stringify(profilo[k] ?? (Array.isArray(r[k]) ? [] : '')));
    replace(anteprima,
      section('Bozza', {},
        h('div', { class: 'card sintesi' }, ...sintesi.map((t) => h('p', { class: 'foot' }, t))),
        contrasti.length ? apribile('Obiettivi che si toccano', () => h('div', { class: 'card' }, contrasti.map((c) => h('p', { class: 'foot' }, c.testo))), { sub: contrasti.map((c) => NOMI_CONTRASTI[c.id]).join(', ') }) : null,
        conflitti.length ? h('div', { class: 'notice warn mb-3' }, icon('attenzione'), h('div', null,
          h('b', null, 'Da verificare nella prima settimana'),
          ...conflitti.slice(0, 3).map((c) => h('p', { class: 'foot mt-1' }, c.testo)))) : null,
        ...draft.sessions.map((s, si) => h('div', { class: 'card' },
          cardHead('schede', s.name, { when: [s.weekdays?.length ? formatDate(calendario.find((o) => o.sessionId === s.id)?.date || oggi, { weekday: true }) : 'senza giorno', `≈\u00a0${durataSeduta(s, exMap, tempi).minuti}\u00a0min`].join(' · ') }),
          focus.get(s.id) ? h('p', { class: 'foot muted mt-1' }, focus.get(s.id)) : null,
          h('div', { class: 'list mt-2' }, s.exercises.map((pe) => {
            const ex = exMap.get(pe.exerciseId);
            const manuale = manuali.some((m) => m.seduta === si && m.exerciseId === pe.exerciseId);
            // «Cambia» solo dove esiste un'alternativa con lo stesso scopo: un comando che non porta a niente non si mostra
            const cambiabile = alternativePosto(risultato, pe.id, { profilo: profiloBozza(), esercizi }).length > 0;
            return cell({ icon: miniatura(ex), title: ex?.name || pe.exerciseId, sub: `${describePlan(pe, ex?.measure)}${manuale ? ' · scelto da te' : ''}`, ...(cambiabile ? { value: 'Cambia', onClick: () => sostituisci(pe, si), chevron: true } : { chevron: false }) });
          })))),
        groupF([tempi.nota, NOTA_DURATA].filter(Boolean).join(' ')),
        manuali.length ? groupF(`Le tue sostituzioni (${manuali.length}) restano anche se chiedi altri esercizi o cambi una risposta.${nonRimesse?.length ? ` Non più applicabili: ${nonRimesse.join(', ')}.` : ''}`) : null,
        h('div', { class: 'row wrap mt-3' },
          h('button', { class: 'btn sm gray grow', onClick: () => { variante += 1; risultato = genera(); disegnaAnteprima(); toast('Altri esercizi, stessa struttura'); } }, icon('ripristina'), 'Altri esercizi'),
          manuali.length ? h('button', { class: 'btn sm gray grow', onClick: () => { manuali = []; risultato = genera(); disegnaAnteprima(); } }, 'Togli le mie scelte') : null)),
      // altre strutture: stesso lavoro distribuito in un altro modo, con che cosa cambia; un tocco e la bozza si rifà
      alternative.length ? section('Altre strutture', {}, list(...alternative.map((a) => cell({ title: a.nome, sub: a.differenza, value: 'Usa', label: `Usa questa struttura: ${a.nome}`, onClick: () => {
        struttura = a.id; risultato = genera(); disegnaAnteprima(); toast(`Struttura: ${a.nome}`);
        domande.closest('#view')?.scrollTo({ top: 0 });
      } }))),
      groupF('A parità di serie una distribuzione vale l\'altra per i muscoli (MB42): si confrontano tempo, copertura, partite, continuità e che cosa perdi se salti una seduta. L\'ordine è una scelta dell\'app.')) : null,
      h('details', { class: 'card mt-3' }, h('summary', { class: 'fw-6' }, 'Riepilogo dei dati'), h('div', { class: 'mt-3' },
        list(...contesto.map((d) => cell({ title: d.etichetta, sub: `${testoValore(d)} · ${ORIGINE[d.origine] || d.origine}` }))),
        groupF('Per ogni dato: il valore usato e da dove viene. «Scelta dell\'app» è un valore predefinito, «mancante» un dato non indicato: la bozza è più generica.'),
        daSalvare.length ? h('button', { class: 'btn sm gray mt-2', onClick: async () => {
          try {
            const { fields } = await repo.saveProfile(Object.fromEntries(daSalvare.map((k) => [k, r[k]])));
            Object.assign(profilo, fields); toccate.clear();
            toast('Risposte salvate nel profilo'); disegnaAnteprima();
          } catch (e) { toast(e?.message ? `Non salvate: ${e.message}` : 'Non riesco a salvare: riprova'); }
        } }, icon('profilo'), `Salva le risposte nel profilo (${daSalvare.length})`) : null)),
      section('Volume per muscolo', { info: 'Serie equivalenti stimate a settimana; quelle in cui il muscolo lavora solo in parte contano metà (MB41). ✓ raggiunto, ▲ sotto il riferimento: è un minimo orientativo, non un obbligo, e non tiene conto del lavoro in campo.' },
        list(...volume.map((v) => cell({ title: v.nome, sub: v.perche, value: `${String(v.previsto).replace('.', ',')} su ${v.obiettivo} ${v.mancano > 0 ? '▲' : '✓'}` }))),
        ),
      section('Perché così', {}, h('div', { class: 'card' },
        h('ul', { class: 'pl-4' }, spiegazione.map((t) => h('li', { class: 'mb-1 foot' }, t))),
        correzioni.length ? h('p', { class: 'fw-6 mt-3' }, 'Correzioni automatiche') : null,
        correzioni.length ? h('ul', { class: 'pl-4 mt-1' }, correzioni.map((t) => h('li', { class: 'mb-1 foot' }, t))) : null,
        h('p', { class: 'fs-cap muted mt-2' }, 'Modelli di seduta, ordine dei criteri e distribuzione sono scelte dell\'app basate sui documenti di partenza, non una scheda personale definitiva: controlla, cambia e decidi tu.'))),
      avvisiZone.length ? section('Zone delicate', {}, list(...avvisiZone.map((a) => cell({ icon: 'attenzione', tint: 't-accent', title: a.esercizio, sub: `${a.seduta} · carica: ${a.zone.join(', ')}${a.piuFacili.length ? ` · più semplici: ${a.piuFacili.join(', ')}` : ''}` }))),
        groupF('Segnalazione, non un divieto né una diagnosi: puoi cambiare l\'esercizio qui sopra o tenerlo.')) : null,
      section('Controlli', {}, elencoControlli(controlli)),
      h('button', { class: 'btn primary block mt-4', onClick: () => { apriBozza(risultato); go('#/schede/nuova'); } }, icon('matita'), 'Apri nell\'editor'),
      groupF('Nell\'editor la bozza non è ancora salvata: puoi cambiare esercizi, serie, giorni e nome prima di salvarla.'));
  }

  disegna();
  // (0.42.0) titolo grande come le altre schermate principali e una frase sola in testa (prima erano due, una per schermata)
  return page({ title: 'Crea con la guida', back: { href: '#/schede', label: 'Schede' } },
    intro,
    avviso,
    domande,
    anteprima);
}
