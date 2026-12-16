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
