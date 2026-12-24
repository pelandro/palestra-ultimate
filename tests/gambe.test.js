import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';

const sessione = (i, ids) => ({ id: `s${i}`, name: `Seduta ${i}`, weekdays: [], exercises: ids.map((id, k) => ({ id: `pe${i}-${k}`, exerciseId: id, sets: 3, repsMin: 5, repsMax: 8 })) });
const controlli = (sedute, profile) => controlliProgramma({ version: { sessions: sedute.map((ids, i) => sessione(i, ids)) }, exMap: CATALOGO_MAP, profile }).filter((c) => c.id === 'gambe-frequenza');
const gioca = { sport: 'Ultimate' };

test('forza per le gambe: con tre sedute servono ginocchio e anca, almeno due volte', () => {
  assert.equal(controlli([['back_squat'], ['db_bench_press'], ['rdl']], gioca).length, 0);
  assert.match(controlli([['back_squat'], ['db_bench_press'], ['lat_pulldown']], gioca)[0].testo, /d'anca/);
  assert.match(controlli([['back_squat', 'rdl'], ['db_bench_press'], ['lat_pulldown']], gioca)[0].testo, /1 seduta sola/);
});

test('il controllo non riguarda chi ha due sedute, né chi non gioca e non punta sulla forza', () => {
  assert.equal(controlli([['back_squat'], ['lat_pulldown']], gioca).length, 0);
  assert.equal(controlli([['db_bench_press'], ['lat_pulldown'], ['leg_curl']], { priorita: ['massa'] }).length, 0);
  assert.equal(controlli([['db_bench_press'], ['lat_pulldown'], ['leg_curl']], { priorita: ['forza'] }).length, 1);
});
