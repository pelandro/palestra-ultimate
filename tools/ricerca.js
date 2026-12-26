// Banca dati della ricerca (docs/ricerca): cerca studi e principi, mostra un profilo, rigenera i documenti leggibili.
//   node tools/ricerca.js adduttori calcio      cerca queste parole
//   node tools/ricerca.js --profilo ultimate    mostra che cosa serve a un profilo
//   node tools/ricerca.js --documenti           riscrive docs/RICERCA_SCHEDE.md e docs/ricerca/STUDI.md
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';

const base = new URL('../docs/', import.meta.url);
const leggi = (nome) => JSON.parse(readFileSync(new URL(`ricerca/${nome}.json`, base), 'utf8'));
export const studi = leggi('studi');
export const principi = leggi('principi');
export const profili = leggi('profili');

const studio = new Map(studi.map((s) => [s.id, s]));
const principio = new Map(principi.map((x) => [x.id, x]));
export const PALLINI = ['prove discordanti', '●○○', '●●○', '●●●'];
const TIPO = { regola: 'Regola', contesto: 'Dipende' };

const nome = (s) => [s.autori, s.anno].filter(Boolean).join(' ');
const cita = (id) => `[${nome(studio.get(id))}](${studio.get(id).link})`;
const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);
// Intervalli numerici con il trattino giusto, senza toccare i link.
const trattini = (t) => t.replace(/\]\([^)]*\)|(\d)-(?=\d)/g, (m, n) => (n ? `${n}–` : m));
const elenco = (voci) => voci.map((v) => `- ${v}`).join('\n');
const intervallo = ([a, b]) => (a === b ? `${a}` : `${a}–${b}`);

function rigaEsercizio(e) {
  const quanto = e.secondi ? `${intervallo(e.secondi)} secondi` : intervallo(e.ripetizioni);
  const extra = [e.perLato && 'per lato', e.nota, e.rpe && `RPE ${e.rpe}`].filter(Boolean);
  return `${CATALOGO_MAP.get(e.esercizio).name} ${e.serie}×${quanto}${extra.length ? ` (${extra.join(', ')})` : ''}`;
}

function schedaProfilo(x) {
  return `### ${x.nome}

${x.per}. **Prove dirette:** ${x.provaDiretta}.

**Che cosa chiede**

${elenco(x.esigenze)}

**Che cosa allenare, in ordine:** ${x.priorita.map((v, i) => `${i + 1}) ${v}`).join('; ')}.

**Settimana**

${elenco(Object.entries(x.settimana).map(([k, v]) => `${maiuscola(k)}: ${v}`))}

**Prevenzione e cura del movimento:** ${x.prevenzione.join('; ')}.

**Nel tempo**

${elenco(Object.entries(x.stagione).map(([k, v]) => `${maiuscola(k)}: ${v}`))}

**Esempio orientativo**

| Seduta | Esercizi |
|---|---|
${x.esempio.map((s) => `| ${s.nome} | ${s.esercizi.map(rigaEsercizio).join('<br>')} |`).join('\n')}

**Attenzione:** ${x.attenzioni.join('. ')}.

**Che cosa non si sa:** ${x.lacune.join('. ')}.

**Fonti specifiche:** ${x.fonti.map(cita).join(', ')}.
`;
}

