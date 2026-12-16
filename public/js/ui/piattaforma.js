// App iOS per TestFlight (cartella ios-app, Capacitor): l'app web è la stessa, dentro una finestra nativa. Qui sta tutto ciò che
// cambia quando gira lì dentro. Nel browser e come app installata dalla schermata Home nulla di questo è attivo.
// Nessuna libreria: il «ponte» di Capacitor è già nella pagina (`window.Capacitor`) e i due plugin usati (Filesystem e Share)
// si chiamano con `nativePromise`.

// Vero solo dentro l'app iOS nativa.
export const nativa = () => !!globalThis.Capacitor?.isNativePlatform?.();

// App «installata»: sulla schermata Home (PWA) oppure l'app nativa. Serve al gesto «indietro» dal bordo, alle avvertenze
// sull'archiviazione e all'impaginazione del fondo.
export const installata = () => nativa() || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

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
