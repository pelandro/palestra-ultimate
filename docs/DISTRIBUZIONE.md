# Pubblicare l'app (Cloudflare)

L'app è una cartella di file statici (`public/`): non c'è nessun passaggio di build. Il repository può restare **privato**.

## Una volta sola

1. Crea un account gratuito su Cloudflare e apri **Workers & Pages → Create → Import a repository** (Workers Builds).
2. Autorizza GitHub e scegli il repository `palestra-ultimate`, ramo `main`.
3. Impostazioni di build:
   - **Build command**: lasciala vuota
   - **Deploy command**: `npx wrangler deploy` (è quello predefinito)
   - **Root directory**: `/` (la radice del repository)
4. Salva e distribuisci. Cloudflare ti darà un indirizzo del tipo `https://palestra-ultimate.<tuo-nome>.workers.dev`.

Il file `wrangler.toml` nella radice dice a Cloudflare di pubblicare la cartella `public/` come sito statico (`[assets] directory`). **Non** usare `pages_build_output_dir`: vale solo per i progetti «Pages» e con un progetto Workers il deploy fallisce.

Da quel momento ogni modifica unita in `main` viene pubblicata da sola. Se un deploy fallisce, il motivo è nel log della build (GitHub → Actions → «Workers Builds», oppure Cloudflare → il progetto → Deployments → Build).

## Installare sull'iPhone

1. Apri l'indirizzo in **Safari**.
2. Tocca **Condividi → Aggiungi alla schermata Home**.
3. Apri l'app **da quell'icona**: così funziona a schermo intero, offline e Safari non cancella i dati per inattività.
4. Fai subito un backup di prova da **Profilo → Backup e dati**.

## App per iPhone (TestFlight)

In alternativa alla schermata Home: l'app dentro un involucro nativo, da TestFlight (`docs/TESTFLIGHT.md`).

## Cose da sapere

- **I dati restano sul telefono** (IndexedDB). Cloudflare ospita solo il codice: chi apre l'indirizzo vede un'app vuota, non i tuoi allenamenti.
- L'indirizzo `.workers.dev` però è pubblico. Se vuoi limitarlo a te, in Cloudflare puoi attivare **Zero Trust → Access** sul progetto (gratuito fino a 50 utenti).
- Quando pubblichi un aggiornamento, l'app lo scarica in background e mostra «Aggiornamento disponibile»: si attiva toccando «Aggiorna» o alla successiva apertura dell'app, mai a metà seduta. I dati non vengono toccati.
- `_headers` imposta le regole di sicurezza (CSP) e impedisce di tenere in cache `index.html` e `sw.js`. L'impronta `sha256-…` in `script-src` ammette solo la mappa degli import scritta in `index.html`: la aggiorna `npm run precache`, non va cambiata a mano. La mappa dà a ogni modulo un indirizzo che cambia con il contenuto, così dopo un aggiornamento non restano pezzi vecchi in memoria.
- Se cambi dominio, i dati non si spostano da soli: esporta il backup e ripristinalo sul nuovo indirizzo.

## Provare in locale

```bash
npm start
```

Apri <http://localhost:8080>. Per provarla dall'iPhone sulla stessa rete serve HTTPS (le funzioni offline non partono su `http://` con un indirizzo diverso da `localhost`): usa l'indirizzo pubblicato da Cloudflare.
