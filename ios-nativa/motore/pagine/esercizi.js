// Esercizi: catalogo per movimento, pagina unica («Come si fa» e «I tuoi dati»), scelta, sostituzione, esercizi personali.
import {
  CATEGORIE,
  PATTERN,
  ATTREZZI,
  LIVELLI,
  MISURE,
  GRUPPI,
  AMBITI,
  cleanVideoUrl,
  senzaCodiciFonte,
  videoSearchUrl,
  ruoloDi,
} from '../../../public/js/core/catalog.js';
import { RUOLI, RUOLI_CONTINUI } from '../../../public/js/core/catalogoNucleo.js';
import {
  esercizioRecenti,
  preferitiValidi,
  indiceMovimenti,
  nelMovimento,
  MOVIMENTI,
  applicaFiltri,
  filtriAttivi,
  attrezzaturaPresente,
  statoAttrezzatura,
  FILTRI_VUOTI,
} from '../../../public/js/core/elenco.js';
import { alternativeTipizzate } from '../../../public/js/core/alternative.js';
import { MOTIVI_SOSTITUZIONE, alternativePerMotivo, confrontoEsercizi } from '../../../public/js/core/sostituzione.js';
import { describePlan } from '../../../public/js/core/programs.js';
import { formatDate } from '../../../public/js/core/dates.js';
import { MUSCOLI, muscoliPerMappa } from '../../../public/js/core/muscoli.js';
import { equipmentText } from '../../../public/js/ui/comuni.js';
import { sottoTitolo } from '../../../public/js/ui/elencoEsercizi.js';
import { miniatura, unisci } from '../vista/base.js';
import { datiEsercizio } from './progressi.js';
import * as B from '../blocchi.js';

const nomi = (l) => l.map((m) => MUSCOLI[m] || m).join(', ');
const TONDI = {
  squat: 'quadricipiti',
  affondo: 'glutei',
  anca: 'ischiocrurali',
  spinta: 'petto',
  tirata: 'dorsali',
  spalle: 'spalle',
  braccia: 'bicipiti',
  core: 'core',
  piccoli: 'polpacci',
};
const ICONE = { salti: 'salto', mobilita: 'regola', condizionamento: 'cronometro' };

// ---- pezzi comuni alla pagina e al pannello
export function mappaEsercizio(ex) {
  const { diretti, indiretti, indicativo, spalla } = muscoliPerMappa(ex);
  if (!diretti.length) return null;
  return [
    B.muscoli(Object.fromEntries(diretti.map((m) => [m, 3])), { indiretti, dietro: spalla === 'entrambe' ? null : spalla }),
    { tipo: 'legenda', voci2: [`Diretti: ${nomi(diretti)}`, indiretti.length ? `Indiretti: ${nomi(indiretti)}` : null].filter(Boolean) },
    indicativo ? B.testo("Mappa indicativa: per salti, sprint, frenate, equilibrio e lanci l'app non conta le serie per muscolo.") : null,
  ];
}
const parte = (titolo, t) => (t ? [B.testo(titolo, 'titoletto'), B.testo(t, 'corpo')] : null);
const tecnica = (ex) => {
  const x = [parte('Come si esegue', ex.instructions), parte('Errori comuni', ex.errors), parte('Quando fermarsi', ex.stop)].flat().filter(Boolean);
  return x.length ? B.scheda(x) : null;
};
const dose = (ex) => {
  const p = ex.proposta;
  return p
    ? B.sezione(
        'Dose di partenza',
        {
          info:
            p.fonte === 'documento'
              ? 'Valori dalla fascia del documento di partenza: adattali a livello, obiettivo e fase.'
              : "Valori scelti dall'app: adattali a livello, obiettivo e fase.",
        },
        B.scheda(
          B.testo(
            describePlan(
              {
                sets: p.sets,
                repsMin: p.repsMin,
                repsMax: p.repsMax,
                durationMin: p.durationMin,
                durationMax: p.durationMax,
                rpe: p.rpe,
                restSec: p.restSec,
                perLato: ex.laterality === 'unilaterale',
              },
              ex.measure,
            ),
            'forte',
          ),
          B.testo(p.nota ? senzaCodiciFonte(p.nota) : null, 'corpo'),
        ),
      )
    : null;
};
const apriVideo = (ctx, url) => () => ctx.segnala('apri', { url });
const video = (ctx, ex, altre = []) =>
  B.lista(
    ...(ex.videos || []).map((v) => ({
      icona: 'video',
      tinta: 'pericolo',
      titolo: v.label || 'Video',
      sotto: unisci(v.source, v.lang, v.verifiedAt ? `verificato il ${formatDate(v.verifiedAt)}` : v.own ? 'aggiunto da te' : ''),
      esterno: true,
      azione: apriVideo(ctx, v.url),
    })),
    {
      icona: 'cerca',
      titolo: ex.videos?.length ? 'Cerca altri video' : 'Cerca su YouTube',
      sotto: ex.videos?.length ? null : 'Nessun video curato: i risultati li scegli tu',
      esterno: true,
      azione: apriVideo(ctx, videoSearchUrl(ex)),
    },
    ...altre,
  );
