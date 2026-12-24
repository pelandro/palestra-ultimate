# Gateway Garmin Personal API

Worker separato dalla PWA statica. Non contiene chiavi o dati personali nel repository.

## Requisiti

- Account Garmin Connect con Personal API Key abilitata.
- Account Cloudflare e Wrangler.
- URL pubblico definitivo della PWA.

La Personal API è personale e read-only. La chiave Garmin viene conservata come secret Cloudflare e non viene mai inviata al browser.

## Configurazione

1. Modifica APP_ORIGIN in wrangler.toml con l'origine esatta della PWA; per usare anche l'app per iPhone (TestFlight) aggiungi, separata da virgola, `capacitor://localhost`.
2. Installa le dipendenze da questa cartella: npm install.
3. Accedi a Cloudflare: npx wrangler login.
4. Imposta i secret, senza inserirli in file o commit:
   - npx wrangler secret put GARMIN_PERSONAL_API_KEY
   - npx wrangler secret put GARMIN_APP_TOKEN
5. Pubblica: npx wrangler deploy.
6. Verifica GET https://<worker>.workers.dev/health.

GARMIN_APP_TOKEN è una password casuale lunga, generata dal proprietario e conservata sul proprio dispositivo/app. Non usare la Personal API Key Garmin come token dell'app. La protezione Origin è una difesa aggiuntiva, non sostituisce GARMIN_APP_TOKEN.

## Pubblicazione dal sito Cloudflare (senza installare nulla)

In alternativa ai comandi sopra, il Worker si può pubblicare collegando il repository dal sito Cloudflare:

1. Workers & Pages → Create → collega `pelandro/palestra-ultimate` con nome `palestra-ultimate-garmin` (diverso da quello della PWA).
2. Impostazioni → Builds: ramo di produzione `main` (finché la cartella non è in `main`: `feat/garmin-personal-api`), cartella radice `garmin-worker`, comando di pubblicazione `npx wrangler deploy`.
3. Un «Retry build» riprova il vecchio commit: il build parte da un nuovo aggiornamento del ramo di produzione.
4. Dopo la prima pubblicazione: Settings → Variables and secrets, aggiungi `GARMIN_PERSONAL_API_KEY` e `GARMIN_APP_TOKEN` come **Secret** (mai come variabili di build né nel repository).
5. Non attivare «Protect with Cloudflare Access»: la PWA non potrebbe chiamare il Worker.

## Endpoint

POST /api/garmin/sync

Header: Authorization: Bearer <GARMIN_APP_TOKEN>, Content-Type: application/json

Body: {"from":"2026-11-01","to":"2026-11-25"} (massimo 31 giorni).

Richiama gli endpoint Personal API documentati per HRV, riepiloghi sonno, stress, Body Battery, frequenza cardiaca giornaliera e **attività** (`/activitylist-service/activities/search/activities` con `startDate`, `endDate`, `start=0`, `limit=99`, come nella pagina Swagger ufficiale). Delle attività il Worker restituisce solo `activityId`, `startTimeLocal`, `activityType.typeKey`, `duration`, `distance`, `averageHR` e `maxHR`: niente nome, posizione, commenti o punteggi. I payload Garmin vengono restituiti senza inventare o reinterpretare campi. Gli errori per singola categoria sono restituiti in errors, senza perdere gli altri risultati.

## Sicurezza e limiti

- La chiave Garmin e gli access token restano nel Worker.
- Non vengono registrati né restituiti al client.
- Le risposte hanno Cache-Control: no-store.
- Accesso protetto da token applicativo separato.
- CORS è limitato all'origine configurata.
- Nessun dato viene salvato dal Worker: la PWA dovrà decidere localmente quali dati conservare.
- L'endpoint è pull-only; Garmin non invia aggiornamenti automatici.
- Limite iniziale di 31 giorni per evitare richieste eccessive.
- Prima di usare dati reali, verificare i campi effettivi restituiti dal tuo account.

Riferimenti ufficiali:
- https://developer.garmin.com/gc-developer-program/personal/personal-api/
- https://developer.garmin.com/gc-developer-program/personal/personal-faq/
- https://developer.garmin.com/gc-developer-program/personal/swagger-docs
