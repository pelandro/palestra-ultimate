// Video dimostrativi: solo link verificati (https, con data di verifica), sostituibili dall'utente, con ripiego sempre disponibile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { CATALOGO, CATALOGO_MAP, cleanVideoUrl, videoSearchUrl } from '../public/js/core/catalog.js';
import { VIDEO_CURATI } from '../public/js/core/videoCurati.js';

test('video curati: ogni voce ha esercizio esistente, https, canale, titolo, lingua e data di verifica', () => {
  const visti = new Set();
  for (const [id, vids] of Object.entries(VIDEO_CURATI)) {
    assert.ok(CATALOGO_MAP.has(id), `esercizio ${id} non nel catalogo`);
    assert.ok(vids.length >= 1 && vids.length <= 3, `${id}: da 1 a 3 video`);
    for (const v of vids) {
      assert.match(v.url, /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/, `${id}: indirizzo non valido`);
      assert.equal(cleanVideoUrl(v.url), v.url);
      for (const k of ['label', 'source', 'title', 'lang']) assert.ok(typeof v[k] === 'string' && v[k].trim(), `${id}: manca ${k}`);
      assert.match(v.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, `${id}: manca la data di verifica`);
      assert.ok(!visti.has(v.url), `${id}: link duplicato`);
      visti.add(v.url);
    }
  }
  assert.ok(Object.keys(VIDEO_CURATI).length >= 15, 'una buona parte degli esercizi principali ha un video');
});

test('video: il catalogo li espone e ogni esercizio senza video ha sempre la ricerca di ripiego', () => {
  const sq = CATALOGO_MAP.get('back_squat');
  assert.equal(sq.videos[0].source, 'Squat University');
  // modificare la copia di un esercizio non cambia i dati curati
  sq.videos[0].label = 'x';
  assert.notEqual(VIDEO_CURATI.back_squat[0].label, 'x');
  sq.videos[0].label = VIDEO_CURATI.back_squat[0].label;
  for (const e of CATALOGO.filter((x) => !VIDEO_CURATI[x.id])) {
    assert.deepEqual(e.videos, []);
    assert.match(videoSearchUrl(e), /^https:\/\/www\.youtube\.com\/results\?search_query=/);
  }
  assert.equal(cleanVideoUrl('javascript:alert(1)'), null);
  assert.equal(cleanVideoUrl('http://example.com/v'), null);
});

test('video: togliere un link curato, aggiungerne uno proprio e ripristinare', async () => {
  const r = createRepo(memoryBackend());
  const curato = VIDEO_CURATI.back_squat[0].url;
  assert.equal((await r.getExercise('back_squat')).videos[0].url, curato);
  // l'utente toglie il link curato e ne aggiunge uno suo
  await r.patchExercise('back_squat', { videos: [{ url: 'https://example.com/mio', label: 'Mio', source: 'example.com', own: true }], videosHidden: [curato] });
  let ex = await r.getExercise('back_squat');
  assert.deepEqual(ex.videos.map((v) => v.url), ['https://example.com/mio']);
  // un link curato rimosso non ricompare ma si può ripristinare, e il link proprio resta
  await r.patchExercise('back_squat', { videos: ex.videos, videosHidden: [] });
  ex = await r.getExercise('back_squat');
  assert.deepEqual(ex.videos.map((v) => v.url), [curato, 'https://example.com/mio']);
  // gli altri esercizi non cambiano
  assert.equal((await r.getExercise('front_squat')).videos[0].url, VIDEO_CURATI.front_squat[0].url);
});

test('video: i link propri salvati dalle versioni precedenti (senza videosHidden) restano e si sommano ai curati', async () => {
  const b = memoryBackend();
  await b.put('exercises', { id: 'back_squat', override: true, videos: [{ url: 'https://example.com/vecchio', label: 'Vecchio', own: true }] });
  const ex = await createRepo(b).getExercise('back_squat');
  assert.equal(ex.videos.length, 2);
  assert.equal(ex.videos[1].url, 'https://example.com/vecchio');
});
