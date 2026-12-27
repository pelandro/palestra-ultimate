// «Oggi»: i dati vengono da vista/oggi.js; qui ci sono i comandi.
import { apriPiano } from './orizzonte.js';
import { oggi as datiOggi } from '../vista/oggi.js';
import { dateStr, addDays, parseDate } from '../../../public/js/core/dates.js';
import { startFree, startFromProgram } from '../../../public/js/data/sessione.js';
import {
  apriPrevista,
  menuPrevista,
  inizia,
  faiOggi,
  sposta,
  salta,
  menuCampo,
  attivaCampo,
  menuAggiungi,
  conControllo,
  settimanaDiversa,
  rigaSettimana,
} from './azioni.js';
import { durataScheda, nuovoBlocco } from './blocco.js';
import { diario } from './recupero.js';
import { ricorda } from './memoria.js';
import { riprendo, menuFermo } from './fermo.js';
import { sedutaMenoUna } from '../../../public/js/core/giornata.js';
import { rigaRiepilogo } from './settimana.js';
import { cheCosaCambiare } from './richieste.js';
import { migliora } from './migliora.js';
import { loadData } from '../../../public/js/ui/azioni.js';
import { p } from '../../../public/js/core/parametri.js';
import * as B from '../blocchi.js';

// Le azioni descritte dalle viste, come funzioni.
export function azione(ctx, a) {
  if (!a) return null;
  const f = {
    vai: () => ctx.vai(a.href),
    'seduta-prevista': () => menuPrevista(ctx, a.occ),
    'apri-prevista': () => apriPrevista(ctx, a.occ),
    'inizia-prevista': () => inizia(ctx, a.occ, dateStr(), a.menoUna ? { alleggerita: sedutaMenoUna } : {}),
    riprendo: () => riprendo(ctx),
    fermo: () => menuFermo(ctx, a.fermo),
    anticipa: () => faiOggi(ctx, a.occ),
    'inizia-seduta': () =>
      conControllo(ctx, async () => {
        const w = await startFromProgram(ctx.repo, a.programId, a.versionId, a.sessionId);
        ctx.vai(`#/seduta/${w.id}`);
      }),
    diario: () => diario(ctx, a.data),
    campo: () => menuCampo(ctx, a.data),
    sposta: () => sposta(ctx, a.occ),
    salta: () => salta(ctx, a.occ),
    settimana: () => settimanaDiversa(ctx, { leggera: !!a.leggera }),
    piano: () => apriPiano(ctx, a.piano),
    'attiva-campo': () => attivaCampo(ctx),
    durata: async () => durataScheda(ctx, await ctx.repo.getProgram(a.programma)),
    'settimana-modificata': async () => rigaSettimana(ctx, await loadData(ctx.repo), a.data)?.azione(),
    'peso-salute': async () => {
      await ctx.repo.saveProfile({ pesoKg: a.kg });
      ctx.avviso('Peso aggiornato nel profilo');
    },
    'evento-salute': async () => {
      const e = await ctx.repo.saveEvent(a.evento);
      ctx.avviso(`${a.evento.type === 'corsa' ? 'Corsa' : 'Ultimate'} aggiunta al calendario`);
      ctx.vai(`#/attivita/${e.id}`);
    },
    momento: () => migliora(ctx, a.programId, { titolo: 'Aggiorna la scheda', solo: { momento: true } }), // la stagione o l'esperienza sono cambiate
    esegui: () => a.esegui?.(ctx),
  }[a.tipo];
  if (!f) throw new Error(`Azione sconosciuta: ${a.tipo}`);
  return f;
}
export const riga = (ctx, r) => (r ? { ...r, azione: azione(ctx, r.azione) } : null);

export async function dispositivo(ctx, settings) {
  const dal = settings.saluteAttivita ? parseDate(addDays(dateStr(), -(p('salute.giorniAttivita') - 1))).getTime() : null;
  return (await ctx.nativo('dispositivo', { peso: !!settings.salutePeso, dal, cartella: true })) || {};
}

const primoAvvio = (ctx) => [
  B.vuoto(
    'oggi',
    'Benvenuto',
    "Parti dalla scheda: in pochi passi l'app te ne prepara una in base a obiettivo, giorni e tempo che hai. Puoi anche scriverla a mano o registrare subito una seduta libera.",
  ),
  B.principale('Crea la tua scheda', () => ctx.vai('#/schede/guidata'), { icona: 'piu' }),
  B.bottone('Scrivila a mano', () => ctx.vai('#/schede/nuova')),
  B.lista(
    {
      icona: 'play',
      titolo: 'Registra una seduta libera',
      azione: async () => {
        const w = await startFree(ctx.repo);
        ctx.vai(`#/seduta/${w.id}`);
      },
    },
    { icona: 'carica', titolo: 'Importa una scheda', azione: () => ctx.vai('#/schede/importa') },
    { icona: 'ripristina', titolo: 'Ripristina da backup', azione: () => ctx.vai('#/profilo/backup') },
  ),
];

