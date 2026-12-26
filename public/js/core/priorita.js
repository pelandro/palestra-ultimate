// Obiettivi veri (0.64): i muscoli da far crescere e quelli da mantenere. Il riferimento per muscolo lo calcola obiettivi.js e la
// scheda la riempie generatore.js; qui si dice a parole che cosa la scelta sposta (più serie qui, meno là, stesso tempo) e dove due
// obiettivi si danno fastidio, con ciò che l'app ha fatto o ciò che puoi fare tu. Scelte applicate, mai promesse di risultato. Dati puri.
import { MUSCOLI_CRESCITA } from './profile.js';
import { sportDiCampo } from './obiettivi.js';
import { muscoliDi } from './muscoli.js';
import { GIORNI_NOMI } from './dates.js';
import { p } from './parametri.js';

const GAMBE = new Set(['quadricipiti', 'glutei', 'ischiocrurali', 'polpacci']);
const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const nome = (m) => (MUSCOLI_CRESCITA[m] || m).toLowerCase();
export const elenca = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${/^e/i.test(xs[xs.length - 1]) ? 'ed' : 'e'} ${xs[xs.length - 1]}` : xs[0] || '');
const giorno = (d) => GIORNI_NOMI[d - 1];

// Che cosa cambia rispetto alla stessa scheda senza la scelta: {piu, meno: [{muscolo, da, a}], testo}. `con` e `senza`: serie per muscolo.
export function scambioVolume(ctx, con, senza) {
  if (!ctx.crescere.length && !ctx.mantenere.length) return null;
  const righe = Object.keys({ ...senza, ...con }).map((m) => ({ muscolo: m, da: senza[m] || 0, a: con[m] || 0 })).filter((x) => x.a !== x.da);
  const ordina = (xs) => xs.sort((a, b) => Math.abs(b.a - b.da) - Math.abs(a.a - a.da));
  const piu = ordina(righe.filter((x) => x.a > x.da && ctx.crescere.includes(x.muscolo)));
  const meno = ordina(righe.filter((x) => x.a < x.da));
  const dire = (xs) => elenca(xs.map((x) => `${NOMI[x.muscolo] || x.muscolo} da ${num(x.da)} a ${num(x.a)} serie`));
  const primo = piu.length ? `${maiuscola(dire(piu))} a settimana.` : ctx.crescere.length ? `${maiuscola(elenca(ctx.crescere.map(nome)))}: nel tempo che hai non entrano altre serie, la scheda resta com'è.` : '';
  const secondo = meno.length ? `In cambio ${dire(meno)}.` : piu.length ? 'Il resto non cambia.' : '';
  return { piu, meno, testo: [primo, secondo].filter(Boolean).join(' ') };
}
const NOMI = { ...Object.fromEntries(Object.entries(MUSCOLI_CRESCITA).map(([k, v]) => [k, v.toLowerCase()])), core: 'addome e tronco', adduttori: 'adduttori', avambracci: 'avambracci', lombari: 'lombari', trapezi: 'trapezi', tibiali: 'tibiali' };
const maiuscola = (t) => t.replace(/^./, (x) => x.toUpperCase());

export const NOMI_CONTRASTI = { pausa: 'pausa', stagione: 'stagione', 'gambe-campo': 'gambe e campo', 'gambe-veloci': 'crescita e velocità', tempo: 'tempo', limiti: 'serie per seduta' };

