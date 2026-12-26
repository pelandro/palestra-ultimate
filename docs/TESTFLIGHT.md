# App per iPhone con TestFlight

La stessa app web (`public/`) dentro un involucro iOS nativo (Capacitor), per installarla da **TestFlight** invece che dalla schermata Home. L'app web non cambia e resta pubblicata su Cloudflare: l'involucro vive in `ios-app/` e non aggiunge dipendenze all'app (`package.json` della radice resta senza dipendenze).

## Che cosa c'è

- `ios-app/`: progetto Capacitor 9 (serve Node 24) con il progetto Xcode già pronto (`ios-app/ios/`), icona e schermata iniziale. L'app web viene **copiata dentro il pacchetto** a ogni build (`cap sync`): funziona offline come da Safari e non dipende da Cloudflare.
- `.github/workflows/testflight.yml`: costruisce l'app su un computer macOS di GitHub, la firma con la tua chiave di App Store Connect e la carica su TestFlight. **Non serve un Mac tuo.**
- `ios-app/scripts/asc.mjs`: due piccoli controlli sull'API di App Store Connect (la chiave funziona e l'app esiste; gruppo interno di TestFlight). Solo Node, nessuna dipendenza.
- `public/js/ui/piattaforma.js`: le poche differenze quando l'app gira nell'involucro (condivisione dei file, «installata», aggiornamenti).

## Due app, una scheda sola

In «Run workflow» la voce **Quale app caricare** decide che cosa va su TestFlight: `involucro` (questa pagina) o `nativa` ([`NATIVA.md`](NATIVA.md)). Hanno lo stesso identificativo: la nativa **sostituisce** l'involucro sul telefono e al primo avvio ne copia i dati, senza cancellarli. Prima di provarla fai un backup.

La nativa usa in più un **gruppo di app** (`group.it.palestraultimate.app`, per i widget). La firma automatica dovrebbe crearlo; se la build si ferma con «App Groups», in developer.apple.com → Identifiers crea il gruppo con quel nome e accendilo sui due identificativi (`it.palestraultimate.app` e `it.palestraultimate.app.widgets`).

## Una volta sola

1. **Identificativo dell'app.** In `ios-app/capacitor.config.json` c'è `appId`: `it.palestraultimate.app` è un esempio. Se non lo hai già usato, puoi lasciarlo; altrimenti cambialo (lettere minuscole e punti) **prima** del passo 2. Il flusso lo usa da solo.
2. **App Store Connect → App → «+» → Nuova app**: piattaforma iOS, nome (per esempio «Palestra Ultimate»), lingua italiana, identificativo del bundle uguale a `appId`, SKU a piacere. (L'identificativo si registra da solo durante la build; la scheda dell'app invece non si può creare da un programma: Apple vuole che la crei tu. Il flusso controlla che esista **prima** di costruire e, se manca, si ferma subito con il messaggio giusto.)
3. **App Store Connect → Utenti e accessi → Integrazioni → Chiavi API → «+»**, ruolo **Admin** (serve per far creare i certificati a Xcode). Scarica il file `.p8` (si scarica **una volta sola**) e annota **ID della chiave** e **Issuer ID**.
4. **Team ID**: developer.apple.com → Account → Appartenenza (10 caratteri).
5. **GitHub → Settings → Secrets and variables → Actions → New repository secret**, quattro segreti:
   - `APPLE_TEAM_ID`: il Team ID
   - `ASC_KEY_ID`: l'ID della chiave
   - `ASC_ISSUER_ID`: l'Issuer ID
   - `ASC_KEY_P8`: **tutto il testo** del file `.p8` (con le righe `BEGIN`/`END`)
   Il repository è da trattare come pubblico: la chiave non va mai nel codice, nei messaggi dei commit o negli screenshot.

## Ogni volta che vuoi una build

1. GitHub → Actions → **App iOS (TestFlight)** → **Run workflow**, ramo `main`, con **«Carica la build su TestFlight»** acceso.
2. Dopo circa 15–25 minuti la build compare in App Store Connect → TestFlight (qualche minuto di «elaborazione»).
3. **Test interni**: a fine flusso il gruppo interno «Interni» viene creato da solo e ci entra il titolare dell'account (passo facoltativo: se non riesce, il flusso va avanti e lo vedi in giallo; in quel caso App Store Connect → TestFlight → Test interni → crea il gruppo e aggiungi il tuo ID Apple). Niente revisione di Apple. Installa dall'app **TestFlight** sull'iPhone.
4. Numero di versione = quello dell'app (`package.json`); numero di build = numero dell'esecuzione del flusso (cresce da solo).

**Ogni build di TestFlight scade dopo 90 giorni**: ricarica una nuova build prima della scadenza (stessi passi). I dati restano sul telefono.

## Passare dalla PWA all'app

L'app nativa ha un **archivio separato** da quello della schermata Home. Prima di installarla: nella PWA, **Profilo → Backup e dati → Salva backup**; poi nell'app nativa **Ripristina**. Non cancellare la PWA finché non hai controllato che i dati ci siano.