export async function oggi(ctx) {
  const { repo, stato: st } = ctx;
  const settings = await repo.getSettings();
  const d = await datiOggi(repo, await dispositivo(ctx, settings));
  const az = (a) => azione(ctx, a);
  const testa = {
    titolo: 'Oggi',
    occhiello: d.occhiello,
    tono: 'gym',
    azioni: [
      d.haScheda ? { icona: 'regola', nome: 'Che cosa vuoi cambiare?', azione: () => cheCosaCambiare(ctx) } : null,
      { icona: 'piu', nome: 'Aggiungi: seduta o attività', azione: () => menuAggiungi(ctx, d.data) },
    ].filter(Boolean),
  };
  if (d.vuoto) return { ...testa, blocchi: primoAvvio(ctx) };
  const chiudi =
    (id, rifiuto = null) =>
    async () => {
      await repo.dismissHint(id);
      if (rifiuto) {
        const { nota, annulla } = await ricorda(ctx, { rifiutate: [rifiuto] });
        if (nota) ctx.avviso(nota, { fn: annulla });
      }
      ctx.render();
    };
  const c = d.principale;
  const blocchi = [];
  for (const r of d.inCorso)
    blocchi.push({
      tipo: 'inCorso',
      id: r.id,
      nome: r.nome,
      quando: r.quando,
      sotto: r.programma,
      testo: r.testo,
      quota: r.quota,
      azione: () => ctx.vai(`#/seduta/${r.id}`),
    });
  if (c) blocchi.push({ ...c, tipo: 'principale', genere: c.tipo, azione: az(c.azione), altro: az(c.altro) });
  if (d.domanda) {
    const q = d.domanda;
    const rispondi = (scelta) => async () => {
      await repo.saveSettings({ sceltaGiornata: { data: d.data, seduta: q.occ.key, scelta } });
      if (scelta === 'si') ctx.avviso('Una serie in meno, solo oggi', { fn: () => repo.saveSettings({ sceltaGiornata: null }) });
      ctx.render();
    };
    blocchi.push({
      tipo: 'suggerimento',
      id: 'giornata',
      titolo: 'Oggi stai peggio del solito',
      testo: q.testo,
      info: [q.perche],
      bottoni: [
        { etichetta: 'Sì, togli una serie', azione: rispondi('si') },
        { etichetta: 'No, resta così', azione: rispondi('no') },
      ],
      chiudi: rispondi('no'),
    });
  }
  if (d.conclusa)
    blocchi.push(
      B.scheda(
        B.testata('schede', 'Scheda conclusa', { tinta: 'gym', quando: d.conclusa.quando }),
        B.testo(d.conclusa.nome, 'forte'),
        B.testo('Si è chiusa alla data che avevi scelto. Sedute e dati sono tutti qui.', 'secondario'),
        B.principale('Prepara la prossima', () => ctx.vai('#/schede/guidata')),
        B.bottoni(
          B.bottone("Com'è andata", () => ctx.vai(`#/schede/${d.conclusa.programma}/resoconto`)),
          B.bottone('Riprendi questa', async () => {
            await repo.setCurrentProgram(d.conclusa.programma);
            ctx.avviso('Scheda ripresa');
            ctx.render();
          }),
        ),
        B.bottone('Non ora', chiudi(d.conclusa.id), { stile: 'testo' }),
      ),
    );
  const suggerimento = (s) => ({
    tipo: 'suggerimento',
    id: s.id,
    attenzione: s.attenzione,
    titolo: s.titolo,
    testo: s.testo,
    info: [s.perche, s.incertezza ? `Incertezza: ${s.incertezza}.` : null].filter(Boolean),
    bottoni: s.azioni.map((a) => ({ etichetta: a.etichetta, azione: az(a.azione) })),
    chiudi: chiudi(s.id, s.rifiuto),
  });
  // un avviso importante sta subito sotto la seduta; gli altri suggerimenti aspettano dopo ciò che riguarda oggi
  const urgente = d.suggerimenti.find((x) => x.attenzione);
  if (urgente) blocchi.push(suggerimento(urgente));
  if (d.chiusura) blocchi.push(B.lista(riga(ctx, d.chiusura)));
  if (d.fineBlocco) {
    const f = d.fineBlocco;
    blocchi.push(
      B.scheda(
        B.testata('tendenza', 'Fine del blocco', { tinta: 'gym', quando: f.nome }),
        B.testo(`Sono passate ${f.settimane} settimane`, 'forte'),
        B.testo("Guarda com'è andata e decidi se ripartire con questa scheda, cambiando poco, o prepararne un'altra. Nulla cambia da solo.", 'secondario'),
        B.bottone('Nuovo blocco', () => nuovoBlocco(ctx, f.programma), { icona: 'ripristina' }),
        B.bottoni(
          B.bottone("Com'è andata", () => ctx.vai(`#/schede/${f.programma}/resoconto`)),
          B.bottone('Nuova scheda', () =>
            ctx.scegli('Nuova scheda', [
              { etichetta: 'Crea con la guida', icona: 'regola', fn: () => ctx.vai('#/schede/guidata') },
              { etichetta: 'Chiedi a Claude', icona: 'lampadina', fn: () => ctx.vai('#/schede/claude') },
            ]),
          ),
        ),
        B.bottone('Continuo con questa scheda', chiudi(f.id), { stile: 'testo' }),
      ),
    );
  }
  const riep = await rigaRiepilogo(ctx, settings, !!d.inCorso.length || c?.tipo === 'seduta');
  if (riep) blocchi.push(B.lista(riep));
  const o = d.oggi;
  const rec = o.recupero;
  const righe = [
    ...o.righe.map((r) => riga(ctx, r)),
    rec
      ? {
          ...riga(ctx, rec.riga),
          ...(rec.invito
            ? {
                comando2: {
                  icona: 'chiudi',
                  nome: 'Non oggi',
                  azione: () => {
                    ctx.segnala('preferenza', { chiave: 'recuperoNascosto', valore: d.data });
                    ctx.render();
                  },
                },
              }
            : {}),
        }
      : null,
  ];
  if (o.niente) blocchi.push(B.sezione(o.titolo, {}, B.scheda(B.testo(o.niente.testo, 'corpo'), B.testo(o.niente.prossima)), B.lista(righe)));
  else if (righe.some(Boolean)) blocchi.push(B.sezione(o.titolo, {}, B.lista(righe)));
  const s = d.settimana;
  blocchi.push(
    B.sezione(
      'Questa settimana',
      { azione: { etichetta: 'Dettagli', azione: () => ctx.vai(`#/calendario/settimana/${s.inizio}`) } },
      {
        tipo: 'settimana',
        svolte: s.svolte,
        previste: s.previste,
        testo: `${s.svolte}${s.previste ? ` di ${s.previste}` : ''} ${(s.previste || s.svolte) === 1 ? 'seduta' : 'sedute'}`,
        sotto: s.attivita ? `${s.attivitaSvolte} di ${s.attivita} fuori palestra` : null,
        giorni: s.giorni.map((g) => ({ ...g, azione: () => ctx.vai(`#/calendario/giorno/${g.data}`) })),
        nota:
          s.previste || d.suggerimenti.some((x) => /giorni della scheda/i.test(x.titolo))
            ? null
            : 'Scegli i giorni nella scheda per vedere quante sedute hai fatto rispetto a quelle previste.',
      },
      B.lista(riga(ctx, s.gara), d.modificata ? riga(ctx, d.modificata.riga) : null),
    ),
  );
  const altri = d.suggerimenti.filter((x) => x !== urgente);
  if (altri.length)
    blocchi.push(
      B.sezione(
        'Suggerimenti',
        {},
        (st.altri ? altri : altri.slice(0, 1)).map(suggerimento),
        altri.length > 1 && !st.altri
          ? B.lista({
              id: 'altri',
              titolo: 'Altri suggerimenti',
              valore: String(altri.length - 1),
              azione: () => {
                st.altri = true;
                ctx.render();
              },
            })
          : null,
      ),
    );
  if (d.daAbbinare.length)
    blocchi.push(
      B.sezione(
        'Attività da abbinare',
        {},
        B.lista(
          d.daAbbinare.map((a) => ({
            id: a.id,
            icona: 'polso',
            tinta: 'ultimate',
            titolo: a.titolo,
            sotto: a.sotto,
            azione: async () => {
              const v = await ctx.scegli('A quale attività appartiene la traccia?', [
                ...a.candidati.map((x) => ({ etichetta: x.titolo, icona: 'disco', valore: x.id })),
                { etichetta: 'Registra come nuova attività', icona: 'piu', valore: 'nuova' },
              ]);
              if (!v) return;
              const r = await repo.registraDaOrologio({ today: d.data, scelta: { date: a.data, ids: a.ids, eventId: v === 'nuova' ? null : v } });
              ctx.avviso(r.creati.length || r.collegati.length ? 'Attività Garmin abbinata' : 'Nessuna nuova traccia da abbinare');
            },
          })),
        ),
      ),
    );
  if (d.backup) blocchi.push(B.lista({ id: 'backup', icona: 'archivio', titolo: 'Fai un backup', sotto: d.backup, azione: () => ctx.vai('#/profilo/backup') }));
  return { ...testa, blocchi };
}
