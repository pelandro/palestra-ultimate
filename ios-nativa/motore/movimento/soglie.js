// Le soglie dell'analisi del movimento, ognuna con la provenienza. Tre origini, mai confuse: «studio» (con la fonte), «banco» (misurata sui
// filmati con riferimento ottico o sulle scene finte: docs/ANALISI_VIDEO.md, «Quanto sbaglia») e «scelta» (regola del progetto, prudente).
// Una prova controlla che ognuna sia descritta nel documento.
const SOGLIE = {
  // ---- quanto deve cambiare un angolo perché sia un cambiamento e non la misura
  'angolo.cambioSerie': [10, 'banco', 'Gradi tra le prime e le ultime ripetizioni della stessa ripresa. Sotto, è rumore della misura.'],
  'angolo.cambioSedute': [15, 'banco', 'Gradi tra sedute diverse: cambia anche la posizione del telefono.'],
  'angolo.arrotonda': [5, 'scelta', 'I gradi si mostrano di cinque in cinque: di più sarebbe una precisione inventata.'],
  'angolo.parallela': [5, 'scelta', "Gradi attorno all'orizzontale in cui la coscia è «circa parallela»."],
  'angolo.fotogrammiMin': [12, 'scelta', 'Fotogrammi al secondo guardati per il corpo: sotto, gli estremi possono sfuggire.'],
  // ---- da davanti, in parti della larghezza delle spalle
  'fronte.spostamento': [
    0.15,
    'banco',
    'Spostamento di bacino o ginocchia che si segnala, in parti della larghezza delle spalle: più di quanto si vede in chi si muove normalmente.',
  ],
  'fronte.inclinazione': [8, 'banco', 'Gradi di pendenza della linea tra le mani che si segnalano.'],
  // ---- quante ripetizioni servono
  'serie.ripetizioniMin': [3, 'scelta', 'Ripetizioni viste bene per parlare di un cambiamento nella serie.'],
  'serie.giorniSolito': [6, 'scelta', 'Giorni da cui si ricava il proprio solito.'],
  'serie.giorniMin': [2, 'scelta', 'Giorni diversi che servono perché esista un solito.'],
  // ---- fotogrammi al secondo che servono a ogni misura del bilanciere
  'fps.media': [30, 'banco', 'Velocità media, corsa e tempi.'],
  'fps.picco': [60, 'banco', 'Velocità massima e punto lento.'],
  'fps.accelerazione': [120, 'banco', 'Accelerazione: sotto, il rumore copre il segnale.'],
  // ---- filmato
  'corpo.copertura': [0.8, 'scelta', 'Parte dei fotogrammi in cui il corpo si deve riconoscere.'],
};
export const s = (chiave) => {
  if (!SOGLIE[chiave]) throw new Error(`soglia sconosciuta: ${chiave}`);
  return SOGLIE[chiave][0];
};
export const elencoSoglie = () => Object.entries(SOGLIE).map(([chiave, [valore, origine, nota]]) => ({ chiave, valore, origine, nota }));

// Quanto può sbagliare un angolo, in gradi (radice dell'errore quadratico medio del valore estremo, arrotondata per eccesso a 5): dal banco
// con riferimento ottico. Per gli angoli che il banco non copre vale il peggiore.
export const MARGINI = { ginocchio: 10, anca: 10, tronco: 5, coscia: 10, gamba: 15, gomito: 15 };