// Obiettivi che si danno fastidio: [{id, testo}] in ordine di importanza. `sessions`: sedute della bozza con i giorni; `volume`: righe di
// confrontoVolume; `prova(minuti)` (facoltativa): serie dei muscoli scelti con più tempo, provate davvero e non stimate.
export function contrasti(ctx, { sessions, exMap, volume, prova = null }) {
  const out = [];
  if (!ctx.crescere.length) return out;
  const nomi = elenca(ctx.crescere.map(nome));
  const campo = sportDiCampo(ctx.sport);
  if (ctx.stagione === 'pausa') return [{ id: 'pausa', testo: `Sei in pausa o recupero: ${nomi} per ora si mantengono e basta. Quando riprendi cambia la fase e la scheda può farli crescere.` }];
  if (ctx.stagione === 'in') out.push({ id: 'stagione', testo: `In stagione gli altri muscoli restano al mantenimento. Per ${nomi} si punta a ${p('dose.ipertrofiaMin')} serie, il minimo per crescere: le partite chiedono già molto.` });

  const gambe = ctx.crescere.filter((m) => GAMBE.has(m));
  const occupati = [...new Set([...ctx.campo, ...ctx.partite])];
  if (campo && gambe.length && occupati.length) {
    const serie = (s) => s.exercises.reduce((t, pe) => t + (muscoliDi(exMap.get(pe.exerciseId)).diretti.some((m) => gambe.includes(m)) ? pe.sets : 0), 0);
    const piene = sessions.filter((s) => s.weekdays?.length && serie(s) >= p('priorita.serieGambeCariche'));
    const vicine = piene.filter((s) => occupati.includes((s.weekdays[0] % GIORNI_NOMI.length) + 1) || occupati.includes(s.weekdays[0]));
    if (vicine.length) {
      const s = vicine[0]; const dopo = (s.weekdays[0] % GIORNI_NOMI.length) + 1;
      out.push({ id: 'gambe-campo', testo: `Più gambe e campo da freschi: ${giorno(s.weekdays[0])} hai ${serie(s)} serie per ${elenca(gambe.map(nome))} e ${occupati.includes(s.weekdays[0]) ? 'lo stesso giorno' : giorno(dopo)} sei in campo. Con i giorni indicati non si evita: se senti le gambe pesanti, sposta la seduta o togli una serie lì.` });
    } else if (piene.length) out.push({ id: 'gambe-campo', testo: `Più gambe e campo da freschi: le sedute con più serie per ${elenca(gambe.map(nome))} sono di ${elenca(piene.map((s) => giorno(s.weekdays[0])))}, mai il giorno del campo o quello prima.` });
  }
  const veloci = ctx.priorita.filter((k) => ['velocita', 'potenza', 'frenata'].includes(k));
  if (gambe.length && (veloci.length || ctx.primario === 'atletismo')) out.push({ id: 'gambe-veloci', testo: 'Gambe che crescono e gambe veloci: salti, potenza e sprint restano all\'inizio, da freschi; le serie in più vengono dopo.' });

  const corti = volume.filter((v) => v.crescere && v.mancano >= p('priorita.mancaMinSerie'));
  if (corti.length && ctx.minuti) {
    const quanto = elenca(corti.map((v) => `${v.nome.toLowerCase()} ${num(v.previsto)} serie su ${num(v.obiettivo)}`));
    const piu = ctx.minuti + p('priorita.minutiProva');
    const con = prova?.(piu);
    const utile = con && corti.some((v) => (con[v.muscolo] || 0) > v.previsto);
    out.push({ id: 'tempo', testo: `Con ${ctx.sedute} ${ctx.sedute === 1 ? 'seduta' : 'sedute'} da ${ctx.minuti} minuti: ${quanto}. ${utile ? `Con ${piu} minuti arriveresti a ${elenca(corti.map((v) => `${num(Math.min(con[v.muscolo] || 0, v.obiettivo))}`))}.` : 'Qualche minuto in più non basta: servirebbe un\'altra seduta.'} Anche così si cresce, più piano.` });
  } else if (corti.length) out.push({ id: 'limiti', testo: `${elenca(corti.map((v) => `${v.nome}: ${num(v.previsto)} serie su ${num(v.obiettivo)}`))}. Di più non entra senza troppe serie nella stessa seduta: servirebbe un'altra seduta.` });
  return out;
}
