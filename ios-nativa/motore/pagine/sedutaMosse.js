// Le mosse della seduta (segnare una serie, recupero, salvataggio) senza schermata: le usano la pagina della seduta e i pulsanti della
// schermata di blocco. Le regole sono quelle di public/js/core: qui c'è solo l'ordine in cui si applicano.
import { updateSet, autoBodyweightPatch, propagateLoad, visibleSets, elapsedMs } from '../../../public/js/core/workout.js';
import { unitaSerie, unitaDi, unitaFatta, testoCoppia } from '../../../public/js/core/lati.js';
import { sequenzaSerie, recuperoDelGiro } from '../../../public/js/core/superset.js';
import { serieDaFare, postoSerie, statoBlocco } from '../../../public/js/core/schermoBlocco.js';
import { unitaLasciata } from '../../../public/js/core/tempoRimasto.js';
import { workoutRecords } from '../../../public/js/core/tendenze.js';
import { passoPer } from '../../../public/js/core/carichi.js';
import { usaDischi, dischiPerLato, testoDischi, normalizzaDischi, BARRA_PREDEFINITA, DISCHI_PREDEFINITI } from '../../../public/js/core/dischi.js';
import { elencaMovimenti } from '../movimento/record.js';
import { creaEmergenza } from '../../../public/js/ui/emergenza.js';
import { setText } from '../../../public/js/ui/comuni.js';

export const adesso = () => new Date().toISOString();
// La copia d'emergenza: un file dell'app, fuori dall'archivio che non risponde.
export const emergenza = creaEmergenza({
  getItem: () => globalThis.__daParte?.() ?? null,
  setItem: (k, v) => {
    if (!globalThis.__mettiDaParte?.(v)) throw new Error('niente copia');
  },
  removeItem: () => {
    globalThis.__mettiDaParte?.('');
  },
});

export function valoriSerie(e, u) {
  const t = u.coppia ? testoCoppia(u, (r) => setText({ ...r, side: null }, e.measure)) : setText(u.righe[0], e.measure);
  return t.includes('—') ? null : t;
}

export async function carica(repo, id) {
  let w = await repo.getWorkout(id);
  const copia = emergenza.leggi();
  const daCopia = !!(w && copia && copia.seduta.id === id && !(w.updatedAt >= copia.salvataIl));
  if (daCopia) w = copia.seduta;
  if (!w) return null;
  const [esercizi, tutte, settings, profilo, tempi, velocita, movimenti] = await Promise.all([
    repo.listExercises({ withArchived: true }),
    repo.listWorkouts(),
    repo.getSettings(),
    repo.getProfile(),
    repo.tempi(),
    repo.listVelocita(),
    elencaMovimenti(repo),
  ]);
  const dischi = normalizzaDischi(settings.dischiKg);
  const S = {
    repo,
    w,
    daCopia,
    exMap: new Map(esercizi.map((e) => [e.id, e])),
    altre: tutte.filter((x) => x.id !== id),
    settings,
    profilo,
    tempi,
    velocita,
    movimenti,
    corpoKg: Number(profilo.pesoKg) || null,
    barraKg: Number(settings.barraKg) > 0 ? Number(settings.barraKg) : BARRA_PREDEFINITA,
    dischiKg: dischi.length ? dischi : DISCHI_PREDEFINITI,
    scala: settings.effort === 'rir' ? 'rir' : 'rpe',
    record: new Set(),
    coda: Promise.resolve(),
    errore: null,
  };
  S.attiva = w.status === 'in_corso' ? serieDaFare(w) : null;
  return S;
}
export const viva = (S) => S.w.status === 'in_corso';

// Scritture in coda: vince l'ordine dei tocchi. Restituisce vero solo se il disco ha risposto.
export function salva(S) {
  const foto = S.w;
  S.coda = S.coda
    .then(() => S.repo.saveWorkout(foto))
    .then(
      (r) => {
        S.w = { ...S.w, updatedAt: r.updatedAt };
        S.errore = null;
        emergenza.togli(foto.id);
        return true;
      },
      () => {
        S.errore = { copiata: emergenza.salva(foto, adesso()) };
        return false;
      },
    );
  return S.coda;
}
export function muta(S, eid, fn) {
  S.w = { ...S.w, entries: S.w.entries.map((e) => (e.id === eid ? fn(e) : e)) };
  return salva(S);
}
export const esercizio = (S, eid) => S.w.entries.find((e) => e.id === eid);
export const conEsercizio = (S, id) => S.altre.filter((x) => x.entries?.some((e) => e.exerciseId === id));

// ---- recupero: si salva la fine prevista, il conto si fa dagli orari
export function avviaRecupero(S, sec) {
  S.w = { ...S.w, rest: { endsAt: new Date(Date.now() + sec * 1000).toISOString(), durationSec: sec } };
  return salva(S);
}
export function spostaRecupero(S, d) {
  if (!S.w.rest) return null;
  S.w = { ...S.w, rest: { ...S.w.rest, endsAt: new Date(Date.parse(S.w.rest.endsAt) + d * 1000).toISOString() } };
  return salva(S);
}
export function fermaRecupero(S) {
  if (!S.w.rest) return null;
  S.w = { ...S.w, rest: null };
  return salva(S);
}

