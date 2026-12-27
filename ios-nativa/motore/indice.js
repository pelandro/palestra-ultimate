// Il motore dell'app nativa: le regole condivise con la PWA (public/js/core e public/js/data) più la descrizione delle schermate.
// Gira in JavaScriptCore, senza pagine web. Entrano ed escono solo testi JSON (App/Motore/Motore.swift).
import './ambiente.js';
import { createRepo } from '../../public/js/data/repo.js';
import { recuperaEmergenza } from '../../public/js/ui/emergenza.js';
import { dateStr } from '../../public/js/core/dates.js';
import { oggi as datiOggi } from './vista/oggi.js';
import { archivioNativo } from './archivio.js';
import { creaNucleo } from './nucleo.js';
import * as oggi from './pagine/oggi.js';
import * as calendario from './pagine/calendario.js';
import * as attivita from './pagine/attivita.js';
import * as schede from './pagine/schede.js';
import * as editor from './pagine/editor.js';
import * as guidata from './pagine/guidata.js';
import * as claude from './pagine/claude.js';
import * as progressione from './pagine/progressione.js';
import * as resoconto from './pagine/resoconto.js';
import * as esercizi from './pagine/esercizi.js';
import * as progressi from './pagine/progressi.js';
import * as recupero from './pagine/recupero.js';
import * as test from './pagine/test.js';
import * as seduta from './pagine/seduta.js';
import * as profilo from './pagine/profilo.js';
import * as garmin from './pagine/garmin.js';
import { settimana as riepilogoSettimana } from './pagine/settimana.js';
import { importa } from './pagine/importa.js';
import { carica, fuoriDallApp, emergenza } from './pagine/sedutaMosse.js';
import { esitoAnalisi } from './pagine/analisi.js';

// Stesse vie della PWA (public/js/main.js), nello stesso ordine: vince la prima che corrisponde.
export const ROTTE = [
  ['oggi', oggi.oggi],
  ['calendario', calendario.settimana],
  ['calendario/mese', calendario.mese],
  ['calendario/elenco', calendario.elenco],
  ['calendario/:mese', calendario.mese],
  ['calendario/settimana/:data', calendario.settimana],
  ['calendario/giorno/:data', calendario.vistaGiorno],
  ['calendario/riepilogo/:data', riepilogoSettimana],
  ['attivita/nuova', attivita.modulo],
  ['attivita/:id', attivita.dettaglio],
  ['attivita/:id/modifica', attivita.modulo],
  ['schede', schede.elenco],
  ['schede/nuova', editor.editor],
  ['schede/guidata', guidata.guidata],
  ['schede/claude', claude.hub],
  ['schede/claude/proposta/:id', claude.proposta],
  ['schede/importa', importa],
  ['schede/:id', schede.dettaglio],
  ['schede/:id/modifica', editor.editor],
  ['schede/:id/progressione', progressione.vista],
  ['schede/:id/resoconto', resoconto.comEAndata],
  ['esercizi', esercizi.catalogo],
  ['esercizi/nuovo', esercizi.modulo],
  ['esercizi/per/:m', esercizi.catalogo],
  ['esercizi/:id', esercizi.dettaglio],
  ['esercizi/:id/modifica', esercizi.modulo],
  ['progressi', progressi.riepilogo],
  ['progressi/storico', calendario.elenco],
  ['progressi/esercizi', progressi.elencoSvolti],
  ['progressi/esercizio/:id', esercizi.dettaglioDati],
  ['progressi/atleta', test.elenco],
  ['progressi/confronto', resoconto.confronto],
  ['progressi/recupero', recupero.schermata],
  ['progressi/test', test.elenco],
  ['progressi/test/:chiave', test.serie],
  ['seduta/:id', seduta.vista],
  ['profilo', profilo.hub],
  ['profilo/dati', profilo.dati],
  ['profilo/dati/:sezione', profilo.sezione],
  ['profilo/impostazioni', profilo.impostazioni],
  ['profilo/backup', profilo.backup],
  ['profilo/garmin', garmin.vista],
  ['profilo/promemoria', profilo.promemoria],
];

const g = globalThis;
const manda = (m) => g.__manda(JSON.stringify(m, (k, v) => (v === null ? undefined : v))); // un valore assente non si scrive
let repo = null;
let nucleo = null;
let archivio = null;
const generale = () => nucleo.comune(null);

// Tutto ciò che si fa all'apertura e a ogni ritorno in primo piano. Ogni passo è un aiuto: se non riesce, l'app resta usabile.
async function primoPiano() {
  const prima = archivio.versione();
  const ctx = generale();
  const prova = async (fn) => {
    try {
      return await fn();
    } catch (e) {
      console.error(String(e?.message || e));
      return null;
    }
  };
  await prova(() => repo.chiudiSchedeScadute());
  await prova(() => garmin.registraAttivita(ctx));
  await prova(() => garmin.aggiornaSeServe(ctx));
  await prova(async () => {
    if (!(await repo.hasData())) return;
    let s = await repo.getSettings();
    if (!s.copiaAccesa) s = await repo.saveSettings({ backupAutomatico: true, copiaAccesa: true }); // accesa per tutti una volta sola: poi decide l'interruttore
    if (!s.backupAutomatico) return;
    // una volta al giorno, e di nuovo dopo una seduta chiusa: l'allenamento appena fatto è il dato che dispiace di più perdere
    const dopo = (await repo.listWorkouts()).some(
      (w) => ['completata', 'parziale'].includes(w.status) && (w.finishedAt || w.updatedAt || '') > (s.ultimaCopiaAt || ''),
    );
    if (s.ultimaCopiaAutomatica !== dateStr() || dopo) await profilo.copiaOra(ctx);
  });
  await prova(async () => {
    const w = await repo.inProgress();
    manda({ tipo: 'nativo', nome: 'seduta', dati: w ? fuoriDallApp(await carica(repo, w.id)) : { blocco: {}, avviso: {} } });
  });
  if (archivio.versione() !== prima) manda({ tipo: 'cambiati' });
}

