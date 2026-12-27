// I dati dei grafici: come si disegnano lo decide SwiftUI (Swift Charts). I testi per VoiceOver arrivano già pronti.
import { kgFmt } from '../../../public/js/core/calc.js';
const giorniDiversi = (p) => new Set(p.map((x) => x.data)).size;

// punti: [{ data, etichetta, y, dettaglio }] in ordine; null con meno di 3 giorni diversi
export function linea(punti, { unita = '', tinta = 'g-palestra', sommario = null, riferimento = null, nome = '', dec = 1 } = {}) {
  if (giorniDiversi(punti) < 3) return null;
  return {
    tipo: 'grafico',
    genere: 'linea',
    punti,
    unita,
    tinta,
    sommario,
    riferimento,
    dec,
    nome: `${nome}: da ${kgFmt(punti[0].y)} a ${kgFmt(punti[punti.length - 1].y)} ${unita} in ${punti.length} misure`,
  };
}
export function variazione(p, unita = '') {
  if (p.length < 2) return null;
  const a = p[0].y;
  const b = p[p.length - 1].y;
  const d = Math.round((b - a) * 100) / 100;
  return {
    nome: 'Dalla prima misura',
    valore: d === 0 ? '0' : `${d > 0 ? '+' : '−'}${kgFmt(Math.abs(d))}`,
    unita,
    sotto: `da ${kgFmt(a)} a ${kgFmt(b)}${unita ? ` ${unita}` : ''}`,
  };
}
// barre e pallini: punti [{ etichetta, sotto, palestra, fuori, previste, dettaglio }]
export const barre = (punti, { unita = '', sommario = null, media = null, nome = '', legenda = [] } = {}) => ({
  tipo: 'grafico',
  genere: 'barre',
  punti,
  unita,
  sommario,
  mediaNome: media,
  nome,
  legenda,
});
export const striscia = (punti, o = {}) => ({ ...barre(punti, o), genere: 'striscia' });
// righe: [{ nome, valore, testo, sotto, previsto }]
export const orizzontali = (righe, nome) => ({ tipo: 'grafico', genere: 'orizzontali', righe2: righe, nome });
export const insieme = (giorni, righe, nome) => ({
  tipo: 'grafico',
  genere: 'insieme',
  giorni,
  serie: righe.map((r) => ({
    id: r.id,
    nome: r.nome,
    unita: r.unita,
    dec: r.dec,
    genere: r.tipo,
    tinta: r.tinta || null,
    alto: r.alto ?? null,
    basso: r.basso ?? null,
    frase: r.frase || null,
    valori: r.valori.map((v) =>
      v == null ? { vuoto: true } : r.tipo === 'barre' ? { palestra: v.gym, fuori: v.sport - v.stimato, stimato: v.stimato, totale: v.totale } : { y: v },
    ),
  })),
  nome,
});
