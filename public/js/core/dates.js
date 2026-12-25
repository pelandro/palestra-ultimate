// Date locali in formato AAAA-MM-GG (la palestra si fa nel fuso del telefono).
const pad = (n) => String(n).padStart(2, '0');

export function dateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return dateStr(d);
}

// Lunedì della settimana che contiene la data (le settimane in Italia partono dal lunedì).
export function weekStart(s) {
  const d = parseDate(s);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return dateStr(d);
}

export function monthKey(s) {
  return s.slice(0, 7);
}

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

export const nomeMese = (i) => MESI[i];

// Come iOS: l'anno si mostra solo se diverso da quello in corso (o se richiesto).
export function formatDate(s, { weekday = false, year = 'auto' } = {}) {
  const d = parseDate(s);
  const showYear = year === true || (year === 'auto' && d.getFullYear() !== new Date().getFullYear());
  const base = `${d.getDate()} ${MESI[d.getMonth()]}${showYear ? ` ${d.getFullYear()}` : ''}`;
  return weekday ? `${GIORNI[d.getDay()]} ${base}` : base;
}

// «21–22 novembre», «30 novembre – 2 dicembre»: il mese (e l'anno) non si ripete se è lo stesso.
export function formatRange(a, b) {
  if (!b || a === b) return formatDate(a);
  return a.slice(0, 7) === b.slice(0, 7) ? `${parseDate(a).getDate()}–${formatDate(b)}` : `${a.slice(0, 4) === b.slice(0, 4) ? formatDate(a, { year: false }) : formatDate(a)} – ${formatDate(b)}`;
}

export function formatShort(s) {
  const d = parseDate(s);
  return `${d.getDate()} ${MESI[d.getMonth()].slice(0, 3)}`;
}

export function daysBetween(a, b) {
  return Math.round((parseDate(b) - parseDate(a)) / 86400000);
}

// Giorno della settimana all'italiana: 1 = lunedì … 7 = domenica.
export function isoWeekday(s) {
  return ((parseDate(s).getDay() + 6) % 7) + 1;
}

export function eachDay(from, to, max = 800) {
  const out = [];
  for (let d = from, i = 0; d <= to && i < max; d = addDays(d, 1), i++) out.push(d);
  return out;
}

export const GIORNI_BREVI = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
export const GIORNI_NOMI = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
export const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