// Per i widget: poche parole già pronte, senza dati di salute.
async function riassunto() {
  const d = await datiOggi(repo, {});
  const c = d.principale;
  const s = d.settimana;
  return {
    data: d.data,
    inCorso: d.inCorso?.[0] ? { nome: d.inCorso[0].nome, id: d.inCorso[0].id } : null,
    titolo: d.vuoto ? 'Benvenuto' : c?.titolo || 'Oggi',
    nome: c?.nome || c?.testo || null,
    sotto: c?.esercizi ? `${c.esercizi} esercizi${c.minuti ? ` · circa ${c.minuti} min` : ''}` : null,
    svolte: s?.svolte || 0,
    previste: s?.previste || 0,
    giorni: (s?.giorni || []).map((x) => ({ breve: x.breve, numero: x.numero, stato: x.segni?.[0]?.forma || null, oggi: !!x.oggi })),
  };
}

g.Palestra = {
  // il contenuto dell'archivio (JSON): si apre una volta sola
  async avvia(testo) {
    archivio = archivioNativo(JSON.parse(testo || '{}'), { scrivi: g.__scrivi, sostituisci: g.__sostituisci });
    repo = createRepo(archivio);
    nucleo = creaNucleo({ repo, manda, rotte: ROTTE, versione: archivio.versione });
    let recuperata = null;
    try {
      recuperata = await recuperaEmergenza(repo, emergenza);
    } catch {
      /* la copia resta da parte */
    }
    try {
      await repo.verificaIntegrita();
      await repo.chiudiSchedeScadute();
    } catch (e) {
      console.error(String(e?.message || e));
    }
    manda({ tipo: 'pronto', tema: (await repo.getSettings()).theme });
    if (recuperata) manda({ tipo: 'avviso', testo: 'Ho recuperato la seduta che non si era salvata' });
  },
  apri: (href, id) => {
    nucleo.apri(href, id);
  }, // il nome della schermata lo dà l'app
  esiste: (href) => nucleo.esiste(href),
  aggiorna: (id, sempre) => {
    nucleo.aggiorna(id, sempre);
  },
  chiudi: (id) => {
    nucleo.chiudi(id);
  },
  tocca: (id, f, valore) => {
    nucleo.tocca(id, f, valore === undefined ? undefined : JSON.parse(valore));
  },
  risposta: (id, valore) => {
    nucleo.risposta(id, valore == null ? null : JSON.parse(valore));
  },
  primoPiano: () => {
    primoPiano();
  },
  comando(nome) {
    (async () => {
      const prima = archivio.versione();
      await seduta.comandoBlocco(repo, nome, (n, dati) => manda({ tipo: 'nativo', nome: n, dati }));
      manda({ tipo: 'fatto', nome });
      if (archivio.versione() !== prima) manda({ tipo: 'cambiati' });
    })().catch((e) => {
      console.error(String(e?.message || e));
      manda({ tipo: 'fatto', nome });
    });
  },
  // La schermata di analisi del video chiede che cosa dire di una misura, o fa un comando: la risposta porta lo stesso id della domanda.
  analisi(id, testo) {
    (async () => {
      const x = JSON.parse(testo);
      const prima = archivio.versione();
      const dati = await esitoAnalisi(repo, manda, x);
      manda({ tipo: 'esito', id, dati });
      if (archivio.versione() !== prima) manda({ tipo: 'cambiati' });
    })().catch((e) => {
      console.error(String(e?.message || e));
      manda({ tipo: 'esito', id, dati: null });
    });
  },
  riassunto() {
    riassunto().then(
      (dati) => manda({ tipo: 'riassunto', dati }),
      () => {},
    );
  },
  // Comandi rapidi: apre la seduta in corso, o quella prevista oggi
  avviaSeduta() {
    (async () => {
      const ctx = generale();
      const w = await repo.inProgress();
      if (w) return ctx.vai(`#/seduta/${w.id}`);
      const d = await datiOggi(repo, {});
      return d.principale?.azione ? oggi.azione(ctx, d.principale.azione)() : ctx.vai('#/oggi');
    })().catch(() => {});
  },
  ripristina(testo) {
    profilo.ripristina(generale(), testo);
  },
  importa(testo) {
    (async () => {
      const r = await repo.importBackup(JSON.parse(testo));
      manda({ tipo: 'importato', ok: !!r.ok, errori: r.errors || [], conteggi: r.counts || null });
      manda({ tipo: 'cambiati' });
    })().catch((e) => manda({ tipo: 'importato', ok: false, errori: [String(e?.message || e)] }));
  },
  esporta() {
    (async () => manda({ tipo: 'esportato', testo: JSON.stringify(await repo.exportBackup()) }))().catch(() => manda({ tipo: 'esportato', testo: '' }));
  },
};
