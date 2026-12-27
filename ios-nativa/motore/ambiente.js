// Ciò che un browser offre e JavaScriptCore no. Solo quello che le regole usano davvero, con lo stesso comportamento.
const g = globalThis;

if (!g.crypto?.getRandomValues) {
  // i byte casuali li dà il sistema (SecRandomCopyBytes), non Math.random
  g.crypto = {
    getRandomValues(v) {
      const b = g.__casuali(v.length);
      for (let i = 0; i < v.length; i++) v[i] = b[i];
      return v;
    },
  };
}

if (!g.TextEncoder) {
  g.TextEncoder = class {
    encode(t = '') {
      const s = unescape(encodeURIComponent(String(t)));
      const out = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
      return out;
    }
  };
}

if (!g.URLSearchParams) {
  const cod = (x) =>
    encodeURIComponent(x)
      .replace(/%20/g, '+')
      .replace(/[!'()~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const dec = (x) => decodeURIComponent(x.replace(/\+/g, ' '));
  g.URLSearchParams = class {
    constructor(i = '') {
      this.v =
        typeof i === 'string'
          ? i
              .replace(/^\?/, '')
              .split('&')
              .filter(Boolean)
              .map((p) => {
                const k = p.indexOf('=');
                return k < 0 ? [dec(p), ''] : [dec(p.slice(0, k)), dec(p.slice(k + 1))];
              })
          : Object.entries(i).map(([k, x]) => [k, String(x)]);
    }
    get(k) {
      const x = this.v.find((e) => e[0] === k);
      return x ? x[1] : null;
    }
    has(k) {
      return this.v.some((e) => e[0] === k);
    }
    set(k, x) {
      this.v = [...this.v.filter((e) => e[0] !== k), [k, String(x)]];
    }
    toString() {
      return this.v.map(([k, x]) => `${cod(k)}=${cod(x)}`).join('&');
    }
  };
}

if (!g.URL) {
  // solo ciò che serve a controllare un indirizzo: schema, host, porta, percorso, parametri
  g.URL = class {
    constructor(t) {
      const m = /^([a-z][a-z0-9+.-]*):\/\/(?:([^/?#@]*)@)?(\[[0-9a-f:.]+\]|[^:/?#\s]+)(?::(\d{1,5}))?(\/[^?#\s]*)?(\?[^#\s]*)?(#\S*)?$/i.exec(String(t).trim());
      if (!m) throw new TypeError('Invalid URL');
      this.protocol = `${m[1].toLowerCase()}:`;
      const [u = '', p = ''] = (m[2] || '').split(':');
      this.username = u;
      this.password = p;
      this.hostname = m[3].toLowerCase();
      this.port = (this.protocol === 'https:' && m[4] === '443') || (this.protocol === 'http:' && m[4] === '80') ? '' : m[4] || '';
      this.host = this.hostname + (this.port ? `:${this.port}` : '');
      this.origin = `${this.protocol}//${this.host}`;
      this.pathname = m[5] || '/';
      this.search = m[6] === '?' ? '' : m[6] || '';
      this.hash = m[7] === '#' ? '' : m[7] || '';
      this.searchParams = new g.URLSearchParams(this.search);
    }
    get href() {
      const a = this.username ? `${this.username}${this.password ? `:${this.password}` : ''}@` : '';
      return `${this.protocol}//${a}${this.host}${this.pathname}${this.search}${this.hash}`;
    }
    toString() {
      return this.href;
    }
  };
}

if (!g.setTimeout) g.setTimeout = () => 0; // nel motore non ci sono attese: i timer sono dell'app
if (!g.clearTimeout) g.clearTimeout = () => {};
if (!g.console) g.console = { log() {}, warn() {}, error() {} };
