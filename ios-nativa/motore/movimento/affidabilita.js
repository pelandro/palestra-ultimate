// Quanto ci si può fidare di ogni misura di una ripresa, gruppo per gruppo. Tre stati e nessuna percentuale: «misurata», «stimata», «assente».
// Un gruppo che non si può dire non trascina giù gli altri: se le ginocchia sono coperte, la velocità resta buona.
//
// Lo stato nasce da ciò che si controlla nel filmato (fotogrammi, scala, posizione, punti visti), mai dalla sicurezza che dichiara il
// riconoscitore: quella dice quanto è convinto, non quanto ha ragione. Un angolo da una fotocamera sola non è mai «misurato».
import { s, MARGINI } from './soglie.js';
import { tondo } from './tecnica.js';

const STATI = { misurata: 'Misurata', stimata: 'Stimata', assente: 'Non disponibile' };
const gruppo = (id, titolo, stato, perche, migliora = null) => ({ id, titolo, stato, dice: STATI[stato], perche, migliora });
const due = (v) => v.toFixed(2).replace('.', ',');
const NOMI = { ginocchio: 'ginocchio', anca: 'anca', tronco: 'busto', coscia: 'coscia', gamba: 'gamba', gomito: 'gomito' };

const RIMEDI = {
  pochiFotogrammi: "Riprendi con la fotocamera dell'app, che usa più fotogrammi al secondo.",
  lontano: "Avvicina il telefono: il disco dev'essere più grande.",
  coperto: 'Lascia libero lo spazio tra telefono e bilanciere: niente montanti o persone davanti.',
  profondita: 'Metti il telefono più di lato: il disco si avvicina e si allontana.',
  sbieco: 'Metti il telefono proprio di lato, ad angolo retto con il movimento.',
  storto: "Alza il telefono all'altezza dell'anca, senza inclinarlo.",
  mosso: 'Appoggia il telefono: in mano si muove.',
};
const CORPO = {
  sbieco: ['Il telefono non era né di lato né davanti.', 'Mettilo proprio di lato, ad angolo retto con il movimento.'],
  nonDiLato: ['Per questi angoli serve una ripresa di lato.', 'Riprendi di lato.'],
  nonDiFronte: ['Serve una ripresa da davanti.', 'Riprendi da davanti.'],
  coperto: ['Per una parte della serie il corpo era coperto.', 'Lascia libero lo spazio tra te e il telefono.'],
  disco: ['Il disco ti copriva una parte del corpo: succede, non è un errore della ripresa.', null],
  altri: ["C'erano altre persone nell'immagine.", 'Inquadra solo te.'],
  pochiFotogrammi: ['Pochi fotogrammi al secondo.', RIMEDI.pochiFotogrammi],
  storto: ['Il telefono guardava troppo in su o in giù.', RIMEDI.storto],
  mosso: ['Il telefono si è mosso.', RIMEDI.mosso],
  piccolo: ['Eri troppo lontano.', 'Avvicina il telefono: il corpo dovrebbe riempire metà immagine.'],
};
const rimedio = (difetti, tra) => difetti.filter((d) => tra.includes(d)).map((d) => RIMEDI[d])[0] ?? null;

// `m`: la misura della velocità (o null), `v`: il record del movimento (o null), `p`: il profilo.
export function affidabilita({ m, v, p }) {
  const g = [];
  const disco = p.attrezzo === 'disco';
  const quante = m?.ripetizioni.length || v?.ripetizioni.length || 0;
  g.push(
    quante
      ? gruppo('conteggio', 'Ripetizioni e tempi', 'misurata', m ? 'Contate seguendo il disco.' : 'Contate seguendo il corpo, dagli orari del filmato.')
      : gruppo(
          'conteggio',
          'Ripetizioni e tempi',
          'assente',
          'Non ho riconosciuto ripetizioni complete.',
          'Fai partire la ripresa prima della serie e fermala dopo.',
        ),
  );
  if (disco) g.push(...bilanciere(m, v));
  else g.push(gruppo('velocita', 'Velocità', 'assente', 'Senza un disco di misura nota i pixel non si trasformano in metri.'));
  if (p.angoli.length || p.osserva.length || p.sdraiato) g.push(...corpo(v, p));
  return g;
}

