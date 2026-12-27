// Importare una scheda scritta come la si scrive a mano: l'app la legge riga per riga e chi importa conferma. Il vecchio formato JSON resta accettato.
import { leggiScheda, schedaDaRighe, prescrizioneDaRiga, mancaDose } from '../../../public/js/core/schedaTesto.js';
import { describePlan, validateProgramDraft } from '../../../public/js/core/programs.js';
import { miniatura, unisci } from '../vista/base.js';
import { giorniTesto } from './schede.js';
import { apriBozza, salvaNuova } from './editor.js';
import { scegliEsercizio } from './esercizi.js';
import * as B from '../blocchi.js';

const ESEMPIO = 'Lunedì\nSquat 4x5, rec 3 min\nPanca piana 4x6-8, rec 2 min\n\nGiovedì\nStacco rumeno 3x8, rec 2 min\nTrazioni 3x6\nPlank 3x40 s';

export async function importa(ctx) {
  const { repo, stato: st } = ctx;
  const tutti = await repo.listExercises({ withArchived: true });
  const exMap = new Map(tutti.map((e) => [e.id, e]));
  const controlla = (bozza) => {
    const r = validateProgramDraft(bozza, new Set(exMap.keys()), exMap);
    st.err = r.ok ? null : r.errors;
    return r.ok ? r : null;
  };
  const leggi = () => {
    st.err = null;
    st.s = null;
    const raw = (st.t || '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```\s*$/, '');
    if (!raw) st.err = ['Incolla o scrivi prima il testo della scheda.'];
    else if (/^[{[]/.test(raw)) {
      let o = null;
      try {
        o = JSON.parse(raw);
      } catch {
        st.err = ['Il testo sembra incompleto: copialo per intero.'];
      }
      const r = o ? controlla(o) : null;
      if (r) return apri(r);
    } else {
      st.s = leggiScheda(raw, tutti);
      if (!st.s.sedute.length) {
        st.s = null;
        st.err = ['Non ho riconosciuto nessun esercizio. Scrivi una riga per esercizio, per esempio «Squat 4x5».'];
      }
    }
    return ctx.render();
  };
  const apri = (r) => {
    apriBozza({ draft: r.program, perche: {}, origine: 'importata' });
    return ctx.vai('#/schede/nuova', { sostituisci: true });
  };
  const s = st.s;
  const righe = s?.sedute.flatMap((x) => x.righe) || [];
  const vuote = righe.filter((r) => !exMap.has(r.exId)).length;
  const dubbie = righe.filter((r) => r.exId && !r.certo).length;
  const pronta = () =>
    vuote ? ctx.avviso('Scegli un esercizio per le righe non riconosciute, oppure toglile') : controlla(schedaDaRighe(s, exMap)) || ctx.render();
  const cambia = async (r) => {
    const ex = exMap.get(r.exId);
    const togli = () => {
      for (const x of s.sedute) x.righe = x.righe.filter((k) => k !== r);
      s.sedute = s.sedute.filter((x) => x.righe.length);
      if (!s.sedute.length) st.s = null;
      return ctx.render();
    };
    const scegli = async () => {
      const e = await scegliEsercizio(ctx, { titolo: `«${r.testo}»` });
      if (e) {
        exMap.set(e.id, e);
        Object.assign(r, { exId: e.id, certo: true });
        ctx.render();
      }
    };
    return ctx.scegli(`«${r.testo}»`, [
      ex && !r.certo
        ? {
            etichetta: `Sì, è ${ex.name}`,
            icona: 'spunta',
            fn: () => {
              r.certo = true;
              return ctx.render();
            },
          }
        : null,
      { etichetta: ex ? 'È un altro esercizio' : "Scegli l'esercizio", icona: 'cerca', fn: scegli },
      { etichetta: 'Togli questa riga', icona: 'cestino', pericolo: true, fn: togli },
    ]);
  };
  if (!s)
    return {
      titolo: 'Importa scheda',
      tono: 'gym',
      blocchi: [
        B.testo("Incolla la scheda come l'hai scritta o ricevuta: una riga per esercizio. Prima di importarla la controlli riga per riga.", 'secondario'),
        B.nota(
          st.t,
          (v) => {
            st.t = v;
          },
          { segnaposto: ESEMPIO, righe: 9, nome: 'Testo della scheda' },
        ),
        st.err ? B.scheda(B.testo('Non posso importarla', 'forte'), B.punti(st.err)) : null,
      ],
      fondo: [
        B.bottoni(
          B.bottone(
            'Incolla',
            async () => {
              const t = await ctx.nativo('incolla');
              if (typeof t === 'string' && t.trim()) {
                st.t = t;
                return leggi();
              }
              return ctx.avviso("Negli appunti non c'è testo");
            },
            { icona: 'incolla' },
          ),
          B.principale('Leggi la scheda', leggi),
        ),
      ],
    };
  return {
    titolo: 'Controlla la scheda',
    tono: 'gym',
    blocchi: [
      B.lista(
        B.campo(
          'Nome',
          s.nome,
          (v) => {
            s.nome = v || '';
          },
          { segnaposto: 'Scheda importata' },
        ),
      ),
      vuote || dubbie
        ? B.avviso(
            'attenzione',
            unisci(
              vuote ? `${vuote} ${vuote === 1 ? 'riga senza esercizio' : 'righe senza esercizio'}` : null,
              dubbie ? `${dubbie} ${dubbie === 1 ? 'nome da confermare' : 'nomi da confermare'}` : null,
            ),
            { tono: 'attenzione' },
          )
        : B.avviso('spunta', 'Ho riconosciuto tutte le righe'),
      st.err ? B.scheda(B.testo('Da correggere', 'forte'), B.punti(st.err)) : null,
      s.sedute.map((x) =>
        B.sezione(
          x.nome,
          {},
          x.weekdays.length ? B.testo(giorniTesto(x.weekdays), 'secondario') : null,
          B.lista(
            x.righe.map((r) => {
              const ex = exMap.get(r.exId);
              return {
                id: r.id,
                mini: ex ? miniatura(ex) : null,
                icona: ex ? null : 'attenzione',
                tinta: ex ? null : 'torneo',
                titolo: ex?.name || 'Esercizio non riconosciuto',
                sotto: `${ex ? `${describePlan({ ...prescrizioneDaRiga(r, ex), abbinato: false }, ex.measure)}${mancaDose(r, ex) ? ' (in parte dal catalogo)' : ''}\n` : ''}«${r.testo}»`,
                etichetta: ex && !r.certo ? 'Conferma' : null,
                tintaEtichetta: 'torneo',
                azione: () => cambia(r),
              };
            }),
          ),
        ),
      ),
      s.ignorate.length ? B.apribile('Righe non usate', { valore: String(s.ignorate.length) }, B.punti(s.ignorate)) : null,
      B.lista({
        icona: 'matita',
        titolo: 'Torna al testo',
        freccia: false,
        azione: () => {
          st.s = null;
          st.err = null;
          ctx.render();
        },
      }),
    ],
    fondo: [
      B.bottoni(
        B.bottone(
          'Modifica',
          () => {
            const r = pronta();
            if (r?.program) apri(r);
          },
          { icona: 'matita', nome: 'Modifica prima di salvare' },
        ),
        B.principale('Importa', async () => {
          const r = pronta();
          if (r?.program) await salvaNuova(ctx, r.program, { origin: 'importata' });
        }),
      ),
    ],
  };
}