// I propri filmati: si aprono in una schermata del telefono e restano lì. L'app non li guarda: chi giudica è l'utente.
export const filmaTecnica = (ctx, ex) => ctx.nativo('filmati', { esercizio: ex.id, nome: ex.name });
const caratteristiche = (ex) =>
  [
    `Tipo: ${CATEGORIE[ex.categoria] || ex.categoria}`,
    `Movimento: ${PATTERN[ex.pattern] || ex.pattern}`,
    ex.laterality === 'unilaterale' ? 'Unilaterale (un lato per volta)' : 'Bilaterale',
    `Livello: ${LIVELLI[ex.level] || ex.level}`,
    ex.ambito === 'generale' ? `Ambito: ${AMBITI.generale}` : null,
    `Ruolo: ${RUOLI[ruoloDi(ex)]}. ${RUOLI_CONTINUI.includes(ruoloDi(ex)) ? 'Resta stabile nella scheda: si cambia solo con un motivo.' : 'Può variare più liberamente.'}`,
  ].filter(Boolean);
const riassunto = (ex) => ({
  ...B.testo([GRUPPI[ex.gruppo] || CATEGORIE[ex.categoria], RUOLI[ruoloDi(ex)], equipmentText(ex) || null].filter(Boolean).join(' · '), 'secondario'),
  info: caratteristiche(ex),
  titolo: 'Caratteristiche',
});

// Il pannello che si apre dalla seduta e dalle schede.
export const infoEsercizio = (ctx, ex) =>
  ctx
    .foglio((c) => ({
      ...B.barra(ex.name),
      blocchi: [
        riassunto(ex),
        tecnica(ex),
        B.scheda(mappaEsercizio(ex) || [B.testo(ex.muscoli ? `Muscoli coinvolti: ${ex.muscoli}` : 'Nessuna mappa per questo esercizio.')]),
        dose(ex),
        ex.caution ? B.avviso('attenzione', senzaCodiciFonte(ex.caution), { tono: 'attenzione' }) : null,
        ex.userNote ? B.scheda(parte('La tua nota', ex.userNote)) : null,
        B.sezione('Video', {}, video(c, ex)),
        B.bottoni(
          B.bottone('Pagina completa', () => c.chiudi(`#/esercizi/${ex.id}`)),
          B.bottone('I tuoi dati', () => c.chiudi(`#/progressi/esercizio/${ex.id}`)),
        ),
      ],
    }))
    .then((href) => {
      if (href) ctx.vai(href);
    });