export function guida() {
  const testo = readFileSync(new URL('ricerca/introduzione.md', base), 'utf8').trim();
  const aree = [...new Set(principi.map((x) => x.area))];
  const gratis = studi.filter((s) => s.gratis).length;
  const letti = (quanto) => studi.filter((s) => s.letto === quanto).length;
  const regola = (x) => `**${x.titolo}** · ${PALLINI[x.solidita]} · ${TIPO[x.tipo]}

${x.indicazione}

- *Quanto:* ${x.dose}.
- *Limiti:* ${x.cautela}
- *Fonti:* ${x.fonti.map(cita).join(', ')}.${x.contrarie ? `\n- *In disaccordo:* ${x.contrarie.map(cita).join(', ')}.` : ''}
`;
  const sezione = (area) => `### ${maiuscola(area)}\n\n${principi.filter((x) => x.area === area).map(regola).join('\n')}`;
  const confronto = profili.map((x) => `| ${x.nome} | ${x.settimana.sedute} | ${intervallo(x.numeri.serieGruppiGrandi)} | ${x.numeri.contatti ? intervallo(x.numeri.contatti) : '–'} | ${x.priorita.slice(0, 3).join(', ')} |`).join('\n');
  return trattini(`${testo.replaceAll('{studi}', studi.length).replaceAll('{gratis}', gratis).replaceAll('{interi}', letti('testo completo')).replaceAll('{parziali}', letti('in parte')).replaceAll('{principi}', principi.length).replaceAll('{profili}', profili.length)}

## 3. Le regole generali

Alla voce «Limiti» si dice anche quali numeri sono scelte pratiche e non risultati degli studi.

${aree.map(sezione).join('\n')}
## 4. L'incrocio con sport e obiettivi

| Per chi | Sedute a settimana | Serie a settimana per i gruppi grandi | Contatti di salto a settimana | Prime tre priorità |
|---|---|---|---|---|
${confronto}

Le serie contano intere per il muscolo principale e a metà per quelli che aiutano. Gli esempi sono punti di partenza: non tengono conto della persona, vanno adattati e non garantiscono risultati. Una parte della prevenzione (equilibrio, atterraggi, spalla) si fa nel riscaldamento e non compare sempre negli esempi.

${profili.map(schedaProfilo).join('\n')}`);
}

export function elencoStudi() {
  const temi = [...new Set(studi.map((s) => s.temi[0]))].sort((a, b) => a.localeCompare(b, 'it'));
  return trattini(`# Gli studi della banca dati

Documento generato da \`studi.json\` con \`node tools/ricerca.js --documenti\`: non si modifica a mano. Ogni studio compare una volta, sotto il suo tema principale.

${temi.map((t) => `## ${maiuscola(t.replaceAll('-', ' '))}

${studi.filter((s) => s.temi[0] === t).map((s) => `- **[${nome(s)}](${s.link})**: ${s.titolo}. *${s.rivista}.* ${maiuscola(s.tipo)}, ${s.campione}. ${s.risultato} Limiti: ${s.limiti} ${PALLINI[s.solidita]}. Letto: ${s.letto}${s.gratis ? ', testo gratuito' : ''}${s.corretto ? ', con correzione pubblicata' : ''}.`).join('\n')}
`).join('\n')}`);
}

export function cerca(parole) {
  const pulisci = (v) => JSON.stringify(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const chiavi = parole.map((x) => pulisci(x).slice(1, -1));
  const trova = (x) => chiavi.every((k) => pulisci(x).includes(k));
  return { principi: principi.filter(trova), studi: studi.filter(trova).sort((a, b) => b.solidita - a.solidita) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [primo, ...resto] = process.argv.slice(2);
  if (primo === '--documenti') {
    writeFileSync(new URL('RICERCA_SCHEDE.md', base), guida());
    writeFileSync(new URL('ricerca/STUDI.md', base), elencoStudi());
    console.log('Scritti docs/RICERCA_SCHEDE.md e docs/ricerca/STUDI.md');
  } else if (primo === '--profilo') {
    const x = profili.find((v) => v.id === resto[0]);
    if (!x) console.log(`Profili: ${profili.map((v) => v.id).join(', ')}`);
    else console.log(`${schedaProfilo(x)}\n**Principi**\n\n${elenco(x.principi.map((id) => principio.get(id)).map((v) => `${v.titolo}: ${v.dose} (${PALLINI[v.solidita]})`))}`);
  } else if (primo) {
    const r = cerca([primo, ...resto]);
    r.principi.forEach((x) => console.log(`REGOLA ${PALLINI[x.solidita]} ${x.titolo}: ${x.indicazione} [${x.dose}]`));
    r.studi.forEach((s) => console.log(`STUDIO ${PALLINI[s.solidita]} ${nome(s)} (${s.id}): ${s.risultato} ${s.link}`));
    console.log(`${r.principi.length} regole, ${r.studi.length} studi`);
  } else {
    console.log('Uso: node tools/ricerca.js <parole> | --profilo <id> | --documenti');
  }
}
