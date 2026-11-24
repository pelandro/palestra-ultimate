// Su iPhone, con l'app installata, la finestra può restare spostata dopo la tastiera o al ritorno nell'app
// (si vede una fascia sotto la barra delle schede). Il documento non dovrebbe mai scorrere: appena succede
// lo si riporta in alto. Lo spostamento può essere del documento (scrollY) o solo della parte visibile
// (visualViewport.offsetTop): si controllano tutti e due, ma mai con la tastiera aperta (lì lo spostamento serve a
// mostrare il campo) né con la pagina ingrandita dall'utente con due dita (si rispetta il suo zoom).
// Su un iPhone vero va verificato a mano (docs/CHECKLIST_IPHONE.md).
export function proteggiVista() {
  const vv = window.visualViewport;
  const spostata = () => !!vv && Math.abs((vv.scale || 1) - 1) < 0.01 && vv.offsetTop > 1 && !document.documentElement.classList.contains('kb-aperta');
  const riallinea = () => { if (window.scrollX || window.scrollY || spostata()) window.scrollTo(0, 0); };
  const piuTardi = () => { riallinea(); setTimeout(riallinea, 120); setTimeout(riallinea, 400); };
  addEventListener('focusout', piuTardi);
  addEventListener('pageshow', piuTardi);
  addEventListener('orientationchange', piuTardi);
  addEventListener('scroll', riallinea, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) piuTardi(); });
  window.visualViewport?.addEventListener('resize', piuTardi);
  window.visualViewport?.addEventListener('scroll', riallinea);
}

// Tastiera su iPhone: la finestra resta alta come prima e la tastiera copre il fondo. I pannelli che salgono dal
// basso devono stare sopra la tastiera, quindi se ne misura l'altezza (`--kb`) dalla parte visibile della finestra.
export function seguiTastiera() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  const misura = () => {
    // l'altezza di riferimento è quella dell'app: con la pagina più corta dello schermo (iPhone installato) si aggiunge la differenza
    const extra = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fondo-extra')) || 0;
    const kb = Math.max(0, Math.round(window.innerHeight + extra - vv.height - vv.offsetTop));
    // sotto gli 80 px non è una tastiera (barre del browser, zoom): si ignora
    root.style.setProperty('--kb', `${kb > 80 ? kb : 0}px`);
    root.classList.toggle('kb-aperta', kb > 80);
  };
  vv.addEventListener('resize', misura);
  vv.addEventListener('scroll', misura);
  misura();
}

// Misure dello schermo, mostrate in Profilo → Informazioni: servono a capire a distanza (da una schermata) perché su un iPhone la pagina
// non arriva in fondo. Pagina = area in cui il browser impagina; schermo = dimensione fisica dello schermo; area sicura = tacca e barra Home.
export function misureSchermo() {
  const sonda = document.createElement('div');
  sonda.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding:var(--sat) var(--sar) var(--sab) var(--sal)';
  document.body.append(sonda);
  const cs = getComputedStyle(sonda);
  const area = [cs.paddingTop, cs.paddingBottom].map((v) => Math.round(parseFloat(v) || 0));
  sonda.remove();
  const extra = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fondo-extra')) || 0;
  const app = Math.round(document.getElementById('app')?.getBoundingClientRect().height || 0);
  const installata = document.documentElement.classList.contains('installata');
  return { pagina: `${window.innerWidth}×${window.innerHeight}`, schermo: `${screen.width}×${screen.height}`, app: `${app}`, areaSicura: `${area[0]}/${area[1]}`, extra: Math.round(extra), installata };
}