// ---- elenco con ricerca, vista e filtri (catalogo e scelta usano lo stesso)
async function elenco(ctx, { ammessi = () => true, scegli = null, prefer = [], indice = null, segnaposto, inCima = false }) {
  const { repo, stato: st } = ctx;
  const [tutti, settings, workouts, profilo] = await Promise.all([repo.listExercises(), repo.getSettings(), repo.listWorkouts(), repo.getProfile()]);
  const all = tutti.filter(ammessi);
  const byId = new Map(all.map((e) => [e.id, e]));
  st.f ??= { ...FILTRI_VUOTI };
  const f = st.f;
  const pref = preferitiValidi(settings.preferiti);
  const recenti = esercizioRecenti(workouts).filter((id) => byId.has(id));
  const attr = profilo.attrezzatura || [];
  const metti = (o) => {
    Object.assign(f, o);
    return ctx.render();
  };
  const r = applicaFiltri(all, f, { preferiti: pref, recenti, profilo: attr });
  const attivi = filtriAttivi(f, { profilo: attr, etichette: { ambito: AMBITI, gruppo: GRUPPI, categoria: CATEGORIE } });
  const riga = (e, senzaGruppo = false) => ({
    id: e.id,
    mini: miniatura(e),
    titolo: e.name,
    sotto: `${sottoTitolo(e, { senzaGruppo })}${f.attrezzatura && statoAttrezzatura(e, attr) === 'parziale' ? ' · forse serve altra attrezzatura' : ''}`,
    stella: pref.includes(e.id) || null,
    azione: scegli ? () => scegli(e) : () => ctx.vai(`#/esercizi/${e.id}`),
    menu: [
      {
        etichetta: pref.includes(e.id) ? 'Togli dai preferiti' : 'Aggiungi ai preferiti',
        icona: 'stella',
        azione: () => repo.setPreferito(e.id, !pref.includes(e.id)).then(ctx.render),
      },
      scegli ? { etichetta: 'Come si fa', icona: 'info', azione: () => infoEsercizio(ctx, e) } : null,
    ],
  });
  const completo = f.vista === 'tutti' && !f.query.trim() && !attivi.length;
  const filtri = () =>
    ctx
      .foglio((c) => {
        const scegliF = (chiave, voci, vuota) =>
          B.chips(
            [['', vuota], ...Object.entries(voci)],
            f[chiave],
            (k) => {
              Object.assign(f, { [chiave]: f[chiave] === k ? '' : k, ...(chiave === 'ambito' && k === 'generale' ? { categoria: '' } : {}) });
              c.render();
            },
            vuota,
          );
        const quanti = applicaFiltri(all, f, { preferiti: pref, recenti, profilo: attr }).items.length;
        return {
          ...B.barra('Filtri', { annulla: 'chiudi' }),
          blocchi: [
            B.sezione('Tipo di esercizi', {}, scegliF('ambito', AMBITI, 'Tutti')),
            B.sezione('Muscoli', {}, scegliF('gruppo', GRUPPI, 'Tutti i muscoli')),
            f.ambito === 'generale' ? null : B.sezione('Categoria', {}, scegliF('categoria', CATEGORIE, 'Ogni categoria')),
            B.sezione(
              'Attrezzatura',
              {},
              attrezzaturaPresente(attr)
                ? B.lista(
                    B.interruttore(
                      'Con la mia attrezzatura',
                      f.attrezzatura,
                      (v) => {
                        f.attrezzatura = v;
                        c.render();
                      },
                      { spiega: 'Nasconde solo ciò che richiede attrezzi che non hai indicato nel Profilo.' },
                    ),
                  )
                : B.testo("Indica l'attrezzatura nel Profilo (Dati atleta) per filtrare con quella. Finché è vuota, nessun esercizio viene escluso."),
            ),
          ],
          fondo: [B.principale(quanti === 1 ? 'Mostra 1 esercizio' : quanti ? `Mostra ${quanti} esercizi` : 'Nessun esercizio così', () => c.chiudi(true))],
        };
      })
      .then(() => ctx.render());
  const testa = [
    { tipo: 'cerca', valore: f.query, segnaposto: segnaposto || 'Nome, muscolo o movimento', azione: (v) => metti({ query: v }) },
    // che cosa vedere e i filtri in una riga sola; i filtri si scelgono in un pannello e quelli attivi restano scritti sotto
    B.chips(
      [
        ['tutti', 'Tutti'],
        ['preferiti', 'Preferiti', 'stella'],
        ['recenti', 'Recenti', 'orologio'],
        ['filtri', attivi.length ? `Filtri · ${attivi.length}` : 'Filtri', 'regola'],
        ...(attivi.length ? [['azzera', 'Azzera', 'chiudi']] : []),
      ],
      [f.vista, attivi.length ? 'filtri' : null],
      (v) => (v === 'filtri' ? filtri() : v === 'azzera' ? metti({ ambito: '', gruppo: '', categoria: '', attrezzatura: false }) : metti({ vista: v })),
      'Quali esercizi vedere',
      { forma: 'riga' },
    ),
    attivi.length ? B.testo(attivi.map((a) => a.testo).join(' · '), 'secondario') : null,
    !completo || r.nascostiAttrezzatura
      ? B.testo(
          `${r.items.length} ${r.items.length === 1 ? 'esercizio' : 'esercizi'}${r.nascostiAttrezzatura ? ` · ${r.nascostiAttrezzatura} nascosti dall'attrezzatura` : ''}`,
        )
      : null,
  ];
  if (!r.items.length) {
    const m =
      f.vista === 'preferiti' && !pref.length
        ? ['Nessun preferito', 'Apri un esercizio e tocca la stella in alto per ritrovarlo qui.']
        : f.vista === 'recenti' && !recenti.length
          ? ['Nessun esercizio recente', 'Qui compaiono gli ultimi esercizi usati nelle sedute.']
          : ['Nessun esercizio trovato', 'Prova a togliere un filtro o a cambiare la ricerca.'];
    return [
      ...testa,
      B.vuoto(
        'cerca',
        m[0],
        m[1],
        B.bottone('Mostra tutti gli esercizi', () => metti({ ...FILTRI_VUOTI })),
      ),
    ];
  }
  if (completo && indice) return [...testa, ...indice(all)];
  const inElenco = new Map(r.items.map((e) => [e.id, e]));
  const suggeriti = completo ? prefer.map((id) => inElenco.get(id)).filter(Boolean) : [];
  const cima = (ids) =>
    completo && inCima
      ? ids
          .map((id) => byId.get(id))
          .filter(Boolean)
          .slice(0, 5)
      : [];
  const gr = (t, voci, senza) => (voci.length ? B.sezione(t, {}, B.lista(voci.map((e) => riga(e, senza)))) : null);
  const resto = suggeriti.length ? r.items.filter((e) => !suggeriti.includes(e)) : r.items;
  const corpo =
    completo && resto.length > 12
      ? [...Object.entries(GRUPPI), ['', 'Altro']].map(([k, n]) =>
          gr(
            n,
            resto.filter((e) => (GRUPPI[e.gruppo] ? e.gruppo : '') === k),
            true,
          ),
        )
      : [gr(suggeriti.length ? 'Tutti gli esercizi' : null, resto)];
  return [...testa, gr('Equivalenti e alternative', suggeriti), gr('Preferiti', cima(pref)), gr('Recenti', cima(recenti)), ...corpo];
}

