// Tutti i numeri che guidano la programmazione adattiva, in UN solo posto e ciascuno con la sua provenienza.
// Regola: un numero qui o viene dai documenti di partenza (docs/kit/01, con il punto «MB») oppure è dichiarato
// «scelta applicata» (una scelta prudente dell'app, non una verità scientifica) oppure «regola del progetto» (già in CLAUDE.md). Nessun altro file del core
// contiene soglie: così è facile vedere che cosa è fondato e che cosa è una convenzione, e cambiarlo.
// Un test verifica che ogni parametro abbia la provenienza e che sia descritto in docs/PROGRAMMAZIONE.md.

export const FONTI = { documento: 'documento di partenza', scelta: 'scelta applicata', progetto: 'regola del progetto' };

export const PARAMETRI = {
  // ---- Massimali e carichi
  'stima.maxRep': { v: 10, fonte: 'progetto', nota: 'Oltre 10 ripetizioni la stima del massimale è troppo incerta (regola del progetto: il tetto vale solo per la stima, mai per ciò che si registra). Le formule sono più accurate con 3–6 ripetizioni e peggiorano oltre le 10 (MB23).' },
  'stima.maxRiserva': { v: 3, fonte: 'scelta', nota: 'Serie con più di 3 ripetizioni in riserva non entrano nella stima: sarebbe una congettura.' },
  'stima.maxRepEffettive': { v: 12, fonte: 'scelta', nota: 'Ripetizioni + riserva oltre 12: la formula non è più ragionevole.' },
  'stima.sedute': { v: 3, fonte: 'scelta', nota: 'La stima è la mediana delle migliori delle ultime 3 sedute: una seduta anomala non la sposta.' },
  'stima.minSedute': { v: 2, fonte: 'scelta', nota: 'Servono almeno 2 sedute con carico per una stima usabile nel proporre un carico; con 1 sola è solo indicativa.' },
  'stima.giorniDatata': { v: 84, fonte: 'scelta', nota: 'Una stima più vecchia di 12 settimane è «datata»: vale meno e va rivista.' },
  'prova.giorniValida': { v: 90, fonte: 'scelta', nota: 'Una prova di forza più vecchia di circa 3 mesi è «datata»: si usa con cautela e si invita a ripeterla.' },
  'riferimento.divergenzaPct': { v: 10, fonte: 'scelta', nota: 'Se la stima dalle sedute e la prova di forza differiscono di almeno il 10% lo si dice: conta la più recente.' },
  'carico.passoKg': { v: 2.5, fonte: 'scelta', nota: 'Salto minimo tra due carichi con bilanciere, trap bar, cavi e macchine.' },
  'carico.passoManubriKg': { v: 2, fonte: 'scelta', nota: 'Salto minimo con manubri e kettlebell.' },

  // ---- Serie differenziate
  'serie.leggeraPctMin': { v: 50, fonte: 'scelta', nota: 'Percentuale minima del carico della serie pesante che si può indicare per le serie leggere.' },
  'serie.leggeraPctMax': { v: 100, fonte: 'scelta', nota: 'Percentuale massima: al 100% le serie cambiano solo per le ripetizioni.' },
  'serie.leggeraPctProposta': { v: 90, fonte: 'scelta', nota: 'Valore che compare accendendo le serie leggere: si cambia liberamente.' },

  // ---- Progressione
  'progressione.sedute': { v: 2, fonte: 'scelta', nota: 'Servono almeno 2 sedute coerenti prima di proporre un aumento; una sola basta solo se era molto facile (taratura).' },
  'progressione.eccessoRpe': { v: 1, fonte: 'scelta', nota: 'Sforzo oltre l\'obiettivo di almeno 1 punto in due sedute di fila: si propone di ridurre.' },
  'progressione.margineMinimo': { v: 2, fonte: 'scelta', nota: 'Senza un RPE obiettivo, dopo la domanda «quante ripetizioni avevi ancora?» servono almeno 2 ripetizioni di riserva per proporre un aumento.' },
  'progressione.seduteQualita': { v: 4, fonte: 'scelta', nota: "Salti, lanci senza carico e mobilità: dopo 4 sedute con tutte le serie completate si propone una variante più impegnativa (da semplice a complesso). Si valutano dalla qualità, non dalle ripetizioni: le ricerche non danno un numero di sedute." },
  'stallo.sedute': { v: 4, fonte: 'scelta', nota: 'Quattro sedute senza miglioramento della stessa misura sono uno stallo documentato. Una definizione operativa di stallo non esiste nelle ricerche; il primo aumento di forza si vede verso la quarta settimana e il plateau tra l\'ottava e la dodicesima (MB24).' },
  'stallo.rpeMeno': { v: 1, fonte: 'scelta', nota: 'Stesso carico e stesse ripetizioni con uno sforzo (RPE) più basso di almeno 1 punto contano come progresso, non come stallo.' },
  'stallo.giorniTraSedute': { v: 10, fonte: 'scelta', nota: "Se tra una seduta e l'altra dello stesso esercizio passano in media più di 10 giorni, la causa più semplice dello stallo è la poca continuità." },
  'stallo.sforzoBasso': { v: 1, fonte: 'scelta', nota: "Stallo con uno sforzo medio sotto l'obiettivo di almeno 1 punto RPE: si propone di lavorare più vicino all'obiettivo, non di cambiare esercizio." },
  'stallo.sforzoAlto': { v: 0.5, fonte: 'scelta', nota: "Stallo con uno sforzo medio sopra l'obiettivo di almeno mezzo punto RPE: si propone una serie in meno per una o due settimane." },
  'stallo.diffusaMin': { v: 3, fonte: 'scelta', nota: "Con almeno 3 esercizi di forza fermi insieme e con sforzo pieno (e almeno metà di quelli valutati) si parla di stanchezza generale, non di esercizi da cambiare." },
  'stallo.interventiGiorni': { v: 84, fonte: 'scelta', nota: "Gli interventi contro lo stallo degli ultimi 84 giorni (12 settimane) contano per decidere il passo successivo: prima una serie, poi la fascia, la variante per ultima." },
  'blocco.sostituzioniMax': { v: 2, fonte: 'scelta', nota: "Tra un blocco e l'altro si propongono al massimo 2 esercizi sostituiti: continuità prima della varietà." },
  'blocco.sedutePerSerie': { v: 3, fonte: 'scelta', nota: "Servono almeno 3 sedute dell'esercizio per dire quante serie si fanno di solito." },
  'suggerimenti.giorniRifiuto': { v: 14, fonte: 'scelta', nota: "Una proposta sulla scheda chiusa dall'utente non ricompare in Oggi per 14 giorni." },
  'variazione.recuperoMaxSec': { v: 600, fonte: 'progetto', nota: "Un recupero tra le serie si può scrivere fino a 600 secondi (10 minuti)." },
  'settimana.oreDopoTorneo': { v: 72, fonte: 'scelta', nota: "Nella settimana modificata, dopo un torneo le gambe pesanti e i salti aspettano circa 72 ore se i giorni lo permettono. Le ricerche mostrano un recupero lento dopo più partite, senza un numero valido per tutti." },
  'taratura.rpeMeno': { v: 2, fonte: 'scelta', nota: "Una seduta è «molto facile» se tutte le serie sono in cima alla fascia e lo sforzo medio è almeno 2 punti RPE sotto l'obiettivo: solo così basta una seduta per proporre di salire." },
  'taratura.suMaxPct': { v: 10, fonte: 'scelta', nota: "Dopo una seduta molto facile il carico proposto sale al massimo del 10% (almeno un passo)." },
  'taratura.sottoReps': { v: 2, fonte: 'scelta', nota: "Una seduta è «molto pesante» se la prima serie finisce più di 2 ripetizioni sotto il minimo della fascia." },
  'taratura.giuMaxPct': { v: 15, fonte: 'scelta', nota: "Dopo una seduta molto pesante, o una pausa molto lunga, il carico proposto scende al massimo del 15%." },
  'rientro.giorni': { v: 21, fonte: 'scelta', nota: "Dopo 21 giorni senza un esercizio si parla di rientro: prima si riprende da dove si era." },
  'rientro.giorniLunga': { v: 56, fonte: 'scelta', nota: "Oltre 56 giorni (8 settimane) la pausa è lunga: riduzione più ampia e una serie in meno per due settimane." },
  'rientro.menoPct': { v: 10, fonte: 'scelta', nota: "Al rientro il carico proposto è circa il 10% in meno. Le ricerche non fissano un valore: è una partenza prudente che si corregge dopo la prima seduta." },
  'rientro.risalitaPct': { v: 5, fonte: 'scelta', nota: "Nelle sedute di ripresa si risale di circa il 5% per volta (almeno un passo), mai oltre il carico di prima della pausa." },
  'rientro.sedute': { v: 4, fonte: 'scelta', nota: "Le prime 4 sedute dopo una pausa sono di ripresa: si risale più in fretta e non contano per lo stallo." },
  'progressione.passoGrandePct': { v: 10, fonte: 'scelta', nota: "Se il passo di carico è più del 10% del carico attuale, prima si aggiungono ripetizioni oltre la fascia." },
  'progressione.repsExtraPassoGrande': { v: 2, fonte: 'scelta', nota: "Quante ripetizioni oltre la cima della fascia servono prima di un salto di peso grande." },
  'saltato.finestra': { v: 3, fonte: 'scelta', nota: 'Finestra delle ultime 3 sedute in cui era previsto l\'esercizio, per contare quante volte è stato saltato.' },
  'saltato.sedute': { v: 2, fonte: 'scelta', nota: 'Esercizio saltato in 2 delle ultime 3 sedute in cui era previsto: si chiede il perché.' },

  // ---- Superset (nessuna ricerca li riguarda: sono tutte scelte applicate, prudenti)
  'superset.recuperoEsigenteSec': { v: 120, fonte: 'scelta', nota: 'Un esercizio con recupero di almeno 120 secondi (o principale) è «impegnativo»: ha bisogno del suo recupero completo e non si abbina a un altro impegnativo. La meta-analisi sui superset (MB55) non dà una soglia: è una scelta dell\'app.' },

  // ---- Volume
  'volume.contattiPlioSeduta': { v: 80, fonte: 'scelta', nota: 'Oltre 80 contatti pliometrici in una seduta si segnala di partire più bassi e salire gradualmente. È il valore più basso di una linea guida (80–100 per i principianti, MB31), non uno studio: le ricerche non stabiliscono un numero ottimale e più salti non danno effetti maggiori (MB21).' },
  // ---- salti nella settimana (0.57): contatti = atterraggi su tutti i lati (docs/kit/08, MB56)
  'plio.contattiSettimanaMin': { v: 40, fonte: 'scelta', nota: 'La creazione guidata parte da almeno 40 contatti di salto a settimana: il basso degli studi (40–60 contatti due volte a settimana hanno già migliorato il salto). Non conta i salti fatti giocando.' },
  'plio.contattiSettimanaMax': { v: 60, fonte: 'scelta', nota: 'La creazione guidata non parte oltre i 60 contatti a settimana: si sale dopo, se la qualità regge.' },
  'plio.livelloPartenza': { v: 2, fonte: 'documento', rif: 'MB62', nota: 'Una scheda nuova parte con salti fino al livello 2, qualunque sia l\'esperienza in palestra: gli anni di pesi non sono esperienza di salti. I più difficili (salti in basso, balzi) entrano se li fai già o li scegli tu.' },
  'plio.ripetizioniPartenza': { v: 5, fonte: 'scelta', nota: 'Per arrivare ai contatti di partenza i salti semplici salgono prima fino a 5 ripetizioni per serie (costa pochi secondi), poi di serie.' },
  'plio.serieMinTempo': { v: 3, fonte: 'scelta', nota: 'Quando manca il tempo i salti di chi gioca non scendono sotto 3 serie finché si può ridurre altro: sono pochi minuti e il lavoro più specifico della seduta.' },
  'plio.contattiObiettivo': { v: 80, fonte: 'scelta', nota: 'La crescita proposta arriva a circa 80 contatti a settimana; da lì si passa a un salto più difficile.' },
  'plio.contattiTettoSettimana': { v: 120, fonte: 'scelta', nota: 'Oltre 120 contatti a settimana si segnala: le dosi più alte degli studi non hanno dato vantaggi chiari.' },
  'plio.passoMassimoPct': { v: 15, fonte: 'scelta', nota: 'La crescita si propone di una ripetizione per serie, e solo se aggiunge al massimo il 15% dei contatti della settimana (la revisione sul calcio indica circa il 10%).' },
  'plio.giorniTraCrescite': { v: 7, fonte: 'scelta', nota: 'Tra due aumenti di salti passa almeno una settimana.' },
  'plio.sedutePerCrescita': { v: 2, fonte: 'scelta', nota: 'Per proporre più salti servono 2 sedute complete con la qualità mantenuta e senza fastidi.' },
  'plio.ripetizioniMaxSerie': { v: 10, fonte: 'scelta', nota: 'La crescita non porta una serie di salti oltre 10 ripetizioni: oltre, la qualità è difficile da mantenere.' },
  'tenute.giorniPrimaGara': { v: 3, fonte: 'scelta', nota: 'Con una gara entro 3 giorni, nella seduta di oggi si può sostituire metà dello squat con spinte brevi contro i fermi (MB61: un solo studio su una seduta).' },
  'gara.orePrimaNonAbituato': { v: 72, fonte: 'scelta', nota: 'Per chi ha poca esperienza, salti e gambe pesanti si tengono lontani dalla gara di almeno 72 ore invece di 48: lo studio sull\'Ultimate (MB57) misura il calo fino a 48 ore in giocatori abituati.' },
  'volume.serieMinPrincipale': { v: 2, fonte: 'documento', rif: 'MB20', nota: 'Per i lavori principali 2–3 serie per esercizio e per seduta bastano per la forza; sotto le 2 serie lo stimolo può essere scarso.' },
  'volume.serieMaxPrincipale': { v: 5, fonte: 'documento', rif: 'MB6', nota: 'Per i lavori principali il documento di partenza riporta fino a 5 serie; 4–6 serie non risultano superiori a 2–3 (MB20).' },
  'volume.saltoSettimana': { v: 1.5, fonte: 'scelta', nota: 'Serie dirette di un gruppo oltre 1,5 volte la media delle 3 settimane precedenti: si chiede se è voluto. Non è un indicatore validato del rischio di infortunio (il rapporto acuto/cronico è contestato, MB28).' },
  'volume.mediaMinimaSalto': { v: 3, fonte: 'scelta', nota: 'Il salto del volume si segnala solo se la media delle settimane precedenti è di almeno 3 serie dirette per quel gruppo.' },
  'volume.settimanePrecedenti': { v: 3, fonte: 'scelta', nota: 'Settimane precedenti usate come confronto per il volume.' },
  'volume.similiSeduta': { v: 4, fonte: 'scelta', nota: 'Quattro o più esercizi dello stesso movimento nella stessa seduta: probabile ripetizione inutile.' },

  // ---- Calendario
  'durata.pausaFinaleMin': { v: 20, fonte: 'scelta', nota: 'Se dall\'ultima serie fatta sono passati più di 20 minuti, alla chiusura si propone la durata fino all\'ultima serie (correggibile).' },
  'fase.giorniAvvicinamento': { v: 14, fonte: 'scelta', nota: 'Una gara A o B nei prossimi 14 giorni sposta l\'attenzione sull\'avvicinamento.' },
  'fase.giorniSettimanaGara': { v: 4, fonte: 'scelta', nota: 'Con la gara entro 4 giorni è la «settimana di gara».' },
  'fase.giorniPrimaPartita': { v: 2, fonte: 'scelta', nota: 'Una partita non «Principale» non apre i 14 giorni di avvicinamento: conta solo nei 2 giorni prima (niente aumenti), coerente con le 48 ore di MB25. Altrimenti con una partita a settimana non si salirebbe mai.' },
  'fase.giorniDopoTorneo': { v: 4, fonte: 'scelta', nota: 'Nei 4 giorni dopo un torneo si valuta il rientro.' },
  'salute.pesoGiorniMax': { v: 30, fonte: 'scelta', nota: 'Una pesata di Apple Salute più vecchia di 30 giorni non si propone per il profilo.' },
  'salute.pesoDifferenzaKg': { v: 0.5, fonte: 'scelta', nota: 'Il peso di Salute si propone se differisce di almeno 0,5 kg da quello del profilo: sotto è la variazione di un giorno.' },
  'salute.giorniAttivita': { v: 7, fonte: 'scelta', nota: 'Corse e allenamenti di frisbee di Apple Salute non ancora nell\'app si propongono in Oggi per 7 giorni (oggi compreso).' },
  'salute.stessoInizioMin': { v: 20, fonte: 'scelta', nota: 'Una corsa di Salute che inizia entro 20 minuti da una già registrata quel giorno è la stessa: non si propone.' },
  'campo.giorniPromemoria': { v: 2, fonte: 'scelta', nota: "Un allenamento di Ultimate abituale (giorni di campo del profilo) non registrato si ricorda in Oggi nei 2 giorni successivi, poi il promemoria sparisce: dopo, minuti e fatica sono difficili da ricordare." },
  'carico.giorniFinestra': { v: 7, fonte: 'scelta', nota: 'Il carico recente si guarda sugli ultimi 7 giorni (non sulla settimana di calendario): di lunedì, dopo un fine settimana duro, la settimana di calendario sarebbe ancora vuota.' },
  'carico.finestrePrecedenti': { v: 3, fonte: 'scelta', nota: 'Il «solito» dell\'atleta è la media dei 3 periodi di 7 giorni precedenti (o delle 3 settimane precedenti nei Progressi), contando solo quelli con carico registrato.' },
  'fase.saltoCarico': { v: 1.5, fonte: 'scelta', nota: 'Carico sportivo della settimana oltre 1,5 volte la media delle precedenti: si invita a ridurre la palestra. Non è un indicatore validato del rischio di infortunio (il rapporto acuto/cronico è contestato, MB28).' },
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
  'prestazione.cmjVariabilitaPct': { v: 5.8, fonte: 'documento', rif: 'MB26', nota: 'Per l\'altezza del CMJ il coefficiente di variazione è del 3,8–5,8%: sotto il limite alto una variazione non si distingue dalla variabilità.' },
  'prestazione.mdcSprint10': { v: 0.044, fonte: 'documento', rif: 'MB26', nota: 'Variazione minima rilevabile (MDC95) dello sprint 0–10 m con fotocellule, in secondi.' },
  'prestazione.mdcSprint20': { v: 0.057, fonte: 'documento', rif: 'MB26', nota: 'Variazione minima rilevabile (MDC95) dello sprint 0–20 m con fotocellule, in secondi.' },
  'prestazione.giorniMinimiTest': { v: 7, fonte: 'documento', rif: 'MB26', nota: 'La finestra tra due test dello stesso tipo più usata negli studi è di 7 giorni: più ravvicinati si segnalano.' },
  'garmin.giorniRecenti': { v: 7, fonte: 'scelta', nota: 'I dati dell\'orologio recenti si guardano sugli ultimi 7 giorni, come il carico: mai un valore solo.' },
  'garmin.giorniBase': { v: 28, fonte: 'scelta', nota: 'La «tua media» è quella dei 28 giorni che precedono gli ultimi 7.' },
  'garmin.minimoRecenti': { v: 4, fonte: 'scelta', nota: 'Servono almeno 4 giorni con il dato negli ultimi 7 per parlarne.' },
  'garmin.minimoBase': { v: 7, fonte: 'scelta', nota: 'Servono almeno 7 giorni precedenti con il dato per confrontare con la tua media.' },
  'garmin.sogliaDeviazioni': { v: 1, fonte: 'scelta', nota: 'Una media recente entro 1 deviazione standard dalla tua media è «in linea»; oltre si dice più alta o più bassa, senza giudizio.' },
  'garmin.oreAggiornamento': { v: 6, fonte: 'scelta', nota: 'L\'aggiornamento automatico parte solo se l\'ultimo è più vecchio di 6 ore.' },
  'garmin.minutiTraTentativi': { v: 30, fonte: 'scelta', nota: 'Dopo un tentativo, riuscito o no, non se ne fa un altro prima di 30 minuti.' },
  'garmin.giorniAttivita': { v: 7, fonte: 'scelta', nota: "Un allenamento di Ultimate registrato dall'orologio e non ancora nell'app si propone in Oggi per 7 giorni (oggi compreso): la durata è misurata, la fatica si scrive a memoria e dopo una settimana è difficile ricordarla." },
  'garmin.giorniRegistrazione': { v: 14, fonte: 'scelta', nota: 'Con la registrazione automatica si guardano le attività dell\'orologio degli ultimi 14 giorni (oggi compreso), gli stessi che scarica ogni aggiornamento: quelle più vecchie non si aggiungono da sole.' },
  'garmin.giorniAggiornamento': { v: 14, fonte: 'scelta', nota: 'Ogni aggiornamento scarica gli ultimi 14 giorni (il Worker ne ammette fino a 31).' },
  'prestazione.cambioMinimoPct': { v: 2.5, fonte: 'scelta', nota: 'Soglia di partenza per i test senza dati di affidabilità (505, pro-agility, squat jump, salto in lungo): sotto il 2,5% un risultato è «stabile», ma non è una soglia validata.' },

  // ---- Prescrizione consigliata (core/prescrizione.js)
  'prescrizione.rpeMaxPrincipiante': { v: 7, fonte: 'scelta', nota: "Con esperienza breve (meno di 1 anno) lo sforzo obiettivo di forza e potenza non supera RPE 7, circa 3 ripetizioni in riserva. Scelta prudente: i guadagni di forza risultano simili con riserve diverse (MB33) e la priorità è la tecnica." },
  'prescrizione.serieMaxPrincipiante': { v: 3, fonte: 'documento', rif: 'MB32', nota: "Con esperienza breve i lavori principali partono da al massimo 3 serie: per la forza 2–3 serie per esercizio bastano (position stand ACSM 2026, adulti sani)." },
  'prescrizione.livelloAvanzato': { v: 3, fonte: 'scelta', nota: "Esercizi di livello 3 (avanzati) con esperienza breve: si suggerisce una versione più facile, senza toglierli." },
  'prescrizione.riduzioneSerieStagione': { v: 1, fonte: 'scelta', nota: "In stagione i lavori principali e complementari perdono una serie (mai sotto 2), con stessi carichi e ripetizioni. Scelta applicata ispirata al mantenimento con meno volume e intensità mantenuta (MB36, calciatori: trasferimento all'Ultimate non stabilito)." },
  'prescrizione.seriePriorita': { v: 1, fonte: 'scelta', nota: "Un esercizio che allena una priorità del profilo riceve una serie in più (fino al massimo di 5). Le ricerche non dicono come distribuire le priorità: è una scelta dell'app." },
  'prescrizione.riduzioneVolumeGaraPct': { v: 50, fonte: 'documento', rif: 'MB36', nota: "Vicino a una gara le serie scendono circa della metà, senza ridurre carico né ripetizioni: nel taper il volume scende del 41–60% mantenendo intensità e frequenza (sport prevalentemente individuali; trasferimento all'Ultimate non stabilito)." },
  'prescrizione.ripetizioniMaxPotenza': { v: 24, fonte: 'documento', rif: 'MB32', nota: "Negli esercizi di potenza con carico al massimo circa 24 ripetizioni in tutto per esercizio (volume basso-moderato e fase concentrica veloce, ACSM 2026)." },

  // ---- Controllo della scheda (core/qualitaProgramma.js) e durata stimata (core/durata.js)
  'qualita.oreDistanzaCampo': { v: 3, fonte: 'documento', rif: 'MB35', nota: "Palestra esplosiva e allenamento di campo nello stesso giorno: si suggerisce di separarli di almeno 3 ore. Nello studio l'interferenza con la forza esplosiva non era significativa con almeno 3 ore di distanza; l'aerobico studiato non equivale a un allenamento di Ultimate." },
  'qualita.orePrimaGara': { v: 48, fonte: 'documento', rif: 'MB25', nota: "Tra una seduta di forza o potenza per le gambe e una partita si lasciano almeno 48 ore: è il recupero più usato dai tecnici, non una soglia sperimentale." },
  'qualita.seduteGambe': { v: 3, fonte: 'scelta', nota: "Con almeno 3 sedute, per chi gioca o punta sulla forza, l'app segnala se la forza per le gambe non ha almeno 2 esposizioni, una di ginocchio e una d'anca (le 2 esposizioni da MB32; la soglia delle 3 sedute è una scelta dell'app)." },
  'qualita.frequenzaForza': { v: 2, fonte: 'documento', rif: 'MB32', nota: "Se la forza è una priorità, la scheda la allena in almeno 2 sedute a settimana (ACSM 2026: almeno 2 sedute a settimana per la forza)." },
  'qualita.prevenzioneSettimana': { v: 1, fonte: 'documento', rif: 'MB38', nota: "Almeno una seduta a settimana con un lavoro per ischiocrurali o adduttori: i protocolli studiati in stagione scendono a 1 volta a settimana e funzionano con la continuità." },
  'qualita.squilibrioRapporto': { v: 2, fonte: 'scelta', nota: "Serie di spinta oltre il doppio di quelle di tirata (o viceversa), o di ginocchio oltre il doppio di quelle d'anca: si chiede se è voluto. Non è un limite: le ricerche fornite non danno un rapporto ideale." },
  'qualita.squilibrioMinSerie': { v: 6, fonte: 'scelta', nota: "Lo squilibrio si guarda solo se le due parti insieme hanno almeno 6 serie nella settimana: con pochi esercizi il rapporto non dice nulla." },
  'durata.secondiRipetizione': { v: 4, fonte: 'scelta', nota: "Tempo stimato per una ripetizione (discesa controllata e salita), per stimare la durata di una seduta." },
  'durata.secondiPreparazioneSerie': { v: 20, fonte: 'scelta', nota: "Tempo stimato per prepararsi a ogni serie (posizione, carico, respirazione)." },
  'durata.secondiCambioEsercizio': { v: 90, fonte: 'scelta', nota: "Tempo stimato per passare da un esercizio al successivo (attrezzi e carichi)." },
  'durata.minutiRiscaldamento': { v: 10, fonte: 'documento', rif: 'MB16', nota: "Riscaldamento e mobilità inclusi nella durata stimata: il documento di partenza indica 8–12 minuti (indicazione di coach)." },
  'durata.recuperoPredefinitoSec': { v: 90, fonte: 'scelta', nota: "Recupero usato nella stima quando la prescrizione non lo indica (come il recupero predefinito delle impostazioni)." },

  // ---- Adattamento della scheda intera (core/adattamento.js)
  'adattamento.settimane': { v: 4, fonte: 'scelta', nota: "L'andamento della scheda si guarda sulle ultime 4 settimane: abbastanza per non reagire a una seduta sola." },
  'adattamento.minSedutePreviste': { v: 4, fonte: 'scelta', nota: "Servono almeno 4 sedute previste nel periodo per parlare di aderenza." },
  'adattamento.aderenzaBassaPct': { v: 60, fonte: 'scelta', nota: "Meno del 60% delle sedute previste svolte: si propone una scheda più sostenibile (meno sedute o più brevi), mai di recuperare quelle saltate." },
  'adattamento.minSeduteDurata': { v: 3, fonte: 'scelta', nota: "Servono almeno 3 sedute svolte con la durata registrata per confrontarla con il tempo disponibile." },
  'adattamento.durataOltrePct': { v: 15, fonte: 'scelta', nota: "Durata mediana delle sedute oltre il tempo disponibile del 15%: si propone di accorciare partendo da ciò che non è prioritario." },
  'adattamento.quotaStalliPct': { v: 50, fonte: 'scelta', nota: "Almeno metà degli esercizi principali in stallo nello stesso periodo: si propone di rivedere il blocco (non lo si cambia da soli)." },
  'adattamento.quotaSforzoAltoPct': { v: 50, fonte: 'scelta', nota: "Sforzo oltre l'obiettivo nella maggior parte (almeno metà) delle sedute del periodo: si propone una settimana più leggera, solo se anche un altro segnale va nella stessa direzione." },

  // ---- Test di velocità e resistenza intermittente
  'adattamento.segnaliConcordi': { v: 2, fonte: 'scelta', nota: "Una settimana più leggera si propone solo se almeno 2 segnali vanno nella stessa direzione (sforzo alto, progressione ferma, campo più carico): mai per un segnale solo." },
  // ---- Motore di creazione delle schede (0.20.0: core/muscoli.js, core/obiettivi.js, core/generatore.js; fonti in docs/kit/06)
  'volume.pesoIndiretto': { v: 0.5, fonte: 'documento', rif: 'MB41', nota: "Nel volume per muscolo una serie conta 1 per i muscoli allenati direttamente e 0,5 per quelli coinvolti indirettamente: il conteggio «frazionario» ha avuto l'evidenza più forte nelle meta-regressioni di Pelland 2026." },
  'dose.ipertrofiaMin': { v: 10, fonte: 'documento', rif: 'MB32', nota: "Con obiettivo massa muscolare il riferimento minimo è di 10 serie (frazionarie) a settimana per muscolo: ACSM 2026 indica volumi più alti (≥ 10 serie a settimana) per l'ipertrofia; la dose-risposta è graduale (MB41)." },
  'dose.ipertrofiaAllenato': { v: 14, fonte: 'scelta', nota: "Per chi si allena da almeno un anno il riferimento sale a 14 serie a settimana per muscolo: più volume dà più crescita ma con rendimenti decrescenti (MB41). Il valore preciso è una scelta dell'app: le ricerche non danno un volume ottimale per livello." },
  'dose.forzaEsposizioni': { v: 2, fonte: 'documento', rif: 'MB32', nota: "Con obiettivo forza ogni movimento principale (squat, stacco, spinta, tirata) compare in almeno 2 sedute a settimana, se le sedute sono almeno 2 (ACSM 2026; a parità di volume la frequenza serve soprattutto a distribuirlo, MB42)." },
  'dose.forzaSerieEsposizione': { v: 3, fonte: 'documento', rif: 'MB32', nota: "Per la forza 2–3 serie per esercizio e per seduta: con 2 esposizioni il riferimento per i gruppi principali è di circa 6 serie a settimana." },
  'dose.mantenimentoSerie': { v: 6, fonte: 'documento', rif: 'MB43', nota: "In stagione o in pausa il volume di riferimento dei gruppi principali non supera circa 6 serie a settimana: in calciatori professionisti circa una seduta a settimana di circa 6 serie per le gambe ha mantenuto sprint, salto e forza (un solo studio, trasferimento all'Ultimate non stabilito)." },
  'dose.secondarioPct': { v: 50, fonte: 'scelta', nota: "Un obiettivo secondario riceve metà del volume di riferimento del primario; per lo sport e la potenza la parte alta del corpo è trattata come secondaria. Le ricerche non dicono come combinare più obiettivi: è una scelta dell'app." },
  'dose.serieMaxComplementare': { v: 4, fonte: 'scelta', nota: "Per avvicinarsi al volume di riferimento il motore aggiunge serie agli esercizi complementari e monoarticolari fino a 4 per seduta; oltre, conviene un secondo esercizio o un'altra seduta (rendimenti decrescenti, MB41)." },
  'dose.serieMaxMuscoloSeduta': { v: 10, fonte: 'scelta', nota: "Il motore non mette più di 10 serie (frazionarie) per lo stesso muscolo nella stessa seduta: il resto va in un'altra seduta. Le ricerche indicano rendimenti decrescenti (MB41) ma non un limite per seduta: è una scelta dell'app." },
  'scopo.forzaRepsMin': { v: 3, fonte: 'documento', rif: 'MB6', nota: "Lavori principali con scopo forza: 3–6 ripetizioni con carichi alti (documento di partenza; ACSM 2026 indica carichi ≥ 80% 1RM per la forza, MB32)." },
  'scopo.forzaRepsMax': { v: 6, fonte: 'documento', rif: 'MB6', nota: "Limite alto della fascia di forza (3–6 ripetizioni)." },
  'scopo.forzaRpe': { v: 8, fonte: 'documento', rif: 'MB33', nota: "Per la forza sforzo obiettivo RPE 8 (circa 2 ripetizioni in riserva): i guadagni di forza sono simili con riserve diverse, quindi non serve avvicinarsi al cedimento." },
  'scopo.forzaRecuperoSec': { v: 180, fonte: 'scelta', nota: "Recupero di 3 minuti tra le serie dei lavori di forza: i recuperi lunghi sono prudenti per i lavori principali (Grgic 2017, docs/kit/05); il valore è una scelta applicata." },
  'scopo.moderataRepsMin': { v: 6, fonte: 'scelta', nota: "Nella progressione ondulata la seconda seduta dello stesso movimento è «moderata»: 6–8 ripetizioni. La fascia è una scelta dell'app; l'ondulata ha dato più forza della lineare nelle persone allenate (MB44)." },
  'scopo.moderataRepsMax': { v: 8, fonte: 'scelta', nota: "Limite alto della seduta moderata (6–8 ripetizioni)." },
  'scopo.ipertrofiaRepsMin': { v: 6, fonte: 'scelta', nota: "Esercizi con scopo massa muscolare: 6–12 ripetizioni. Con carichi diversi l'ipertrofia risulta simile (Currier 2023, docs/kit/05): la fascia è una scelta pratica dell'app." },
  'scopo.ipertrofiaRepsMax': { v: 12, fonte: 'scelta', nota: "Limite alto della fascia per la massa muscolare (6–12 ripetizioni); le stime dello sforzo sono più precise sotto le 12 ripetizioni (Halperin 2022)." },
  'scopo.ipertrofiaRpe': { v: 8, fonte: 'scelta', nota: "Per la massa muscolare negli esercizi multiarticolari sforzo obiettivo RPE 8: più vicino al cedimento l'ipertrofia aumenta (MB33), ma il cedimento sistematico va evitato (MB7). Scelta dell'app." },
  'scopo.ipertrofiaRpeIsolamento': { v: 9, fonte: 'scelta', nota: "Negli esercizi monoarticolari, poco affaticanti, lo sforzo obiettivo sale a RPE 9 (circa 1 ripetizione in riserva), mai al cedimento come regola. Scelta dell'app basata su MB33." },
  'scopo.ipertrofiaRecuperoSec': { v: 120, fonte: 'scelta', nota: "Recupero di 2 minuti negli esercizi multiarticolari con scopo massa muscolare (recuperi lunghi con un possibile vantaggio negli allenati, Grgic 2017)." },
  'scopo.isolamentoRecuperoSec': { v: 90, fonte: 'scelta', nota: "Recupero di 90 secondi negli esercizi monoarticolari." },
  'metodo.repsLineareForza': { v: 5, fonte: 'scelta', nota: "Progressione lineare (per chi inizia): stesse ripetizioni in tutte le serie, 5 per i lavori di forza. Il carico sale solo dopo 2 sedute coerenti (regola del progetto). Nei non allenati lineare e ondulata danno risultati simili (MB44)." },
  'metodo.repsLineareIpertrofia': { v: 10, fonte: 'scelta', nota: "Progressione lineare con scopo massa muscolare: 10 ripetizioni in tutte le serie." },
  'stagione.rpeMaxPausa': { v: 7, fonte: 'scelta', nota: "In pausa o recupero lo sforzo obiettivo non supera RPE 7: si mantiene l'abitudine senza cercare il limite. Scelta dell'app." },
  'motore.iterazioniCorrezione': { v: 4, fonte: 'scelta', nota: "Il motore corregge la bozza al massimo 4 volte (controllo, correzione, nuovo controllo): ciò che resta si mostra all'utente con la soluzione." },
  'motore.alternativePosto': { v: 6, fonte: 'scelta', nota: "Per sostituire un esercizio della bozza si mostrano fino a 6 alternative con lo stesso scopo." },
  'motore.stagioneFuturaGiorni': { v: 42, fonte: 'scelta', nota: "Se la fase della stagione non è indicata, si stima dal calendario: tornei o partite nei prossimi 42 giorni (circa la durata di una scheda) dicono che la stagione è vicina o in corso. È una stima, dichiarata tale, che la risposta dell'utente sostituisce." },
  'motore.stagionePassataGiorni': { v: 28, fonte: 'scelta', nota: "Stima della fase: con gare anche negli ultimi 28 giorni la stagione è «in corso» (volume di mantenimento); con gare solo in arrivo è «preparazione»." },
  'motore.cavigliaSedute': { v: 1, fonte: 'scelta', rif: 'MB53', nota: "Per chi gioca uno sport di campo la creazione guidata mette l'equilibrio su una gamba in almeno 1 seduta a settimana: le prove sulle distorsioni vengono dal calcio (docs/kit/07), la frequenza minima è una scelta applicata." },
  // ---- Revisione del motore (0.61): docs/kit/09
  'motore.prevenzioneSedute': { v: 2, fonte: 'documento', rif: 'MB63', nota: "Fuori stagione e in preparazione adduttori, ischiocrurali ed equilibrio (o atterraggi) compaiono in 2 sedute a settimana, se ci stanno; in stagione in 1. I programmi studiati fanno 2–3 volte a settimana prima della stagione e 1 durante." },
  'motore.prevenzioneSerieBreve': { v: 2, fonte: 'scelta', rif: 'MB54', nota: "Con due sedute di prevenzione a settimana bastano 2 serie per volta: per il Nordic poche serie hanno dato aumenti di forza simili a molte (MB54)." },
  'motore.forzaSerieUnica': { v: 4, fonte: 'scelta', nota: "Se un movimento principale compare in una sola seduta a settimana può arrivare a 4 serie; con due sedute restano 3 per seduta (MB20, MB32)." },
  'motore.serieInizio': { v: 2, fonte: 'documento', rif: 'MB65', nota: "Chi inizia parte da 2 serie nei lavori complementari, nel core e nella prevenzione: nei primi mesi bastano poche serie." },
  'dose.minimoMuscolo': { v: 4, fonte: 'documento', rif: 'MB64', nota: "Per chi gioca petto e dorsali hanno un riferimento di almeno 4 serie a settimana: è il volume più basso con un effetto misurabile sulla massa nella meta-regressione di Pelland 2026." },
  'motore.minimoSpintaTirata': { v: 1, fonte: 'scelta', nota: "Quando manca il tempo resta sempre almeno 1 esercizio di spinta e 1 di tirata nella settimana: si toglie prima il core." },
  'eta.adulto': { v: 18, fonte: 'scelta', rif: 'MB66', nota: "Sotto i 18 anni la scheda ricorda che serve un adulto competente a seguire la tecnica e, per chi inizia, usa 6–8 ripetizioni al posto di quelle basse." },
  'eta.anziano': { v: 60, fonte: 'scelta', rif: 'MB67', nota: "Dai 60 anni la creazione guidata aggiunge equilibrio in 2 sedute e una salita veloce con carico moderato, evita gli esercizi più instabili e, senza sport di campo, non propone salti." },
  'eta.salitaVeloceRpe': { v: 6, fonte: 'scelta', rif: 'MB67', nota: "Dai 60 anni l'esercizio con la salita veloce si fa con un carico moderato (RPE 6): serve la velocità, non lo sforzo massimo." },
  'prestazione.cvYoyo': { v: 4.9, fonte: 'documento', rif: 'MB40', nota: "Yo-Yo intermittent recovery test livello 1: coefficiente di variazione test-retest 4,9%. Sotto questa variazione un risultato non si distingue dalla variabilità della misura." },
  'riscaldamento.percentuale1': { v: 40, fonte: 'scelta', nota: "Rampa di riscaldamento, serie 1: carico al 40% del carico di lavoro. Scelta pratica dell'app, non una prescrizione delle ricerche; il riscaldamento non conta mai come lavoro." },
  'riscaldamento.percentuale2': { v: 60, fonte: 'scelta', nota: "Rampa di riscaldamento, serie 2: carico al 60% del carico di lavoro. Scelta pratica dell'app, non una prescrizione delle ricerche; il riscaldamento non conta mai come lavoro." },
  'riscaldamento.percentuale3': { v: 80, fonte: 'scelta', nota: "Rampa di riscaldamento, serie 3: carico al 80% del carico di lavoro. Scelta pratica dell'app, non una prescrizione delle ricerche; il riscaldamento non conta mai come lavoro." },
  'riscaldamento.ripetizioni1': { v: 8, fonte: 'scelta', nota: "Ripetizioni della serie 1 della rampa di riscaldamento (8): poche, per non stancarsi prima della serie di lavoro." },
  'riscaldamento.ripetizioni2': { v: 5, fonte: 'scelta', nota: "Ripetizioni della serie 2 della rampa di riscaldamento (5): poche, per non stancarsi prima della serie di lavoro." },
  'riscaldamento.ripetizioni3': { v: 3, fonte: 'scelta', nota: "Ripetizioni della serie 3 della rampa di riscaldamento (3): poche, per non stancarsi prima della serie di lavoro." },
  'riscaldamento.caricoMinimoKg': { v: 30, fonte: 'scelta', nota: "Sotto 30 kg di carico di lavoro la rampa non si propone: basta il bilanciere o un carico leggero." },
  'tempo.preparazioneSec': { v: 3, fonte: 'scelta', nota: "Secondi di preparazione prima di una serie a tempo (conto alla rovescia prima di iniziare la tenuta)." },
  'tempo.cambioLatoSec': { v: 5, fonte: 'scelta', nota: "Secondi di pausa per cambiare lato nelle tenute unilaterali a tempo." },
  // ---- Nuovo motore delle schede (0.53)
  'motore.seduteMassime': { v: 6, fonte: 'scelta', nota: "Il motore propone al massimo 6 sedute a settimana. Le ricerche non danno un massimo: a parità di volume la frequenza serve soprattutto a distribuirlo (MB42)." },
  'motore.seduteSenzaStoria': { v: 4, fonte: 'scelta', nota: "Fino a 4 sedute a settimana si propongono a chiunque le chieda; 5 e 6 solo a chi non gioca uno sport di campo, ha almeno un anno di esperienza e nelle ultime settimane ne ha già svolte almeno 4 (mediana)." },
  'motore.struttureAlternative': { v: 2, fonte: 'scelta', nota: "Oltre alla struttura proposta si mostrano al massimo 2 alternative: di più sarebbe una scelta scaricata sull'utente." },
  'motore.confrontoPassoPct': { v: 10, fonte: 'scelta', nota: "Nel confronto tra strutture le quote (muscoli scoperti, esercizi persi, lavoro perso saltando una seduta) si guardano a scalini del 10%: differenze più piccole non contano." },
  'sostenuto.settimane': { v: 4, fonte: 'scelta', nota: "Il volume «abituale» è la mediana delle ultime 4 settimane complete: una settimana anomala non lo sposta." },
  'sostenuto.minSettimane': { v: 3, fonte: 'scelta', nota: "Con meno di 3 settimane con sedute svolte il volume abituale non si calcola: troppo pochi dati." },
  'qualita.coperturaPct': { v: 50, fonte: 'scelta', nota: "Un muscolo dell'obiettivo sotto metà del volume di riferimento si segnala. La soglia è una scelta dell'app: il riferimento stesso è un orientamento, non un obbligo." },
  'qualita.secondiSerie': { v: 150, fonte: 'scelta', nota: "Tempo medio di una serie in più, recupero compreso (150 secondi): serve solo a dire se il volume che manca potrebbe entrare nel tempo indicato." },
  'qualita.serieDistretto': { v: 5, fonte: 'scelta', nota: "Stesso muscolo con almeno 5 serie in due giorni consecutivi: si segnala. Le ricerche non danno una soglia; è un invito a distribuire." },
  'dose.eserciziObiettivo': { v: 2, fonte: 'scelta', nota: "Al massimo 2 esercizi obiettivo (per esempio «voglio alzare la panca»): con di più nessuno avrebbe davvero la precedenza." },
  'pianificazione.anticipoMaxGiorni': { v: 3, fonte: 'scelta', nota: "Nel giorno di riposo si propone «Anticipa» la prossima seduta solo se è entro 3 giorni." },
  'blocco.settimaneMin': { v: 2, fonte: 'scelta', nota: "Durata minima di un blocco di scheda che l'utente può impostare, in settimane." },
  'blocco.settimaneMax': { v: 16, fonte: 'scelta', nota: "Durata massima di un blocco di scheda che l'utente può impostare, in settimane." },
  'blocco.settimanePredefinite': { v: 6, fonte: 'scelta', nota: "Durata proposta per un blocco quando l'utente non ne ha scelta una (scelta pratica dell'app, modificabile)." },
  'chiusura.avvisoGiorni': { v: 7, fonte: 'scelta', nota: "Oggi ricorda la data di chiusura della scheda negli ultimi 7 giorni (scelta pratica: il tempo di pensare alla scheda dopo)." },
  'mappa.livelli': { v: 3, fonte: 'scelta', nota: "Intensità di colore della mappa dei muscoli della scheda: tre gradini in proporzione al muscolo con più serie. Serve solo a disegnare i numeri, che restano scritti accanto." },
  'test.recuperoTraProveSec': { v: 120, fonte: 'scelta', nota: "Recupero proposto tra un test atletico e il successivo nella giornata dei test (protocolli diversi chiedono recuperi diversi: si può cambiare)." },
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