## Che cosa cambia nell'app nativa

- **Aggiornamenti**: non c'è il service worker; si aggiorna con una nuova build da TestFlight («Controlla aggiornamenti» lo dice).
- **Parti native** (0.38.0, `Nativo.swift`): feedback tattile di sistema e barra delle schede in vetro liquido vero (iOS 26; prima, materiale sfocato di sistema), con un interruttore in Profilo per tornare alla barra web. Il resto resta la pagina web.
- **Backup, CSV e promemoria**: si salvano con il foglio di condivisione nativo (file nella cache dell'app, poi «Salva su File» o altra app).
- **Schermo e gesti**: l'app nativa si comporta da «installata» (gesto «indietro» dal bordo, nessun invito ad aggiungerla alla Home).
- **Garmin**: il Worker deve accettare anche l'origine `capacitor://localhost` (oltre a quella della PWA, `APP_ORIGIN`), altrimenti il collegamento dall'app nativa viene rifiutato. Il Worker non sta in questo repository.
- **Schermata di blocco** (0.51.0, dalla 0.58.0 per tutta la seduta, iOS 16.2+): una seconda parte del pacchetto, l'estensione `RecuperoWidget` (identificativo `<appId>.widgets`), mostra esercizio, serie, serie fatte e tempo (recupero o durata della seduta) nella schermata di blocco e nella Dynamic Island.
- **Apple Salute** (0.51.0, spento di default): vedi `docs/PROGRAMMAZIONE.md`, «Apple Salute».
- **Notifiche**: solo quella locale di fine recupero, se accesa in Profilo; nessun server.

### Se la firma fallisce dopo la 0.51.0

La firma automatica (`-allowProvisioningUpdates`) crea da sola l'identificativo dell'estensione e aggiunge la capacità HealthKit all'identificativo dell'app. Se il flusso si ferma con un errore su *provisioning profile* o *entitlement*: developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → l'identificativo dell'app → accendi **HealthKit** → Save, poi rilancia il flusso. Non serve nessun segreto nuovo.

Per pubblicare sull'App Store (non per il test interno) Apple chiede un'informativa sulla privacy che dica che cosa l'app legge e scrive in Salute.

## Certificati di sviluppo

Ogni build firmata parte da un Mac di GitHub vuoto, quindi Xcode crea un certificato «Apple Development» nuovo («Created via API»). La chiave privata resta su quel Mac, che viene buttato: il certificato non serve più e Apple ne permette pochi. Per questo il flusso, dopo il caricamento (anche se fallisce), revoca **solo il certificato di cui quel Mac ha la chiave** (`asc.mjs certificati`, solo sulle macchine di GitHub). I certificati di distribuzione non si toccano e le build già su TestFlight non ne risentono.

Se il flusso si ferma con *maximum number of certificates*: developer.apple.com → Certificates, Identifiers & Profiles → Certificates → revoca i certificati **Development** «Created via API» (non quelli «Distribution»), poi rilancia. Il limite è dell'account, non della singola app: anche altri progetti che firmano allo stesso modo lo riempiono.

## Che cosa NON è verificato

Il progetto compila su macOS solo nel lavoro «compila» di GitHub (build senza firma per il simulatore); la **firma, il caricamento e l'esecuzione su un iPhone vero non sono mai stati provati**. Al primo giro controlla `docs/CHECKLIST_IPHONE.md` (sezione «App nativa»). Possibili intoppi: computer macOS (se il lavoro resta in coda o GitHub dice che non ha macchine libere, in «Run workflow» scegli **macos-15-intel**; `macos-15`; il tentativo con `macos-26` è rimasto in coda oltre 9 minuti, si può riprovare quando sarà disponibile) o versione di Xcode non disponibili, ruolo della chiave insufficiente, app non ancora creata in App Store Connect.

## Se vuoi anche altre persone

I **test esterni** (link pubblico) richiedono la revisione della prima build da parte di Apple, un'informativa sulla privacy e una descrizione. Apple può rifiutare app che sono «solo un sito»: per i test interni non succede.

## Costi e limiti

Account Apple Developer (99 $/anno, che hai già). Minuti di GitHub Actions su macOS: costano 10 volte quelli Linux (un repository privato ha una quota gratuita mensile limitata); il lavoro «compila» parte solo se tocchi `ios-app/`.

## Vedere la schermata di blocco senza un iPhone

In GitHub: **Actions → App iOS (TestFlight) → Run workflow**, scegli il ramo, accendi **anteprima** e lascia spento il caricamento. Il lavoro fotografa nel simulatore la schermata di blocco e la Dynamic Island (con dati inventati) e lascia le immagini in fondo alla pagina della run, in «anteprima». Non firma, non carica nulla su TestFlight e non crea certificati; consuma alcuni minuti macOS. Il progetto di prova sta in `ios-app/anteprima`.