export const catalogo = async (ctx, { m } = {}) => {
  const mov = MOVIMENTI.find((x) => x.id === m);
  const indice = m
    ? null
    : (all) => [
        B.lista(
          indiceMovimenti(all).map((x) => ({
            id: x.id,
            mini: TONDI[x.id] ? { categoria: 'forza', muscolo: TONDI[x.id], accesi: [TONDI[x.id]] } : null,
            icona: TONDI[x.id] ? null : ICONE[x.id],
            tinta: 'gym',
            titolo: x.nome,
            sotto: x.esempi.join(', '),
            valore: String(x.n),
            azione: () => ctx.vai(`#/esercizi/per/${x.id}`),
          })),
        ),
        B.lista({ titolo: 'Tutti gli esercizi', valore: String(all.length), azione: () => ctx.vai('#/esercizi/per/tutti') }),
      ];
  return {
    titolo: mov?.nome || (m ? 'Tutti gli esercizi' : 'Esercizi'),
    azioni: m ? [] : [{ icona: 'piu', nome: 'Nuovo esercizio', azione: () => ctx.vai('#/esercizi/nuovo') }],
    blocchi: await elenco(ctx, {
      ammessi: mov ? (e) => nelMovimento(e, mov.id) : undefined,
      indice,
      segnaposto: mov ? `Cerca in ${mov.nome.toLowerCase()}` : undefined,
    }),
  };
};

export const scegliEsercizio = (ctx, { titolo = 'Scegli esercizio', prefer = [], escludi = [] } = {}) =>
  ctx.foglio(async (c) => ({
    ...B.barra(titolo, { annulla: 'Annulla' }),
    blocchi: await elenco(c, { ammessi: (e) => !escludi.includes(e.id), prefer, inCima: true, scegli: (e) => c.chiudi(e) }),
  }));

