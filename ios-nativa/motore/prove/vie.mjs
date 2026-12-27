// Tutte le schermate dell'app con dati di prova, divise in gruppi (ogni gruppo è un file di prova: Node li lancia insieme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { datiDiProva } from './dati.mjs';
import { robot } from './robot.mjs';

export function vie(d) {
  const p = d.programs.find((x) => x.isCurrent).id;
  const w = d.workouts.find((x) => x.status === 'in_corso');
  const c = d.workouts.find((x) => x.status === 'completata');
  const e = (f) => `attivita/${d.events.find(f).id}`;
  const ese = c.entries[2].exerciseId;
  const v = (...x) => x.map((y) => (Array.isArray(y) ? y : [y, y]));
  return {
    calendario: v(
      'oggi',
      'calendario',
      'calendario/mese',
      'calendario/elenco',
      ['calendario/settimana', `calendario/settimana/${w.date}`],
      ['calendario/giorno', `calendario/giorno/${w.date}`],
      ['calendario/riepilogo', `calendario/riepilogo/${c.date}`],
      'attivita/nuova',
      ['attivita/torneo', e((x) => x.type === 'torneo' && x.status === 'svolto')],
      ['attivita/futuro', e((x) => x.type === 'torneo' && x.status !== 'svolto')],
      ['attivita/corsa', e((x) => x.type === 'corsa')],
      ['attivita/mod', `attivita/${d.events[0].id}/modifica`],
    ),
    seduta: v(['seduta/viva', `seduta/${w.id}`], ['seduta/chiusa', `seduta/${c.id}`]),
    schede: v(
      'schede',
      'schede/importa',
      ['schede/x', `schede/${p}`],
      ['schede/x/progressione', `schede/${p}/progressione`],
      ['schede/x/resoconto', `schede/${p}/resoconto`],
    ),
    creazione: v(
      'schede/nuova',
      'schede/guidata',
      'schede/claude',
      ['schede/claude/proposta', `schede/claude/proposta/${d.proposals[0].id}`],
      ['schede/x/modifica', `schede/${p}/modifica`],
    ),
    esercizi: v('esercizi', 'esercizi/nuovo', ['esercizi/per', 'esercizi/per/quadricipiti'], ['esercizi/x', `esercizi/${ese}`], 'progressi/esercizi', [
      'progressi/esercizio',
      `progressi/esercizio/${ese}`,
    ]),
    progressi: v('progressi', 'progressi/confronto', 'progressi/recupero', 'progressi/test', ['progressi/test/s', 'progressi/test/cmj']),
    profilo: v(
      'profilo',
      'profilo/dati',
      ...[0, 1, 2, 3, 4, 5].map((i) => `profilo/dati/${i}`),
      'profilo/impostazioni',
      'profilo/backup',
      'profilo/garmin',
      'profilo/promemoria',
    ),
  };
}
const COLORI = ['gym', 'ultimate', 'corsa', 'torneo', 'partita', 'riposo', 'test']; // il «tipo» di un segno del calendario è un'attività, non un blocco
const swift = (f) => readFileSync(new URL(`../../App/${f}`, import.meta.url), 'utf8');

export function prova(gruppo, { profondita = 4, minimo = 20 } = {}) {
  test(`${gruppo}: ogni schermata si apre, ogni comando fa qualcosa, ogni nome ha il suo disegno in Swift`, async () => {
    const d = await datiDiProva({ inCorso: true });
    const r = await robot(d, vie(d)[gruppo], { profondita });
    assert.deepEqual(r.problemi, []);
    assert.ok(r.tocchi >= minimo, `solo ${r.tocchi} comandi provati`);
    const blocchi = new Set([...r.inventario.keys()].map((k) => k.split('/')[1]).filter((b) => b && !COLORI.includes(b)));
    const disegni = swift('Componenti/Blocchi.swift') + swift('Componenti/Righe.swift');
    assert.deepEqual(
      [...blocchi].filter((b) => !disegni.includes(`case "${b}"`) && !disegni.includes(`"${b}"`)),
      [],
      'blocchi senza disegno',
    );
    const simboli = swift('Tema/Simboli.swift');
    const icone = [...(r.parole.get('icona') || []), ...(r.parole.get('icona2') || [])];
    assert.deepEqual(
      icone.filter((i) => !simboli.includes(`"${i}":`)),
      [],
      'icone senza simbolo',
    );
    const colori = swift('Tema/Colori.swift');
    const tinte = ['tinta', 'tintaEtichetta', 'tono', 'quadro'].flatMap((k) => [...(r.parole.get(k) || [])]);
    assert.deepEqual(
      tinte.filter((i) => !colori.includes(`"${i}"`)),
      [],
      'colori senza valore',
    );
  });
}
