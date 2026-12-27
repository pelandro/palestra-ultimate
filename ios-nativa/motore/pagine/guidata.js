// Creazione guidata: domande a passi (partono dal profilo), una bozza, poi l'editor. Le regole stanno in core/generatore.js.
import {
  PROFILE_FIELDS,
  PRIORITA,
  PRIORITA_MAX,
  OBIETTIVI_SECONDARI,
  SECONDARI_MAX,
  ZONE_DELICATE,
  FATTO_ALTROVE,
  ESERCIZI_OBIETTIVO_MAX,
  MUSCOLI_CRESCITA,
  MUSCOLI_MAX,
} from '../../../public/js/core/profile.js';
import { PRIMARIO_DA_TESTO, SPORT_DA_TESTO, sportDiCampo, seduteConsentite } from '../../../public/js/core/obiettivi.js';
import { generaBozza, alternativePosto, sostituisciInBozza } from '../../../public/js/core/generatore.js';
import { NOMI_CONTRASTI } from '../../../public/js/core/priorita.js';
import { livelloAtleta } from '../../../public/js/core/prescrizione.js';
import { volumeSostenuto } from '../../../public/js/core/sostenuto.js';
import { unisciProfilo } from '../../../public/js/core/richieste.js';
import { opzioniMemoria } from '../../../public/js/core/memoria.js';
import { conflittiCalendario, gareVicine } from '../../../public/js/core/fase.js';
import { occurrences } from '../../../public/js/core/pianificazione.js';
import { durataSeduta, NOTA_DURATA } from '../../../public/js/core/durata.js';
import { describePlan } from '../../../public/js/core/programs.js';
import { dateStr, addDays, formatDate, nomeMese, GIORNI_NOMI } from '../../../public/js/core/dates.js';
import { ATTREZZI } from '../../../public/js/core/catalog.js';
import { controlli } from './programmazione.js';
import { apriBozza, salvaNuova } from './editor.js';
import { multi, settimana, mesi, eserciziScelti } from './campi.js';
import { alternativePerMotivo } from '../../../public/js/core/sostituzione.js';
import { scegliAlPosto, infoEsercizio } from './esercizi.js';
import { unisci, miniatura } from '../vista/base.js';
import * as B from '../blocchi.js';

const MINUTI = [45, 60, 75, 90, 105, 120];
const SEDUTE = [1, 2, 3, 4, 5, 6];
const CAMPI = Object.fromEntries(PROFILE_FIELDS.flatMap((g) => g.items).map((f) => [f.key, f]));
const CHIAVI = [
  'obiettivoPrimario',
  'obiettiviSecondari',
  'muscoliCrescere',
  'muscoliMantenere',
  'eserciziObiettivo',
  'priorita',
  'sport',
  'faseStagione',
  'mesiStagione',
  'giorniCampo',
  'giorniPartita',
  'giorniSettimana',
  'minutiSeduta',
  'giorniDisponibili',
  'esperienzaPalestra',
  'familiaritaRpe',
  'zoneDelicate',
  'fattoAltrove',
  'attrezzatura',
];
const ORIGINE = { dichiarato: 'dichiarato', misurato: 'misurato', stimato: 'stimato', predefinito: "scelta dell'app", mancante: 'mancante' };
const PASSI = [
  ['Obiettivo', 'stella'],
  ['Sport e stagione', 'disco'],
  ['Tempo e attrezzi', 'orologio'],
  ['Esperienza', 'medaglia'],
  ['Attenzioni', 'scudo'],
];
const RIEPILOGO = PASSI.length;
const BOZZA = RIEPILOGO + 1;
const vicino = (v, l) => l.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const tre = (l) => l.map((g) => GIORNI_NOMI[g - 1].slice(0, 3)).join(', ');

// Risposte già date altrove («Che cosa vuoi cambiare?»): solo chiavi conosciute, e un testo rovinato non blocca la guida.
const giaDette = (t) => {
  try {
    const x = JSON.parse(t || '{}');
    return Object.fromEntries(Object.entries(x).filter(([k]) => CHIAVI.includes(k)));
  } catch {
    return {};
  }
};

