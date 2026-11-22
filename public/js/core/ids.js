// Identificatori stabili e orologio: iniettabili nei test.
export function uid(prefix = 'id') {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  const rnd = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now().toString(36)}${rnd}`;
}

export const nowIso = () => new Date().toISOString();
