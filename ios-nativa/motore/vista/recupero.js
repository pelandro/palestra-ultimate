// Diario del recupero e numeri dell'orologio: solo descrizione, mai un punteggio.
import { CAMPI_RECUPERO, MAX_NOTA_RECUPERO, recoverySummary } from '../../../public/js/core/recupero.js';
import { confrontoRecupero, ultimoAggiornamento, testoGiorno, METRICHE, serieMetrica, riferimentoPersonale } from '../../../public/js/core/garmin.js';
import { serieInsieme } from '../../../public/js/core/insieme.js';
import { formatDate, formatShort, dateStr, addDays, capitalize } from '../../../public/js/core/dates.js';
import { kgFmt } from '../../../public/js/core/calc.js';
import { p } from '../../../public/js/core/parametri.js';
import { unisci, vai } from './base.js';

const BREVE = { sonno: 'Sonno', stanchezza: 'Stanchezza', indolenzimento: 'Indolenzimento', recupero: 'Recupero' };
const inRiga = (r, scala = '/5') =>
  CAMPI_RECUPERO.filter((c) => r[c.key] != null)
    .map((c) => `${BREVE[c.key]} ${r[c.key]}${scala}`)
    .join(' · ');
const vivo = (data, d) => (data.recovery || []).find((r) => r.date === d && !r.deletedAt) || null;
const orologioDi = (data, d) => testoGiorno((data.garmin || []).find((g) => g.date === d)) || null;
const diario = (d) => ({ tipo: 'diario', data: d });
const fmtN = (v, dec = 0) => String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',');

export function rigaRecuperoGiorno(data, d) {
  const r = vivo(data, d);
  const orologio = orologioDi(data, d);
  const sensazioni = r ? inRiga(r, '') || 'Solo una nota' : null;
  return {
    id: `rec-${d}`,
    icona: 'cuore',
    tinta: 'cuore',
    titolo: sensazioni || (d === dateStr() ? 'Come stai oggi?' : 'Come stavi?'),
    sotto: [orologio, sensazioni ? null : 'Tocca per scrivere le tue sensazioni'].filter(Boolean).join('\n') || null,
    azione: diario(d),
  };
}

// Oggi: l'invito (si può rimandare: `nascostoIl` è il giorno del «Non oggi») oppure ciò che si è scritto.
export function recuperoOggi(data, nascostoIl) {
  if (data.settings.recoveryPrompt === false) return null;
  const oggi = dateStr();
  const r = vivo(data, oggi);
  const orologio = orologioDi(data, oggi);
  if (r)
    return {
      invito: false,
      riga: {
        id: 'recupero-oggi',
        icona: 'cuore',
        tinta: 'cuore',
        titolo: 'Recupero di oggi',
        sotto: unisci(inRiga(r) || 'Solo una nota', orologio ? `Orologio: ${orologio}` : null),
        azione: diario(oggi),
      },
    };
  if (nascostoIl === oggi) return null;
  return { invito: true, riga: { id: 'recupero-oggi', icona: 'cuore', tinta: 'cuore', titolo: 'Come stai oggi?', azione: diario(oggi) } };
}

export async function foglioRecupero(repo, d) {
  const cur = await repo.getRecovery(d);
  return {
    data: d,
    titolo: d === dateStr() ? 'Come stai oggi?' : formatDate(d),
    esiste: !!cur,
    nota: cur?.note || '',
    notaMax: MAX_NOTA_RECUPERO,
    campi: CAMPI_RECUPERO.map((c) => ({ id: c.key, nome: c.label, min: c.min.toLowerCase(), max: c.max.toLowerCase(), valore: cur?.[c.key] ?? null })),
    orologio: testoGiorno((await repo.listGarminGiorni()).find((g) => g.date === d)) || null,
  };
}

const SEGNO = { 'in-linea': '=', 'piu-alta': '↑', 'piu-bassa': '↓' };
const ESITO = { 'in-linea': 'In linea', 'piu-alta': 'Più alta', 'piu-bassa': 'Più bassa' };
const ICONE = { riposo: ['cuore', 'cuore'], hrv: ['progressi', 'test'], sonno: ['luna', 'riposo'], stress: ['fiamma', 'torneo'], bb: ['fulmine', 'gym'] };

// Una riga di «Tutto insieme» a parole: quanti giorni, da dove a dove, il più alto. Descrive una misura alla volta: mai una relazione tra due.
function descritta(r, giorni) {
  const v = r.valori.map((x, i) => ({ d: giorni[i], n: r.tipo === 'barre' ? (x?.totale > 0 ? x.totale : null) : x })).filter((x) => x.n != null);
  const n = (x) => fmtN(x, r.dec);
  const max = v.reduce((a, x) => (x.n > a.n ? x : a));
  const min = v.reduce((a, x) => (x.n < a.n ? x : a));
  const media = v.reduce((a, x) => a + x.n, 0) / v.length;
  return {
    alto: n(max.n),
    basso: r.tipo === 'barre' ? '0' : n(min.n),
    frase: `${v.length === 1 ? 'Un giorno' : `${v.length} giorni`} con il dato, in media ${n(media)}${r.unita ? ` ${r.unita}` : ''}. ${max.n === min.n ? 'Sempre uguale.' : `Il più alto ${n(max.n)} (${formatShort(max.d)}), il più basso ${n(min.n)} (${formatShort(min.d)}).`}`,
  };
}