// «Sostituisci»: prima il perché, poi poche alternative con una riga di confronto. Restituisce { ex, motivo } o null.
export async function scegliSostituto(
  ctx,
  { ex, esercizi, profilo = {}, presenti = [], preferiti = [], nonProposti = [], prefer = [], motivo = 'occupato', conOccupato = true },
) {
  const motivi = MOTIVI_SOSTITUZIONE.filter((m) => conOccupato || m.id !== 'occupato');
  const esito = await ctx.foglio((c) => {
    const st = c.stato;
    st.m ??= motivi.some((x) => x.id === motivo) ? motivo : motivi[0].id;
    const alt = alternativePerMotivo({
      ex,
      esercizi,
      motivo: st.m,
      attrezzi: profilo.attrezzatura || [],
      evita: [...(profilo.eserciziEvitati || []), ...nonProposti],
      presenti,
      preferiti,
    });
    return {
      ...B.barra('Cambia esercizio', { annulla: 'Annulla' }),
      blocchi: [
        B.testo(ex.name, 'forte'),
        B.chips(
          motivi.map((x) => [x.id, x.label]),
          st.m,
          (v) => {
            st.m = v;
            c.render();
          },
          'Perché lo cambi?',
        ),
        B.testo(MOTIVI_SOSTITUZIONE.find((x) => x.id === st.m).conserva),
        (profilo.eserciziObiettivo || []).includes(ex.id) && st.m !== 'occupato'
          ? B.avviso('info', 'È un tuo esercizio obiettivo: la forza cresce soprattutto nel gesto che alleni.')
          : null,
        B.sezione(
          'Alternative',
          {},
          alt.length
            ? B.lista(
                alt.map((a) => ({
                  id: a.ex.id,
                  mini: miniatura(a.ex),
                  titolo: a.ex.name,
                  sotto: a.confronto,
                  freccia: false,
                  azione: () => c.chiudi({ ex: a.ex, motivo: st.m }),
                })),
              )
            : B.testo(
                st.m === 'disagio'
                  ? "Nel catalogo non c'è un'alternativa che carichi meno le stesse zone: oggi puoi saltarlo."
                  : 'Nessuna alternativa chiara per questo motivo.',
                'secondario',
              ),
        ),
        B.lista({ icona: 'cerca', titolo: 'Cerca in tutto il catalogo', azione: () => c.chiudi({ catalogo: true, motivo: st.m }) }),
      ],
    };
  });
  if (!esito?.catalogo) return esito;
  const e = await scegliEsercizio(ctx, { titolo: 'Sostituisci con…', prefer, escludi: [ex.id] });
  return e ? { ex: e, motivo: esito.motivo } : null;
}

// «Cambia esercizio» in una scheda non ancora approvata (bozza, editor, proposta di Claude): nessun motivo da dare, perché non c'è ancora
// nulla da conservare. Prima le `proposte` (esercizi già scelti da chi chiama), ognuna con ciò che resta e ciò che cambia, poi il catalogo.
export async function scegliAlPosto(ctx, { ex, proposte = [], nota = null, escludi = [] }) {
  const fuori = [ex.id, ...escludi];
  const voci = proposte.filter((e, i, l) => e && !e.archived && !fuori.includes(e.id) && l.indexOf(e) === i);
  const catalogo = (c) => scegliEsercizio(c, { titolo: 'Sostituisci con…', prefer: voci.map((e) => e.id), escludi: fuori });
  if (!voci.length) return catalogo(ctx);
  const r = await ctx.foglio((c) => ({
    ...B.barra('Cambia esercizio', { annulla: 'Annulla' }),
    blocchi: [
      B.testo('Al posto di', 'secondario'),
      B.lista({ mini: miniatura(ex), titolo: ex.name }),
      B.testo(nota),
      B.sezione(
        'Alternative',
        {},
        B.lista(
          voci.map((e) => ({
            id: e.id,
            mini: miniatura(e),
            titolo: e.name,
            sotto: confrontoEsercizi(ex, e),
            freccia: false,
            azione: () => c.chiudi(e),
            comando2: { icona: 'info', nome: `Come si fa: ${e.name}`, azione: () => infoEsercizio(c, e) },
          })),
        ),
      ),
      B.lista({ icona: 'cerca', titolo: 'Cerca in tutto il catalogo', azione: () => c.chiudi('catalogo') }),
    ],
  }));
  return r === 'catalogo' ? catalogo(ctx) : r || null;
}