export function prossima(S) {
  const posto = postoSerie(S.w, S.attiva);
  if (!posto) return null;
  const { e, u, serie } = posto;
  const r = usaDischi(S.exMap.get(e.exerciseId)) ? dischiPerLato(Number(u.righe[0].load), { barraKg: S.barraKg, dischi: S.dischiKg }) : null;
  return { esercizio: e.id, nome: e.exerciseName, serie, valori: valoriSerie(e, u), dischi: r ? testoDischi(r) : null };
}
// Che cosa mostrare sulla schermata di blocco e quando avvisare: una descrizione sola, la applica l'app.
export function fuoriDallApp(S) {
  const acceso = S.settings.recuperoBloccoSchermo !== false;
  const n = prossima(S);
  const r = viva(S) ? S.w.rest : null;
  return {
    viva: viva(S) ? { id: S.w.id, nome: S.w.name, fine: r ? Date.parse(r.endsAt) : null, durata: r?.durationSec || null, suono: !!S.settings.restSound } : null, // per la striscia sopra la barra delle schede
    blocco: acceso && viva(S) ? { ...statoBlocco(S.w, { adesso: Date.now(), attiva: S.attiva, valori: valoriSerie }), id: S.w.id } : {},
    avviso:
      S.settings.avvisoRecupero && r ? { fine: Date.parse(r.endsAt), testo: n ? `Poi: ${[n.nome, n.valori || n.serie].join(' · ')}` : 'Tocca a te.' } : {},
  };
}

// Una serie conclusa: una riga, oppure Dx e Sx insieme. Restituisce ciò che la schermata deve dire, o null se era già fatta.
export function segnaFatta(S, eid, uid) {
  const e = esercizio(S, eid);
  const u = e && unitaDi(e, uid);
  if (!u || unitaFatta(u)) return null;
  const in_corso = viva(S);
  const s = u.righe[0];
  const ultima = u.righe[u.righe.length - 1];
  const prima = S.w.rest;
  const passo = passoPer(S.exMap.get(e.exerciseId), S.settings);
  const numero =
    unitaSerie(e)
      .filter((x) => !x.warmup)
      .findIndex((x) => x.id === u.id) + 1;
  // sedute vecchie, un lato per riga: la successiva propone l'altro lato
  const lato = e.laterality === 'unilaterale' && !u.coppia && s.side ? (s.side === 'dx' ? 'sx' : 'dx') : null;
  let x = u.righe.reduce(
    (acc, r) =>
      propagateLoad(
        updateSet(
          acc,
          r.id,
          {
            done: true,
            ...autoBodyweightPatch(
              acc,
              acc.sets.find((z) => z.id === r.id),
              S.corpoKg,
            ),
          },
          adesso(),
        ),
        r.id,
        { passo },
      ),
    e,
  );
  if (lato) {
    const dopo = visibleSets(x).find((z) => !z.done);
    if (dopo && !dopo.side) x = updateSet(x, dopo.id, { side: lato }, adesso());
  }
  S.w = { ...S.w, entries: S.w.entries.map((z) => (z.id === e.id ? x : z)) };
  S.attiva = in_corso ? serieDaFare(S.w) : null; // a seduta chiusa si corregge soltanto: niente serie dopo, niente recupero
  const lavoro = unitaSerie(x).filter((z) => !z.warmup);
  const ids = u.righe.map((r) => r.id);
  // la fatica si chiede alla fine delle serie pesanti: è quella che decide se salire
  S.chiediSforzo =
    !u.warmup &&
    !s.leggera &&
    e.measure === 'kg_reps' &&
    e.plan?.rpe != null &&
    lavoro.filter((z) => !z.righe[0].leggera).every((z) => unitaFatta(z) || unitaLasciata(z)) &&
    u.righe.every((r) => r.rpe == null && r.rir == null)
      ? { eid: e.id, ids }
      : null;
  S.ultima = u.warmup ? null : { eid: e.id, ids };
  let record = null;
  if (!u.warmup && !S.record.has(e.exerciseId)) {
    record = workoutRecords(conEsercizio(S, e.exerciseId).concat([S.w]), S.w).find((r) => r.exerciseId === e.exerciseId) || null;
    if (record) S.record.add(e.exerciseId);
  }
  const fineGiro = sequenzaSerie(S.w.entries).find((z) => z.setId === ultima.id)?.fineGiro !== false;
  if (S.settings.restAuto && S.attiva && !u.warmup && fineGiro) {
    const sec = recuperoDelGiro(S.w.entries, e.id, ultima.id, S.settings.restDefaultSec || 90);
    S.timerChiuso = false;
    S.w = { ...S.w, rest: { endsAt: new Date(Date.now() + sec * 1000).toISOString(), durationSec: sec } };
  } else if (!S.attiva && S.w.rest) S.w = { ...S.w, rest: null };
  const rest = S.w.rest && S.w.rest !== prima ? S.w.rest : null;
  const finito = lavoro.every((z) => unitaFatta(z) || unitaLasciata(z));
  const testo = u.warmup ? 'Riscaldamento fatto' : `Serie ${numero} fatta`;
  S.annulla = {
    testo,
    fino: Date.now() + 5000,
    nelTimer: !!rest,
    finale: !S.attiva,
    fn: () => {
      S.chiediSforzo = null;
      S.ultima = null;
      S.annulla = null;
      S.w = {
        ...S.w,
        entries: S.w.entries.map((z) => (z.id === e.id ? ids.reduce((acc, id) => updateSet(acc, id, { done: false }, adesso()), z) : z)),
        rest: rest && S.w.rest?.endsAt === rest.endsAt ? null : S.w.rest,
      };
      S.attiva = s.id;
      return salva(S);
    },
  };
  const salvata = salva(S);
  return { testo: finito && !u.warmup ? `${testo}: esercizio completato` : testo, finito, record, rest, salvata, tutte: !S.attiva };
}
export const elapsed = (S) => elapsedMs(S.w, Date.now());