export async function schermataRecupero(repo, { giorni = 30 } = {}) {
  const [recovery, garmin, workouts, events] = await Promise.all([repo.listRecovery(), repo.listGarminGiorni(), repo.listWorkouts(), repo.listEvents()]);
  const oggi = dateStr();
  const da = addDays(oggi, -(giorni - 1));
  const rs = recovery.filter((r) => r.date >= da && r.date <= oggi).sort((x, y) => x.date.localeCompare(y.date));
  const sum = rs.length ? recoverySummary(rs, da, oggi) : null;
  const recenti = p('garmin.giorniRecenti');
  const conf = new Map(garmin.length ? confrontoRecupero(garmin, oggi).map((c) => [c.id, c]) : []);
  const orologio = garmin.length
    ? METRICHE.map((m) => {
        const c = conf.get(m.id);
        const punti = serieMetrica(garmin, m.id, da, oggi).map((x) => ({ data: x.date, etichetta: formatShort(x.date), y: Math.round(x.y * 10) / 10 }));
        const rif = riferimentoPersonale(garmin, m.id, oggi);
        const noto = c && c.stato !== 'pochi-dati';
        return {
          id: m.id,
          nome: m.nome,
          unita: m.unita || '',
          icona: ICONE[m.id]?.[0] || 'polso',
          tinta: ICONE[m.id]?.[1] || 'ultimate',
          decimali: m.dec || 0,
          valore: noto ? `${fmtN(c.mediaRecente, m.dec)}${m.unita ? ` ${m.unita}` : ''}` : null,
          sotto: !noto
            ? c?.recenti
              ? `${c.recenti} ${c.recenti === 1 ? 'giorno' : 'giorni'} su ${recenti}: ne servono almeno ${p('garmin.minimoRecenti')}`
              : 'Nessun dato recente'
            : c.stato === 'senza-confronto'
              ? `Per il confronto ne servono almeno ${p('garmin.minimoBase')} precedenti (finora ${c.base})`
              : `${SEGNO[c.esito]} ${ESITO[c.esito]} · media ${fmtN(c.mediaBase, m.dec)}`,
          punti,
          riferimento: rif ? { media: rif.media, da: rif.da, a: rif.a } : null,
          nota:
            punti.length < 3
              ? `Servono almeno 3 giorni con il dato nel periodo per mostrare un grafico (finora ${punti.length}).`
              : rif
                ? `La fascia è la tua variazione abituale, dai ${rif.giorni} giorni prima degli ultimi ${recenti}.`
                : `Per la tua media servono almeno ${p('garmin.minimoBase')} giorni precedenti con il dato.`,
        };
      })
    : [];
  const ins = serieInsieme({ workouts, events, garmin, from: da, to: oggi });
  const date = [...new Set([...rs.map((r) => r.date), ...garmin.filter((g) => g.date >= da).map((g) => g.date)])]
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 14);
  const aggiornato = ultimoAggiornamento(garmin);
  return {
    giorni,
    sensazioni: sum
      ? {
          quando: `${sum.giorni} ${sum.giorni === 1 ? 'giorno' : 'giorni'}`,
          legenda: `${CAMPI_RECUPERO.map((c) => `${c.label}: 1 = ${c.min.toLowerCase()}, 5 = ${c.max.toLowerCase()}`).join('. ')}.`,
          voci: CAMPI_RECUPERO.filter((c) => sum[c.key].giorni).map((c) => ({
            id: c.key,
            nome: BREVE[c.key],
            media: kgFmt(sum[c.key].media),
            valori: rs.map((r) => r[c.key]).filter((v) => v != null),
          })),
        }
      : null,
    orologio,
    giorniRecenti: recenti,
    giorniBase: p('garmin.giorniBase'),
    aggiornato: aggiornato ? formatDate(aggiornato.slice(0, 10)) : null,
    insieme:
      ins.conDati >= 2 ? { giorni: ins.giorni, righe: ins.righe.map((r) => ({ ...r, tinta: ICONE[r.id]?.[1] || 'gym', ...descritta(r, ins.giorni) })) } : null,
    perGiorno: date.map((d) => {
      const r = vivo({ recovery }, d);
      return {
        data: d,
        titolo: capitalize(formatDate(d, { weekday: true })),
        sensazioni: r ? inRiga(r, '') || 'Solo una nota' : null,
        orologio: orologioDi({ garmin }, d),
      };
    }),
  };
}

// Le righe di Progressi → Riepilogo.
export function righeRecupero(data, da, a) {
  const rs = (data.recovery || []).filter((r) => !r.deletedAt && r.date >= da && r.date <= a);
  const out = [];
  if (rs.length) {
    const sum = recoverySummary(rs, da, a);
    out.push({
      id: 'sensazioni',
      icona: 'cuore',
      tinta: 'cuore',
      titolo: 'Le tue sensazioni',
      azione: vai('#/progressi/recupero'),
      sotto:
        CAMPI_RECUPERO.filter((c) => sum[c.key].giorni)
          .map((c) => `${BREVE[c.key]} ${kgFmt(sum[c.key].media)}`)
          .join(' · ') || 'Solo note',
    });
  }
  if (data.garmin?.length) {
    const conf = confrontoRecupero(data.garmin, dateStr()).filter((c) => c.stato === 'confronto');
    const fuori = conf.filter((c) => c.esito !== 'in-linea');
    out.push({
      id: 'orologio',
      icona: 'polso',
      tinta: 'ultimate',
      titolo: "Dall'orologio",
      azione: vai('#/progressi/recupero'),
      sotto: !conf.length
        ? 'Ancora pochi giorni per un confronto con la tua media'
        : fuori.length
          ? fuori.map((c) => `${c.nome}: ${ESITO[c.esito].toLowerCase()} della tua media`).join(' · ')
          : 'Ultimi giorni in linea con la tua media',
    });
  }
  return out;
}
