// Copia di emergenza della seduta in corso. Serve solo quando l'archivio del telefono non risponde: la seduta si mette da parte in
// `localStorage` (una sola, pochi KB), si toglie appena si riesce a salvarla e al riavvio si riporta nell'archivio se è più recente
// di quella salvata. Non fa parte del backup: è una rete di sicurezza di pochi minuti.
const CHIAVE = 'palestra-seduta-emergenza';

export function creaEmergenza(storage = null) {
  const s = () => storage || globalThis.localStorage;
  const leggi = () => {
    try {
      const o = JSON.parse(s().getItem(CHIAVE) || 'null');
      return o?.seduta?.id && o.salvataIl ? o : null;
    } catch { return null; }
  };
  const togli = (id = null) => {
    try { if (!id || leggi()?.seduta.id === id) s().removeItem(CHIAVE); } catch { /* nulla da togliere */ }
  };
  return {
    // `adesso`: istante ISO della copia. Restituisce false se neppure questa scrittura riesce.
    salva(seduta, adesso = new Date().toISOString()) {
      try { s().setItem(CHIAVE, JSON.stringify({ salvataIl: adesso, seduta })); return true; } catch { return false; }
    },
    leggi,
    togli,
  };
}

// All'avvio: se c'è una copia più recente di quanto salvato, torna nell'archivio. Restituisce la seduta recuperata o null.
// La copia si toglie solo dopo una scrittura riuscita (o se è superata).
export async function recuperaEmergenza(repo, emergenza) {
  const copia = emergenza.leggi();
  if (!copia) return null;
  const salvata = await repo.getWorkout(copia.seduta.id);
  if (salvata?.updatedAt && salvata.updatedAt >= copia.salvataIl) { emergenza.togli(copia.seduta.id); return null; }
  const rec = await repo.saveWorkout(copia.seduta);
  emergenza.togli(copia.seduta.id);
  return rec;
}
