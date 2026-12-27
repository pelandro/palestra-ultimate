// Raccoglie le regole condivise (public/js/core, public/js/data) e le viste dell'app nativa in un solo file per JavaScriptCore,
// che non sa caricare i moduli ES. Il file è generato a ogni build e non si salva nel repository.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const qui = fileURLToPath(new URL('.', import.meta.url));
export const USCITA = fileURLToPath(new URL('../App/Risorse/motore.js', import.meta.url));
mkdirSync(fileURLToPath(new URL('../App/Risorse/', import.meta.url)), { recursive: true });

await build({
  entryPoints: [`${qui}indice.js`],
  outfile: USCITA,
  bundle: true,
  format: 'iife',
  target: 'safari17',
  charset: 'utf8',
  legalComments: 'none',
  treeShaking: true,
  logLevel: 'warning',
});

// Dalle schermate web si riusano solo le funzioni che preparano testi e dati: se nel motore restasse codice di pagina, la build si ferma.
const fatto = readFileSync(USCITA, 'utf8');
const pagina = fatto.match(/\b(document|window|localStorage|navigator|indexedDB)\s*[.\[]/g);
if (pagina) {
  console.error(`Nel motore è rimasto codice di pagina web: ${[...new Set(pagina)].join(', ')}`);
  process.exit(1);
}

// La sagoma dei muscoli è una sola, quella della PWA (public/js/ui/mappaMuscoli.js): qui se ne prendono solo le forme, che l'app disegna da sé.
const web = readFileSync(new URL('../../public/js/ui/mappaMuscoli.js', import.meta.url), 'utf8');
const pezzo = (n) => {
  const m = web.match(new RegExp(`^const ${n} = ([\\[{][\\s\\S]*?^[\\]}]);`, 'm'));
  if (!m) throw new Error(`Non trovo ${n} in mappaMuscoli.js`);
  return m[1];
};
const figure = new Function(
  `const AVAMBRACCIO = ${pezzo('AVAMBRACCIO')}; return { corpo: ${pezzo('CORPO')}, davanti: ${pezzo('DAVANTI')}, dietro: ${pezzo('DIETRO')}, ritagli: ${pezzo('RITAGLI')} };`,
)();
writeFileSync(fileURLToPath(new URL('../App/Risorse/figure.json', import.meta.url)), JSON.stringify(figure));
