// Collegamento Garmin: l'app parla solo con il Worker dell'utente. Il token sta nel Portachiavi e qui non torna mai: la chiamata la fa l'app.
import {
  normalizzaIndirizzo,
  validaToken,
  intervalloProva,
  messaggioErrore,
  leggiRisposta,
  strutturaSenzaValori,
  giorniDaRisposta,
  ultimoAggiornamento,
  GIORNI_PROVA,
  tipiAttivita,
  nomeTipo,
  categoriaTipo,
  CATEGORIE_OROLOGIO,
} from '../../../public/js/core/garmin.js';
import { p } from '../../../public/js/core/parametri.js';
import { dateStr } from '../../../public/js/core/dates.js';
import * as B from '../blocchi.js';

const STATO = { ricevuto: ['Ricevuto', 'gym'], errore: ['Errore', 'danger'], 'senza-dati': ['Nessun dato', null], assente: ['Non arrivato', null] };
const mostra = (v) => (typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v));
const breve = (iso) => {
  try {
    return new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return '';
  }
};
const quante = (n) => `${n} ${n === 1 ? 'attività aggiunta' : 'attività aggiunte'} al calendario`;

export const collegamento = async (ctx) => (await ctx.nativo('garmin-stato')) || {};
export const collegato = async (ctx) => {
  const c = await collegamento(ctx);
  return !!(c.url && c.token);
};

async function sincronizza(ctx, intervallo) {
  const r = await ctx.nativo('garmin-scarica', intervallo);
  if (!r || r.errore)
    return {
      ok: false,
      errore: r?.errore === 'tempo' ? 'Il Worker non ha risposto in tempo.' : "Non riesco a raggiungere il Worker: controlla l'indirizzo e la connessione.",
    };
  if (r.stato < 200 || r.stato > 299) return { ok: false, errore: messaggioErrore(r.stato) };
  try {
    return { ok: true, risposta: JSON.parse(r.testo) };
  } catch {
    return { ok: false, errore: 'La risposta del Worker non è leggibile.' };
  }
}
export async function registraAttivita(ctx) {
  try {
    const r = await ctx.repo.registraDaOrologio();
    return r.creati.length + r.collegati.length;
  } catch {
    return 0;
  }
}
export async function aggiornaDaGarmin(ctx) {
  if (!(await collegato(ctx))) return { ok: false, errore: 'Garmin non è collegato: apri Profilo → Collegamento Garmin.' };
  const r = await sincronizza(ctx, intervalloProva(dateStr(), p('garmin.giorniAggiornamento')));
  if (!r.ok) return r;
  const l = leggiRisposta(r.risposta);
  if (!l.ok) return { ok: false, errore: l.errore };
  const giorni = giorniDaRisposta(r.risposta);
  try {
    await ctx.repo.saveGarminGiorni(giorni);
  } catch {
    return { ok: false, errore: "Non riesco a salvare i dati nell'app: riprova." };
  }
  return { ok: true, giorni: giorni.length, registrate: await registraAttivita(ctx) };
}
// All'apertura e al ritorno in primo piano: solo se collegato, acceso e con dati vecchi. In silenzio, anche se non riesce.
export async function aggiornaSeServe(ctx) {
  const c = await collegamento(ctx);
  if (!c.url || !c.token || c.auto === false) return false;
  if (c.ultimoTentativo && Date.now() - Date.parse(c.ultimoTentativo) < p('garmin.minutiTraTentativi') * 60000) return false;
  const u = ultimoAggiornamento(await ctx.repo.listGarminGiorni());
  if (u && Date.now() - Date.parse(u) < p('garmin.oreAggiornamento') * 3600000) return false;
  await ctx.nativo('garmin-salva', { ultimoTentativo: new Date().toISOString() });
  return (await aggiornaDaGarmin(ctx)).ok;
}

