// Profilo: dati dell'atleta (vuoti finché non li inserisci), impostazioni, backup, promemoria.
import { PROFILE_FIELDS, isProfileEmpty, validaProfilo } from '../../../public/js/core/profile.js';
import { GIORNI_NOMI, formatDate, dateStr, daysBetween, addDays, capitalize } from '../../../public/js/core/dates.js';
import { validateBackup, migrateBackup, setsToCsv, FORMATO } from '../../../public/js/core/backup.js';
import { GIORNI_COPIA, copiaValida } from '../../../public/js/data/copiaRipristino.js';
import { buildIcs, promemoriaEventi } from '../../../public/js/core/promemoria.js';
import { BARRE, DISCHI_PREDEFINITI, normalizzaDischi } from '../../../public/js/core/dischi.js';
import { ultimoAggiornamento } from '../../../public/js/core/garmin.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { gruppo } from './campi.js';
import { collegamento } from './garmin.js';
import { emergenza } from './sedutaMosse.js';
import { VERSIONE_APP } from '../../../public/js/core/versione.js';
import { rigaPreferenze } from './memoria.js';
import { periodo, togliFermo } from './fermo.js';
import { righePalestre } from './palestre.js';
import { MOTIVI_FERMO } from '../../../public/js/core/fermo.js';
import * as B from '../blocchi.js';

const pieno = (f, k) => (Array.isArray(f[k]) ? f[k].length > 0 : f[k] !== '' && f[k] != null);
const iniziali = (n) =>
  (n || '')
    .trim()
    .split(/\s+/)
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
const daBackup = (s) => (s.lastBackupAt ? daysBetween(s.lastBackupAt.slice(0, 10), dateStr()) : null);

export async function hub(ctx) {
  const { repo } = ctx;
  const [f, s, g, c, d] = [
    await repo.getProfile(),
    await repo.getSettings(),
    await repo.listGarminGiorni(),
    await collegamento(ctx),
    (await ctx.nativo('dispositivo')) || {},
  ];
  const n = daBackup(s);
  const u = ultimoAggiornamento(g);
  return {
    titolo: 'Profilo',
    blocchi: [
      {
        tipo: 'persona',
        iniziali: iniziali(f.nome),
        titolo: f.nome || 'Il tuo profilo',
        testo: isProfileEmpty(f)
          ? 'Esperienza, obiettivi, disponibilità: da compilare quando vuoi'
          : `${PROFILE_FIELDS.filter((x) => x.items.some((i) => pieno(f, i.key))).length} di ${PROFILE_FIELDS.length} sezioni compilate`,
        azione: () => ctx.vai('#/profilo/dati'),
      },
      B.sezione(
        'App',
        {},
        B.lista(
          {
            icona: 'regola',
            quadro: 'grigio',
            titolo: 'Impostazioni',
            sotto: `Tema, ${s.effort.toUpperCase()}, recupero ${s.restDefaultSec} s`,
            azione: () => ctx.vai('#/profilo/impostazioni'),
          },
          {
            icona: 'polso',
            quadro: 'blu',
            titolo: 'Collegamento Garmin',
            sotto: !(c.url && c.token)
              ? 'Non collegato'
              : u
                ? `Collegato · aggiornato il ${formatDate(u.slice(0, 10))}`
                : 'Collegato · ancora nessun dato scaricato',
            azione: () => ctx.vai('#/profilo/garmin'),
          },
          { icona: 'orologio', quadro: 'rosso', titolo: 'Promemoria', sotto: 'Nel Calendario del telefono', azione: () => ctx.vai('#/profilo/promemoria') },
          {
            icona: 'archivio',
            quadro: 'verde',
            titolo: 'Backup e dati',
            sotto: n === null ? 'Nessun backup ancora' : n === 0 ? 'Ultima esportazione oggi' : `Ultima esportazione ${n} giorni fa`,
            azione: () => ctx.vai('#/profilo/backup'),
          },
        ),
      ),
      B.sezione(
        'Informazioni',
        {},
        B.lista({ icona: 'info', quadro: 'blu', titolo: 'Versione', valore: `${VERSIONE_APP}${d.build ? ` (${d.build})` : ''}` }),
        B.apribile(
          'Dettagli tecnici',
          { icona: 'lista' },
          B.lista(
            { titolo: 'Numero su TestFlight', valore: [d.versione, d.build].filter(Boolean).join(', build ') },
            { titolo: 'Formato dei dati', valore: String(FORMATO) },
            { titolo: 'iOS', valore: d.ios || '' },
          ),
        ),
      ),
      B.testo(
        "Palestra Ultimate. I dati restano su questo telefono. Le indicazioni dell'app non sostituiscono un medico, un fisioterapista o un allenatore qualificato. Si aggiorna da TestFlight.",
      ),
    ],
  };
}

