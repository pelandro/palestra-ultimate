// Tutti i numeri che guidano la programmazione adattiva, in UN solo posto e ciascuno con la sua provenienza.
// Regola: un numero qui o viene dai documenti di partenza (docs/kit/01, con il punto «MB») oppure è dichiarato
// «scelta applicata» (una scelta prudente dell'app, non una verità scientifica). Nessun altro file del core
// contiene soglie: così è facile vedere che cosa è fondato e che cosa è una convenzione, e cambiarlo.
// Un test verifica che ogni parametro abbia la provenienza e che sia descritto in docs/PROGRAMMAZIONE.md.

export const FONTI = { documento: 'documento di partenza', scelta: 'scelta applicata' };

export const PARAMETRI = {
  // ---- Massimali e carichi
  'stima.maxRep': { v: 10, fonte: 'documento', rif: 'MB11', nota: 'Oltre 10 ripetizioni la stima del massimale è troppo incerta.' },
  'stima.maxRiserva': { v: 3, fonte: 'scelta', nota: 'Serie con più di 3 ripetizioni in riserva non entrano nella stima: sarebbe una congettura.' },
  'stima.maxRepEffettive': { v: 12, fonte: 'scelta', nota: 'Ripetizioni + riserva oltre 12: la formula non è più ragionevole.' },
  'stima.sedute': { v: 3, fonte: 'scelta', nota: 'La stima è la mediana delle migliori delle ultime 3 sedute: una seduta anomala non la sposta.' },
  'stima.giorniDatata': { v: 84, fonte: 'scelta', nota: 'Una stima più vecchia di 12 settimane è «datata»: vale meno e va rivista.' },
  'prova.giorniValida': { v: 90, fonte: 'scelta', nota: 'Una prova di forza più vecchia di circa 3 mesi è «datata»: si usa con cautela e si invita a ripeterla.' },
  'carico.passoKg': { v: 2.5, fonte: 'scelta', nota: 'Salto minimo tra due carichi con bilanciere, trap bar, cavi e macchine.' },
  'carico.passoManubriKg': { v: 2, fonte: 'scelta', nota: 'Salto minimo con manubri e kettlebell.' },

  // ---- Progressione
  'progressione.sedute': { v: 2, fonte: 'scelta', nota: 'Servono almeno 2 sedute coerenti prima di proporre un aumento: mai una sola.' },
  'progressione.eccessoRpe': { v: 1, fonte: 'scelta', nota: 'Sforzo oltre l\'obiettivo di almeno 1 punto in due sedute di fila: si propone di ridurre.' },
  'stallo.sedute': { v: 4, fonte: 'scelta', nota: 'Quattro sedute senza miglioramento della stessa misura sono uno stallo documentato.' },
  'saltato.sedute': { v: 2, fonte: 'scelta', nota: 'Esercizio saltato in 2 delle ultime 3 sedute in cui era previsto: si chiede il perché.' },

  // ---- Volume
  'volume.contattiPlioSeduta': { v: 40, fonte: 'documento', rif: 'MB8', nota: 'Oltre circa 40 contatti pliometrici in una seduta la qualità cala: si tengono bassi.' },
  'volume.saltoSettimana': { v: 1.5, fonte: 'scelta', nota: 'Serie dirette di un gruppo oltre 1,5 volte la media delle 3 settimane precedenti: si chiede se è voluto.' },
  'volume.settimanePrecedenti': { v: 3, fonte: 'scelta', nota: 'Settimane precedenti usate come confronto per il volume.' },
  'volume.similiSeduta': { v: 4, fonte: 'scelta', nota: 'Quattro o più esercizi dello stesso movimento nella stessa seduta: probabile ripetizione inutile.' },

  // ---- Calendario
  'fase.giorniAvvicinamento': { v: 14, fonte: 'scelta', nota: 'Una gara A o B nei prossimi 14 giorni sposta l\'attenzione sull\'avvicinamento.' },
  'fase.giorniSettimanaGara': { v: 4, fonte: 'scelta', nota: 'Con la gara entro 4 giorni è la «settimana di gara».' },
  'fase.giorniDopoTorneo': { v: 4, fonte: 'scelta', nota: 'Nei 4 giorni dopo un torneo si valuta il rientro.' },
  'fase.caricoAltoSedute': { v: 2, fonte: 'scelta', nota: 'Sforzo medio (RPE) molto alto nelle ultime 2 sedute: niente aumenti.' },
  'fase.rpeAlto': { v: 9, fonte: 'documento', rif: 'MB6', nota: 'Evitare il cedimento sistematico quando la priorità è la qualità esplosiva.' },

  // ---- Prestazione atletica
  'prestazione.minimoMisure': { v: 2, fonte: 'scelta', nota: 'Per dire «migliorato» o «peggiorato» servono almeno 2 risultati dello stesso test.' },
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
  return x.fonte === 'documento' ? `${FONTI.documento}${x.rif ? ` (${x.rif})` : ''}` : FONTI.scelta;
}
