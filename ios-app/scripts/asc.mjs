// Piccoli controlli sull'API di App Store Connect, usati dal flusso .github/workflows/testflight.yml (nessuna dipendenza, solo Node).
//   node asc.mjs verifica   → prima della build: la chiave funziona e l'app esiste (altrimenti si perdono 20 minuti per niente)
//   node asc.mjs gruppo     → dopo il caricamento: crea il gruppo interno «Interni» (riceve da solo tutte le build) e ci mette il titolare
//                             dell'account. Facoltativo: se fallisce il gruppo si crea a mano in App Store Connect → TestFlight.
//   node asc.mjs certificati → dopo la build: revoca il certificato di sviluppo che la firma automatica ha creato su questo Mac.
//                             La sua chiave privata sparisce con il Mac di GitHub: resterebbe inutile e Apple ne permette pochi.
// Legge dall'ambiente: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (testo del file .p8), BUNDLE_ID. La chiave non viene mai stampata.
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const BASE = 'https://api.appstoreconnect.apple.com';
const b64 = (x) => Buffer.from(x).toString('base64url');

// Token a vita breve per l'API (ES256, come richiede Apple).
export function creaToken({ keyId, issuerId, chiave, adesso = Math.floor(Date.now() / 1000) }) {
  const intestazione = b64(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const corpo = b64(JSON.stringify({ iss: issuerId, iat: adesso, exp: adesso + 600, aud: 'appstoreconnect-v1' }));
  const firma = crypto.sign('sha256', Buffer.from(`${intestazione}.${corpo}`), { key: chiave, dsaEncoding: 'ieee-p1363' });
  return `${intestazione}.${corpo}.${firma.toString('base64url')}`;
}

async function chiama(token, metodo, percorso, corpo) {
  const r = await fetch(`${BASE}${percorso}`, { method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  const testo = await r.text();
  let json = null; try { json = testo ? JSON.parse(testo) : null; } catch { /* risposta non JSON */ }
  return { stato: r.status, json };
}

function ambiente(richieste = ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8', 'BUNDLE_ID']) {
  const e = process.env;
  for (const v of richieste) if (!e[v]) throw new Error(`manca ${v}`);
  return { token: creaToken({ keyId: e.ASC_KEY_ID, issuerId: e.ASC_ISSUER_ID, chiave: e.ASC_KEY_P8 }), bundleId: e.BUNDLE_ID };
}

async function trovaApp(token, bundleId) {
  const r = await chiama(token, 'GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}`);
  if (r.stato === 401) throw new Error('App Store Connect rifiuta la chiave (401): controlla ASC_KEY_ID, ASC_ISSUER_ID e ASC_KEY_P8 (il testo intero del file .p8).');
  if (r.stato === 403) throw new Error('La chiave non ha i permessi (403): serve il ruolo «Admin» (App Store Connect → Utenti e accessi → Integrazioni).');
  if (r.stato !== 200) throw new Error(`App Store Connect ha risposto ${r.stato}.`);
  return r.json.data[0] || null;
}

async function verifica() {
  const { token, bundleId } = ambiente();
  const app = await trovaApp(token, bundleId);
  if (!app) throw new Error(`In App Store Connect non c'è nessuna app con l'identificativo «${bundleId}». Creala (App Store Connect → App → «+» → Nuova app, stesso identificativo) e rilancia: docs/TESTFLIGHT.md, passo 2.`);
  console.log(`App trovata in App Store Connect: «${app.attributes.name}» (${bundleId}).`);
}

async function gruppo() {
  const { token, bundleId } = ambiente();
  const app = await trovaApp(token, bundleId);
  if (!app) throw new Error('App non trovata.');
  const gruppi = await chiama(token, 'GET', `/v1/apps/${app.id}/betaGroups?limit=200`);
  let g = (gruppi.json?.data || []).find((x) => x.attributes.name === 'Interni');
  if (!g) {
    const c = await chiama(token, 'POST', '/v1/betaGroups', { data: { type: 'betaGroups', attributes: { name: 'Interni', isInternalGroup: true, hasAccessToAllBuilds: true }, relationships: { app: { data: { type: 'apps', id: app.id } } } } });
    if (c.stato !== 201) throw new Error(`Non riesco a creare il gruppo (${c.stato}): ${JSON.stringify(c.json?.errors?.[0]?.detail || '')}`);
    g = c.json.data;
    console.log('Gruppo interno «Interni» creato: riceve da solo tutte le build.');
  } else console.log('Gruppo interno «Interni» già presente.');
  const utenti = await chiama(token, 'GET', '/v1/users?limit=200');
  const titolari = (utenti.json?.data || []).filter((u) => (u.attributes.roles || []).includes('ACCOUNT_HOLDER'));
  if (!titolari.length) { console.log('Titolare dell\'account non trovato: aggiungi il tuo ID Apple al gruppo «Interni» a mano (TestFlight → Test interni).'); return; }
  for (const u of titolari) {
    const t = await chiama(token, 'POST', '/v1/betaTesters', { data: { type: 'betaTesters', attributes: { email: u.attributes.username, firstName: u.attributes.firstName, lastName: u.attributes.lastName }, relationships: { betaGroups: { data: [{ type: 'betaGroups', id: g.id }] } } } });
    if (t.stato === 201) console.log('Titolare aggiunto al gruppo «Interni».');
    else if (t.stato === 409) {
      // già tester: lo si collega al gruppo
      const cerca = await chiama(token, 'GET', `/v1/betaTesters?filter[email]=${encodeURIComponent(u.attributes.username)}`);
      const id = cerca.json?.data?.[0]?.id;
      if (id) await chiama(token, 'POST', `/v1/betaGroups/${g.id}/relationships/betaTesters`, { data: [{ type: 'betaTesters', id }] });
      console.log('Titolare già tester: collegato al gruppo «Interni».');
    } else console.log(`Non riesco ad aggiungere il titolare (${t.stato}): fallo a mano (TestFlight → Test interni).`);
  }
}

const seriale = (x) => String(x || '').toUpperCase().replace(/[^0-9A-F]/g, '').replace(/^0+/, '');

// Numeri di serie dei certificati di sviluppo di cui questo Mac ha anche la chiave privata (le «identità» del portachiavi):
// `identita` è l'uscita di `security find-identity -p codesigning`, `pem` quella di `security find-certificate -a -p`.
export function serialiCreatiQui(identita, pem) {
  const impronte = new Set([...String(identita).matchAll(/\b([0-9A-F]{40})\b\s+"(?:Apple Development|iPhone Developer)[:"]/g)].map((m) => m[1]));
  const blocchi = String(pem).match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
  const seriali = blocchi.map((b) => new crypto.X509Certificate(b))
    .filter((c) => impronte.has(c.fingerprint.replaceAll(':', ''))).map((c) => seriale(c.serialNumber));
  return [...new Set(seriali)];
}

// Tra i certificati dell'account, solo quelli di sviluppo con uno di quei numeri di serie: mai quelli di distribuzione.
export function daRevocare(seriali, certificati) {
  const cercati = new Set(seriali.map(seriale));
  return certificati.filter((c) => ['DEVELOPMENT', 'IOS_DEVELOPMENT'].includes(c.attributes?.certificateType) && cercati.has(seriale(c.attributes.serialNumber)));
}

async function certificati() {
  // su un Mac che resta, quel certificato serve ancora: si revoca solo sulle macchine usa e getta di GitHub
  if (process.env.RUNNER_ENVIRONMENT !== 'github-hosted') { console.log('Non è un Mac usa e getta di GitHub: nessun certificato revocato.'); return; }
  const { token } = ambiente(['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8']);
  const sicurezza = (...a) => execFileSync('security', a, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const seriali = serialiCreatiQui(sicurezza('find-identity', '-p', 'codesigning'), sicurezza('find-certificate', '-a', '-p'));
  if (!seriali.length) { console.log('::warning::Nessun certificato di sviluppo su questo Mac: niente da revocare.'); return; }
  const r = await chiama(token, 'GET', '/v1/certificates?limit=200');
  if (r.stato !== 200) throw new Error(`Non riesco a leggere i certificati (${r.stato}): revocali a mano (docs/TESTFLIGHT.md).`);
  const trovati = daRevocare(seriali, r.json.data || []);
  if (!trovati.length) throw new Error('Il certificato creato da questa build non si trova nell\'account: controlla a mano (docs/TESTFLIGHT.md).');
  for (const c of trovati) {
    const d = await chiama(token, 'DELETE', `/v1/certificates/${c.id}`);
    if (d.stato !== 204) throw new Error(`Non riesco a revocare il certificato (${d.stato}): fallo a mano (docs/TESTFLIGHT.md).`);
    console.log(`Certificato di sviluppo di questa build revocato («${c.attributes.displayName || c.attributes.name}»).`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const comando = process.argv[2];
  const azioni = { verifica, gruppo, certificati };
  if (!azioni[comando]) { console.error('Uso: node asc.mjs verifica | gruppo | certificati'); process.exit(2); }
  azioni[comando]().catch((e) => { console.error(`::error::${e.message}`); process.exit(1); });
}
