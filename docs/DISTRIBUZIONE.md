# Pubblicare l'app (Cloudflare Pages)

L'app è una cartella di file statici (`public/`): non c'è nessun passaggio di build. Il repository può restare **privato**.

## Una volta sola

1. Crea un account gratuito su Cloudflare e apri **Workers & Pages → Create → Pages → Connect to Git**.
2. Autorizza GitHub e scegli il repository `palestra-ultimate`.
3. Impostazioni di build:
   - **Framework preset**: None
   - **Build command**: lasciala vuota
   - **Build output directory**: `public`
4. Salva e distribuisci. Cloudflare ti darà un indirizzo del tipo `https://palestra-ultimate.pages.dev`.

Il file `wrangler.toml` nella radice contiene già queste impostazioni (`pages_build_output_dir`).

Da quel momento ogni modifica unita in `main` viene pubblicata da sola. I rami e le pull request ottengono un indirizzo di anteprima per provarle.

## Installare sull'iPhone

1. Apri l'indirizzo in **Safari**.
2. Tocca **Condividi → Aggiungi alla schermata Home**.
3. Apri l'app **da quell'icona**: così funziona a schermo intero, offline e Safari non cancella i dati per inattività.
4. Fai subito un backup di prova da **Profilo → Backup e dati**.

## Cose da sapere

- **I dati restano sul telefono** (IndexedDB). Cloudflare ospita solo il codice: chi apre l'indirizzo vede un'app vuota, non i tuoi allenamenti.
- L'indirizzo `.pages.dev` però è pubblico. Se vuoi limitarlo a te, in Cloudflare puoi attivare **Zero Trust → Access** sul progetto (gratuito fino a 50 utenti).
- Quando pubblichi un aggiornamento, l'app lo scarica alla prima apertura con rete e lo usa dall'apertura successiva.
- `_headers` imposta le regole di sicurezza (CSP) e impedisce di tenere in cache `index.html` e `sw.js`.
- Se cambi dominio, i dati non si spostano da soli: esporta il backup e ripristinalo sul nuovo indirizzo.

## Provare in locale

```bash
npm start
```

Apri <http://localhost:8080>. Per provarla dall'iPhone sulla stessa rete serve HTTPS (le funzioni offline non partono su `http://` con un indirizzo diverso da `localhost`): usa l'anteprima di Cloudflare.