const ICONE = [
  ['profilo', 'blu'],
  ['medaglia', 'viola'],
  ['disco', 'arancio'],
  ['stella', 'rosso'],
  ['scudo', 'verde'],
  ['lista', 'grigio'],
];
export async function dati(ctx) {
  const { repo, stato: st } = ctx;
  const f = await repo.getProfile();
  const storico = await repo.profileHistory();
  const nomi = Object.fromEntries(PROFILE_FIELDS.flatMap((g) => g.items.map((i) => [i.key, i.label])));
  st.a ??= {};
  const utili = [
    ['esperienzaPalestra', 'esperienza'],
    ['giorniDisponibili', 'giorni disponibili'],
    ['attrezzatura', 'attrezzatura'],
    ['obiettivoPrimario', 'obiettivo principale'],
  ]
    .filter(([k]) => !pieno(f, k))
    .map(([, x]) => x);
  return {
    titolo: 'Dati atleta',
    blocchi: [
      isProfileEmpty(f) ? B.avviso('info', 'Nessun campo è obbligatorio e nessun valore viene inventato: compila quello che vuoi, quando vuoi.') : null,
      utili.length ? B.testo(`Per una scheda più adatta indica anche: ${utili.join(', ')}.`) : null,
      B.lista(
        PROFILE_FIELDS.map((g, i) => {
          const n = g.items.filter((x) => pieno(f, x.key)).length;
          return {
            id: g.group,
            icona: ICONE[i]?.[0],
            quadro: ICONE[i]?.[1],
            titolo: g.group,
            sotto: n ? `${n} di ${g.items.length} compilati` : 'Da compilare',
            azione: () => ctx.vai(`#/profilo/dati/${i}`),
          };
        }),
      ),
      storico.length
        ? B.sezione(
            'Storico delle modifiche',
            {},
            B.lista(
              storico.slice(0, 15).map((e) => ({
                id: e.id || e.at,
                titolo: formatDate(e.at.slice(0, 10)),
                sotto: st.a[e.at]
                  ? e.changes.map((c) => nomi[c.field] || c.field).join(', ')
                  : `${e.changes.length} ${e.changes.length === 1 ? 'campo' : 'campi'}`,
                freccia: false,
                azione: () => {
                  st.a[e.at] = !st.a[e.at];
                  ctx.render();
                },
              })),
            ),
          )
        : null,
    ],
  };
}
export async function sezione(ctx, { sezione: n }) {
  const g = PROFILE_FIELDS[Number(n)];
  if (!g) return dati(ctx);
  const { repo, stato: st } = ctx;
  st.v ??= { ...(await repo.getProfile()) };
  st.err ??= {};
  st.nomi ??= new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const salva = async () => {
    const c = validaProfilo(st.v);
    if (!c.ok) {
      st.err = c.errors;
      const k = Object.keys(c.errors).length;
      ctx.avviso(k === 1 ? 'Un campo non è valido: controlla il messaggio' : `${k} campi non sono validi: controlla i messaggi`);
      return ctx.render();
    }
    const r = await repo.saveProfile(st.v);
    ctx.avviso(r.changes.length ? 'Profilo salvato' : 'Nessuna modifica');
    return ctx.indietro();
  };
  return {
    titolo: g.group,
    compatto: true,
    annulla: 'Annulla',
    guardia: true,
    toccata: st.toccata || null,
    fatto: { etichetta: 'Salva', azione: salva },
    blocchi: gruppo(ctx, g.items, {
      valori: st.v,
      errori: st.err,
      nomi: st.nomi,
      metti: (k, v, ridisegna) => {
        st.v[k] = v ?? '';
        const prima = st.err[k];
        const x = validaProfilo(st.v).errors?.[k];
        if (x) st.err[k] = x;
        else delete st.err[k];
        const nuova = !st.toccata;
        st.toccata = true;
        if (ridisegna || nuova || prima !== st.err[k]) ctx.render();
      },
    }),
  };
}

