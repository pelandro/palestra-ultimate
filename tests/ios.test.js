// App iOS per TestFlight (cartella ios-app, Capacitor): controlli statici sul progetto e sul flusso, e sul modulo che adatta l'app web.
// Il progetto iOS non si compila qui (serve macOS): lo fa il lavoro «compila» di .github/workflows/testflight.yml.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const leggi = (p) => fs.readFileSync(path.join(radice, p), 'utf8');

test('Capacitor: l\'app web è la cartella public, senza server remoto', () => {
  const c = JSON.parse(leggi('ios-app/capacitor.config.json'));
  assert.equal(c.webDir, '../public');
  assert.ok(fs.existsSync(path.join(radice, 'ios-app', c.webDir, 'index.html')));
  assert.match(c.appId, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
  assert.equal(c.server, undefined, 'l\'app è dentro il pacchetto: niente indirizzo remoto (resterebbe senza rete in palestra)');
});

test('Progetto iOS: solo iPhone, verticale, nessuna domanda sulla crittografia, nessun dato personale', () => {
  const plist = leggi('ios-app/ios/App/App/Info.plist');
  assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
  const verticali = plist.match(/<key>UISupportedInterfaceOrientations<\/key>\s*<array>([\s\S]*?)<\/array>/)[1];
  assert.deepEqual(verticali.match(/UIInterfaceOrientation\w+/g), ['UIInterfaceOrientationPortrait']);
  const pbx = leggi('ios-app/ios/App/App.xcodeproj/project.pbxproj');
  assert.ok(!/TARGETED_DEVICE_FAMILY = "1,2"/.test(pbx), 'solo iPhone');
  assert.ok(!/DEVELOPMENT_TEAM = [A-Z0-9]{10}/.test(pbx), 'l\'identificativo del team si passa dal flusso, mai nel progetto');
  assert.ok(fs.existsSync(path.join(radice, 'ios-app/ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme')), 'schema condiviso per xcodebuild');
});

test('Icona iOS: 1024 × 1024 senza trasparenza', () => {
  const png = fs.readFileSync(path.join(radice, 'ios-app/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'));
  assert.equal(png.readUInt32BE(16), 1024);
  assert.equal(png.readUInt32BE(20), 1024);
  assert.ok([0, 2].includes(png[25]), 'tipo di colore PNG senza canale alfa (0 grigio o 2 RGB)');
});

test('Flusso TestFlight: solo a richiesta, segreti solo come secrets, nessuna chiave nel repository', () => {
  const w = leggi('.github/workflows/testflight.yml');
  assert.match(w, /workflow_dispatch:/);
  assert.ok(!/\n\s*push:/.test(w), 'non parte a ogni push');
  for (const s of ['APPLE_TEAM_ID', 'ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8']) assert.match(w, new RegExp(`secrets\\.${s}`));
  assert.ok(!/BEGIN PRIVATE KEY/.test(w));
  assert.match(w, /node-version: 24/, 'Capacitor 9 richiede Node 24');
  const ign = leggi('.gitignore');
  for (const e of ['*.p8', '*.p12', '*.mobileprovision']) assert.ok(ign.includes(e), `${e} è ignorato`);
});

test('Piattaforma: fuori dall\'app nativa non cambia nulla', async () => {
  const { nativa, condividiFileNativo } = await import('../public/js/ui/piattaforma.js');
  assert.equal(nativa(), false);
  assert.equal(await condividiFileNativo(new File(['x'], 'a.json')), null);
});

test('Piattaforma: nell\'app nativa il file si scrive nella cache e si condivide; l\'annullamento non è un errore', async () => {
  const { nativa, condividiFileNativo } = await import('../public/js/ui/piattaforma.js');
  const chiamate = [];
  let annulla = false;
  globalThis.Capacitor = {
    isNativePlatform: () => true,
    nativePromise: async (plugin, metodo, opz) => {
      chiamate.push([plugin, metodo, opz]);
      if (plugin === 'Share' && annulla) throw new Error('Share canceled');
      return { uri: 'file:///cache/a.json' };
    },
  };
  try {
    assert.equal(nativa(), true);
    assert.equal(await condividiFileNativo(new File(['{"ok":1}'], 'a.json')), 'condiviso');
    assert.deepEqual(chiamate[0], ['Filesystem', 'writeFile', { path: 'a.json', data: Buffer.from('{"ok":1}').toString('base64'), directory: 'CACHE' }]);
    assert.deepEqual(chiamate[1], ['Share', 'share', { title: 'a.json', url: 'file:///cache/a.json' }]);
    annulla = true;
    assert.equal(await condividiFileNativo(new File(['x'], 'b.json')), 'annullato');
    globalThis.Capacitor.nativePromise = async () => { throw new Error('disco pieno'); };
    assert.equal(await condividiFileNativo(new File(['x'], 'c.json')), 'errore');
  } finally { delete globalThis.Capacitor; }
});

test('Parti native (0.38.0): il file Swift è nel progetto e i metodi chiamati dalla pagina esistono', () => {
  const swift = leggi('ios-app/ios/App/App/Nativo.swift');
  const pbx = leggi('ios-app/ios/App/App.xcodeproj/project.pbxproj');
  // il progetto Xcode elenca i file a mano: un file Swift non registrato non verrebbe compilato
  assert.match(pbx, /Nativo\.swift in Sources/);
  assert.match(pbx, /path = Nativo\.swift/);
  assert.match(leggi('ios-app/ios/App/App/CapacitorView.swift'), /registerPluginInstance\(NativoPlugin\(\)\)/);
  // la barra è il vero UITabBarController (vetro, lente e gesti di sistema), non un'imitazione in SwiftUI, e non copre la pagina
  const barra = leggi('ios-app/ios/App/App/BarraNativa.swift');
  assert.match(pbx, /BarraNativa\.swift in Sources/);
  assert.match(barra, /UITabBarController\(\)/);
  assert.match(barra, /UITabBarControllerDelegate/);
  assert.match(barra, /class PassaTocchi/); // fuori dalla barra i tocchi vanno alla pagina
  assert.match(leggi('ios-app/ios/App/App/CapacitorView.swift'), /barra\.installa\(in: self\)/);
  assert.doesNotMatch(leggi('ios-app/ios/App/App/App.swift'), /BarraSchede|ZStack/);
  assert.doesNotMatch(swift, /glassEffect|UIHostingController/);
  assert.match(swift, /jsName = "Nativo"/);
  const dichiarati = [...swift.matchAll(/CAPPluginMethod\(name: "(\w+)"/g)].map((m) => m[1]);
  const usati = new Set();
  for (const f of ['public/js/ui/piattaforma.js', 'public/js/ui/barraNativa.js', 'public/js/ui/movimento.js']) {
    for (const m of leggi(f).matchAll(/nativo\('(\w+)'/g)) usati.add(m[1]);
  }
  assert.ok(usati.size >= 2, 'la pagina deve chiamare «barra» e «tocco»');
  for (const u of usati) assert.ok(dichiarati.includes(u), `metodo «${u}» non dichiarato in Nativo.swift`);
  // ogni metodo dichiarato ha la sua funzione
  for (const d of dichiarati) assert.match(swift, new RegExp(`@objc func ${d}\\(_ call: CAPPluginCall\\)`));
  // la pagina nasconde la sua barra solo se la nativa conferma di aver ricevuto tutte le schede
  assert.match(swift, /call\.resolve\(\["schede": elenco\.count\]\)/);
  assert.match(leggi('public/js/ui/barraNativa.js'), /r\.schede === schede\.length/);
});

test('Barra nativa: il messaggio per iOS dice quali schede, quale attiva e quando nascondersi', async () => {
  const { messaggioBarra, SIMBOLI } = await import('../public/js/ui/barraNativa.js');
  const schede = [{ id: 'oggi', label: 'Oggi' }, { id: 'calendario', label: 'Calendario' }, { id: 'schede', label: 'Schede' }, { id: 'progressi', label: 'Progressi' }, { id: 'profilo', label: 'Profilo' }];
  for (const t of schede) assert.ok(SIMBOLI[t.id], `simbolo mancante per ${t.id}`);
  const base = { abilitata: true, nascosta: false, coperta: false, tastiera: false, ridotta: false, attiva: 'schede', tema: 'scuro' };
  const m = messaggioBarra(schede, base);
  assert.equal(m.visibile, true);
  assert.equal(m.attiva, 'schede');
  assert.deepEqual(m.schede[2], { id: 'schede', titolo: 'Schede', simbolo: SIMBOLI.schede });
  assert.equal(m.tema, 'scuro');
  // si nasconde con l'impostazione spenta, nelle schermate senza barra, con un pannello aperto e con la tastiera
  for (const diverso of [{ abilitata: false }, { nascosta: true }, { coperta: true }, { tastiera: true }]) {
    assert.equal(messaggioBarra(schede, { ...base, ...diverso }).visibile, false, JSON.stringify(diverso));
  }
  assert.equal(messaggioBarra(schede, { ...base, ridotta: true }).ridotta, true);
});

test('Piattaforma: «nativo» e il feedback tattile dicono se il sistema ha risposto', async () => {
  const { nativo, toccoNativo } = await import('../public/js/ui/piattaforma.js');
  assert.equal(await nativo('barra', {}), null);
  assert.equal(toccoNativo('leggero'), false); // fuori dall'app: resta il ripiego della pagina
  const chiamate = [];
  globalThis.Capacitor = { isNativePlatform: () => true, nativePromise: async (p, m, o) => { chiamate.push([p, m, o]); return undefined; } };
  try {
    assert.deepEqual(await nativo('barra', { visibile: true }), {});
    assert.equal(toccoNativo('successo'), true);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(chiamate[1], ['Nativo', 'tocco', { stile: 'successo' }]);
    globalThis.Capacitor.nativePromise = async () => { throw new Error('plugin non trovato'); };
    assert.equal(await nativo('barra', {}), null); // plugin assente: la pagina tiene la sua barra
  } finally { delete globalThis.Capacitor; }
});

test('App Store Connect: il token è un JWT ES256 valido e la chiave non finisce nei file', async () => {
  const crypto = await import('node:crypto');
  const { creaToken } = await import('../ios-app/scripts/asc.mjs');
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const t = creaToken({ keyId: 'ABC123DEFG', issuerId: '11111111-2222-3333-4444-555555555555', chiave: pem, adesso: 1000 });
  const [i, c, f] = t.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(i, 'base64url')), { alg: 'ES256', kid: 'ABC123DEFG', typ: 'JWT' });
  assert.deepEqual(JSON.parse(Buffer.from(c, 'base64url')), { iss: '11111111-2222-3333-4444-555555555555', iat: 1000, exp: 1600, aud: 'appstoreconnect-v1' });
  assert.ok(crypto.verify('sha256', Buffer.from(`${i}.${c}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(f, 'base64url')), 'firma valida');
  assert.ok(!/BEGIN (EC )?PRIVATE KEY/.test(leggi('ios-app/scripts/asc.mjs')));
});

test('0.51: estensione del recupero e Apple Salute nel progetto, permessi spiegati, metodi usati dalla pagina', () => {
  const pbx = leggi('ios-app/ios/App/App.xcodeproj/project.pbxproj');
  for (const f of ['RecuperoAttributes.swift', 'AttivitaRecupero.swift', 'Salute.swift', 'RecuperoWidget.swift']) assert.match(pbx, new RegExp(`${f.replace('.', '\\.')} in Sources`), f);
  assert.equal(pbx.match(/RecuperoAttributes\.swift in Sources \*\/,/g).length, 2, 'i dati del recupero si compilano nell\'app e nell\'estensione');
  assert.match(pbx, /productType = "com\.apple\.product-type\.app-extension"/);
  assert.match(pbx, /Embed Foundation Extensions/);
  assert.match(pbx, /PRODUCT_BUNDLE_IDENTIFIER = "\$\(APP_BUNDLE_ID\)\.widgets"/);
  assert.match(pbx, /APP_BUNDLE_ID = it\.palestraultimate\.app;/);
  assert.match(pbx, /CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements/);
  // il flusso passa l'identificativo base: passare PRODUCT_BUNDLE_IDENTIFIER darebbe lo stesso identificativo all'estensione
  const w = leggi('.github/workflows/testflight.yml');
  assert.match(w, /APP_BUNDLE_ID="\$BUNDLE_ID"/);
  assert.doesNotMatch(w, /PRODUCT_BUNDLE_IDENTIFIER=/);
  assert.match(leggi('ios-app/ios/App/App/App.entitlements'), /com\.apple\.developer\.healthkit/);
  const plist = leggi('ios-app/ios/App/App/Info.plist');
  for (const k of ['NSSupportsLiveActivities', 'NSHealthShareUsageDescription', 'NSHealthUpdateUsageDescription']) assert.ok(plist.includes(k), k);
  assert.match(leggi('ios-app/ios/App/RecuperoWidget/Info.plist'), /com\.apple\.widgetkit-extension/);
  // mai calorie: l'app non le misura
  assert.doesNotMatch(leggi('ios-app/ios/App/App/Salute.swift'), /activeEnergyBurned|totalEnergyBurned|HKQuantity\(unit: \.kilocalorie/);
});

// certificati finti, solo la parte pubblica, fatti per questa prova
const CERT_QUI = `-----BEGIN CERTIFICATE-----
MIIBnjCCAUOgAwIBAgIUb6pVo4JpyCPH4mASznv0CFr2FoMwCgYIKoZIzj0EAwIw
IzEhMB8GA1UEAwwYQ2VydGlmaWNhdG8gZGkgcHJvdmEgdW5vMCAXDTI2MTIyNDE4
NDU1OVoYDzIxMjYxMTMwMTg0NTU5WjAjMSEwHwYDVQQDDBhDZXJ0aWZpY2F0byBk
aSBwcm92YSB1bm8wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATDoaE+yCQdDi6b
MpFQR4NT5WFbmhr9BcldUvh6nVlP1UebOhfgJCWUjqZrKYq6qiYCUFdnCfCYSpmK
FjQl25++o1MwUTAdBgNVHQ4EFgQUR2GygfjyLLktlqGvl9c4MEOLFp4wHwYDVR0j
BBgwFoAUR2GygfjyLLktlqGvl9c4MEOLFp4wDwYDVR0TAQH/BAUwAwEB/zAKBggq
hkjOPQQDAgNJADBGAiEAps9+DIRuAcQLL3RI78fDAtLbpV9RaPFsHwJe8CC4PSIC
IQCqtz32ypu9fMcSGe83/v6+3VIwrJmLVdpMi0hAw2xdUw==
-----END CERTIFICATE-----`;
const CERT_ALTRO = `-----BEGIN CERTIFICATE-----
MIIBnTCCAUOgAwIBAgIURFSBuPR02tLLz89cFvbc3AOp2QAwCgYIKoZIzj0EAwIw
IzEhMB8GA1UEAwwYQ2VydGlmaWNhdG8gZGkgcHJvdmEgZHVlMCAXDTI2MTIyNDE4
NDU1OVoYDzIxMjYxMTMwMTg0NTU5WjAjMSEwHwYDVQQDDBhDZXJ0aWZpY2F0byBk
aSBwcm92YSBkdWUwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAAQK2DIlxAq8B5VU
tkZs8WU+dBztCTza/Nl3j4bImB14nz3eQmQYg4T/BM2BPC0zycPLeMyth9IXnzOJ
hMIl7Hoeo1MwUTAdBgNVHQ4EFgQUx81Ae/hGXeeKCZ+T/+zkHWcz4nMwHwYDVR0j
BBgwFoAUx81Ae/hGXeeKCZ+T/+zkHWcz4nMwDwYDVR0TAQH/BAUwAwEB/zAKBggq
hkjOPQQDAgNIADBFAiEAnXKwmrdMFcGYeqQ/xLKk0gw9XOo9bE9F1DY89fueaYoC
ICN6Vo+NOiy/AG3SeGIrlO/MxQl61Yb59MrHrh/vMAad
-----END CERTIFICATE-----`;

test('TestFlight: si revoca solo il certificato di sviluppo creato su quel Mac, mai quelli di distribuzione o di altri', async () => {
  const { serialiCreatiQui, daRevocare } = await import('../ios-app/scripts/asc.mjs');
  const identita = `Policy: Code Signing
  1) 625B7F797A550CA8E4436E66244755252D27DEE1 "Apple Development: Created via API (PROVA12345)"
     1 identities found
  1) 625B7F797A550CA8E4436E66244755252D27DEE1 "Apple Development: Created via API (PROVA12345)"
     1 valid identities found`;
  const qui = serialiCreatiQui(identita, `${CERT_QUI}\n${CERT_ALTRO}`);
  assert.deepEqual(qui, ['6FAA55A38269C823C7E26012CE7BF4085AF61683'], 'solo quello di cui il Mac ha la chiave, una volta');
  const c = (id, certificateType, serialNumber) => ({ id, attributes: { certificateType, serialNumber } });
  const account = [
    c('nostro', 'DEVELOPMENT', '6FAA55A38269C823C7E26012CE7BF4085AF61683'),
    c('distribuzione', 'DISTRIBUTION', '6FAA55A38269C823C7E26012CE7BF4085AF61683'),
    c('altro-progetto', 'DEVELOPMENT', '445481B8F474DAD2CBCFCF5C16F6DCDC03A9D900'),
  ];
  assert.deepEqual(daRevocare(qui, account).map((x) => x.id), ['nostro']);
  assert.deepEqual(daRevocare(['00AB'], [c('zeri', 'IOS_DEVELOPMENT', 'ab')]).map((x) => x.id), ['zeri'], 'gli zeri iniziali non contano');
  assert.deepEqual(serialiCreatiQui('     0 identities found', CERT_QUI), []);
});

test('TestFlight: la revoca parte anche se la build fallisce e non fa nulla fuori dalle macchine di GitHub', async () => {
  const w = leggi('.github/workflows/testflight.yml');
  assert.match(w, /if: always\(\) && steps\.archivio\.outcome != 'skipped'[\s\S]{0,120}asc\.mjs certificati/);
  const { execFileSync } = await import('node:child_process');
  const uscita = execFileSync(process.execPath, [path.join(radice, 'ios-app/scripts/asc.mjs'), 'certificati'], { encoding: 'utf8', env: { PATH: process.env.PATH, RUNNER_ENVIRONMENT: 'self-hosted' } });
  assert.match(uscita, /nessun certificato revocato/);
});
