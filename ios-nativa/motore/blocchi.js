// Il vocabolario delle schermate. Ogni voce ha un componente SwiftUI con lo stesso nome (App/Componenti).
export const testo = (t, stile = 'piede') => (t ? { tipo: 'testo', testo: t, stile } : null);
export const avviso = (icona, t, { tono = 'info', bottoni = null } = {}) => ({
  tipo: 'avviso',
  icona,
  testo: t,
  tono,
  blocchi: bottoni ? [{ tipo: 'bottoni', bottoni }] : null,
});
export const sezione = (titolo, { info = null, azione = null } = {}, ...blocchi) => ({
  tipo: 'sezione',
  titolo,
  info: info ? [info].flat().filter(Boolean) : null,
  comando: azione,
  blocchi: blocchi.flat().filter(Boolean),
});
export const lista = (...righe) => {
  const r = righe.flat(Infinity).filter(Boolean);
  return r.length ? { tipo: 'lista', righe: r.map((x, i) => ({ id: x.id || `r${i}`, ...x })) } : null;
};
export const scheda = (...blocchi) => ({ tipo: 'scheda', blocchi: blocchi.flat().filter(Boolean) });
export const evidenza = (...blocchi) => ({ ...scheda(...blocchi), evidenza: true });
export const testata = (icona, titolo, { tinta = null, quando = null } = {}) => ({ tipo: 'testata', icona, titolo, tinta, quando });
export const misura = (nome, valore, unita = null, tinta = null) => ({ nome, valore: valore == null || valore === '' ? null : String(valore), unita, tinta });
export const misure = (...voci) => ({ tipo: 'misure', voci: voci.flat().filter(Boolean) });
export const bottone = (etichetta, azione, { stile = 'secondario', icona = null, nome = null, spento = false, piccolo = false } = {}) => ({
  tipo: 'bottone',
  etichetta,
  azione,
  stile,
  icona,
  nome,
  spento: spento || null,
  piccolo: piccolo || null,
});
export const principale = (etichetta, azione, o = {}) => bottone(etichetta, azione, { ...o, stile: 'principale' });
export const bottoni = (...b) => ({ tipo: 'bottoni', bottoni: b.flat().filter(Boolean) });
// opzioni: [[valore, etichetta, icona?]]; il valore torna com'è (anche null, vero/falso o un numero)
const conIndice = (opzioni, scelto) => ({
  opzioni: opzioni.map(([v, l, i, sotto]) => ({
    etichetta: l,
    icona: i || null,
    sotto: sotto || null,
    scelta: Array.isArray(scelto) ? scelto.includes(v) : v === scelto,
  })),
});
export const segmenti = (opzioni, scelto, fn, nome) => ({ tipo: 'segmenti', nome, ...conIndice(opzioni, scelto), azione: (i) => fn(opzioni[i][0]) });
// `forma`: 'riga' scorre in orizzontale (filtri), 'griglia' mette l'icona sopra il nome (tipi)
export const chips = (opzioni, scelto, fn, nome, { forma = null } = {}) => ({
  tipo: 'chips',
  nome,
  forma,
  ...conIndice(opzioni, scelto),
  azione: (i) => fn(opzioni[i][0]),
});
// il periodo da guardare: capsule leggere, perché sopra ci sono già le schede della schermata
export const periodo = (opzioni, scelto, fn) => chips(opzioni, scelto, fn, 'Periodo', { forma: 'riga' });
// comandi brevi affiancati, l'icona sopra il nome: voci { icona, titolo, tinta?, azione }
export const scorciatoie = (...voci) => {
  const v = voci.flat().filter(Boolean);
  return v.length ? { tipo: 'scorciatoie', voci: v } : null;
};
export const giorni = (opzioni, scelti, fn, nome) => ({ tipo: 'giorni', nome, ...conIndice(opzioni, scelti), azione: (i) => fn(opzioni[i][0]) });
export const apribile = (titolo, { icona = null, tinta = null, sotto = null, valore = null, aperto = false, onCambio = null } = {}, ...blocchi) => ({
  tipo: 'apribile',
  titolo,
  icona,
  tinta,
  sotto,
  valore,
  aperto,
  azione: onCambio,
  blocchi: blocchi.flat().filter(Boolean),
});
export const vuoto = (icona, titolo, t = null, comando = null) => ({ tipo: 'vuoto', icona, titolo, testo: t, blocchi: comando ? [comando] : null });
export const punti = (voci) => ({ tipo: 'punti', voci2: voci.filter(Boolean) });
export const errore = (t) => (t ? { tipo: 'avviso', icona: 'attenzione', testo: t, tono: 'pericolo' } : null);
export const nota = (valore, fn, { segnaposto = 'Nota', righe = 1, max = null, nome = null } = {}) => ({
  tipo: 'nota',
  valore: valore || '',
  segnaposto,
  righe,
  max,
  nome: nome || segnaposto,
  azione: fn,
});
export const muscoli = (gradini, { indiretti = null, dietro = null, piccola = false } = {}) =>
  gradini ? { tipo: 'muscoli', gradini, indiretti, soloSpalla: dietro, piccola: piccola || null } : null;

