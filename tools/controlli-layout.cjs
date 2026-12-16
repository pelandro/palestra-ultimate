// Controlli di impaginazione condivisi dalle prove nel browser (prova-browser.cjs e prova-iphone.cjs): scorrimento orizzontale,
// controlli piccoli, testi tagliati, barre sovrapposte, blocchi attaccati, moduli. Spostati qui, senza cambiarne i criteri,
// perché non vadano duplicati. `nota(messaggio)` registra una segnalazione.
function creaControlli(nota) {
  async function controlloLayout(page, nome) {
    const r = await page.evaluate(() => {
      const out = { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 || document.getElementById('view').scrollWidth > document.getElementById('view').clientWidth + 1, piccoli: [], tagliati: [] };
      const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('.sr'); };
      for (const el of document.querySelectorAll('button, a.btn, a.cell, a.tab, a.chip, a.back, a.navbtn, a.iconbtn, input:not([type=file]):not([type=checkbox]), select, textarea')) {
        if (!vis(el)) continue;
        const b = el.getBoundingClientRect();
        if (b.height < 40 || b.width < 36) out.piccoli.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 22)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
      }
      for (const el of document.querySelectorAll('.back span')) if (vis(el) && el.scrollWidth > el.clientWidth + 1) out.tagliati.push(`indietro: ${el.textContent}`);
      for (const el of document.querySelectorAll('.btn, .cell .t, .chip, .tab span')) {
        if (vis(el) && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && getComputedStyle(el).textOverflow !== 'ellipsis') out.tagliati.push((el.textContent || '').trim().slice(0, 30));
      }
      // valori mancanti scritti come testo: un `append(null)` del DOM scrive «null» (successo nel pannello «Termina seduta»)
      out.vuoti = [];
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        if (/(^|[^\p{L}])(null|undefined|NaN)([^\p{L}]|$)/u.test(n.nodeValue) && n.parentElement && !n.parentElement.closest('script, style, .sr') && vis(n.parentElement)) out.vuoti.push(n.nodeValue.trim().slice(0, 40));
      }
      // per capire da dove viene lo scorrimento: gli elementi che escono dal bordo destro
      out.largi = out.overflow ? [...document.querySelectorAll('#view *')].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.right > document.documentElement.clientWidth + 1 && !el.closest('svg, .sr'); }).slice(0, 4).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} «${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)}»`) : [];
      return out;
    });
    if (r.overflow) nota(`${nome}: scorrimento orizzontale${r.largi?.length ? ` (escono dal bordo: ${r.largi.join(' | ')})` : ''}`);
    if (r.piccoli.length) nota(`${nome}: controlli piccoli: ${[...new Set(r.piccoli)].slice(0, 6).join(' | ')}`);
    if (r.vuoti.length) nota(`${nome}: valori mancanti scritti come testo: ${[...new Set(r.vuoti)].slice(0, 4).join(' | ')}`);
    if (r.tagliati.length) nota(`${nome}: testi tagliati: ${[...new Set(r.tagliati)].slice(0, 4).join(' | ')}`);
    await controlloBarre(page, nome);
    await controlloSpazi(page, nome);
    // di nuovo con la pagina scorsa: il titolo compatto compare accanto ai pulsanti
    try {
      const scorso = await page.evaluate(() => { const v = document.getElementById('view'); if (v.scrollHeight <= v.clientHeight + 200) return false; v.scrollTop = 300; return true; });
      if (scorso) { await page.waitForTimeout(350); await controlloBarre(page, nome + ' (scorsa)'); await page.evaluate(() => { document.getElementById('view').scrollTop = 0; }); }
    } catch (e) { console.log(`  (${nome}: controllo a pagina scorsa saltato: ${e.message.split('\n')[0]})`); }
  }

  // Spaziature e sovrapposizioni: schede, liste e avvisi uno sotto l'altro devono avere sempre lo stesso respiro (mai
  // attaccati), e nessun pulsante o campo deve coprirne un altro né stargli addosso nella stessa riga.
  async function controlloSpazi(page, nome) {
    const r = await page.evaluate(() => {
      const out = [];
      const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.position !== 'fixed' && !el.closest('.sr, svg, #layer, .restpill, .banner-update'); };
      const nom = (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} «${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 22)}»`;
      const BLOCCO = '.card, .list, .notice, .sec, section, .segmented, .chips, .hint, .empty, .btn.block, .stack, .grid2, .grid-wide, .ring-wrap';
      // 1. blocchi consecutivi nello stesso contenitore
      for (const parent of document.querySelectorAll('#view .page, #view .sec, #view .stack, #view .card')) {
        const kids = [...parent.children].filter((c) => vis(c) && c.matches(BLOCCO) && getComputedStyle(c).position !== 'sticky');
        for (let i = 1; i < kids.length; i++) {
          const a = kids[i - 1].getBoundingClientRect(); const b = kids[i].getBoundingClientRect();
          const gap = b.top - a.bottom;
          if (gap < 6 && b.top >= a.top) out.push(`attaccati (${Math.round(gap)} px): ${nom(kids[i - 1])} e ${nom(kids[i])}`);
        }
      }
      // 2. controlli che si coprono (esclusi i contenitori e i contenuti di uno stesso controllo)
      const ctl = [...document.querySelectorAll('#view button, #view a[href], #view input:not([type=hidden]):not(.sr), #view select, #view textarea, #tabbar a')].filter((e) => vis(e) && !e.closest('.sr') && e.getAttribute('tabindex') !== '-1' || e.matches('input[type=checkbox]'));
      const rects = ctl.map((e) => [e, e.getBoundingClientRect()]);
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const [a, ra] = rects[i]; const [b, rb] = rects[j];
        if (a.contains(b) || b.contains(a)) continue;
        // barre fisse e barra delle schede: il contenuto scorre sotto di loro, non è una sovrapposizione
        const fissa = (e) => e.closest('.nav, .sessionbar, #tabbar, .sheet, .barra-decisione');
        if (!!fissa(a) !== !!fissa(b)) continue;
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 2 && h > 2) out.push(`si coprono: ${nom(a)} e ${nom(b)}`);
      }
      // 3. pulsanti nella stessa riga troppo vicini
      for (const parent of document.querySelectorAll('#view .row, #view .stack, #view .grid2, #view .acts, #view .chips')) {
        const kids = [...parent.children].filter((c) => vis(c) && c.matches('.btn, .chip, .iconbtn, button, .card.tap'));
        for (let i = 1; i < kids.length; i++) {
          const a = kids[i - 1].getBoundingClientRect(); const b = kids[i].getBoundingClientRect();
          const stessaRiga = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
          const gapX = b.left - a.right;
          if (stessaRiga && gapX >= 0 && gapX < 5 && !parent.matches('.segmented')) out.push(`troppo vicini (${Math.round(gapX)} px): ${nom(kids[i - 1])} e ${nom(kids[i])}`);
        }
      }
      return out;
    });
    for (const m of [...new Set(r)].slice(0, 6)) nota(`${nome}: ${m}`);
  }

  // Barre e pannelli: i pulsanti e il titolo non si devono sovrapporre (è già successo: «Salva» sopra «Nuova attività»),
  // il pulsante a destra deve stare a destra, il documento non deve scorrere e la barra delle schede deve toccare il fondo.
  async function controlloBarre(page, nome) {
    const r = await page.evaluate(() => {
      const out = [];
      const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const incrocia = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      const nom = (el) => (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().trim().slice(0, 24);
      const gruppi = [];
      for (const nav of document.querySelectorAll('.nav')) {
        const t = nav.querySelector('.ctitle');
        const voci = [...nav.querySelectorAll('.left > *, .right > *')].filter(vis);
        if (t && vis(t) && +getComputedStyle(t).opacity > 0.5) voci.push(t);
        gruppi.push({ voci, contenitore: nav, destra: nav.querySelector('.right'), tipo: 'barra' });
      }
      for (const bar of document.querySelectorAll('.sheet-bar')) gruppi.push({ voci: [...bar.children].filter((c) => vis(c) && (c.textContent || '').trim()), contenitore: bar, destra: bar.querySelector('.r'), tipo: 'pannello' });
      for (const g of gruppi) {
        const rr = g.voci.map((el) => [el, el.getBoundingClientRect()]);
        for (let i = 0; i < rr.length; i++) for (let j = i + 1; j < rr.length; j++) if (incrocia(rr[i][1], rr[j][1])) out.push(`${g.tipo}: «${nom(rr[i][0])}» si sovrappone a «${nom(rr[j][0])}»`);
        if (g.destra && vis(g.destra) && g.destra.children.length) {
          const c = g.contenitore.getBoundingClientRect(); const d = g.destra.getBoundingClientRect();
          if (d.right < c.right - 30 || d.left < c.left + c.width / 2 - 1) out.push(`${g.tipo}: i pulsanti a destra non stanno a destra (${Math.round(d.left)}–${Math.round(d.right)} su ${Math.round(c.width)})`);
        }
      }
      const se = document.scrollingElement;
      if (se.scrollTop !== 0 || se.scrollLeft !== 0) out.push(`il documento è scorso (${se.scrollTop})`);
      const tb = document.getElementById('tabbar');
      // barra delle schede flottante (0.12.0): sta dove dice il suo stile (sopra la barra Home, staccata dal fondo), tutta dentro lo schermo
      if (tb && vis(tb)) {
        // iPhone installato con la pagina più corta dello schermo (--fondo-extra): la barra si misura dal fondo vero dello schermo
        const extra = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fondo-extra')) || 0;
        const r = tb.getBoundingClientRect(); const distanza = (parseFloat(getComputedStyle(tb).bottom) || 0) + extra;
        if (Math.abs(innerHeight + extra - distanza - r.bottom) > 1) out.push(`la barra delle schede non è al suo posto (fondo a ${Math.round(r.bottom)}, atteso ${Math.round(innerHeight + extra - distanza)})`);
        if (distanza < 4) out.push(`la barra delle schede tocca il fondo invece di galleggiare (${distanza} px)`);
        if (r.left < 0 || r.right > innerWidth) out.push(`la barra delle schede esce dallo schermo (${Math.round(r.left)}–${Math.round(r.right)} su ${innerWidth})`);
      }
      return out;
    });
    for (const m of [...new Set(r)].slice(0, 5)) nota(`${nome}: ${m}`);
  }

  // Controlli sui moduli: etichette su una riga, campi allineati, frecce dei menu, nessun segnaposto doppio,
  // caselle di spunta di dimensione normale, nessun contorno del browser sui campi.
  async function controlloModuli(page, nome) {
    const r = await page.evaluate(() => {
      const out = { vanno_a_capo: [], allineamento: [], senzaFreccia: 0, doppioni: 0, caselle: [], contorno: [] };
      for (const l of document.querySelectorAll('.formcell:not(.col) > label')) if (l.getBoundingClientRect().height > 28) out.vanno_a_capo.push(l.textContent);
      for (const g of document.querySelectorAll('.grid2, .row')) {
        const campi = [...g.children].filter((c) => c.classList.contains('field')).map((c) => c.querySelector('input,select,textarea')).filter(Boolean);
        if (campi.length > 1 && new Set(campi.map((c) => Math.round(c.getBoundingClientRect().top))).size > 1) out.allineamento.push(campi.map((c) => c.getAttribute('aria-label') || c.placeholder || c.tagName).join('/'));
      }
      for (const s of document.querySelectorAll('select')) if (getComputedStyle(s).backgroundImage === 'none') out.senzaFreccia += 1;
      for (const i of document.querySelectorAll('.formcell input')) if (i.type !== 'checkbox' && i.placeholder && [...i.parentElement.querySelectorAll('.unit')].some((u) => u.textContent.trim() === i.placeholder)) out.doppioni += 1;
      for (const c of document.querySelectorAll('input[type=checkbox]:not([role=switch])')) { const b = c.getBoundingClientRect(); if (b.width > 26 || b.height > 26) out.caselle.push(`${Math.round(b.width)}x${Math.round(b.height)}`); }
      for (const i of document.querySelectorAll('input:not([type=checkbox]), textarea, select')) { i.focus(); if (getComputedStyle(i).outlineStyle !== 'none') out.contorno.push(i.getAttribute('aria-label') || i.tagName); i.blur(); }
      return out;
    });
    if (r.vanno_a_capo.length) nota(`${nome}: etichette a capo: ${r.vanno_a_capo.join(' | ')}`);
    if (r.allineamento.length) nota(`${nome}: campi non allineati: ${r.allineamento.slice(0, 3).join(' | ')}`);
    if (r.senzaFreccia) nota(`${nome}: ${r.senzaFreccia} menu senza freccia`);
    if (r.doppioni) nota(`${nome}: segnaposto uguale all'unità`);
    if (r.caselle.length) nota(`${nome}: caselle di spunta fuori misura ${r.caselle[0]}`);
    if (r.contorno.length) nota(`${nome}: contorno del browser sui campi: ${[...new Set(r.contorno)].slice(0, 3).join(', ')}`);
  }

  // Contenuti fuori dallo schermo o tagliati: elementi che escono a destra o a sinistra senza un contenitore che li faccia scorrere,
  // testi tagliati in altezza nei controlli, ultimo contenuto della pagina coperto dalla barra delle schede.
  // (Usato dalla prova iPhone; i criteri di controlloLayout restano invariati.)
  async function controlloFuoriSchermo(page, nome) {
    const r = await page.evaluate(() => {
      const out = [];
      const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('.sr, svg, [inert][aria-hidden="true"]'); };
      const nom = (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} «${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 22)}»`;
      const W = document.documentElement.clientWidth;
      // chi ha un antenato che ritaglia o fa scorrere in orizzontale (carosello, grafico, titolo con puntini) è fuori scelta, non per errore
      const ritagliato = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') return true; } return false; };
      for (const el of document.querySelectorAll('#app *, #layer *')) {
        if (!vis(el)) continue;
        const b = el.getBoundingClientRect();
        if ((b.right > W + 1 || b.left < -1) && !ritagliato(el) && getComputedStyle(el).position !== 'fixed') out.push(`fuori dallo schermo (${Math.round(b.left)}–${Math.round(b.right)} su ${W}): ${nom(el)}`);
      }
      for (const el of document.querySelectorAll('.btn, button, .cell, .chip, .tab, .navbtn, .tag')) {
        if (!vis(el)) continue;
        const cs = getComputedStyle(el);
        if (cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 2 && !cs.webkitLineClamp?.match?.(/^[1-9]/)) out.push(`testo tagliato in altezza: ${nom(el)} (${el.scrollHeight} su ${el.clientHeight})`);
      }
      // dopo aver scorso fino in fondo, l'ultimo contenuto non deve restare sotto la barra delle schede
      const v = document.getElementById('view'); const tb = document.getElementById('tabbar');
      if (v && tb && vis(tb) && !document.querySelector('#layer .sheet')) {
        const prima = v.scrollTop; v.scrollTop = v.scrollHeight;
        const page = v.querySelector(':scope > .page'); const ultimi = page ? [...page.children].filter(vis) : [];
        const ultimo = ultimi[ultimi.length - 1];
        if (ultimo && ultimo.getBoundingClientRect().bottom > tb.getBoundingClientRect().top + 1) out.push(`ultimo contenuto sotto la barra delle schede: ${nom(ultimo)}`);
        v.scrollTop = prima;
      }
      return out;
    });
    for (const m of [...new Set(r)].slice(0, 6)) nota(`${nome}: ${m}`);
  }

  return { controlloLayout, controlloSpazi, controlloBarre, controlloModuli, controlloFuoriSchermo };
}

module.exports = { creaControlli };