export async function impostazioni(ctx) {
  const { repo } = ctx;
  const s = await repo.getSettings();
  const giorni = (await repo.getProfile()).giorniCampo || [];
  const set = (x) => repo.saveSettings(x);
  const sw = (t, k, sotto, info, prima = null) => ({
    ...B.interruttore(
      t,
      k in { barraNativa: 1, recuperoBloccoSchermo: 1, comandiFissi: 1, schermoAcceso: 1, riepilogoSettimana: 1 } ? s[k] !== false : !!s[k],
      async (v) => {
        await set({ [k]: v });
        if (v) await prima?.();
      },
      { spiega: sotto },
    ),
    id: k,
    info: info ? [info].flat() : null,
  });
  const sc = (t, k, voci, v, info) => ({ ...B.scelta(t, voci, v, (x) => set({ [k]: x })), id: k, info: info ? [info].flat() : null });
  const pause = s.campoPause || [];
  const salute = (x) => async () => {
    const r = await ctx.nativo('salute-autorizza', x);
    if (!r?.disponibile) ctx.avviso('Apple Salute non è disponibile su questo dispositivo');
  };
  return {
    titolo: 'Impostazioni',
    blocchi: [
      B.sezione(
        'Aspetto',
        {},
        B.segmenti(
          [
            ['scuro', 'Scuro'],
            ['chiaro', 'Chiaro'],
            ['auto', 'Automatico'],
          ],
          s.theme,
          async (v) => {
            await set({ theme: v });
            ctx.segnala('tema', { tema: v });
          },
          'Tema',
        ),
      ),
      B.sezione(
        'In seduta',
        {},
        B.lista(
          {
            ...B.scelta(
              'Sforzo',
              [
                ['rpe', 'RPE'],
                ['rir', 'RIR'],
              ],
              s.effort,
              (v) => set({ effort: v }),
            ),
            info: ['RPE: quanto è stata dura la serie, da 6 a 10.', 'RIR: quante ripetizioni avresti ancora potuto fare, da 0 a 4.'],
          },
          sc(
            'Passo di + e −',
            'weightStep',
            [
              [1, '1 kg'],
              [1.25, '1,25 kg'],
              [2.5, '2,5 kg'],
              [5, '5 kg'],
            ],
            s.weightStep,
          ),
          sw(
            'Comandi fissi in basso',
            'comandiFissi',
            '«Fatta» sempre nello stesso punto',
            "In seduta carico, ripetizioni e «Fatta» restano fissi in fondo allo schermo, sempre nello stesso punto, e sopra scorre l'elenco. Se li spegni tornano dentro l'esercizio.",
          ),
          sw('Schermo sempre acceso', 'schermoAcceso', null, "Mentre la seduta è aperta il telefono non si blocca. Usa un po' più di batteria."),
          sw('Schermata di blocco', 'recuperoBloccoSchermo', 'Esercizio, serie e recupero', [
            "Dall'inizio alla fine della seduta, con il telefono bloccato o in un'altra app, vedi l'esercizio, la serie da fare e il recupero, e puoi segnare la serie. C'è anche nella Dynamic Island.",
            'Si può spegnere anche dalle Impostazioni di iPhone. iOS la toglie da solo dopo circa 8 ore.',
          ]),
        ),
      ),
      B.sezione(
        'Recupero',
        {},
        B.lista(
          sc(
            'Recupero predefinito',
            'restDefaultSec',
            [
              [60, '1′'],
              [90, '1′30'],
              [120, '2′'],
              [180, '3′'],
            ],
            s.restDefaultSec,
            "Si usa quando la scheda non indica il recupero dell'esercizio.",
          ),
          sw('Parte da solo dopo «Fatta»', 'restAuto'),
          sw('Suono alla fine', 'restSound', null, 'Non suona con il silenzioso attivo.'),
          sw(
            'Notifica alla fine',
            'avvisoRecupero',
            null,
            "Una notifica del telefono quando il recupero finisce, anche con lo schermo bloccato o in un'altra app. La prima volta iOS chiede il permesso.",
            async () => {
              const r = await ctx.nativo('notifiche-autorizza');
              if (r === false) ctx.avviso('Le notifiche sono spente per questa app: accendile in Impostazioni di iPhone → Notifiche');
            },
          ),
        ),
      ),
      B.sezione(
        'Bilanciere e dischi',
        { info: 'In seduta, sotto il carico dei lavori con il bilanciere, vedi quali dischi mettere per lato. Separa i dischi con un punto e virgola.' },
        B.lista(
          sc(
            'Bilanciere',
            'barraKg',
            BARRE.map((x) => [x, `${x} kg`]),
            Number(s.barraKg) || 20,
          ),
          {
            ...B.campo(
              'Dischi (kg)',
              (normalizzaDischi(s.dischiKg).length ? normalizzaDischi(s.dischiKg) : DISCHI_PREDEFINITI).map((x) => String(x).replace('.', ',')).join('; '),
              (v) =>
                set({
                  dischiKg: normalizzaDischi(
                    String(v || '')
                      .split(/[;\s]+/)
                      .map((x) => parseFloat(x.replace(',', '.'))),
                  ),
                }),
            ),
            id: 'dischi',
            aFine: true,
          },
        ),
      ),
      B.sezione(
        'Oggi e calendario',
        {},
        B.lista(
          {
            ...B.interruttore(
              'Allenamenti di campo',
              !!s.campoInCalendario,
              (v) => set(v ? { campoInCalendario: true, campoDal: dateStr() } : { campoInCalendario: false }),
              {
                spiega: giorni.length
                  ? `${capitalize(giorni.map((d) => GIORNI_NOMI[d - 1].slice(0, 3).toLowerCase()).join(', '))} · li confermi con un tocco`
                  : 'Prima scegli i giorni in Profilo → Dati atleta',
              },
            ),
            id: 'campo',
          },
          pause.map((x, i) => ({
            id: `pausa${i}`,
            titolo: x.al ? `In pausa dal ${formatDate(x.dal)} al ${formatDate(x.al)}` : `In pausa dal ${formatDate(x.dal)}`,
            comando2: { etichetta: 'Togli', nome: 'Togli questa pausa', azione: () => set({ campoPause: pause.filter((_, j) => j !== i) }) },
          })),
          (s.ferme || [])
            .filter((x) => !x.al || x.al >= dateStr())
            .map((x) => ({
              id: x.id,
              icona: null,
              titolo: `Fermo ${periodo(x)}`,
              sotto: MOTIVI_FERMO[x.motivo] || null,
              comando2: { etichetta: 'Togli', nome: 'Togli questa pausa', azione: () => togliFermo(ctx, x) },
            })),
          sw('Chiedi «Come stai oggi?»', 'recoveryPrompt', null, [
            'Una riga facoltativa in Oggi per segnare sonno, stanchezza e indolenzimento.',
            "Se stai peggio del solito l'app ti chiede se togliere una serie agli esercizi secondari di oggi. Decidi tu, e i principali non cambiano.",
          ]),
          sw(
            'Riepilogo della settimana',
            'riepilogoSettimana',
            'La domenica o il lunedì, in Oggi',
            "Una riga in Oggi apre una pagina breve: che cosa hai fatto, che cosa è cambiato e, se c'è, l'unica proposta per la settimana dopo. Lo stesso riepilogo si apre dalla settimana nel Calendario.",
          ),
          sc(
            'Ricorda il backup',
            'backupReminderDays',
            [
              [7, 'ogni 7 giorni'],
              [14, 'ogni 14 giorni'],
              [30, 'ogni 30 giorni'],
            ],
            s.backupReminderDays,
          ),
          sw(
            'Copia automatica dei dati',
            'backupAutomatico',
            null,
            "Una volta al giorno salva una copia dei dati nella cartella «File» dell'app (ultime 7 copie). Sono sullo stesso telefono: per averle anche altrove scegli una cartella in Profilo → Backup e dati.",
          ),
        ),
      ),
      B.sezione(
        'Apple Salute',
        { info: "Se non vedi niente, controlla i permessi nell'app Salute → Condivisione → App → Palestra. I dati restano sul telefono." },
        B.lista(
          sw(
            'Scrivi gli allenamenti',
            'saluteScrivi',
            'Forza, con inizio e fine',
            "A seduta chiusa scrive in Salute l'allenamento di forza con inizio e fine, senza calorie (l'app non le misura). Se un'altra app, per esempio l'orologio, ha già lo stesso allenamento, non lo scrive due volte. Le sedute di prima non si aggiungono.",
            salute({ scrivi: true }),
          ),
          s.saluteScrivi
            ? sw(
                'Scrivi anche lo sforzo',
                'saluteSforzo',
                'Quello che dai a fine seduta',
                "Lo sforzo da 1 a 10 che scrivi alla fine della seduta va in Salute accanto all'allenamento: l'app Fitness lo usa per il suo carico di allenamento. Serve iOS 18 o successivo. Se non lo scrivi, non va niente.",
                salute({ scrivi: true, sforzo: true }),
              )
            : null,
          sw('Proponi il peso di Salute', 'salutePeso', 'Lo confermi tu in Oggi', null, salute({ peso: true })),
          sw(
            'Proponi corse e Ultimate',
            'saluteAttivita',
            'Registrati da altre app',
            'In Oggi compaiono le corse e gli allenamenti di frisbee degli ultimi giorni registrati in Salute da altre app: li aggiungi con un tocco, poi scrivi la fatica. Con Garmin collegato le attività di Garmin non si ripropongono.',
            salute({ attivita: true }),
          ),
        ),
      ),
      s.palestre?.length ? B.sezione('Le tue palestre', {}, B.lista(righePalestre(ctx, s))) : null,
      B.lista(rigaPreferenze(ctx, s), {
        icona: 'ripristina',
        titolo: 'Mostra di nuovo i suggerimenti chiusi',
        freccia: false,
        azione: async () => {
          await set({ dismissedHints: [] });
          ctx.avviso('Suggerimenti ripristinati');
        },
      }),
    ],
  };
}

