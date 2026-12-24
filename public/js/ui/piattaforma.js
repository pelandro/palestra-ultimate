// App iOS per TestFlight (cartella ios-app, Capacitor): l'app web è la stessa, dentro una finestra nativa. Qui sta tutto ciò che
// cambia quando gira lì dentro. Nel browser e come app installata dalla schermata Home nulla di questo è attivo.
// Nessuna libreria: il «ponte» di Capacitor è già nella pagina (`window.Capacitor`) e i due plugin usati (Filesystem e Share)
// si chiamano con `nativePromise`.

// Vero solo dentro l'app iOS nativa.
export const nativa = () => !!globalThis.Capacitor?.isNativePlatform?.();

// App «installata»: sulla schermata Home (PWA) oppure l'app nativa. Serve al gesto «indietro» dal bordo, alle avvertenze
// sull'archiviazione e all'impaginazione del fondo.
export const installata = () => nativa() || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// Plugin «Nativo» dell'app (ios-app/ios/App/App/Nativo.swift): feedback tattile e barra delle schede. Restituisce `null` se non siamo
// nell'app nativa o se il plugin non risponde: chi lo chiama tiene allora la versione web.
export async function nativo(metodo, opzioni = {}) {
  if (!nativa() || typeof globalThis.Capacitor.nativePromise !== 'function') return null;
  try { return (await globalThis.Capacitor.nativePromise('Nativo', metodo, opzioni)) ?? {}; } catch { return null; }
}

// Feedback tattile di sistema: 'leggero', 'medio', 'forte', 'selezione', 'successo', 'avviso', 'errore'. Vero se è stato chiesto al
// sistema (la pagina non ha più bisogno del suo ripiego), falso fuori dall'app nativa.
export function toccoNativo(stile = 'leggero') {
  if (!nativa() || typeof globalThis.Capacitor.nativePromise !== 'function') return false;
  nativo('tocco', { stile });
  return true;
}

// Notifica locale di fine recupero (solo app nativa, solo con l'impostazione accesa): si programma sul telefono, nessun server.
// Restituisce true se il sistema l'ha programmata (permesso concesso). Fuori dall'app nativa non fa nulla.
export async function avvisoRecuperoNativo(secondi, { titolo = 'Recupero finito', testo = 'Tocca a te.' } = {}) {
  const r = await nativo('avvisoRecupero', { secondi, titolo, testo });
  return !!r?.programmato;
}
export const annullaAvvisoRecupero = () => { nativo('annullaAvviso'); };

// Live Activity del recupero (app nativa, iOS 16.2+): orari in millisecondi e la serie che viene, a parole. Vero se il sistema la mostra.
export async function mostraAttivitaRecupero(dati) {
  const r = await nativo('attivitaRecupero', dati);
  return !!r?.mostrata;
}
export const chiudiAttivitaRecupero = () => { nativo('chiudiAttivita'); };

// Apple Salute (app nativa, spenta di default). La pagina decide che cosa scrivere e che cosa proporre (core/salute.js).
export const autorizzaSalute = async (cosa) => (await nativo('saluteAutorizza', cosa)) ?? { ok: false, disponibile: false };
export const scriviAllenamentoSalute = (dati) => nativo('saluteScrivi', dati);
export const eliminaAllenamentoSalute = (id) => nativo('saluteElimina', { id });
export const pesoDaSalute = () => nativo('salutePeso');
export const attivitaDaSalute = async (dal) => (await nativo('saluteAttivita', { dal }))?.attivita ?? [];

// Copia automatica dei dati: una volta al giorno, nella cartella dell'app (visibile in «File»). Vero se è stata scritta.
export async function salvaBackupNativo(nome, testo) {
  const r = await nativo('salvaBackup', { nome, testo });
  return !!r?.salvato;
}

const BLOCCO = 0x8000;
async function inBase64(file) {
  const byte = new Uint8Array(await file.arrayBuffer());
  let s = '';
  for (let i = 0; i < byte.length; i += BLOCCO) s += String.fromCharCode(...byte.subarray(i, i + BLOCCO));
  return btoa(s);
}

// Condivisione di un file con il foglio di condivisione di iOS (backup, CSV, promemoria .ics). Nell'app nativa il file si scrive
// nella cache dell'app e si condivide da lì. Restituisce 'condiviso', 'annullato', 'errore', oppure `null` se non siamo nell'app
// nativa (si usa allora la condivisione del browser).
export async function condividiFileNativo(file) {
  if (!nativa() || typeof globalThis.Capacitor.nativePromise !== 'function') return null;
  const ponte = globalThis.Capacitor;
  try {
    const { uri } = await ponte.nativePromise('Filesystem', 'writeFile', { path: file.name, data: await inBase64(file), directory: 'CACHE' });
    await ponte.nativePromise('Share', 'share', { title: file.name, url: uri });
    return 'condiviso';
  } catch (e) {
    return /cancel/i.test(String(e?.message || e)) ? 'annullato' : 'errore';
  }
}