export async function vista(ctx) {
  const { repo, stato: st } = ctx;
  const c = await collegamento(ctx);
  st.url ??= c.url || '';
  st.token ??= '';
  const col = !!(c.url && c.token && c.ultimaProva && !st.modifica);
  const giorni = await repo.listGarminGiorni();
  const imp = await repo.getSettings();
  const u = ultimoAggiornamento(giorni);
  const prova = async () => {
    const a = normalizzaIndirizzo(st.url);
    const t = st.token || !c.token ? validaToken(st.token) : { ok: true, token: null };
    st.err = !a.ok ? a.errore : !t.ok ? t.errore : null;
    if (st.err) return ctx.render();
    await ctx.nativo('garmin-salva', { url: a.url, ...(t.token ? { token: t.token } : {}) });
    st.url = a.url;
    ctx.avviso('Scarico…');
    const r = await sincronizza(ctx, intervalloProva(dateStr(), GIORNI_PROVA));
    const l = r.ok ? leggiRisposta(r.risposta) : null;
    st.esito = r.ok && l.ok ? { risposta: r.risposta, letta: l } : { errore: r.errore || l?.errore };
    if (r.ok && l.ok) {
      await ctx.nativo('garmin-salva', { ultimaProva: new Date().toISOString() });
      st.modifica = false;
      st.token = '';
      st.tecnici = true;
    }
    return ctx.render();
  };
  const salvaGiorni = async () => {
    const n = await repo.saveGarminGiorni(giorniDaRisposta(st.esito.risposta));
    const k = await registraAttivita(ctx);
    ctx.avviso(`Salvati ${n} ${n === 1 ? 'giorno' : 'giorni'}${k ? ` · ${quante(k)}` : ''}`);
  };
  const l = st.esito?.letta;
  const ric = l?.categorie.filter((x) => x.stato === 'ricevuto').length;
  const esito = !st.esito
    ? null
    : st.esito.errore
      ? B.errore(st.esito.errore)
      : [
          B.avviso(
            'info',
            ric
              ? `Ricevute ${ric} categorie su ${l.categorie.length}, dal ${l.da} al ${l.a}. I valori restano solo su questo schermo.`
              : 'Nessuna categoria con dati: controlla gli errori qui sotto.',
            { tono: ric ? 'info' : 'attenzione' },
          ),
          ric ? B.principale("Salva questi giorni nell'app", salvaGiorni) : null,
          l.categorie.map((x) =>
            B.apribile(
              x.nome,
              {
                valore: STATO[x.stato][0],
                sotto:
                  x.stato === 'errore'
                    ? x.errore
                    : x.stato === 'ricevuto'
                      ? `${x.campi.length} campi${x.giorniConErrore ? ` · ${x.giorniConErrore} giorni con errore` : ''}`
                      : x.stato === 'senza-dati'
                        ? 'Garmin non ha restituito valori per questo periodo.'
                        : "Il Worker non l'ha restituito.",
              },
              B.lista(
                x.campi.map((k) => ({
                  titolo: k.percorso,
                  sotto: `${k.tipo} · in ${k.conValore} su ${k.n}${k.esempio != null ? ` · esempio: ${mostra(k.esempio)}` : ''}`,
                })),
              ),
            ),
          ),
          B.bottone(
            'Copia la struttura (senza valori)',
            () => {
              ctx.segnala('copia', {
                testo: JSON.stringify(
                  {
                    da: l.da,
                    a: l.a,
                    struttura: Object.fromEntries(
                      l.categorie.map((x) => [
                        x.id,
                        { stato: x.stato, errore: x.errore, struttura: x.stato === 'ricevuto' ? strutturaSenzaValori(x.valore) : null },
                      ]),
                    ),
                  },
                  null,
                  1,
                ),
              });
              ctx.avviso('Struttura copiata (senza valori)');
            },
            { icona: 'copia' },
          ),
          B.testo('La copia contiene solo i nomi dei campi e il loro tipo, mai i valori.'),
        ];
  const bProva = B.bottone(`Prova: ultimi ${GIORNI_PROVA} giorni`, prova, { stile: col ? 'secondario' : 'principale' });
  const scollega = c.url
    ? B.lista({
        titolo: 'Scollega',
        sotto: 'Toglie indirizzo e token da questo telefono',
        pericolo: true,
        freccia: false,
        azione: async () => {
          if (
            !(await ctx.chiedi({
              titolo: 'Scollegare Garmin?',
              testo: 'Indirizzo e token vengono tolti da questo telefono. Il Worker e i dati su Garmin non cambiano.',
              ok: 'Scollega',
              pericolo: true,
            }))
          )
            return;
          await ctx.nativo('garmin-togli');
          Object.assign(st, { url: '', token: '', esito: null, modifica: false });
          ctx.avviso('Scollegato');
          ctx.render();
        },
      })
    : null;
  const tipi = tipiAttivita(giorni);
  const cat = (t) => categoriaTipo(t.tipo, imp);
  const scegli = async (t) => {
    const v = await ctx.scegli(
      nomeTipo(t.tipo),
      Object.entries(CATEGORIE_OROLOGIO).map(([k, e]) => ({ etichetta: e, valore: k, icona: k === 'ultimate' ? 'disco' : k === 'corsa' ? 'corsa' : 'chiudi' })),
    );
    if (!v) return;
    await repo.saveSettings({ garminCategorie: { ...(imp.garminCategorie || {}), [t.tipo]: v } });
    const k = v !== 'ignora' ? await registraAttivita(ctx) : 0;
    if (k) ctx.avviso(quante(k));
  };
  // il codice QR passa il collegamento a un telefono nuovo: lo disegna e lo legge l'app, senza rete; qui arriva solo l'esito
  const QR = {
    altro: 'Questo codice non è di Palestra',
    negata: 'Serve il permesso per la fotocamera: Impostazioni → Palestra',
    assente: 'Fotocamera non disponibile',
  };
  const leggiQR = B.lista({
    icona: 'cerca',
    titolo: 'Leggi il codice da un altro telefono',
    sotto: 'Se lì Garmin è già collegato: Collegamento Garmin → Mostra il codice',
    freccia: false,
    azione: async () => {
      const r = await ctx.nativo('garmin-leggi-qr');
      if (r === 'ok') {
        Object.assign(st, { url: undefined, token: '', err: null });
        st.url = (await collegamento(ctx)).url || '';
        return prova();
      }
      return QR[r] ? ctx.avviso(QR[r]) : null;
    },
  });
  const modulo = B.sezione(
    'Collegamento',
    {
      info: [
        'Il token non è la chiave Garmin: è la password che hai scelto tu nel Worker (GARMIN_APP_TOKEN).',
        'Il token sta nel Portachiavi di questo telefono e non va nel backup; i giorni salvati sì, e si vedono in Progressi → Recupero.',
      ],
    },
    B.lista(
      B.campo(
        'Indirizzo del Worker',
        st.url,
        (v) => {
          st.url = v || '';
        },
        { segnaposto: 'https://…workers.dev', genere: 'indirizzo' },
      ),
      B.campo(
        'Token',
        st.token,
        (v) => {
          st.token = v || '';
        },
        { segnaposto: c.token ? 'Già salvato: scrivilo solo per cambiarlo' : 'Il token scelto nel Worker', genere: 'segreto' },
      ),
    ),
    B.errore(st.err),
  );
  const chiude = B.testo('I dati di salute sono sensibili. Garmin li fornisce solo a te, tramite la tua chiave: non condividere token e indirizzo del Worker.');
  if (!col)
    return {
      titolo: 'Collegamento Garmin',
      blocchi: [
        B.testo('Qui vedi quali dati arrivano da Garmin e scegli se salvarli.', 'secondario'),
        modulo,
        bProva,
        leggiQR,
        c.ultimaProva ? B.testo(`Ultima prova: ${breve(c.ultimaProva)}`) : null,
        esito,
        scollega,
        chiude,
      ],
    };
  const aggiorna = async () => {
    ctx.avviso('Scarico…');
    const r = await aggiornaDaGarmin(ctx);
    ctx.avviso(r.ok ? `Aggiornato${r.registrate ? ` · ${quante(r.registrate)}` : ''}` : r.errore);
    await ctx.nativo('garmin-salva', { ultimoTentativo: new Date().toISOString() });
    ctx.render();
  };
  return {
    titolo: 'Collegamento Garmin',
    blocchi: [
      B.lista(
        {
          icona: 'polso',
          tinta: 'volume',
          titolo: 'Collegato',
          sotto: c.url.replace(/^https?:\/\//, ''),
          valore: 'Modifica',
          azione: () => {
            st.modifica = true;
            ctx.render();
          },
        },
        {
          icona: 'carica',
          titolo: 'Mostra il codice',
          sotto: 'Per collegare un telefono nuovo senza riscrivere nulla',
          freccia: false,
          azione: async () => {
            if ((await ctx.nativo('garmin-qr')) === 'assente') ctx.avviso('Manca il collegamento da mostrare');
          },
        },
      ),
      B.sezione(
        "Dati dell'orologio",
        {},
        B.bottone('Aggiorna ora', aggiorna, { stile: st.esito && ric ? 'secondario' : 'principale' }),
        B.testo(u ? `Ultimo aggiornamento: ${breve(u)}` : "Ancora nessun dato salvato nell'app."),
        giorni.length
          ? [
              B.testo(
                `Nell'app: ${giorni.length} ${giorni.length === 1 ? 'giorno' : 'giorni'} di dati Garmin (dal ${giorni[0].date} al ${giorni[giorni.length - 1].date}).`,
              ),
              B.lista({
                titolo: 'Cancella i dati Garmin salvati',
                sotto: "Toglie solo i giorni salvati nell'app, non il collegamento",
                pericolo: true,
                freccia: false,
                azione: async () => {
                  if (
                    await ctx.chiedi({
                      titolo: 'Cancellare i dati Garmin?',
                      testo: "I giorni salvati nell'app vengono tolti. Su Garmin non cambia nulla e potrai riscaricarli.",
                      ok: 'Cancella',
                      pericolo: true,
                    })
                  ) {
                    await repo.deleteGarminGiorni();
                    ctx.avviso('Dati Garmin cancellati');
                  }
                },
              }),
            ]
          : null,
      ),
      tipi.length
        ? B.sezione(
            "Attività dell'orologio",
            {
              info: [
                "Scegli che cosa è ogni tipo di attività registrata con l'orologio. Ultimate e corsa entrano nel calendario con durata, distanza e battito misurati; la fatica la scrivi tu.",
                tipi.some((t) => cat(t).supposta && cat(t).categoria)
                  ? "«Supposto dal nome»: l'app l'ha riconosciuto dalla chiave di Garmin (per esempio «running»). Tocca per confermare o cambiare."
                  : null,
              ],
            },
            B.lista(
              tipi.map((t) => ({
                id: t.tipo,
                titolo: nomeTipo(t.tipo),
                sotto: `${t.volte === 1 ? 'Una volta' : `${t.volte} volte`} nei giorni salvati${cat(t).supposta && cat(t).categoria ? ' · supposto dal nome' : ''}`,
                valore: cat(t).categoria ? CATEGORIE_OROLOGIO[cat(t).categoria] : 'Non registrare',
                azione: () => scegli(t),
              })),
            ),
            B.lista(
              B.interruttore(
                'Aggiungi le attività al calendario',
                imp.garminRegistraAuto !== false,
                async (v) => {
                  await repo.saveSettings({ garminRegistraAuto: v });
                  const k = v ? await registraAttivita(ctx) : 0;
                  if (k) ctx.avviso(quante(k));
                },
                { spiega: 'Se spento, te le propone Oggi' },
              ),
            ),
          )
        : null,
      B.lista(
        B.interruttore(
          "Scarica i dati quando apri l'app",
          c.auto !== false,
          async (v) => {
            await ctx.nativo('garmin-salva', { auto: v });
          },
          { spiega: `Se l'ultimo aggiornamento ha più di ${p('garmin.oreAggiornamento')} ore.` },
        ),
      ),
      scollega,
      B.apribile(
        'Dettagli tecnici',
        {
          icona: 'lista',
          aperto: !!st.tecnici,
          onCambio: (x) => {
            st.tecnici = x;
          },
        },
        bProva,
        esito,
      ),
      chiude,
    ],
  };
}