// ---- pagina dell'esercizio
const pagina =
  (vista) =>
  async (ctx, { id, q }) => {
    const { repo, stato: st } = ctx;
    st.v ??= vista;
    const all = await repo.listExercises({ withArchived: true });
    const ex = all.find((e) => e.id === id);
    if (!ex) return { titolo: 'Esercizio', blocchi: [B.vuoto('info', 'Non trovato', 'Questo esercizio non è nel catalogo.')] };
    const preferito = preferitiValidi((await repo.getSettings()).preferiti).includes(ex.id);
    const menu = () =>
      ctx.scegli(
        ex.name,
        [
          ex.source === 'personale' ? { etichetta: 'Modifica', icona: 'matita', fn: () => ctx.vai(`#/esercizi/${ex.id}/modifica`) } : null,
          {
            etichetta: ex.archived ? 'Ripristina esercizio' : 'Archivia esercizio',
            icona: ex.archived ? 'ripristina' : 'archivio',
            pericolo: !ex.archived || null,
            fn: async () => {
              await repo.setArchived(ex.id, !ex.archived);
              ctx.avviso(ex.archived ? 'Ripristinato' : 'Archiviato');
              return ctx.render();
            },
          },
        ],
        ex.archived ? null : 'Un esercizio archiviato non compare nelle ricerche, ma resta nello storico.',
      );
    return {
      titolo: ex.name,
      sotto: ex.capacita || null,
      azioni: [
        {
          icona: preferito ? 'stella-piena' : 'stella-vuota',
          nome: preferito ? 'Togli dai preferiti' : 'Aggiungi ai preferiti',
          azione: async () => {
            await repo.setPreferito(ex.id, !preferito);
            ctx.avviso(preferito ? 'Tolto dai preferiti' : 'Aggiunto ai preferiti');
            return ctx.render();
          },
        },
        { icona: 'menu', nome: 'Altre azioni', azione: menu },
      ],
      blocchi: [
        B.segmenti(
          [
            ['come', 'Come si fa'],
            ['dati', 'I tuoi dati'],
          ],
          st.v,
          (v) => {
            st.v = v;
            ctx.render();
          },
          "Vista dell'esercizio",
        ),
        ex.archived ? B.avviso('archivio', 'Esercizio archiviato: non compare nelle ricerche, ma resta nello storico.', { tono: 'attenzione' }) : null,
        ...(st.v === 'dati' ? await datiEsercizio(ctx, ex, q) : await comeSiFa(ctx, ex, all)),
      ],
    };
  };
export const dettaglio = pagina('come');
export const dettaglioDati = pagina('dati');

