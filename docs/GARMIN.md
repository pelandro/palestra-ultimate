# Garmin: analisi di fattibilità (0.13.0)

**Esito: nell'app non c'è nessuna integrazione Garmin.** Non per scelta di principio, ma perché con le informazioni ufficiali oggi raggiungibili non si può dimostrare che sia realizzabile da una web app senza server, e le regole del progetto vietano di simulare, di usare scorciatoie o di aggiungere campi manuali al posto dei dati Garmin.

Questa pagina riporta **solo ciò che è scritto nella documentazione ufficiale Garmin che si è potuta leggere** (data della lettura: 24 novembre 2026) e dice con precisione che cosa non si è potuto verificare. Non ci sono dati inventati.

## Che cosa si è letto (e che cosa no)

Fonte: pagina ufficiale **Garmin Connect Developer Program → Overview**, <https://developer.garmin.com/gc-developer-program/overview/> (raggiungibile).

Ciò che dice la pagina, in sintesi:

| Percorso | Per chi / come si accede | Dati inclusi | Consegna dei dati |
|---|---|---|---|
| **Personal** | «Secure access to your own Garmin Connect data for individuals who want to explore, analyze, and build personalized experiences using their own data.» Si accede dal sito Garmin Connect: «Log in to the Garmin Connect website to retrieve your personal API key and generate access tokens for Garmin Connect API requests.» | Activity Data (JSON e .FIT), **Health Data (JSON)**, Women's Health Data (JSON) | «Pull only» |
| **Business (Starter)** | Si chiede l'accesso con un modulo di richiesta («Apply for the Garmin Connect Developer Program and create an app with Starter Access») | Activity API, Courses API, **Health API**, Training API, Women's Health API; storico: «Not included»; utenti: «Limited» | «Push only» |
| **Enterprise** | Accesso su contatto | Come Business, più Golf API; storico «1 month +»; utenti «Unlimited» | «Push or Ping/Pull» |

Pagine ufficiali **non raggiungibili o senza contenuto** (verificate più volte): `…/gc-developer-program/health-api/`, `…/program-faq/`, `…/activity-api/`, `…/personal-api/`, `…/health-data/`, `…/faq/`, `…/getting-started/` (errore 404); `…/gc-developer-program/`, `…/personal/`, `…/enterprise/` (rispondono ma senza testo, perché generate da JavaScript). Il portale `developerportal.garmin.com` mostra solo un accesso con credenziali. La pagina «Terms of Use» a cui rimanda l'Overview è quella generale di garmin.com, senza clausole su API o sviluppatori. La pagina per generare la chiave personale (`connect.garmin.com/app/settings/personalApiToken`) richiede l'accesso con l'account dell'utente e non è stata aperta.

## Che cosa non si può dire (non indicato nelle pagine lette)

- Quali **dati di salute** contiene «Health Data» nel percorso Personal: **sonno e durata, HRV, frequenza cardiaca a riposo, stress** — per nessuno dei quattro è scritto che ci sia.
- Gli **endpoint**, le intestazioni delle richieste, la **durata dei token**, il tipo di autenticazione (OAuth 1.0a o 2.0).
- Se le richieste si possono fare **dal browser** (regole CORS) o solo da un server.
- I **costi**, i **limiti di frequenza** e di storico per il percorso Personal, le **condizioni d'uso** (uso personale, redistribuzione).
- Per il percorso Business: i tempi e i requisiti dell'approvazione, e se serve un indirizzo pubblico dello sviluppatore (la consegna «push» di norma lo richiede: non è scritto nelle pagine lette).

## Perché non si implementa nulla

1. **Non è dimostrabile che i quattro dati richiesti siano disponibili.** Senza sapere che cosa contiene «Health Data» e con quali campi, scrivere il collegamento sarebbe indovinare. Le regole del progetto: niente API non documentate, niente scraping di Garmin Connect, niente connessioni simulate.
2. **L'app è statica e senza server.** Il percorso Business/Starter consegna i dati solo in «push»: serve un indirizzo HTTPS pubblico che li riceva, cioè un server (e relativi costi e manutenzione) che qui non esiste. Il percorso Personal è «pull», quindi in teoria compatibile con un'app senza server, **ma** non è verificabile se il browser può chiamarlo (CORS) né come si gestiscono i token.
3. **Serve un'azione che solo l'utente può fare.** La chiave personale e i token si generano accedendo al proprio account Garmin Connect: nessuno strumento qui può farlo al posto suo, e le password Garmin non si salvano mai.
4. **Nessun sostituto.** Per regola non si aggiungono campi manuali per sonno, HRV, stress o frequenza a riposo, né integrazioni alternative (Apple Salute, HealthKit, Google Fit): quindi **la parte «recupero con dati Garmin» non è stata realizzata**, e l'app non propone nulla basato su dati che non possiede. Il «Diario del recupero» esistente resta quello di prima (sensazioni dell'utente, solo contesto).

## Che cosa serve per realizzarlo in futuro

1. Che l'utente apra Garmin Connect → impostazioni → chiave API personale (la pagina «SET UP NOW» dell'Overview), e legga lì (o nei documenti che Garmin mostra a chi è autenticato) la **documentazione tecnica del percorso Personal**: elenco dei dati di salute, endpoint, autenticazione e durata dei token, limiti.
2. Verificare che **sonno (durata), HRV, frequenza cardiaca a riposo e stress** siano tra i dati restituiti, e che le chiamate siano permesse **da un browser**. Se non lo sono:
   - **Server intermedio** che custodisce il token e inoltra le richieste: ha costi e manutenzione propri, e dati personali di salute che passano da lì (da trattare come sensibili).
   - Oppure il percorso **Business** con approvazione Garmin e un server che riceve i dati in push.
3. Solo allora si potrebbe aggiungere un modulo (`core/garmin.js`, senza rete nel core, come per l'AI) con queste regole, già decise:
   - **mai** salvare password; il token resta sul dispositivo e **non entra nei backup né nel repository**;
   - sincronizzazione che non duplica i dati (chiave giorno + tipo di dato) e mostra **l'ora dell'ultima sincronizzazione**;
   - errori e assenza temporanea di dati gestiti senza bloccare l'app;
   - **nessuna decisione da un solo valore**: si leggono le tendenze su più giorni rispetto alla media personale (HRV, frequenza a riposo, sonno, stress), con segnalazioni non allarmistiche, come contesto del carico (`docs/PROGRAMMAZIONE.md`) e mai come sostituto della programmazione.

Se, leggendo la documentazione tecnica, qualcuno dei punti sopra risultasse non realizzabile, questo file va aggiornato con il motivo preciso.
