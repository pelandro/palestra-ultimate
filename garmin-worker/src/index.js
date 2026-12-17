const GARMIN_BASE = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const MAX_DAYS = 31;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}
// APP_ORIGIN può contenere più origini separate da virgola (la PWA e l'app per iPhone, «capacitor://localhost»): il confronto resta esatto.
function originAmmessa(request, env) {
  const origin = request.headers.get("Origin");
  return !!origin && String(env.APP_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean).includes(origin);
}
function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  return originAmmessa(request, env) ? { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "Authorization, Content-Type", "access-control-max-age": "86400", "vary": "Origin" } : {};
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const d = new Date(value + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function dateRange(from, to) {
  if (!validDate(from) || !validDate(to)) return null;
  const start = new Date(from + "T00:00:00Z"), end = new Date(to + "T00:00:00Z");
  const days = Math.floor((end - start) / 86400000) + 1;
  if (days < 1 || days > MAX_DAYS) return null;
  return Array.from({ length: days }, (_, i) => new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
}
async function getGarminToken(env) {
  const response = await fetch(GARMIN_BASE + TOKEN_PATH, { method: "POST", headers: { "Authorization": "ApiKey " + env.GARMIN_PERSONAL_API_KEY } });
  if (!response.ok) throw new Error("Garmin token endpoint: HTTP " + response.status);
  // Garmin restituisce il token come testo semplice, non come JSON.
  const token = (await response.text()).trim().replace(/^"|"$/g, "");
  if (!token || token.startsWith("{")) throw new Error("Risposta token Garmin non valida");
  return token;
}
async function garminGet(token, path) {
  const response = await fetch(GARMIN_BASE + path, { headers: { "Authorization": "Bearer " + token, "Accept": "*/*" } });
  if (!response.ok) throw new Error("Garmin API: HTTP " + response.status);
  if (response.status === 204) return null;
  return response.json();
}
// Attività registrate con l'orologio (endpoint della documentazione Swagger della Personal API). Si restituiscono solo i campi
// che servono all'app (giorno e ora locali, tipo, durata, distanza, frequenza cardiaca media e massima): niente nome, posizione,
// commenti o punteggi di Garmin. Massimo 99 attività per richiesta (bastano per 31 giorni).
const CAMPI_ATTIVITA = ["activityId", "startTimeLocal", "duration", "distance", "averageHR", "maxHR"];
function attivitaRidotta(a) {
  const out = {};
  for (const k of CAMPI_ATTIVITA) if (a && a[k] != null) out[k] = a[k];
  if (a && a.activityType && typeof a.activityType.typeKey === "string") out.activityType = { typeKey: a.activityType.typeKey };
  return out;
}
async function attivita(token, from, to) {
  const data = await garminGet(token, "/activitylist-service/activities/search/activities?startDate=" + from + "&endDate=" + to + "&start=0&limit=99");
  return Array.isArray(data) ? data.map(attivitaRidotta) : data;
}
async function handleSync(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "JSON non valido" }, 400); }
  const dates = dateRange(body.from, body.to);
  if (!dates) return json({ error: "Intervallo non valido: usa YYYY-MM-DD e massimo 31 giorni" }, 400);
  let token;
  try { token = await getGarminToken(env); }
  catch (error) { return json({ error: "Autenticazione Garmin non riuscita", detail: error.message }, 502); }
  const from = dates[0], to = dates[dates.length - 1];
  const results = await Promise.allSettled([
    garminGet(token, "/hrv-service/hrv/daily/" + from + "/" + to),
    garminGet(token, "/sleep-service/sleep/dailySleepSummariesByDate?startDate=" + from + "&endDate=" + to),
    garminGet(token, "/usersummary-service/stats/stress/daily/" + from + "/" + to),
    garminGet(token, "/wellness-service/wellness/bodyBattery/reports/daily?startDate=" + from + "&endDate=" + to),
    Promise.all(dates.map(date => garminGet(token, "/wellness-service/wellness/dailyHeartRate?date=" + date).then(data => ({ date, data })).catch(error => ({ date, error: error.message })))),
    attivita(token, from, to),
  ]);
  const names = ["hrv", "sleep", "stress", "bodyBattery", "heartRate", "activities"], data = {}, errors = {};
  results.forEach((result, index) => { if (result.status === "fulfilled") data[names[index]] = result.value; else errors[names[index]] = result.reason?.message || "Errore sconosciuto"; });
  return json({ source: "garmin-connect-personal-api", from, to, retrievedAt: new Date().toISOString(), data, errors });
}
export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env), url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "palestra-ultimate-garmin" }, 200, cors);
    if (!env.GARMIN_PERSONAL_API_KEY || !env.GARMIN_APP_TOKEN || !env.APP_ORIGIN) return json({ error: "Servizio non configurato" }, 503, cors);
    if (!originAmmessa(request, env)) return json({ error: "Origine non autorizzata" }, 403, cors);
    if ((request.headers.get("Authorization") || "") !== "Bearer " + env.GARMIN_APP_TOKEN) return json({ error: "Non autorizzato" }, 401, cors);
    if (url.pathname === "/api/garmin/sync" && request.method === "POST") {
      try {
        const response = await handleSync(request, env), headers = new Headers(response.headers);
        Object.entries(cors).forEach(([key, value]) => headers.set(key, value));
        return new Response(response.body, { status: response.status, headers });
      } catch (error) { return json({ error: "Errore durante la sincronizzazione", detail: error.message }, 502, cors); }
    }
    return json({ error: "Endpoint non trovato" }, 404, cors);
  },
};