async function comeSiFa(ctx, ex, all) {
  const { repo } = ctx;
  const profilo = await repo.getProfile();
  const mappa = mappaEsercizio(ex);
  const gruppi = alternativeTipizzate(ex, all, { attrezzi: profilo.attrezzatura || [], evita: profilo.eserciziEvitati || [] });
  // i link curati tolti restano in `videosHidden` e si possono ripristinare; i tuoi si tolgono davvero
  const miei = ex.source === 'personale' ? ex.videos || [] : (ex.videos || []).filter((v) => v.own);
  const nascosti = ex.videosHidden || [];
  const salva = async (videos, hidden) => {
    await repo.patchExercise(ex.id, ex.source === 'personale' ? { videos } : { videos, videosHidden: hidden });
    return ctx.render();
  };
  const gestisci = () =>
    ctx.foglio(async (c) => {
      const e = (await c.repo.listExercises({ withArchived: true })).find((x) => x.id === ex.id);
      return {
        ...B.barra('Modifica i link'),
        blocchi: [
          B.lista(
            (e.videos || []).map((v) => ({
              icona: 'cestino',
              tinta: 'pericolo',
              titolo: `Togli «${v.label || 'video'}»`,
              sotto: v.own
                ? "Se il link non funziona o non mostra l'esercizio giusto"
                : "Link curato dall'app: se non funziona o non è quello giusto, toglilo e aggiungi il tuo",
              freccia: false,
              azione: async () => {
                if (
                  !(await c.chiedi({
                    titolo: 'Togliere questo link?',
                    testo: `«${v.label || v.url}» non verrà più mostrato${v.own ? '' : ' (potrai ripristinare i link curati)'}.`,
                    ok: 'Togli',
                    pericolo: true,
                  }))
                )
                  return;
                const suoi = (e.source === 'personale' ? e.videos : e.videos.filter((x) => x.own)).filter((x) => x.url !== v.url);
                await salva(suoi, v.own || e.source === 'personale' ? e.videosHidden || [] : [...new Set([...(e.videosHidden || []), v.url])]);
                ctx.avviso('Link tolto', { fn: () => salva(miei, nascosti) });
                c.render();
              },
            })),
            (e.videosHidden || []).length
              ? {
                  icona: 'ripristina',
                  titolo: 'Ripristina i link curati',
                  sotto: `${e.videosHidden.length} tolti`,
                  freccia: false,
                  azione: async () => {
                    await salva(e.source === 'personale' ? e.videos : e.videos.filter((x) => x.own), []);
                    c.render();
                  },
                }
              : null,
            { icona: 'piu', titolo: 'Aggiungi un tuo link', azione: () => aggiungi(c, e) },
          ),
        ],
      };
    });
  const aggiungi = (c0, e) =>
    c0.foglio(
      (c) => {
        const st = c.stato;
        return {
          ...B.barra('Aggiungi un video', {
            etichetta: 'Aggiungi',
            guardia: true,
            salva: async () => {
              const url = cleanVideoUrl(st.url || '');
              if (!url) {
                st.err = 'Indirizzo non valido: deve iniziare con https://';
                return c.render();
              }
              const suoi = e.source === 'personale' ? e.videos || [] : (e.videos || []).filter((x) => x.own);
              await salva(
                [
                  ...suoi,
                  {
                    url,
                    label: (st.nome || '').trim() || 'Video',
                    source: new URL(url).hostname.replace(/^www\./, ''),
                    own: true,
                    addedAt: new Date().toISOString().slice(0, 10),
                  },
                ],
                e.videosHidden || [],
              );
              c.chiudi();
              c0.render();
              return ctx.avviso('Link aggiunto');
            },
          }),
          blocchi: [
            B.lista(
              B.campo(
                'Indirizzo',
                st.url,
                (v) => {
                  st.url = v;
                },
                { segnaposto: 'https://…', genere: 'indirizzo' },
              ),
              B.campo(
                'Etichetta',
                st.nome,
                (v) => {
                  st.nome = v;
                },
                { segnaposto: 'Per esempio: tecnica base' },
              ),
            ),
            B.errore(st.err),
            B.testo("Solo indirizzi https. Controlla tu che il video mostri l'esercizio giusto."),
          ],
        };
      },
      {},
      { misura: 'media' },
    );
  const filmati = Number(await ctx.nativo('filmati-conta', { esercizio: ex.id })) || 0;
  return [
    riassunto(ex),
    tecnica(ex),
    mappa ? B.scheda(mappa, ex.muscoli ? B.testo(`In dettaglio: ${ex.muscoli}`) : null) : null,
    !mappa && ex.muscoli ? B.testo(`Muscoli coinvolti: ${ex.muscoli}`) : null,
    dose(ex),
    ex.caution ? B.avviso('attenzione', senzaCodiciFonte(ex.caution), { tono: 'attenzione' }) : null,
    B.sezione('Video', {}, video(ctx, ex, [{ icona: 'matita', titolo: 'Modifica i link', azione: gestisci }])),
    B.sezione(
      'La tua tecnica',
      {},
      B.lista({
        icona: 'ripresa',
        tinta: 'gym',
        titolo: 'Filmati',
        sotto: filmati ? 'Riguardali e mettine due a confronto' : "Riprenditi e confronta una ripresa con l'altra",
        valore: filmati ? String(filmati) : null,
        azione: () => filmaTecnica(ctx, ex).then(ctx.render),
      }),
    ),
    gruppi.length
      ? B.apribile(
          'Alternative',
          { sotto: 'Più facili, più difficili, con altri attrezzi', valore: String(new Set(gruppi.flatMap((g) => g.esercizi.map((e) => e.id))).size) },
          gruppi.map((g) =>
            B.sezione(
              g.titolo,
              {},
              B.lista(g.esercizi.map((e) => ({ id: e.id, mini: miniatura(e), titolo: e.name, azione: () => ctx.vai(`#/esercizi/${e.id}`) }))),
              B.testo(g.perche),
            ),
          ),
        )
      : null,
    B.sezione(
      'La tua nota',
      {},
      B.nota(
        ex.userNote,
        async (v) => {
          await repo.patchExercise(ex.id, { userNote: String(v || '').trim() });
        },
        { segnaposto: 'Appunti tuoi (impostazioni, sensazioni, varianti…)', righe: 3, nome: 'Nota personale' },
      ),
    ),
  ];
}