function bilanciere(m, v) {
  if (!m) return [gruppo('velocita', 'Velocità e corsa', 'assente', 'Il disco non è stato seguito.', 'Indica il disco più vicino al telefono.')];
  const d = m.difetti || [];
  const grave = m.qualita === 'scarsa';
  const come = d.length ? "La ripresa non è perfetta: usale per farti un'idea." : null;
  const g = [];
  const media = grave || m.fps < s('fps.media') * 0.9 ? 'assente' : m.qualita === 'buona' ? 'misurata' : 'stimata';
  const tutti = Object.keys(RIMEDI);
  g.push(
    gruppo(
      'velocita',
      'Velocità media e corsa',
      media,
      media === 'assente'
        ? 'La ripresa non basta: i numeri che vedi non entrano nei confronti.'
        : `Dal diametro del disco. Può sbagliare di circa ${due(Math.max(0.01, m.margine))} m/s.${come ? ` ${come}` : ''}`,
      rimedio(d, tutti),
    ),
  );
  const picco = media === 'assente' || m.fps < s('fps.picco') * 0.9 ? 'assente' : media;
  g.push(
    gruppo(
      'picco',
      'Velocità massima e punto più duro',
      picco,
      picco === 'assente' ? 'Servono più fotogrammi al secondo: un picco dura pochissimo.' : 'Leggibili a questa frequenza di fotogrammi.',
      picco === 'assente' ? rimedio(['pochiFotogrammi'], tutti) : null,
    ),
  );
  // la seconda derivata di una posizione amplifica il rumore: mai più di una stima
  const acc = v?.barra?.some((r) => r.accelerazione) && media === 'misurata' && m.fps >= s('fps.accelerazione') * 0.9;
  g.push(
    gruppo(
      'accelerazione',
      'Accelerazione',
      acc ? 'stimata' : 'assente',
      acc ? "Ricavata dalla velocità: indica l'ordine di grandezza." : `Servono almeno ${s('fps.accelerazione')} fotogrammi al secondo e una ripresa buona.`,
    ),
  );
  const dritta = !grave && m.verticale && !d.some((x) => ['sbieco', 'profondita', 'mosso'].includes(x));
  g.push(
    gruppo(
      'percorso',
      'Percorso del bilanciere',
      dritta ? media : 'assente',
      dritta
        ? "Il telefono era di lato e sapeva dov'è la verticale."
        : m.verticale
          ? 'Il telefono non era di lato o si è mosso.'
          : "Il telefono non sapeva dov'è la verticale: succede con i filmati presi da Foto.",
      dritta ? null : m.verticale ? rimedio(d, ['sbieco', 'profondita', 'mosso']) : "Riprendi con la fotocamera dell'app.",
    ),
  );
  return g;
}

function corpo(v, p) {
  if (p.sdraiato)
    return [
      gruppo(
        'angoli',
        'Angoli del corpo',
        'assente',
        'Da sdraiati il corpo si riconosce male da un video: meglio non dire niente che dire un numero sbagliato.',
      ),
    ];
  if (!v?.corpo)
    return [
      gruppo(
        'angoli',
        'Movimento del corpo',
        'assente',
        'Il corpo non è stato riconosciuto.',
        p.vedere ? `Nell'immagine deve stare: ${p.vedere.toLowerCase()}.` : null,
      ),
    ];
  const g = [];
  const difetto = v.difetti.map((d) => CORPO[d]).filter(Boolean);
  if (v.vista !== 'fronte' && p.viste.includes('lato') && p.angoli.length) {
    const visti = p.angoli.filter((a) => v.ripetizioni.some((r) => Object.keys(r.angoli[a] || {}).some((k) => k !== 'ricavato')));
    const persi = p.angoli.filter((a) => !visti.includes(a));
    const stato = v.vista === 'lato' && visti.length ? 'stimata' : 'assente';
    const margine = Math.max(...visti.map((a) => MARGINI[a]), 0);
    const ricavati = visti.filter((a) => v.ripetizioni.some((r) => r.angoli[a]?.ricavato));
    g.push(
      gruppo(
        'angoli',
        'Angoli del corpo',
        stato,
        stato === 'assente'
          ? difetto[0]?.[0] || 'Le articolazioni non si vedevano abbastanza.'
          : [
              `Da una fotocamera sola: ogni angolo può sbagliare di circa ${tondo(margine)}°. I cambiamenti nella stessa serie sono più affidabili del numero.`,
              ricavati.length ? `In parte ricavati da altri punti: ${elenco(ricavati)}.` : null,
              persi.length ? `Non si vedeva abbastanza: ${elenco(persi)}.` : null,
              difetto[0]?.[0],
            ]
              .filter(Boolean)
              .join(' '),
        difetto[0]?.[1] ?? null,
      ),
    );
    if (p.viste.includes('fronte')) g.push(gruppo('fronte', 'Spostamenti di lato', 'assente', "Si vedono solo da davanti: è un'altra ripresa."));
  } else if (v.vista === 'fronte') {
    const c = v.ripetizioni.some((r) => [r.bacino, r.dentro, r.mani].some((x) => x != null));
    g.push(
      gruppo(
        'fronte',
        'Spostamenti di lato',
        c ? 'stimata' : 'assente',
        c
          ? "Quanto si spostano bacino, ginocchia e mani. I gradi del ginocchio verso l'interno da qui non si possono misurare."
          : difetto[0]?.[0] || 'Le articolazioni non si vedevano abbastanza.',
        difetto[0]?.[1] ?? null,
      ),
    );
    if (p.angoli.length)
      g.push(gruppo('angoli', 'Angoli del corpo', 'assente', 'Da davanti profondità e busto non si leggono: serve una ripresa di lato.', 'Riprendi di lato.'));
  } else g.push(gruppo('angoli', 'Movimento del corpo', 'assente', difetto[0]?.[0] || 'Le articolazioni non si vedevano abbastanza.', difetto[0]?.[1] ?? null));
  return g;
}
const elenco = (a) =>
  a
    .map((x) => NOMI[x])
    .join(', ')
    .replace(/, ([^,]*)$/, ' e $1');
export const stato = (gruppi, id) => gruppi.find((g) => g.id === id)?.stato ?? 'assente';
