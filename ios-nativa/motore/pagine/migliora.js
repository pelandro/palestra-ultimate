// «Migliora questa scheda»: le stesse sedute, al massimo pochi cambi (core/migliora.js), ognuno con il suo interruttore e il perché.
import { miglioraScheda } from '../../../public/js/core/migliora.js';
import { applicaVariazioni } from '../../../public/js/core/progressione.js';
import { controlliProgramma } from '../../../public/js/core/qualitaProgramma.js';
import { volumeSostenuto } from '../../../public/js/core/sostenuto.js';
import { gareVicine } from '../../../public/js/core/fase.js';
import { dateStr } from '../../../public/js/core/dates.js';
import { unisciProfilo, cambiProfilo } from '../../../public/js/core/richieste.js';
import { ricorda } from './memoria.js';
import * as B from '../blocchi.js';

export const misureScheda = ({ workouts, events, tempi, exMap, oggi, velocita = [] }) => ({
  ritmo: tempi.ritmo,
  velocita,
  oggi,
  gare: gareVicine(events, oggi),
  sostenuto: volumeSostenuto(workouts, exMap, oggi),
});

// `patch`: che cosa cambia nel profilo insieme alla scheda; `solo`: si propone soltanto ciò che è stato chiesto (pagine/richieste.js).
export async function migliora(ctx, id, { titolo = 'Migliora la scheda', patch = null, solo = null } = {}) {
  const { repo } = ctx;
  const [prog, workouts, esercizi, originale, settings, events, tempi, modifiche, velocita] = await Promise.all([
    repo.getProgram(id),
    repo.listWorkouts(),
    repo.listExercises({ withArchived: true }),
    repo.getProfile(),
    repo.getSettings(),
    repo.listEvents(),
    repo.tempi(),
    repo.profileHistory(),
    repo.listVelocita(),
  ]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const oggi = dateStr();
  const profilo = patch ? unisciProfilo(originale, patch) : originale;
  const nelProfilo = patch ? cambiProfilo(originale, profilo, exMap) : [];
  // `in piu`: ciò che un cambio scelto porta con sé nel profilo (per esempio l'esperienza)
  const scriviProfilo = (f, inPiu = {}) => {
    const campi = [...new Set([...nelProfilo.map(({ campo }) => campo), ...Object.keys(inPiu)])];
    return campi.length ? repo.saveProfile(Object.fromEntries(campi.map((k) => [k, { ...f, ...inPiu }[k]]))) : null;
  };
  const misure = misureScheda({ workouts, events, tempi, exMap, oggi, velocita });
  const { cambi, altri, nota } = miglioraScheda({
    program: prog,
    exMap,
    workouts,
    profilo,
    events,
    settings,
    oggi,
    misure,
    solo,
    storico: { profilo: originale, modifiche },
  });
  const fatto = await ctx.foglio((c) => {
    const st = c.stato;
    st.on ??= cambi.map((x) => x.id);
    const salva = async () => {
      const scelti = cambi.filter((x) => st.on.includes(x.id));
      if (!scelti.length && !nelProfilo.length) return c.chiudi(false);
      if (!scelti.length) {
        await scriviProfilo(profilo);
        ctx.avviso('Segnato nel profilo', { fn: () => scriviProfilo(originale) });
        return c.chiudi(true);
      }
      const res = applicaVariazioni(
        prog.active,
        scelti.flatMap((x) => x.variazioni),
        exMap,
        new Date().toISOString(),
      );
      if (!res.ok) return ctx.avviso(res.errors[0]);
      // spegnendo un cambio gli altri possono non bastarsi più: si ricontrolla ciò che nasce davvero
      const controlla = (sessions) =>
        controlliProgramma({
          version: { ...prog.active, sessions },
          exMap,
          profile: profilo,
          ignorati: prog.controlliIgnorati || [],
          recuperoPredefinito: settings.restDefaultSec,
          misure,
        }).filter((k) => k.livello !== 'suggerimento');
      const prima = new Set(controlla(prog.active.sessions).map((k) => k.id));
      const nuovo = scelti.length < cambi.length ? controlla(res.sessions).find((k) => !prima.has(k.id)) : null;
      if (nuovo && !(await ctx.chiedi({ titolo: 'Applicare comunque?', testo: `Dopo i cambi: ${nuovo.testo}`, ok: 'Applica' }))) return null;
      const inPiu = Object.assign({}, ...scelti.map((x) => x.profilo || {}));
      await scriviProfilo(profilo, inPiu);
      const v = await repo.saveProgramVersion(prog.id, { sessions: res.sessions, note: 'Scheda migliorata', origin: 'progressione', changeLog: res.changeLog });
      const { nota: imparata, annulla } = await ricorda(ctx, {
        version: prog.active,
        variazioni: scelti.flatMap((x) => x.variazioni),
        rifiutate: cambi.filter((x) => !st.on.includes(x.id)).map((x) => x.rifiuto),
      });
      ctx.avviso(`Versione ${v.number} creata${imparata ? `. ${imparata}` : ''}`, {
        fn: async () => {
          if (await repo.annullaVersione(prog.id, v.id, prog.active.id)) {
            await scriviProfilo(originale, Object.fromEntries(Object.keys(inPiu).map((k) => [k, originale[k]])));
            await annulla();
          }
        },
      });
      return c.chiudi(true);
    };
    return {
      ...B.barra(titolo, cambi.length || nelProfilo.length ? { etichetta: cambi.length ? 'Applica' : 'Salva', salva } : {}),
      blocchi: [
        cambi.length
          ? B.sezione(
              cambi.length === 1 ? 'Un cambio' : `${cambi.length} cambi`,
              {
                info: 'Sedute, giorni e lavori principali restano. Ogni cambio è stato provato sulla scheda: risolve ciò che dice, non allunga le sedute oltre il tuo tempo e non apre problemi nuovi. Spegni ciò che non ti convince.',
              },
              cambi.map((x) => [
                B.lista({
                  id: x.id,
                  ...B.interruttore(
                    x.titolo,
                    st.on.includes(x.id),
                    (v) => {
                      st.on = v ? [...st.on, x.id] : st.on.filter((k) => k !== x.id);
                    },
                    { spiega: x.perche },
                  ),
                }),
                B.apribile(
                  'Che cosa sposta',
                  {},
                  B.lista(
                    x.effetti.map((t) => {
                      const [a, b] = t.split(': ');
                      return { titolo: a, sotto: b };
                    }),
                    { titolo: 'Dati usati', sotto: x.dati },
                    { titolo: 'Affidabilità', valore: x.affidabilita },
                  ),
                ),
              ]),
            )
          : null,
        altri ? B.testo(`Ci sarebbe altro (${altri}): dopo qualche settimana riguardiamo. Pochi cambi per volta fanno capire che cosa funziona.`) : null,
        nota ? B.scheda(B.testo(nota, 'corpo')) : null,
        nelProfilo.length
          ? B.sezione(
              'Nel profilo',
              { info: 'Vale anche per le prossime proposte e per le schede nuove. Puoi cambiarlo quando vuoi in Profilo.' },
              B.lista(nelProfilo.map(({ titolo: t, sotto }) => ({ titolo: t, sotto }))),
            )
          : null,
        solo && cambi.length ? B.testo("Tutto il resto della scheda resta com'è.") : null,
      ],
    };
  });
  if (fatto) ctx.render();
}
