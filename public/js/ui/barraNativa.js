// Barra delle schede nativa (app iOS, 0.38.0): su iPhone con iOS 26 è il vetro liquido vero di SwiftUI (`Nativo.swift`), disegnato sopra la
// pagina. La barra web resta nella pagina (nascosta, `html.barra-nativa`) come ripiego: se il plugin non risponde, se l'utente spegne
// l'impostazione o fuori dall'app nativa, si vede quella. La pagina decide tutto (quali schede, quale attiva, se mostrarla); la barra
// nativa disegna e, al tocco, chiama `window.__schedaNativa(id)`.
import { nativa, nativo } from './piattaforma.js';

// Simboli di sistema (SF Symbols) delle cinque sezioni: tutti presenti da iOS 16.
export const SIMBOLI = { oggi: 'sun.max', calendario: 'calendar', schede: 'dumbbell', progressi: 'chart.xyaxis.line', profilo: 'person.crop.circle' };

// Ciò che si manda alla barra nativa. Funzione pura (provata da Node): `stato` descrive la pagina in quel momento.
export function messaggioBarra(schede, stato) {
  const visibile = !!stato.abilitata && !stato.nascosta && !stato.coperta && !stato.tastiera;
  return {
    schede: schede.map((t) => ({ id: t.id, titolo: t.label, simbolo: SIMBOLI[t.id] || 'circle' })),
    attiva: stato.attiva || '',
    visibile,
    ridotta: !!stato.ridotta,
    tema: stato.tema || '',
  };
}

// `schede`: [{ id, label, href }]; `vai(id)`: apre la sezione (o riporta in cima se ci si è già); `abilitata()`: impostazione dell'utente.
export function avviaBarraNativa({ schede, vai, abilitata }) {
  if (!nativa()) return { sincronizza() {}, attiva: () => false };
  let attiva = false; // la barra nativa risponde e si vede al posto di quella web
  let guasta = false; // il plugin non c'è o non risponde: si smette di provare
  let inCorso = 0;
  globalThis.__schedaNativa = (id) => { if (schede.some((t) => t.id === id)) vai(id); };

  const leggi = () => {
    const bar = document.getElementById('tabbar');
    const corrente = bar?.querySelector('.tab[aria-current="page"]');
    const attivaId = schede.find((t) => corrente && corrente.getAttribute('href') === t.href)?.id || '';
    return {
      abilitata: abilitata(),
      nascosta: !bar || bar.classList.contains('hidden'),
      coperta: !!document.querySelector('#layer .sheet'),
      tastiera: document.documentElement.classList.contains('kb-aperta'),
      ridotta: !!bar?.classList.contains('mini'),
      attiva: attivaId,
      tema: document.documentElement.dataset.theme || '',
    };
  };
  const manda = async () => {
    inCorso = 0;
    if (guasta) return;
    const stato = leggi();
    const r = await nativo('barra', messaggioBarra(schede, stato));
    if (r === null) { guasta = true; attiva = false; document.documentElement.classList.remove('barra-nativa'); return; }
    // la barra web si nasconde solo se quella nativa ha ricevuto tutte le schede (altrimenti non si potrebbe più navigare)
    attiva = !!stato.abilitata && r.schede === schede.length;
    document.documentElement.classList.toggle('barra-nativa', attiva);
  };
  const sincronizza = () => { if (!inCorso) inCorso = requestAnimationFrame(manda); };

  const bar = document.getElementById('tabbar');
  const osserva = (el, opzioni) => { if (el) new MutationObserver(sincronizza).observe(el, opzioni); };
  osserva(bar, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true, attributeOldValue: false });
  osserva(document.getElementById('layer'), { childList: true, subtree: true });
  osserva(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  document.addEventListener('pu-impostazioni', sincronizza); // l'utente ha acceso o spento la barra nativa
  sincronizza();
  return { sincronizza, attiva: () => attiva };
}