// ---- esercizio personale
export async function modulo(ctx, { id }) {
  const { repo, stato: st } = ctx;
  if (!st.d) {
    const cur = id ? (await repo.listExercises({ withArchived: true })).find((e) => e.id === id) : null;
    if (id && cur?.source !== 'personale')
      return {
        titolo: 'Esercizio',
        blocchi: [
          B.vuoto(
            'info',
            'Esercizio del catalogo',
            'Gli esercizi del catalogo non si modificano: puoi aggiungere link video e una nota personale dalla loro scheda, oppure crearne uno tuo.',
          ),
        ],
      };
    st.d = cur
      ? { ...cur }
      : {
          name: '',
          aliases: [],
          categoria: 'forza',
          gruppo: 'gambe',
          muscoli: '',
          pattern: 'squat',
          measure: 'kg_reps',
          laterality: 'bilaterale',
          level: 1,
          equipment: [],
          instructions: '',
          errors: '',
          caution: '',
          capacita: '',
        };
  }
  const d = st.d;
  const sc = (t, k, voci, num) =>
    B.scelta(
      t,
      Object.entries(voci).map(([a, b]) => [num ? Number(a) : a, b]),
      d[k],
      (v) => {
        d[k] = v;
        ctx.render();
      },
    );
  const area = (t, k) =>
    B.sezione(
      t,
      {},
      B.nota(
        d[k],
        (v) => {
          d[k] = v;
        },
        { segnaposto: 'Facoltativo', righe: 2, nome: t },
      ),
    );
  return {
    titolo: id ? 'Modifica esercizio' : 'Nuovo esercizio',
    compatto: true,
    annulla: 'Annulla',
    guardia: true,
    fatto: {
      etichetta: 'Salva',
      azione: async () => {
        if (!d.name.trim()) return ctx.avviso('Serve un nome');
        const rec = await repo.saveCustomExercise({ ...d, name: d.name.trim(), equipment: d.equipment.length ? d.equipment : ['corpo-libero'] });
        ctx.avviso('Esercizio salvato');
        return id ? ctx.indietro() : ctx.vai(`#/esercizi/${rec.id}`, { sostituisci: true });
      },
    },
    blocchi: [
      B.lista(
        B.campo(
          'Nome',
          d.name,
          (v) => {
            d.name = v;
          },
          { segnaposto: 'Per esempio: Split squat con elastico' },
        ),
      ),
      B.lista(
        sc('Categoria', 'categoria', CATEGORIE),
        sc('Movimento', 'pattern', PATTERN),
        sc('Gruppo muscolare', 'gruppo', GRUPPI),
        sc('Che cosa registri', 'measure', MISURE),
        sc('Lavoro', 'laterality', { bilaterale: 'Bilaterale', unilaterale: 'Unilaterale (Dx/Sx)' }),
        sc('Livello tecnico', 'level', LIVELLI, true),
      ),
      B.sezione(
        'Attrezzatura',
        {},
        B.chips(
          Object.entries(ATTREZZI),
          d.equipment,
          (k) => {
            d.equipment = d.equipment.includes(k) ? d.equipment.filter((x) => x !== k) : [...d.equipment, k];
            ctx.render();
          },
          'Attrezzatura',
        ),
      ),
      B.lista(
        B.interruttore(
          'Usa il peso corporeo',
          d.pesoCorporeo,
          (v) => {
            d.pesoCorporeo = v;
          },
          { spiega: 'Se non indichi un carico, vale il tuo peso corporeo (per trazioni, parallele…)' },
        ),
      ),
      B.apribile(
        'Descrizione',
        { sotto: 'Tecnica, errori, cautele, altri nomi (facoltativi)', aperto: !!(d.instructions || d.errors || d.caution || d.capacita || d.aliases?.length) },
        B.lista(
          B.campo(
            'Altri nomi',
            (d.aliases || []).join(', '),
            (v) => {
              d.aliases = v
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean);
            },
            { segnaposto: 'separati da virgola' },
          ),
          B.campo('Capacità allenata', d.capacita, (v) => {
            d.capacita = v;
          }),
        ),
        area('Come si esegue', 'instructions'),
        area('Errori comuni', 'errors'),
        area('Cautele', 'caution'),
        B.testo("Le indicazioni sono tue: l'app non le verifica."),
      ),
    ],
  };
}
