# Gateway Garmin Personal API

Worker separato dalla PWA statica. Non contiene chiavi o dati personali nel repository.

## Requisiti

- Account Garmin Connect con Personal API Key abilitata.
- Account Cloudflare e Wrangler.
- URL pubblico definitivo della PWA.

La Personal API è personale e read-only. La chiave Garmin viene conservata come secret Cloudflare e non viene mai inviata al browser.

## Configurazione

1. Modifica APP_ORIGIN in wrangler.toml con l'origine esatta della PWA.
2. Installa le dipendenze da questa cartella: npm install.
3. Accedi a Cloudflare: npx wrangler login.
4. Imposta i secret, senza inserirli in file o commit:
   - npx wrangler secret put GARMIN_PERSONAL_API_KEY
   - npx wrangler secret put GARMIN_APP_TOKEN
5. Pubblica: npx wrangler deploy.
6. Verifica GET https://<worker>.workers.dev/health.

GARMIN_APP_TOKEN è una password casuale lunga, generata dal proprietario e conservata sul proprio dispositivo/app. Non usare la Personal API Key Garmin come token dell'app. La protezione Origin è una difesa aggiuntiva, non sostituisce GARMIN_APP_TOKEN.

## Endpoint

POST /api/garmin/sync

Header: Authorization: Bearer <GARMIN_APP_TOKEN>, Content-Type: application/json

Body: {"from":"2026-11-01","to":"2026-11-25"} (massimo 31 giorni).

Richiama gli endpoint Personal API documentati per HRV, riepiloghi sonno, stress, Body Battery e frequenza cardiaca giornaliera. I payload Garmin vengono restituiti senza inventare o reinterpretare campi. Gli errori per singola categoria sono restituiti in errors, senza perdere gli altri risultati.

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
