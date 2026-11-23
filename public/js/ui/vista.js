// Su iPhone, con l'app installata, la finestra può restare spostata dopo la tastiera o al ritorno nell'app
// (si vede una fascia nera sotto la barra delle schede). Il documento non dovrebbe mai scorrere: appena succede
// lo si riporta in alto. Non è verificabile fuori da un iPhone vero, quindi è solo una protezione in più.
export function proteggiVista() {
  const riallinea = () => { if (window.scrollX || window.scrollY) window.scrollTo(0, 0); };
  const piuTardi = () => { riallinea(); setTimeout(riallinea, 120); setTimeout(riallinea, 400); };
  addEventListener('focusout', piuTardi);
  addEventListener('pageshow', piuTardi);
  addEventListener('orientationchange', piuTardi);
  addEventListener('scroll', riallinea, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) piuTardi(); });
  window.visualViewport?.addEventListener('resize', piuTardi);
  window.visualViewport?.addEventListener('scroll', riallinea);
}