// righe con un comando dentro
export const riga = (titolo, o = {}) => ({ titolo, ...o });
export const interruttore = (titolo, acceso, fn, { spiega = null, icona = null, tinta = null } = {}) => ({
  titolo,
  sotto: spiega,
  icona,
  tinta,
  controllo: { tipo: 'interruttore', acceso: !!acceso },
  azione: fn,
});
export const numero = (titolo, { valore, passo = 1, min = 0, max = 9999, dec = 0, unita = null, nome = null, sotto = null }, fn) => ({
  titolo,
  sotto,
  controllo: { tipo: 'numero', numero: valore ?? null, passo, min, max, dec, unita, nome },
  azione: (v) => fn(v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)),
});
export const campo = (titolo, valore, fn, { segnaposto = '', genere = 'testo', sotto = null, max = null } = {}) => ({
  titolo,
  sotto,
  controllo: { tipo: 'testo', testo: valore == null ? '' : String(valore), segnaposto, genere, max },
  azione: fn,
});
export const data = (titolo, valore, fn, { min = null, max = null, facoltativa = false } = {}) => ({
  titolo,
  controllo: { tipo: 'data', testo: valore || '', min, max, facoltativa: facoltativa || null },
  azione: fn,
});
export const ora = (titolo, valore, fn) => ({ titolo, controllo: { tipo: 'ora', testo: valore || '', facoltativa: true }, azione: fn });
export const scelta = (titolo, opzioni, scelto, fn, { sotto = null, icona = null, tinta = null } = {}) => ({
  titolo,
  sotto,
  icona,
  tinta,
  controllo: { tipo: 'scelta', ...conIndice(opzioni, scelto) },
  azione: (i) => fn(opzioni[i][0]),
});

// Lo sforzo da 1 a 10, sempre la stessa scala.
const SPIEGA_SFORZO = [
  "Da 1 (facilissima) a 10 (il massimo che potevi dare), pensando a tutto l'allenamento. È facoltativo.",
  "Con sforzo e durata l'app calcola il carico (RPE × minuti). Se non li sai lasciali vuoti: non viene stimato nulla.",
];
export const sforzo = (valore, fn, { titolo = 'Quanto è stata dura?', nome = 'Sforzo percepito da 1 a 10' } = {}) => ({
  tipo: 'sforzo',
  titolo,
  nome,
  numero: valore ?? null,
  info: SPIEGA_SFORZO,
  testo: '1 facile · 10 massima',
  azione: fn,
});

export const barra = (titolo, { annulla = null, salva = null, etichetta = 'Salva', guardia = false } = {}) => ({
  titolo,
  foglio: true,
  annulla: annulla || (salva ? 'Annulla' : 'chiudi'),
  fatto: salva ? { etichetta, azione: salva } : null,
  guardia: guardia || null,
});
