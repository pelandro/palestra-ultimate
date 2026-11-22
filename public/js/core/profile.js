// Profilo atleta: campi predisposti ma VUOTI. Nessun valore inventato né predefinito.
export const PROFILE_FIELDS = [
  { group: 'Dati di base', items: [
    { key: 'nome', label: 'Nome o soprannome', type: 'text' },
    { key: 'eta', label: 'Età', type: 'number', unit: 'anni', min: 10, max: 99 },
    { key: 'altezzaCm', label: 'Altezza', type: 'number', unit: 'cm', min: 100, max: 230 },
    { key: 'pesoKg', label: 'Peso corporeo', type: 'number', unit: 'kg', min: 30, max: 250, step: 0.1 },
  ] },
  { group: 'Esperienza', items: [
    { key: 'esperienzaPalestra', label: 'Esperienza in palestra', type: 'select', options: ['', 'Nessuna o quasi', 'Meno di 1 anno', '1–3 anni', 'Più di 3 anni'] },
    { key: 'livelloTecnico', label: 'Livello tecnico degli esercizi', type: 'textarea', hint: 'Quali esercizi sai eseguire bene, quali vuoi imparare.' },
  ] },
  { group: 'Ultimate', items: [
    { key: 'ruoli', label: 'Ruolo o ruoli', type: 'text', hint: 'Per esempio handler, cutter, difesa.' },
    { key: 'caratteristiche', label: 'Caratteristiche di gioco', type: 'textarea' },
    { key: 'faseStagione', label: 'Fase della stagione', type: 'select', options: ['', 'Fuori stagione', 'Preparazione', 'In stagione', 'Pausa o recupero'] },
  ] },
  { group: 'Obiettivi e disponibilità', items: [
    { key: 'obiettivi', label: 'Obiettivi e priorità', type: 'textarea' },
    { key: 'giorniSettimana', label: 'Giorni di palestra a settimana', type: 'number', min: 0, max: 7 },
    { key: 'minutiSeduta', label: 'Durata massima di una seduta', type: 'number', unit: 'min', min: 10, max: 240 },
    { key: 'attrezzatura', label: 'Attrezzatura disponibile', type: 'equipment' },
  ] },
  { group: 'Limitazioni (facoltativo)', items: [
    { key: 'limitazioni', label: 'Limitazioni, esercizi non tollerati, infortuni passati', type: 'textarea', hint: 'Solo se vuoi inserirli. L\'app non fa diagnosi né propone riabilitazione.' },
  ] },
  { group: 'Note', items: [
    { key: 'note', label: 'Note libere', type: 'textarea' },
  ] },
];

export const PROFILE_KEYS = PROFILE_FIELDS.flatMap((g) => g.items.map((i) => i.key));

export function emptyProfile() {
  const f = {};
  for (const k of PROFILE_KEYS) f[k] = k === 'attrezzatura' ? [] : '';
  return f;
}

export function diffProfile(before, after) {
  const changes = [];
  for (const k of PROFILE_KEYS) {
    const a = JSON.stringify(before[k] ?? '');
    const b = JSON.stringify(after[k] ?? '');
    if (a !== b) changes.push({ field: k, from: before[k] ?? '', to: after[k] ?? '' });
  }
  return changes;
}

export function isProfileEmpty(f) {
  return PROFILE_KEYS.every((k) => (Array.isArray(f[k]) ? f[k].length === 0 : f[k] === '' || f[k] == null));
}
