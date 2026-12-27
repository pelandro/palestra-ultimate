// Che cosa si vede del corpo in una serie, detto a parole. Ogni osservazione è una voce {id, stato, titolo, valore, testo, fare}: «regolare»,
// «guarda» (qualcosa è cambiato, con che cosa provare), «info» (un dato, senza giudizio) o «no» (non si può dire, e perché).
//
// Regole che valgono per tutte (docs/ANALISI_VIDEO.md, «Come si leggono»):
//   · un angolo visto da una sola fotocamera è una stima: si arrotonda a cinque gradi e si dice «circa»;
//   · «guarda» nasce solo da un cambiamento dentro la stessa serie, più grande di quanto sbaglia la misura: il confronto è con sé stessi, mai
//     con una tecnica «giusta»;
//   · mai diagnosi, mai rischio di infortunio, mai gradi di valgo.
import { s } from './soglie.js';

const mediana = (v) => {
  const o = [...v].sort((a, b) => a - b);
  return o.length ? (o[Math.floor((o.length - 1) / 2)] + o[Math.ceil((o.length - 1) / 2)]) / 2 : null;
};
export const tondo = (g) => Math.round(g / s('angolo.arrotonda')) * s('angolo.arrotonda');
export const gradi = (g) => `${tondo(g)}°`;
const circa = (g) => `circa ${gradi(Math.abs(g))}`;
const quali = (n) => (n.length === 1 ? `nella ${n[0]}ª ripetizione` : `nelle ripetizioni ${n.slice(0, -1).join(', ')} e ${n.at(-1)}`);

// I valori di un angolo nelle ripetizioni in cui si è visto: [{n, v}].
const valori = (r, angolo, campo) => r.ripetizioni.map((x, i) => ({ n: i + 1, v: x.angoli?.[angolo]?.[campo] })).filter((x) => typeof x.v === 'number');
export const tipico = (r, angolo, campo) => mediana(valori(r, angolo, campo).map((x) => x.v));

// Dalle prime alle ultime: di quanto cambia, e in quali ripetizioni supera ciò che la misura distingue. Le «prime» sono la prima metà.
function cambia(v, soglia = s('angolo.cambioSerie')) {
  if (v.length < s('serie.ripetizioniMin')) return null;
  const base = mediana(v.slice(0, Math.ceil(v.length / 2)).map((x) => x.v));
  const dopo = v.slice(Math.ceil(v.length / 2)).filter((x) => Math.abs(x.v - base) >= soglia);
  const ultima = v.at(-1);
  // conta se resta fino in fondo: una sola ripetizione diversa a metà serie può essere un errore di lettura
  if (!dopo.length || !dopo.includes(ultima)) return { base, di: 0, quali: [] };
  return { base, di: ultima.v - base, quali: dopo.filter((x) => Math.sign(x.v - base) === Math.sign(ultima.v - base)).map((x) => x.n) };
}
const STANCO = 'Con la fatica succede spesso. Se non è voluto, fermati una ripetizione prima.';
const voce = (id, stato, titolo, valore, testo, fare = null) => ({ id, stato, titolo, valore, testo, fare });

