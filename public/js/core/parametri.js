// Tutti i numeri che guidano la programmazione adattiva, in UN solo posto e ciascuno con la sua provenienza.
// Regola: un numero qui o viene dai documenti di partenza (docs/kit/01, con il punto «MB») oppure è dichiarato
// «scelta applicata» (una scelta prudente dell'app, non una verità scientifica) oppure «regola del progetto» (già in CLAUDE.md). Nessun altro file del core
// contiene soglie: così è facile vedere che cosa è fondato e che cosa è una convenzione, e cambiarlo.
// Un test verifica che ogni parametro abbia la provenienza e che sia descritto in docs/PROGRAMMAZIONE.md.

export const FONTI = { documento: 'documento di partenza', scelta: 'scelta applicata', progetto: 'regola del progetto' };

export const PARAMETRI = {
  // ---- Massimali e carichi
  'stima.maxRep': { v: 10, fonte: 'progetto', nota: 'Oltre 10 ripetizioni la stima del massimale è troppo incerta (regola del progetto: il tetto vale solo per la stima, mai per ciò che si registra).' },
  'stima.maxRiserva': { v: 3, fonte: 'scelta', nota: 'Serie con più di 3 ripetizioni in riserva non entrano nella stima: sarebbe una congettura.' },
  'stima.maxRepEffettive': { v: 12, fonte: 'scelta', nota: 'Ripetizioni + riserva oltre 12: la formula non è più ragionevole.' },
  'stima.sedute': { v: 3, fonte: 'scelta', nota: 'La stima è la mediana delle migliori delle ultime 3 sedute: una seduta anomala non la sposta.' },
  'stima.minSedute': { v: 2, fonte: 'scelta', nota: 'Servono almeno 2 sedute con carico per una stima usabile nel proporre un carico; con 1 sola è solo indicativa.' },
  'stima.giorniDatata': { v: 84, fonte: 'scelta', nota: 'Una stima più vecchia di 12 settimane è «datata»: vale meno e va rivista.' },
  'prova.giorniValida': { v: 90, fonte: 'scelta', nota: 'Una prova di forza più vecchia di circa 3 mesi è «datata»: si usa con cautela e si invita a ripeterla.' },
  'riferimento.divergenzaPct': { v: 10, fonte: 'scelta', nota: 'Se la stima dalle sedute e la prova di forza differiscono di almeno il 10% lo si dice: conta la più recente.' },
  'carico.passoKg': { v: 2.5, fonte: 'scelta', nota: 'Salto minimo tra due carichi con bilanciere, trap bar, cavi e macchine.' },
  'carico.passoManubriKg': { v: 2, fonte: 'scelta', nota: 'Salto minimo con manubri e kettlebell.' },

  // ---- Progressione
  'progressione.sedute': { v: 2, fonte: 'scelta', nota: 'Servono almeno 2 sedute coerenti prima di proporre un aumento: mai una sola.' },
  'progressione.eccessoRpe': { v: 1, fonte: 'scelta', nota: 'Sforzo oltre l\'obiettivo di almeno 1 punto in due sedute di fila: si propone di ridurre.' },
  'stallo.sedute': { v: 4, fonte: 'scelta', nota: 'Quattro sedute senza miglioramento della stessa misura sono uno stallo documentato.' },
  'saltato.finestra': { v: 3, fonte: 'scelta', nota: 'Finestra delle ultime 3 sedute in cui era previsto l\'esercizio, per contare quante volte è stato saltato.' },
  'saltato.sedute': { v: 2, fonte: 'scelta', nota: 'Esercizio saltato in 2 delle ultime 3 sedute in cui era previsto: si chiede il perché.' },

  // ---- Volume
  'volume.contattiPlioSeduta': { v: 40, fonte: 'scelta', nota: 'Oltre circa 40 contatti pliometrici in una seduta si segnala di tenerli bassi (il documento dice poche ripetizioni e qualità prima del volume, MB8, ma non dà un tetto).' },
  'volume.serieMinPrincipale': { v: 3, fonte: 'documento', rif: 'MB6', nota: 'Per i lavori principali il documento riporta 3–5 serie.' },
  'volume.serieMaxPrincipale': { v: 5, fonte: 'documento', rif: 'MB6', nota: 'Per i lavori principali il documento riporta 3–5 serie.' },
  'volume.saltoSettimana': { v: 1.5, fonte: 'scelta', nota: 'Serie dirette di un gruppo oltre 1,5 volte la media delle 3 settimane precedenti: si chiede se è voluto.' },
  'volume.mediaMinimaSalto': { v: 3, fonte: 'scelta', nota: 'Il salto del volume si segnala solo se la media delle settimane precedenti è di almeno 3 serie dirette per quel gruppo.' },
  'volume.settimanePrecedenti': { v: 3, fonte: 'scelta', nota: 'Settimane precedenti usate come confronto per il volume.' },
  'volume.similiSeduta': { v: 4, fonte: 'scelta', nota: 'Quattro o più esercizi dello stesso movimento nella stessa seduta: probabile ripetizione inutile.' },

  // ---- Calendario
  'fase.giorniAvvicinamento': { v: 14, fonte: 'scelta', nota: 'Una gara A o B nei prossimi 14 giorni sposta l\'attenzione sull\'avvicinamento.' },
  'fase.giorniSettimanaGara': { v: 4, fonte: 'scelta', nota: 'Con la gara entro 4 giorni è la «settimana di gara».' },
  'fase.giorniDopoTorneo': { v: 4, fonte: 'scelta', nota: 'Nei 4 giorni dopo un torneo si valuta il rientro.' },
  'fase.saltoCarico': { v: 1.5, fonte: 'scelta', nota: 'Carico sportivo della settimana oltre 1,5 volte la media delle precedenti: si invita a ridurre la palestra.' },
  'fase.minSerieRpe': { v: 4, fonte: 'scelta', nota: 'Servono almeno 4 serie con RPE registrato nelle ultime sedute per parlare di sforzo medio.' },
  'fase.caricoAltoSedute': { v: 2, fonte: 'scelta', nota: 'Sforzo medio (RPE) molto alto nelle ultime 2 sedute: niente aumenti.' },
  'fase.rpeAlto': { v: 9, fonte: 'scelta', nota: 'RPE medio da 9 in su: il documento invita a evitare il cedimento sistematico (MB7) ma non dà una soglia.' },

  // ---- Prestazione atletica
  'variazione.motivoMinCaratteri': { v: 5, fonte: 'scelta', nota: 'Il motivo di una variazione si scrive in almeno 5 caratteri: non può essere vuoto.' },
  'fase.settimaneMinime': { v: 2, fonte: 'scelta', nota: 'Servono almeno 2 settimane precedenti con carico sportivo registrato per dire che questa è più alta del solito.' },
  'prestazione.minimoMisure': { v: 2, fonte: 'scelta', nota: 'Per dire «migliorato» o «peggiorato» servono almeno 2 risultati dello stesso test.' },
  'prestazione.giorniLatiVicini': { v: 14, fonte: 'scelta', nota: 'Destra e sinistra dello stesso test si confrontano solo se misurate a non più di 14 giorni di distanza.' },
  'prestazione.periodoBreveGiorni': { v: 21, fonte: 'scelta', nota: 'Sotto 21 giorni il periodo è breve: i risultati possono variare per errore di misura o per il giorno.' },
  'prestazione.giorniDaGara': { v: 2, fonte: 'scelta', nota: 'Un test a non più di 2 giorni da una gara è meno affidabile.' },
  'prestazione.testVecchioGiorni': { v: 120, fonte: 'scelta', nota: 'Con l\'ultimo test di oltre 120 giorni fa si invita a ripeterli.' },
  'prestazione.cambioMinimoPct': { v: 2.5, fonte: 'scelta', nota: 'Sotto il 2,5% di variazione un risultato è «stabile»: potrebbe essere errore di misura.' },
};

export const p = (chiave) => {
  const x = PARAMETRI[chiave];
  if (!x) throw new Error(`Parametro sconosciuto: ${chiave}`);
  return x.v;
};

// Testo breve per mostrare la provenienza di un parametro.
export function provenienza(chiave) {
  const x = PARAMETRI[chiave];
  if (!x) return '';
  return `${FONTI[x.fonte]}${x.rif ? ` (${x.rif})` : ''}`;
}