export async function guidata(ctx, { q = {} } = {}) {
  const { repo, stato: st } = ctx;
  if (!st.r) {
    const [profilo, esercizi, imp, test, eventi, programmi, workouts] = await Promise.all([
      repo.getProfile(),
      repo.listExercises(),
      repo.getSettings(),
      repo.listTests().catch(() => []),
      repo.listEvents().catch(() => []),
      repo.listProgramsFull().catch(() => []),
      repo.listWorkouts().catch(() => []),
    ]);
    const oggi = dateStr();
    const exMap = new Map(esercizi.map((e) => [e.id, e]));
    const misure = { oggi, ...(test.length ? { test: String(test.length) } : {}) };
    const gare = gareVicine(eventi, oggi);
    if (gare.future) misure.gare = gare;
    const sostenuto = volumeSostenuto(workouts, exMap, oggi);
    if (sostenuto) misure.sostenuto = sostenuto;
    const tempi = await repo.tempi();
    misure.ritmo = tempi.ritmo;
    const att = programmi.find((x) => x.isCurrent);
    const va = att?.versions.find((v) => v.id === att.activeVersionId);
    const r = {};
    for (const k of CHIAVI) r[k] = Array.isArray(profilo[k]) ? [...profilo[k]] : (profilo[k] ?? '');
    r.giorniSettimana = vicino(Number(profilo.giorniSettimana) || 2, SEDUTE);
    r.minutiSeduta = Number(profilo.minutiSeduta) || 60;
    const dette = giaDette(q.da);
    Object.assign(r, Object.fromEntries(Object.entries(unisciProfilo(r, dette)).filter(([k]) => CHIAVI.includes(k))));
    if (dette.giorniSettimana) r.giorniSettimana = vicino(Number(dette.giorniSettimana), SEDUTE);
    if (dette.minutiSeduta) r.minutiSeduta = Number(dette.minutiSeduta);
    if (dette.giorniDisponibili) r.giorniDisponibili = dette.giorniDisponibili;
    const completo = ['obiettivoPrimario', 'sport', 'giorniSettimana', 'minutiSeduta', 'esperienzaPalestra'].every((k) => profilo[k]);
    Object.assign(st, {
      r,
      profilo,
      esercizi,
      imp,
      memoria: opzioniMemoria({ settings: imp, workouts, exMap, oggi }),
      eventi,
      exMap,
      misure,
      tempi,
      sostenuto,
      completo,
      passo: completo ? RIEPILOGO : 0,
      daRiep: false,
      toccate: Object.keys(dette),
      variante: 0,
      struttura: null,
      manuali: [],
      ris: null,
      continuita: [...new Set((va?.sessions || []).flatMap((x) => x.exercises.map((e) => e.exerciseId)))],
    });
  }
  const { r, profilo, esercizi, exMap } = st;
  const campo = sportDiCampo(SPORT_DA_TESTO[r.sport] || 'ultimate');
  const stagione = r.sport !== 'Nessuno sport';
  const rpe = !!r.esperienzaPalestra && r.esperienzaPalestra !== 'Nessuna o quasi';
  const possibili = seduteConsentite({ sport: SPORT_DA_TESTO[r.sport] || 'ultimate', livello: livelloAtleta(r), sostenuto: st.sostenuto });
  const evitati = (profilo.eserciziEvitati || []).length;
  // le domande nascoste non decidono nulla
  const pb = {
    ...profilo,
    ...r,
    faseStagione: stagione ? r.faseStagione : '',
    mesiStagione: campo ? r.mesiStagione : [],
    giorniCampo: campo ? r.giorniCampo : [],
    giorniPartita: campo ? r.giorniPartita : [],
    familiaritaRpe: rpe ? r.familiaritaRpe : '',
  };
  const cambia = (k) => (v) => {
    r[k] = v;
    if (!st.toccate.includes(k)) st.toccate.push(k);
    const prim = PRIMARIO_DA_TESTO[r.obiettivoPrimario];
    if (k === 'obiettivoPrimario' && prim && r.obiettiviSecondari.includes(prim)) {
      r.obiettiviSecondari = r.obiettiviSecondari.filter((x) => x !== prim);
      st.toccate.push('obiettiviSecondari');
    }
    st.ris = null;
    st.struttura = null;
    return ctx.render();
  };
  const genera = () => {
    let ris = generaBozza({
      profilo: pb,
      esercizi,
      opzioni: {
        preferiti: st.imp.preferiti || [],
        ...st.memoria,
        variante: st.variante,
        predefiniti: ['giorniSettimana', 'minutiSeduta'].filter((k) => !st.toccate.includes(k) && !profilo[k]),
        continuita: st.continuita,
        struttura: st.struttura,
      },
      misure: st.misure,
    });
    const nonRimesse = [];
    // una scelta presa dal catalogo (`libera`) è dell'utente: non deve passare i criteri dell'app, basta che nella seduta non ci sia già
    for (const m of st.manuali) {
      const s = ris.draft.sessions[m.seduta];
      const pe = s?.exercises.find((x) => ris.meta.posti[x.id] === m.posto);
      const ex = exMap.get(m.exerciseId);
      if (pe?.exerciseId === m.exerciseId) continue;
      if (!pe || !ex || (m.libera ? s.exercises.some((x) => x.exerciseId === ex.id) : !alternativePosto(ris, pe.id, { profilo: pb, esercizi: [ex] }).length))
        nonRimesse.push(m.nome);
      else ris = sostituisciInBozza(ris, pe.id, ex, { profilo: pb, esercizi });
    }
    st.ris = { ...ris, nonRimesse };
  };
  const vai = (n, daRiep = false) => {
    st.passo = n;
    st.daRiep = daRiep;
    if (n === BOZZA) genera();
    st.cima = (st.cima || 0) + 1;
    return ctx.render();
  };
  const sel = (k, t) =>
    B.scelta(
      t,
      CAMPI[k].options.map((o) => [o, o || 'Non indicato']),
      r[k] || '',
      cambia(k),
    );
  const senzaPrim = Object.fromEntries(Object.entries(OBIETTIVI_SECONDARI).filter(([k]) => k !== PRIMARIO_DA_TESTO[r.obiettivoPrimario]));
  // un muscolo sta in un solo elenco: chi si sceglie qui esce dall'altro
  const muscoli = (k, altro) => (v) => {
    const nuovo = v.find((m) => (r[altro] || []).includes(m));
    if (nuovo) {
      r[altro] = r[altro].filter((m) => m !== nuovo);
      if (!st.toccate.includes(altro)) st.toccate.push(altro);
    }
    return cambia(k)(v);
  };
  const quantiMuscoli = [
    r.muscoliCrescere.length && `${r.muscoliCrescere.length} da far crescere`,
    r.muscoliMantenere.length && `${r.muscoliMantenere.length} da mantenere`,
  ]
    .filter(Boolean)
    .join(', ');
  const passi = [
    () => [
      B.lista(sel('obiettivoPrimario', 'Obiettivo principale')),
      multi(ctx, `Obiettivi secondari (fino a ${SECONDARI_MAX})`, senzaPrim, r.obiettiviSecondari, SECONDARI_MAX, cambia('obiettiviSecondari')),
      eserciziScelti(
        ctx,
        `Esercizi in cui vuoi migliorare (fino a ${ESERCIZI_OBIETTIVO_MAX})`,
        { ids: r.eserciziObiettivo, max: ESERCIZI_OBIETTIVO_MAX, scelta: 'Esercizio obiettivo', nomi: exMap },
        cambia('eserciziObiettivo'),
      ),
      multi(ctx, `Capacità su cui insistere (fino a ${PRIORITA_MAX})`, PRIORITA, r.priorita, PRIORITA_MAX, cambia('priorita')),
      multi(ctx, 'Che cosa fai già altrove', FATTO_ALTROVE, r.fattoAltrove, 0, cambia('fattoAltrove')),
      B.apribile(
        'Muscoli da far crescere',
        {
          sotto: quantiMuscoli || 'Facoltativo: dove mettere più serie',
          aperto: !!st.muscoli,
          onCambio: (si) => {
            st.muscoli = si;
          },
        },
        multi(ctx, `Da far crescere (fino a ${MUSCOLI_MAX})`, MUSCOLI_CRESCITA, r.muscoliCrescere, MUSCOLI_MAX, muscoli('muscoliCrescere', 'muscoliMantenere')),
        multi(ctx, 'Basta mantenerli', MUSCOLI_CRESCITA, r.muscoliMantenere, 0, muscoli('muscoliMantenere', 'muscoliCrescere')),
        B.testo('Chi cresce riceve più serie, anche in stagione se tempo e partite lo permettono. Il tempo viene dagli altri muscoli: la bozza dice quanto.'),
      ),
      [
        'Come si usano queste risposte',
        `L'obiettivo principale decide volume, ripetizioni, sforzo e recuperi; i secondari ricevono metà del volume di riferimento (scelta dell'app). ${PRIMARIO_DA_TESTO[r.obiettivoPrimario] ? '' : `Se non lo indichi, la bozza punta su ${campo ? 'la prestazione nello sport' : 'la forma fisica generale'}. `}Un esercizio in cui vuoi migliorare va per primo, in due sedute. Le capacità aggiungono un esercizio e una serie dove servono. Ciò che fai già altrove non viene inserito né contato nel tempo.`,
      ],
    ],
    () => [
      B.lista(sel('sport', 'Sport praticato'), stagione ? sel('faseStagione', 'Fase della stagione') : null),
      campo
        ? [
            mesi('Mesi in cui giochi le gare', r.mesiStagione, cambia('mesiStagione')),
            settimana('Giorni di allenamento in campo', r.giorniCampo, cambia('giorniCampo')),
            settimana('Giorni di partita abituali', r.giorniPartita, cambia('giorniPartita')),
          ]
        : null,
      [
        'Come si usano queste risposte',
        campo
          ? `Con uno sport di campo${r.sport ? '' : " (se non lo indichi, l'Ultimate)"} la bozza comprende salti, frenate e prevenzione per chi corre e tiene gambe pesanti e salti lontano dalle partite. In stagione il volume scende al mantenimento. Se non indichi la fase, l'app la stima dalle gare in calendario o dai mesi della stagione, e lo dice.`
          : 'Senza corsa né salti la bozza non comprende lavoro di salto e frenata.',
      ],
    ],
    () => [
      B.sezione(
        'Sedute di palestra a settimana',
        {},
        B.segmenti(
          SEDUTE.filter((n) => n <= Math.max(possibili, 1)).map((n) => [n, String(n)]),
          Math.min(r.giorniSettimana, possibili),
          cambia('giorniSettimana'),
          'Sedute a settimana',
        ),
      ),
      B.sezione(
        'Tempo per seduta',
        {},
        B.segmenti(
          [...new Set([...MINUTI, Number(r.minutiSeduta)])].sort((a, b) => a - b).map((n) => [n, `${n}′`]),
          Number(r.minutiSeduta),
          cambia('minutiSeduta'),
          'Minuti per seduta',
        ),
      ),
      settimana(
        'Giorni in cui puoi andare in palestra',
        r.giorniDisponibili,
        cambia('giorniDisponibili'),
        campo
          ? { ...Object.fromEntries((r.giorniCampo || []).map((g) => [g, 'campo'])), ...Object.fromEntries((r.giorniPartita || []).map((g) => [g, 'partita'])) }
          : {},
      ),
      multi(ctx, 'Attrezzi che hai', ATTREZZI, r.attrezzatura, 0, cambia('attrezzatura')),
      B.bottoni(
        r.attrezzatura.length < Object.keys(ATTREZZI).length
          ? B.bottone('Palestra completa', () => cambia('attrezzatura')(Object.keys(ATTREZZI)), { piccolo: true })
          : null,
        r.attrezzatura.length ? B.bottone('Togli tutti', () => cambia('attrezzatura')([]), { piccolo: true }) : null,
      ),
      r.attrezzatura.length ? null : B.testo('Se non ne scegli nessuno, la bozza non esclude niente.'),
      [
        'Come si usano queste risposte',
        `Riscaldamento compreso. La bozza usa solo esercizi che si fanno con gli attrezzi scelti. ${possibili < SEDUTE.length ? 'Cinque o sei sedute si possono scegliere senza uno sport di campo, con almeno un anno di esperienza e dopo alcune settimane con quattro sedute svolte. ' : ''}Se il tempo non basta, la bozza toglie prima gli esercizi accessori e mai la prevenzione. I giorni sono facoltativi: se non li scegli, li indichi poi nell'editor.`,
      ],
    ],
    () => [
      B.lista(sel('esperienzaPalestra', 'Esperienza in palestra'), rpe ? sel('familiaritaRpe', 'Usi RPE o ripetizioni in riserva?') : null),
      [
        'Come si usano queste risposte',
        rpe
          ? "L'esperienza decide il livello degli esercizi e il metodo di progressione. RPE: quanto è stata dura una serie da 1 a 10; ripetizioni in riserva: quante ne avresti fatte ancora. Se non li usi, la scheda si regola sulle ripetizioni."
          : "L'esperienza decide il livello degli esercizi e il metodo di progressione. Per iniziare segui le ripetizioni e cura la tecnica. Per proporti un aumento, l'app avrà bisogno anche dello sforzo registrato.",
      ],
    ],
    () => [
      multi(ctx, 'Zone delicate', ZONE_DELICATE, r.zoneDelicate, 0, cambia('zoneDelicate')),
      B.lista({
        icona: 'chiudi',
        titolo: 'Esercizi da evitare',
        sotto: evitati ? `${evitati} nel profilo: esclusi dalla bozza` : 'Nessuno indicato: si scelgono nel profilo',
        azione: () => ctx.vai('#/profilo/dati'),
      }),
      B.testo(
        'Facoltativo e senza diagnosi: la bozza preferisce esercizi che caricano meno quelle zone e segnala quelli che le caricano molto, così decidi tu (anche con chi ti segue). Con dolore, rivolgiti a un professionista sanitario.',
      ),
    ],
  ];
  const risposte = [
    [
      r.obiettivoPrimario || 'Obiettivo non indicato',
      r.obiettiviSecondari.length && `anche ${r.obiettiviSecondari.map((v) => OBIETTIVI_SECONDARI[v] || v).join(', ')}`,
      r.muscoliCrescere.length && `far crescere ${r.muscoliCrescere.map((m) => MUSCOLI_CRESCITA[m].toLowerCase()).join(', ')}`,
      r.muscoliMantenere.length && `mantenere ${r.muscoliMantenere.map((m) => MUSCOLI_CRESCITA[m].toLowerCase()).join(', ')}`,
      r.eserciziObiettivo.length && `migliorare in ${r.eserciziObiettivo.map((id) => exMap.get(id)?.name || id).join(' e ')}`,
      r.priorita.length && `insisti su ${r.priorita.map((v) => PRIORITA[v] || v).join(', ')}`,
      r.fattoAltrove.length && `già fatti altrove: ${r.fattoAltrove.map((v) => (FATTO_ALTROVE[v] || v).replace(/ \(.*\)$/, '').toLowerCase()).join(', ')}`,
    ],
    [
      r.sport || 'Sport non indicato (Ultimate)',
      stagione && r.faseStagione,
      campo && r.mesiStagione.length && `gare in ${r.mesiStagione.map((m) => nomeMese(m - 1).slice(0, 3)).join(', ')}`,
      campo && r.giorniCampo.length && `campo ${tre(r.giorniCampo)}`,
      campo && r.giorniPartita.length && `partita ${tre(r.giorniPartita)}`,
    ],
    [
      `${r.giorniSettimana} ${Number(r.giorniSettimana) === 1 ? 'seduta' : 'sedute'} a settimana`,
      `${r.minutiSeduta} minuti`,
      r.giorniDisponibili.length && `palestra ${tre(r.giorniDisponibili)}`,
      r.attrezzatura.length ? `${r.attrezzatura.length} attrezzi su ${Object.keys(ATTREZZI).length}` : 'attrezzi non indicati',
    ],
    [r.esperienzaPalestra || 'Esperienza non indicata', rpe && r.familiaritaRpe && `RPE: ${r.familiaritaRpe}`],
    [
      r.zoneDelicate.length ? `zone delicate: ${r.zoneDelicate.map((v) => ZONE_DELICATE[v] || v).join(', ')}` : 'Nessuna zona delicata',
      evitati && `${evitati} ${evitati === 1 ? 'esercizio da evitare' : 'esercizi da evitare'}`,
    ],
  ];
  const base = { titolo: 'Crea con la guida', tono: 'gym', cima: st.cima || null };

  if (st.passo < RIEPILOGO) {
    const i = st.passo;
    const ultimo = i === RIEPILOGO - 1;
    const blocchi = passi[i]();
    return {
      ...base,
      titolo: PASSI[i][0],
      sotto: `Passo ${i + 1} di ${PASSI.length} · tutto facoltativo`,
      blocchi: [
        { tipo: 'progresso', nome: `Passo ${i + 1} di ${PASSI.length}`, quota: (i + 1) / PASSI.length },
        blocchi.map((b) => (Array.isArray(b) && typeof b[0] === 'string' ? { ...B.testo(b[0]), titolo: b[0], info: [b[1]] } : b)),
      ],
      fondo: [
        B.bottoni(
          i > 0 || st.daRiep ? B.bottone('Indietro', () => vai(st.daRiep && i === 0 ? RIEPILOGO : i - 1, st.daRiep), { icona: 'indietro' }) : null,
          B.principale(st.daRiep ? 'Torna alle risposte' : ultimo ? 'Controlla le risposte' : 'Avanti', () => vai(st.daRiep || ultimo ? RIEPILOGO : i + 1)),
        ),
      ],
    };
  }
  if (st.passo === RIEPILOGO || !st.ris) {
    const manca = [!r.esperienzaPalestra && ['esperienza in palestra', 3], !r.attrezzatura.length && ['attrezzi', 2]].filter(Boolean);
    return {
      ...base,
      blocchi: [
        B.testo('Cinque passi per una bozza da modificare, senza AI. Si parte dal tuo profilo, che cambia solo se salvi le risposte.', 'secondario'),
        manca.length
          ? B.avviso('attenzione', `Non hai indicato: ${manca.map(([x]) => x).join(' e ')}. La bozza sarà più generica.`, {
              tono: 'attenzione',
              bottoni: [B.bottone('Rispondi', () => vai(manca[0][1], true), { piccolo: true })],
            })
          : null,
        B.sezione(
          'Le tue risposte',
          {},
          B.lista(
            PASSI.map(([t, icona], i) => ({
              icona,
              tinta: 'gym',
              titolo: t,
              sotto: unisci(...risposte[i]),
              nome: `Modifica: ${t}`,
              azione: () => vai(i, true),
            })),
          ),
        ),
      ],
      fondo: [B.principale('Mostra la bozza', () => vai(BOZZA))],
    };
  }

  const { draft, spiegazione, correzioni, controlli: ctrl, contesto, volume, avvisiZone, sedute, nonRimesse, sintesi, alternative, contrasti = [] } = st.ris;
  const focus = new Map(sedute.map((s) => [s.id, s.focus]));
  const oggi = dateStr();
  const versione = { id: 'bozza', number: 1, createdAt: oggi, sessions: draft.sessions };
  const cal = occurrences([{ id: 'bozza', name: draft.name, versions: [versione], planPeriods: [{ start: oggi }] }], oggi, addDays(oggi, 6));
  const conflitti = conflittiCalendario({ occs: cal, events: st.eventi, exMap, versioni: new Map([['bozza', versione]]) });
  const daSalvare = [...new Set(st.toccate)].filter((k) => JSON.stringify(r[k]) !== JSON.stringify(profilo[k] ?? (Array.isArray(r[k]) ? [] : '')));
  const cambiaEs = async (pe, si) => {
    const alt = alternativePosto(st.ris, pe.id, { profilo: pb, esercizi });
    const pari = st.ris.meta.equivalenti?.[pe.id];
    const vecchio = exMap.get(pe.exerciseId);
    // prima chi il motore metterebbe in quel posto, poi chi ha la stessa funzione
    const presenti = st.ris.draft.sessions[si].exercises.map((x) => x.exerciseId);
    const simili = alternativePerMotivo({
      ex: vecchio,
      esercizi,
      motivo: 'non-piace',
      attrezzi: r.attrezzatura,
      evita: [...(profilo.eserciziEvitati || []), ...(st.memoria.nonProporre || [])],
      presenti,
      preferiti: st.imp.preferiti || [],
    }).map((x) => x.ex);
    const ex = await scegliAlPosto(ctx, {
      ex: vecchio,
      proposte: [...alt, ...simili],
      escludi: presenti,
      nota: pari ? `Per i criteri dell'app equivale a ${pari.join(', ')}: scegli quello che preferisci.` : null,
    });
    if (!ex) return null;
    const prima = { ris: st.ris, manuali: st.manuali };
    const posto = st.ris.meta.posti[pe.id];
    st.manuali = [
      ...st.manuali.filter((m) => !(m.seduta === si && m.posto === posto)),
      { seduta: si, posto, exerciseId: ex.id, nome: ex.name, libera: !alt.includes(ex) },
    ];
    st.ris = { ...sostituisciInBozza(st.ris, pe.id, ex, { profilo: pb, esercizi }), nonRimesse: [] };
    ctx.avviso(`${ex.name} al posto di ${vecchio.name}`, {
      fn: () => {
        Object.assign(st, prima);
        return ctx.render();
      },
    });
    return ctx.render();
  };
  return {
    ...base,
    titolo: 'La tua bozza',
    fondo: [
      B.bottoni(
        B.bottone(
          'Modifica',
          () => {
            apriBozza(st.ris);
            ctx.vai('#/schede/nuova');
          },
          { icona: 'matita', nome: 'Modifica la bozza prima di salvarla' },
        ),
        B.principale('Salva', () => salvaNuova(ctx, draft), { nome: 'Salva la scheda' }),
      ),
    ],
    blocchi: [
      B.scheda(sintesi.map((t) => B.testo(t, 'corpo'))),
      contrasti.length
        ? B.apribile('Obiettivi che si toccano', { sotto: contrasti.map((c) => NOMI_CONTRASTI[c.id]).join(', ') }, B.punti(contrasti.map((c) => c.testo)))
        : null,
      conflitti.length
        ? B.avviso(
            'attenzione',
            `Da verificare nella prima settimana. ${conflitti
              .slice(0, 3)
              .map((c) => c.testo)
              .join(' ')}`,
            { tono: 'attenzione' },
          )
        : null,
      B.testo('Non è ancora salvata. Le due frecce cambiano un esercizio; con «Modifica» scegli anche serie, giorni e nome.', 'secondario'),
      B.lista({ icona: 'indietro', titolo: 'Cambia le risposte', freccia: false, azione: () => vai(RIEPILOGO) }),
      draft.sessions.map((s, si) => {
        const occ = cal.find((o) => o.sessionId === s.id);
        return B.sezione(
          s.name,
          {},
          B.testo(
            unisci(
              s.weekdays?.length ? formatDate(occ?.date || oggi, { weekday: true }) : 'senza giorno',
              `≈\u00a0${durataSeduta(s, exMap, st.tempi).minuti}\u00a0min`,
              focus.get(s.id),
            ),
            'secondario',
          ),
          B.lista(
            s.exercises.map((pe) => {
              const ex = exMap.get(pe.exerciseId);
              const mia = st.manuali.some((m) => m.seduta === si && m.exerciseId === pe.exerciseId);
              return {
                id: pe.id,
                mini: miniatura(ex),
                titolo: ex?.name || pe.exerciseId,
                sotto: unisci(describePlan(pe, ex?.measure), mia ? 'scelto da te' : null),
                azione: ex ? () => infoEsercizio(ctx, ex) : null,
                freccia: false,
                ...(ex ? { comando2: { icona: 'scambia', nome: `Cambia ${ex.name}`, azione: () => cambiaEs(pe, si) } } : {}),
              };
            }),
          ),
        );
      }),
      { ...B.testo('Durata stimata'), titolo: 'Durata stimata', info: [st.tempi.nota, NOTA_DURATA].filter(Boolean) },
      st.manuali.length
        ? B.testo(
            `Le tue sostituzioni (${st.manuali.length}) restano anche se chiedi altri esercizi o cambi una risposta.${nonRimesse?.length ? ` Non più applicabili: ${nonRimesse.join(', ')}.` : ''}`,
          )
        : null,
      B.bottoni(
        B.bottone(
          'Altri esercizi',
          () => {
            st.variante += 1;
            genera();
            ctx.avviso('Altri esercizi, stessa struttura');
            ctx.render();
          },
          { icona: 'ripristina' },
        ),
        st.manuali.length
          ? B.bottone('Togli le mie scelte', () => {
              st.manuali = [];
              genera();
              ctx.render();
            })
          : null,
      ),
      alternative.length
        ? B.sezione(
            'Altre strutture',
            {
              info: "A parità di serie una distribuzione vale l'altra per i muscoli: si confrontano tempo, copertura, partite, continuità e che cosa perdi se salti una seduta. L'ordine è una scelta dell'app.",
            },
            B.lista(
              alternative.map((a) => ({
                id: a.id,
                titolo: a.nome,
                sotto: a.differenza,
                valore: 'Usa',
                nome: `Usa questa struttura: ${a.nome}`,
                azione: () => {
                  st.struttura = a.id;
                  ctx.avviso(`Struttura: ${a.nome}`);
                  return vai(BOZZA);
                },
              })),
            ),
          )
        : null,
      B.apribile(
        'Perché così',
        {},
        B.punti(spiegazione),
        correzioni.length ? [B.testo('Correzioni automatiche', 'titoletto'), B.punti(correzioni)] : null,
        B.testo(
          "Modelli di seduta, ordine dei criteri e distribuzione sono scelte dell'app basate sui documenti di partenza, non una scheda personale definitiva: controlla, cambia e decidi tu.",
        ),
      ),
      B.apribile(
        'Volume per muscolo',
        { sotto: 'Serie previste su serie di riferimento' },
        B.lista(
          volume.map((v) => ({
            titolo: v.nome,
            sotto: v.perche,
            valore: `${String(v.previsto).replace('.', ',')} su ${v.obiettivo} ${v.mancano > 0 ? '▲' : '✓'}`,
          })),
        ),
        B.testo(
          'Serie equivalenti stimate a settimana; quelle in cui il muscolo lavora solo in parte contano metà. ✓ raggiunto, ▲ sotto il riferimento: è un minimo orientativo, non un obbligo, e non tiene conto del lavoro in campo.',
        ),
      ),
      B.apribile(
        'Riepilogo dei dati',
        { sotto: 'Che cosa ha usato la bozza e da dove viene' },
        B.lista(
          contesto.map((d) => ({ titolo: d.etichetta, sotto: `${Array.isArray(d.valore) ? tre(d.valore) : d.valore} · ${ORIGINE[d.origine] || d.origine}` })),
        ),
        daSalvare.length
          ? B.bottone(
              `Salva le risposte nel profilo (${daSalvare.length})`,
              async () => {
                const { fields } = await repo.saveProfile(Object.fromEntries(daSalvare.map((k) => [k, r[k]])));
                Object.assign(profilo, fields);
                st.toccate = [];
                ctx.avviso('Risposte salvate nel profilo');
                ctx.render();
              },
              { icona: 'profilo' },
            )
          : null,
      ),
      avvisiZone.length
        ? B.sezione(
            'Zone delicate',
            { info: "Segnalazione, non un divieto né una diagnosi: puoi cambiare l'esercizio qui sopra o tenerlo." },
            B.lista(
              avvisiZone.map((a) => ({
                icona: 'attenzione',
                tinta: 'torneo',
                titolo: a.esercizio,
                sotto: `${a.seduta} · carica: ${a.zone.join(', ')}${a.piuFacili.length ? ` · più semplici: ${a.piuFacili.join(', ')}` : ''}`,
              })),
            ),
          )
        : null,
      B.sezione('Controlli', {}, controlli(ctx, ctrl, {})),
    ],
  };
}