const OSSERVAZIONI = {
  // La coscia rispetto all'orizzontale nel punto più basso. Nessuna profondità è «giusta»: si dice qual è e se cambia.
  profondita(r) {
    const v = valori(r, 'coscia', 'minimo');
    if (!v.length) return null;
    const t = mediana(v.map((x) => x.v));
    const c = cambia(v);
    const dove =
      Math.abs(t) <= s('angolo.parallela')
        ? 'la coscia arriva circa parallela a terra'
        : `la coscia resta ${circa(t)} ${t > 0 ? 'sopra' : 'sotto'} la parallela`;
    const sigla = Math.abs(t) <= s('angolo.parallela') ? 'parallela' : `${t > 0 ? '+' : '−'}${gradi(Math.abs(t))}`;
    if (c?.di > 0)
      return voce(
        'profondita',
        'guarda',
        'Scendi meno',
        `${circa(c.di)}`,
        `Nelle prime ripetizioni ${dove}; ${quali(c.quali)} scendi ${circa(c.di)} in meno.`,
        'Se la profondità conta per te, fermati quando si accorcia.',
      );
    return voce(
      'profondita',
      v.length > 1 && c ? 'regolare' : 'info',
      'Profondità',
      sigla,
      `Nel punto più basso ${dove}${c ? ', in tutte le ripetizioni' : ''}.`,
    );
  },
  // Quanto si piega il busto. Un busto inclinato non è un errore: dipende da leve, variante e carico.
  busto(r, p) {
    const v = valori(r, 'tronco', 'massimo');
    if (!v.length) return null;
    const t = mediana(v.map((x) => x.v));
    const c = cambia(v);
    const come = p.suSpalle ? 'la linea tra anca e bilanciere' : 'il busto';
    if (c?.di > 0)
      return voce(
        'busto',
        'guarda',
        'Il busto si piega di più',
        `+${gradi(c.di)}`,
        `All'inizio ${come} arriva a ${circa(c.base)} dalla verticale; ${quali(c.quali)} si piega ${circa(c.di)} in più.`,
        STANCO,
      );
    return voce(
      'busto',
      c ? 'regolare' : 'info',
      'Inclinazione del busto',
      gradi(t),
      `Nel punto più inclinato ${come} è a ${circa(t)} dalla verticale${c ? ', sempre uguale' : ''}.`,
    );
  },
  // All'inizio della salita il busto si piega ancora prima di risalire: le ginocchia si stendono più in fretta delle anche.
  anticipo(r) {
    const v = valori(r, 'tronco', 'primo');
    if (!v.length) return null;
    const t = mediana(v.map((x) => x.v));
    const c = cambia(v);
    const perche = 'le ginocchia si stendono prima delle anche';
    if (c?.di > 0)
      return voce(
        'anticipo',
        'guarda',
        'Le anche partono prima',
        `+${gradi(c.di)}`,
        `${quali(c.quali).replace(/^n/, 'N')}, appena riparti, il busto si piega di altri ${gradi(Math.max(c.di, c.base + c.di))}: ${perche}.`,
        'Con carichi alti è comune. Prova a spingere salendo con petto e anche insieme.',
      );
    if (t >= s('angolo.cambioSerie'))
      return voce(
        'anticipo',
        'info',
        'Le anche partono prima',
        `+${gradi(t)}`,
        `Appena riparti il busto si piega di altri ${gradi(t)}: ${perche}. Con carichi alti è comune e dipende anche dalle proporzioni del corpo.`,
      );
    return voce('anticipo', c ? 'regolare' : 'info', 'Petto e anche insieme', '', 'Nella prima parte della salita il busto non si piega di più.');
  },
  // Stacco: la posizione da cui si parte. Se cambia nella serie si vede; quale sia la migliore no.
  partenza(r) {
    const v = valori(r, 'tronco', 'partenza');
    if (!v.length) return null;
    const c = cambia(v);
    const g = tipico(r, 'ginocchio', 'partenza');
    const t = mediana(v.map((x) => x.v));
    if (c && Math.abs(c.di) > 0)
      return voce(
        'partenza',
        'guarda',
        'Parti in modo diverso',
        `${c.di > 0 ? '+' : '−'}${gradi(Math.abs(c.di))}`,
        `${quali(c.quali).replace(/^n/, 'N')} parti con il busto ${circa(c.di)} più ${c.di > 0 ? 'piegato' : 'dritto'} delle prime.`,
        'Rimettiti in posizione a ogni ripetizione, senza fretta.',
      );
    return voce(
      'partenza',
      c ? 'regolare' : 'info',
      'Posizione di partenza',
      gradi(t),
      `Parti con il busto a ${circa(t)} dalla verticale${g != null ? ` e le ginocchia piegate di ${circa(g)}` : ''}${c ? ', sempre allo stesso modo' : ''}.`,
    );
  },
  // Finire ogni ripetizione alla stessa altezza: il confronto è con la propria ripetizione più distesa.
  chiusura(r) {
    // in cima il disco può coprire l'anca: allora lo dice il busto, che si vede quasi sempre
    const anca = valori(r, 'anca', 'arrivo');
    const v = anca.length >= s('serie.ripetizioniMin') ? anca : valori(r, 'tronco', 'arrivo');
    if (v.length < s('serie.ripetizioniMin')) return null;
    const meglio = Math.min(...v.map((x) => x.v));
    const corte = v.filter((x) => x.v - meglio >= s('angolo.cambioSerie'));
    if (corte.length)
      return voce(
        'chiusura',
        'guarda',
        'Non chiudi del tutto',
        `${gradi(Math.max(...corte.map((x) => x.v)) - meglio)}`,
        `${quali(corte.map((x) => x.n)).replace(/^n/, 'N')} ${v === anca ? "l'anca si ferma prima di dove arriva" : 'il busto resta più avanti di dove arriva'} nelle altre.`,
        'Finisci con glutei contratti e corpo dritto, senza inarcare la schiena.',
      );
    return voce('chiusura', 'regolare', 'Chiusura', '', 'Finisci ogni ripetizione nella stessa posizione.');
  },
  // Stacco rumeno e simili: quanto lavora l'anca e quanto il ginocchio.
  cerniera(r) {
    const [a, g] = ['anca', 'ginocchio'].map((k) => valori(r, k, 'massimo').map((x) => ({ ...x, v: x.v - (r.ripetizioni[x.n - 1].angoli[k].minimo ?? 0) })));
    if (!a.length || !g.length) return null;
    const c = cambia(g);
    const [ta, tg] = [a, g].map((v) => mediana(v.map((x) => x.v)));
    if (c?.di > 0)
      return voce(
        'cerniera',
        'guarda',
        'Le ginocchia si piegano di più',
        `+${gradi(c.di)}`,
        `${quali(c.quali).replace(/^n/, 'N')} il ginocchio si piega ${circa(c.di)} in più delle prime: il lavoro passa in parte alle cosce davanti.`,
        'Manda indietro le anche e tieni le ginocchia appena piegate.',
      );
    return voce('cerniera', c ? 'regolare' : 'info', 'Anche e ginocchia', '', `L'anca si muove di ${circa(ta)}, il ginocchio di ${circa(tg)}.`);
  },
  // Sopra la testa: quanto il busto va indietro.
  inarca(r) {
    const v = valori(r, 'tronco', 'minimo').map((x) => ({ ...x, v: -x.v }));
    if (!v.length) return null;
    const c = cambia(v);
    const t = mediana(v.map((x) => x.v));
    if (c?.di > 0)
      return voce(
        'inarca',
        'guarda',
        'Vai indietro con il busto',
        `+${gradi(c.di)}`,
        `${quali(c.quali).replace(/^n/, 'N')} il busto va indietro ${circa(c.di)} in più delle prime.`,
        'Stringi glutei e addome; se non basta, la serie è finita.',
      );
    return voce(
      'inarca',
      c ? 'regolare' : 'info',
      'Busto',
      gradi(Math.max(0, t)),
      t >= s('angolo.parallela')
        ? `Nel punto peggiore il busto è ${circa(t)} indietro rispetto alla verticale${c ? ', sempre uguale' : ''}.`
        : 'Il busto resta dritto.',
    );
  },
  // Rematori e bicipiti: se il busto aiuta.
  fermo(r) {
    const v = valori(r, 'tronco', 'massimo').map((x) => ({ ...x, v: x.v - (r.ripetizioni[x.n - 1].angoli.tronco.minimo ?? x.v) }));
    if (!v.length) return null;
    const c = cambia(v);
    const t = mediana(v.map((x) => x.v));
    if (c?.di > 0)
      return voce(
        'fermo',
        'guarda',
        'Aiuti con il busto',
        `+${gradi(c.di)}`,
        `${quali(c.quali).replace(/^n/, 'N')} il busto si muove ${circa(c.di)} in più delle prime.`,
        'Se vuoi che lavorino i muscoli del gesto, fermati prima che parta lo slancio.',
      );
    return voce(
      'fermo',
      c ? 'regolare' : 'info',
      'Busto fermo',
      gradi(t),
      t >= s('angolo.cambioSerie') ? `Il busto si muove di ${circa(t)} in ogni ripetizione.` : 'Il busto quasi non si muove.',
    );
  },
  piegamento(r) {
    const v = valori(r, 'ginocchio', 'massimo');
    if (!v.length) return null;
    const c = cambia(v);
    const t = mediana(v.map((x) => x.v));
    if (c?.di < 0)
      return voce(
        'piegamento',
        'guarda',
        'Pieghi meno',
        gradi(-c.di),
        `${quali(c.quali).replace(/^n/, 'N')} il ginocchio si piega ${circa(c.di)} in meno delle prime.`,
        'Fai solo le ripetizioni che riesci a completare per intero.',
      );
    return voce(
      'piegamento',
      c ? 'regolare' : 'info',
      'Ginocchio',
      gradi(t),
      `Nel punto più basso è piegato di ${circa(t)}${c ? ', in tutte le ripetizioni' : ''}.`,
    );
  },
  // ---- da davanti: solo spostamenti, in parti della larghezza delle spalle
  dentro(r) {
    const v = r.ripetizioni.map((x, i) => ({ n: i + 1, v: x.dentro })).filter((x) => typeof x.v === 'number');
    if (!v.length) return null;
    const tante = v.filter((x) => x.v >= s('fronte.spostamento'));
    if (!tante.length) return voce('dentro', 'regolare', 'Ginocchia', '', 'Quando risali stanno larghe come quando scendi.');
    return voce(
      'dentro',
      'guarda',
      'Le ginocchia si avvicinano',
      parte(Math.max(...tante.map((x) => x.v))),
      `${quali(tante.map((x) => x.n)).replace(/^n/, 'N')}, mentre risali, sono più vicine tra loro di quando scendi. È uno spostamento visto da davanti, non un angolo del ginocchio, e da solo non dice che sia un problema.`,
      tante.length < v.length / 2 ? STANCO : 'Se ti dà fastidio o non è voluto, prova con meno peso spingendo le ginocchia verso le punte dei piedi.',
    );
  },
  bacino(r) {
    const v = r.ripetizioni.map((x, i) => ({ n: i + 1, v: x.bacino })).filter((x) => typeof x.v === 'number');
    if (!v.length) return null;
    const t = mediana(v.map((x) => x.v));
    const stesso = v.filter((x) => Math.sign(x.v) === Math.sign(t) && Math.abs(x.v) >= s('fronte.spostamento'));
    if (stesso.length * 3 < v.length * 2) return voce('bacino', 'regolare', 'Bacino', '', 'Resta al centro tra i piedi.');
    return voce(
      'bacino',
      'guarda',
      'Il bacino si sposta',
      parte(Math.abs(t)),
      `Si sposta verso la tua ${t > 0 ? 'sinistra' : 'destra'} ${quali(stesso.map((x) => x.n))}.`,
      'Controlla di avere i piedi alla stessa altezza e il peso diviso a metà. Riprendi anche la prossima volta: conta se si ripete.',
    );
  },
  pari(r) {
    const v = r.ripetizioni.map((x, i) => ({ n: i + 1, v: x.mani })).filter((x) => typeof x.v === 'number');
    if (!v.length) return null;
    const t = mediana(v.map((x) => x.v));
    const stesso = v.filter((x) => Math.sign(x.v) === Math.sign(t) && Math.abs(x.v) >= s('fronte.inclinazione'));
    if (stesso.length * 3 < v.length * 2) return voce('pari', 'regolare', 'Destra e sinistra', '', 'Salgono insieme.');
    return voce(
      'pari',
      'guarda',
      'Un lato sale prima',
      gradi(Math.abs(t)),
      `Il lato ${t > 0 ? 'sinistro' : 'destro'} è più in alto ${quali(stesso.map((x) => x.n))}.`,
      "Parti dal lato più lento e fai arrivare l'altro insieme.",
    );
  },
};
export const CHIAVI = Object.keys(OSSERVAZIONI);
const DA_DAVANTI = new Set(['dentro', 'bacino', 'pari']);