// ---- backup: il file esce con il foglio di condivisione; si segna come fatto solo se è davvero uscito
const quanti = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
const esporta = async (ctx, nome, testo) => ctx.nativo('condividi-file', { nome, testo });
const dopo = async (ctx) => {
  ctx.segnala('tema', { tema: (await ctx.repo.getSettings()).theme });
  ctx.render();
};
const leggiCopia = async (ctx) => {
  const t = await ctx.nativo('copia-leggi');
  try {
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
};
async function annullaRipristino(ctx) {
  const c = await leggiCopia(ctx);
  if (!c) return ctx.avviso("La copia non c'è più");
  const r = await ctx.repo.importBackup(c.backup);
  if (!r.ok) return ctx.avviso('Non riesco a tornare indietro');
  await ctx.nativo('copia-togli');
  ctx.avviso('Ripristino annullato: ci sono di nuovo i dati di prima');
  return dopo(ctx);
}
// La copia di oggi (sul telefono e, se scelta, nella cartella): la stessa della copia automatica.
export async function copiaOra(ctx) {
  const d = dateStr();
  const r = await ctx.nativo('copia-giornaliera', { nome: `palestra-backup-${d}.json`, testo: JSON.stringify(await ctx.repo.exportBackup()) });
  if (r !== true) return false;
  await ctx.repo.saveSettings({ ultimaCopiaAutomatica: d, ultimaCopiaAt: new Date().toISOString() });
  return true;
}
export async function backup(ctx) {
  const { repo } = ctx;
  const s = await repo.getSettings();
  const [w, p, e, t] = [await repo.listWorkouts(), await repo.listPrograms({ withArchived: true }), await repo.listEvents(), await repo.listTests()];
  const n = daBackup(s);
  let copia = await leggiCopia(ctx);
  if (copia && !copiaValida(copia, dateStr())) {
    await ctx.nativo('copia-togli');
    copia = null;
  }
  const nc = copia ? validateBackup(copia.backup).counts || {} : null;
  const completo = async () => {
    const r = await esporta(ctx, `palestra-ultimate-${dateStr()}.json`, JSON.stringify(await repo.exportBackup(), null, 2));
    if (r === true) {
      await repo.markBackupDone();
      ctx.avviso('Backup salvato');
    } else if (r !== false) ctx.avviso('Non sono riuscito a salvare il file. Il backup non è stato segnato come fatto.');
  };
  const rovinati = Object.values(repo.backend.rovinati?.() || {}).reduce((a, b) => a + b, 0);
  const disp = (await ctx.nativo('dispositivo', { cartella: true })) || {};
  const cartella = async () => {
    const r = await ctx.nativo('cartella-scegli');
    if (!r?.nome) return null;
    const ok = await copiaOra(ctx);
    const { cartellaErrore } = (await ctx.nativo('dispositivo', { cartella: true })) || {};
    ctx.avviso(ok && !cartellaErrore ? `Copia salvata in «${r.nome}»` : "Non riesco a scrivere in quella cartella: provane un'altra");
    return ctx.render();
  };
  return {
    titolo: 'Backup e dati',
    blocchi: [
      rovinati
        ? B.avviso(
            'attenzione',
            `${rovinati === 1 ? 'Un dato non si legge' : `${rovinati} dati non si leggono`} e non compare nelle schermate. Non è stato cancellato: resta nell'archivio e nel backup.`,
            { tono: 'attenzione' },
          )
        : null,
      copia
        ? B.scheda(
            B.testo(`Hai ripristinato un backup il ${formatDate(copia.at.slice(0, 10))}.`, 'corpo'),
            B.testo(`I dati di prima (${nc.workouts || 0} sedute, ${nc.programs || 0} schede) sono ancora su questo telefono per ${GIORNI_COPIA} giorni.`),
            B.bottone('Annulla il ripristino', async () => {
              if (
                await ctx.chiedi({
                  titolo: 'Annullare il ripristino?',
                  testo: 'Tornano i dati di prima del ripristino. Quello che hai registrato dopo si perde.',
                  ok: 'Annulla il ripristino',
                  annulla: 'Indietro',
                  pericolo: true,
                })
              )
                await annullaRipristino(ctx);
            }),
          )
        : null,
      B.scheda(
        B.testo('Ultima esportazione'),
        B.testo(n === null ? 'Mai fatta' : n === 0 ? 'Oggi' : n === 1 ? 'Ieri' : `${n} giorni fa`, 'titoletto'),
        B.testo(
          [
            quanti(w.length, 'seduta', 'sedute'),
            quanti(p.filter((x) => !x.eliminata).length, 'scheda', 'schede'),
            `${e.length} attività`,
            `${t.length} test`,
          ].join(' · '),
        ),
      ),
      B.principale('Esporta backup completo', completo, { icona: 'carica' }),
      B.bottone('Esporta serie in CSV', () => esporta(ctx, `palestra-ultimate-serie-${dateStr()}.csv`, setsToCsv(w)), { icona: 'carica' }),
      B.testo('Il backup contiene anche dati personali: conservalo in un posto privato.'),
      B.sezione(
        'Copia fuori dal telefono',
        {
          info: [
            'Scegli una cartella, per esempio in iCloud Drive: da lì in poi la copia automatica finisce anche lì e resta tua se perdi o cambi il telefono.',
            "Restano le ultime 7 copie. La cartella la scegli tu e l'app può scrivere solo in quella.",
          ],
        },
        B.lista(
          disp.cartella
            ? {
                icona: 'archivio',
                quadro: 'verde',
                titolo: disp.cartella,
                sotto: disp.cartellaErrore ? "L'ultima copia non è riuscita: scegli di nuovo la cartella" : 'La copia automatica arriva anche qui',
                azione: () =>
                  ctx.scegli(disp.cartella, [
                    {
                      etichetta: 'Copia adesso',
                      icona: 'carica',
                      fn: async () => {
                        ctx.avviso((await copiaOra(ctx)) ? 'Copia salvata' : 'Copia non riuscita');
                        ctx.render();
                      },
                    },
                    { etichetta: 'Cambia cartella', icona: 'archivio', fn: cartella },
                    {
                      etichetta: 'Non usarla più',
                      icona: 'chiudi',
                      pericolo: true,
                      fn: async () => {
                        await ctx.nativo('cartella-togli');
                        ctx.render();
                      },
                    },
                  ]),
              }
            : { icona: 'archivio', quadro: 'verde', titolo: 'Scegli una cartella', sotto: 'Per esempio in iCloud Drive', azione: cartella },
        ),
      ),
      B.sezione(
        'Ripristino',
        {
          info: `Sostituisce i dati di questo telefono con quelli del file. Quelli attuali vengono tenuti da parte per ${GIORNI_COPIA} giorni, così puoi annullare.`,
        },
        B.bottone(
          'Ripristina da backup',
          async () => {
            const f = await ctx.nativo('scegli-file', { tipi: ['json'] });
            if (f?.testo) await ripristina(ctx, f.testo);
          },
          { icona: 'scarica' },
        ),
      ),
      B.sezione(
        'Conservazione dei dati',
        {},
        B.lista(
          { titolo: 'Archivio', valore: 'Su questo telefono' },
          {
            titolo: 'Copia automatica',
            valore: s.backupAutomatico ? (s.ultimaCopiaAutomatica ? `Fatta il ${formatDate(s.ultimaCopiaAutomatica)}` : 'Accesa') : 'Spenta',
            azione: () => ctx.vai('#/profilo/impostazioni'),
          },
        ),
      ),
    ],
  };
}
export async function ripristina(ctx, testo) {
  let o;
  try {
    o = JSON.parse(testo);
  } catch {
    return ctx.spiega('File non valido', 'Il file non è un backup leggibile. Nessun dato è stato modificato.');
  }
  let c;
  try {
    c = validateBackup(migrateBackup(o));
  } catch {
    c = { ok: false, errors: ['Il file non è un backup di Palestra Ultimate.'] };
  }
  if (!c.ok) return ctx.spiega('Backup non valido', ...c.errors, 'Nessun dato è stato modificato.');
  const attuali = await ctx.repo.exportBackup();
  const a = validateBackup(attuali).counts || {};
  const n = c.counts;
  return ctx.foglio((f) => ({
    ...B.barra('Ripristinare questo backup?', { annulla: 'Annulla' }),
    blocchi: [
      B.testo(
        `Contiene ${n.workouts || 0} sedute, ${n.programs || 0} schede, ${n.events || 0} attività e ${n.tests || 0} test${o.exportedAt ? `, esportati il ${formatDate(o.exportedAt.slice(0, 10))}` : ''}.`,
        'corpo',
      ),
      B.lista(
        [
          ['workouts', 'Sedute'],
          ['programs', 'Schede'],
          ['events', 'Attività'],
          ['tests', 'Test'],
        ].map(([k, titolo]) => ({ titolo, sotto: 'Sul telefono → nel backup', valore: `${a[k] || 0} → ${n[k] || 0}` })),
      ),
      o.formato < FORMATO ? B.testo('Backup di una versione precedente: viene convertito senza perdere nulla.') : null,
      B.avviso('attenzione', 'I dati attuali di questo telefono verranno sostituiti da quelli del backup.', { tono: 'pericolo' }),
      B.bottone('Esporta prima i dati attuali', () => esporta(f, `palestra-ultimate-prima-del-ripristino-${dateStr()}.json`, JSON.stringify(attuali)), {
        icona: 'carica',
      }),
      B.bottone(
        'Sostituisci',
        async () => {
          // prima si mette da parte ciò che c'è: senza copia non si sostituisce nulla
          if ((await f.nativo('copia-salva', { testo: JSON.stringify({ at: new Date().toISOString(), backup: attuali }) })) !== true)
            return f.avviso('Non riesco a mettere da parte i dati attuali: esportali prima con il pulsante sopra');
          const r = await f.repo.importBackup(o);
          if (!r.ok) return f.avviso('Ripristino non riuscito');
          emergenza.togli();
          f.chiudi(true);
          ctx.avviso('Backup ripristinato', { fn: () => annullaRipristino(ctx) });
          return dopo(ctx);
        },
        { stile: 'pericolo' },
      ),
    ],
  }));
}

export async function promemoria(ctx) {
  const oggi = dateStr();
  const st = ctx.stato;
  st.o ??= { sedute: true, attivita: true, test: false, backup: false };
  const d = await loadData(ctx.repo);
  const plan = planFor(d, oggi, addDays(oggi, 28), oggi);
  const eventi = (o) => promemoriaEventi({ plan, events: d.events, settings: d.settings, today: oggi, opzioni: o });
  const n = eventi(st.o).length;
  const ns = eventi({ sedute: true }).length;
  const na = eventi({ attivita: true }).length;
  const sw = (t, sotto, k) => ({
    ...B.interruttore(
      t,
      st.o[k],
      (v) => {
        st.o[k] = v;
        ctx.render();
      },
      { spiega: sotto },
    ),
    id: k,
  });
  return {
    titolo: 'Promemoria',
    blocchi: [
      B.testo("Gli avvisi li dà il Calendario del telefono, anche con l'app chiusa.", 'secondario'),
      B.sezione(
        'Cosa aggiungere',
        {
          info: [
            'Si aggiungono solo nomi di sedute e attività, date e brevi frasi.',
            'È una copia di oggi: se cambi scheda o date, esporta di nuovo e controlla nel Calendario gli eventi già importati.',
          ],
        },
        B.lista(
          sw('Sedute previste', ns ? `${ns} in 4 settimane · avviso alle 8` : 'Nessuna nelle prossime 4 settimane', 'sedute'),
          sw('Tornei e attività', na ? `${na} in programma · avviso il giorno prima alle 18` : 'Nessuna in programma', 'attivita'),
          sw('Ripeti i test atletici', 'Ogni 6 settimane', 'test'),
          sw('Fai il backup', `Ogni ${d.settings.backupReminderDays || 14} giorni`, 'backup'),
        ),
      ),
      B.principale(
        n
          ? `Aggiungi al Calendario (${n} ${n === 1 ? 'evento' : 'eventi'})`
          : Object.values(st.o).some(Boolean)
            ? 'Niente da aggiungere per ora'
            : 'Scegli almeno un promemoria',
        async () => {
          const r = await esporta(ctx, `promemoria-palestra-${oggi}.ics`, buildIcs(eventi(st.o), new Date().toISOString()));
          if (r === true) ctx.avviso('File pronto: confermalo nel Calendario');
        },
        { spento: !n },
      ),
      n ? B.testo('Nella condivisione scegli «Calendario» e conferma.') : null,
    ],
  };
}