// Una frazione detta a parole: «circa un quinto delle spalle» si capisce, «0,21» no.
function parte(x) {
  const n = Math.max(2, Math.round(1 / x));
  return `1/${n} delle spalle`;
}

// `r`: il record del movimento (record.js); `p`: il profilo. Le voci che la vista non permette non ci sono: lo dice l'affidabilità.
export function tecnica(r, p) {
  if (!r || !p) return [];
  return p.osserva
    .filter((k) => DA_DAVANTI.has(k) === (r.vista === 'fronte') && (r.vista === 'lato' || r.vista === 'fronte'))
    .map((k) => OSSERVAZIONI[k](r, p))
    .filter(Boolean);
}

// Gli angoli di una ripetizione, da leggere quando la si apre: [[nome, valore]]. Un angolo che in quella ripetizione non si è visto non c'è.
const LETTURE = [
  [
    'coscia',
    'Coscia nel punto più basso',
    'minimo',
    (g) => (Math.abs(g) <= s('angolo.parallela') ? 'parallela' : `${gradi(Math.abs(g))} ${g > 0 ? 'sopra' : 'sotto'}`),
  ],
  ['ginocchio', 'Ginocchio, massima piega', 'massimo', gradi],
  ['anca', 'Anca, massima piega', 'massimo', gradi],
  ['tronco', 'Busto, massima inclinazione', 'massimo', gradi],
  ['gamba', 'Gamba in avanti', 'massimo', gradi],
  ['gomito', 'Gomito, massima piega', 'massimo', gradi],
];
export const letture = (rip) =>
  LETTURE.filter(([a, , campo]) => typeof rip?.angoli?.[a]?.[campo] === 'number').map(([a, nome, campo, come]) => [
    nome,
    `circa ${come(rip.angoli[a][campo])}`.replace('circa parallela', 'circa parallela a terra'),
  ]);

export const LIMITE =
  'Sono stime da una sola fotocamera: vedono come cambia il movimento, non se è giusto o sbagliato. Non sono un parere medico; schiena e forze sulle articolazioni da qui non si misurano.';
