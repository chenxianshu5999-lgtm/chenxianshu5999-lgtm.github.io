// T3: a wish list for paid knowledge — books, courses, papers, subscriptions.
// Type a name and a price, it becomes an entry stamped with the time it was
// registered. Mark it bought and its price moves into the spent total (the
// time of purchase is stamped too), so the page can say how much goes to
// knowledge per month.
//
// Every change is kept in this browser at once, then written to
// content/wishlist.json in the site's GitHub repository with the same token
// the Study Board and the admin use, so other devices see it. Without a token
// it stays in this browser until one is given.

(function () {
  const REPO = 'chenxianshu5999-lgtm/chenxianshu5999-lgtm.github.io';
  const PATH = 'content/wishlist.json';
  const BRANCH = 'main';
  const LOCAL = 'substanz-t3-ledger';
  const TOKEN = 'substanz-gh-token';
  const CUR = 'substanz-t3-currency';
  const CURRENCIES = ['CNY', 'JPY'];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
  const clean = (b) => ({
    items: (b && b.items || []).filter((i) => i && i.id).map((i) => ({
      id: String(i.id), no: +i.no || 0, name: String(i.name || ''), price: +i.price || 0,
      currency: CURRENCIES.includes(i.currency) ? i.currency : 'CNY',
      added: +i.added || 0, bought: +i.bought || 0,
    })),
    updated: +(b && b.updated) || 0,
  });
  function token() {
    try {
      const u = JSON.parse(localStorage.getItem('sveltia-cms.user') || 'null');
      if (u && u.token) return u.token;
    } catch { /* ignore */ }
    return localStorage.getItem(TOKEN) || '';
  }

  const pad = (n) => String(n).padStart(2, '0');
  const stamp = (t) => { const d = new Date(t); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const monthKey = (t) => { const d = new Date(t); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}`; };
  const money = (v, c) => `${c} ${v.toLocaleString('en-US', { maximumFractionDigits: c === 'JPY' ? 0 : 2 })}`;
  const sums = (list, pick) => {
    const s = {};
    for (const i of list) s[i.currency] = (s[i.currency] || 0) + pick(i);
    return s;
  };
  const sumText = (s) => {
    const keys = CURRENCIES.filter((c) => s[c]);
    return keys.length ? keys.map((c) => money(s[c], c)) : [money(0, 'CNY')];
  };

  function render(data) {
    const site = clean(data.wishlist);
    const local = read(LOCAL);
    let book = clean(local && clean(local).updated >= site.updated ? local : site);
    let tab = 'all';
    let confirmId = null;
    let pushTimer = 0;
    let pushing = false;
    let later = false; // the visitor said 'Later' to the token prompt this visit

    const wrap = el('div', 'ledger');
    const head = el('div', 'view-head');
    head.append(el('p', 'lg-kicker', 'T3 · Acquisitions Register'), el('h1', 'view-title', 'Paid Knowledge'));
    head.append(el('p', 'view-lede', 'A register of what I would pay to know. Each entry is stamped when it is entered, and again when it is bought.'));
    wrap.append(head);

    // ---------- summary ----------
    const summary = el('div', 'lg-summary');
    wrap.append(summary);

    // ---------- entry form ----------
    const form = el('form', 'lg-form');
    const name = el('input', 'lg-in lg-in-name'); name.placeholder = 'Title (book, course, paper…)'; name.setAttribute('aria-label', 'Title');
    const price = el('input', 'lg-in lg-in-price'); price.placeholder = 'Price'; price.inputMode = 'decimal'; price.setAttribute('aria-label', 'Price');
    const cur = el('select', 'lg-in lg-in-cur'); cur.setAttribute('aria-label', 'Currency');
    for (const c of CURRENCIES) cur.append(new Option(c, c));
    cur.value = read(CUR) || 'CNY';
    cur.addEventListener('change', () => write(CUR, cur.value));
    const add = el('button', 'lg-btn', 'Enter'); add.type = 'submit';
    form.append(name, price, cur, add);
    const msg = el('p', 'lg-msg');
    wrap.append(form, msg);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const n = name.value.trim();
      const p = parseFloat(price.value.replace(/[,，\s¥￥]/g, ''));
      if (!n) { name.focus(); return; }
      if (!(p >= 0)) { price.focus(); say('Price must be a number.'); return; }
      const no = book.items.reduce((m, i) => Math.max(m, i.no), 0) + 1;
      book.items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), no, name: n, price: p, currency: cur.value, added: Date.now(), bought: 0 });
      name.value = ''; price.value = ''; name.focus();
      if (tab === 'bought') tab = 'all';
      commit();
    });

    // ---------- tabs ----------
    const tabs = el('div', 'lg-tabs');
    tabs.setAttribute('role', 'tablist');
    const list = el('ol', 'lg-list');
    wrap.append(tabs, list);

    // ---------- months ----------
    const months = el('section', 'lg-months');
    wrap.append(months);

    function say(t, keep) {
      msg.textContent = t || '';
      clearTimeout(say.t);
      if (t && !keep) say.t = setTimeout(() => { msg.textContent = ''; drawSync(); }, 5000);
    }

    function commit() {
      book.updated = Date.now();
      write(LOCAL, book);
      draw();
      clearTimeout(pushTimer);
      if (!token() && later) { drawSync(); return; }
      pushTimer = setTimeout(push, 1500);
    }

    // ---------- sync ----------
    const syncLine = el('p', 'lg-sync');
    wrap.append(syncLine);
    function drawSync(text) {
      syncLine.replaceChildren();
      if (text) { syncLine.textContent = text; return; }
      if (book.updated <= site.updated) { syncLine.textContent = book.items.length ? 'Synced.' : ''; return; }
      syncLine.append(el('span', '', 'Saved in this browser, not yet synced. '));
      const b = el('button', 'lg-link', 'Sync now'); b.type = 'button';
      b.addEventListener('click', push);
      syncLine.append(b);
    }
    async function push() {
      if (pushing) return;
      const t = token();
      if (!t) { askToken(); return; }
      pushing = true;
      drawSync('Syncing…');
      const out = { items: book.items, updated: book.updated };
      const text = JSON.stringify(out, null, 2) + '\n';
      const api = `https://api.github.com/repos/${REPO}/contents/${PATH}`;
      const hdr = { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json' };
      try {
        const now = await fetch(`${api}?ref=${BRANCH}&t=${Date.now()}`, { headers: hdr, cache: 'no-store' });
        if (now.status === 401) { localStorage.removeItem(TOKEN); pushing = false; askToken('That token was not accepted. Paste a new one:'); return; }
        const sha = now.ok ? (await now.json()).sha : undefined;
        const res = await fetch(api, {
          method: 'PUT', headers: hdr,
          body: JSON.stringify({ message: 'T3 ledger update', content: btoa(unescape(encodeURIComponent(text))), branch: BRANCH, ...(sha ? { sha } : {}) }),
        });
        if (!res.ok) throw new Error(String(res.status));
        site.items = JSON.parse(JSON.stringify(out.items)); site.updated = out.updated;
        drawSync();
      } catch (e) {
        drawSync(`Could not sync (${e.message}). Everything is still kept in this browser.`);
        setTimeout(() => drawSync(), 8000);
      }
      pushing = false;
      if (book.updated > site.updated) { clearTimeout(pushTimer); pushTimer = setTimeout(push, 1500); }
    }
    function askToken(prompt) {
      syncLine.replaceChildren();
      const f = el('form', 'lg-token');
      f.append(el('span', '', prompt || 'To sync across devices, paste a GitHub token with write access to the site (the same one the Study Board uses):'));
      const i = el('input', 'lg-in'); i.type = 'password'; i.autocomplete = 'off';
      const ok = el('button', 'lg-btn', 'Sync'); ok.type = 'submit';
      const no = el('button', 'lg-link', 'Later'); no.type = 'button';
      no.addEventListener('click', () => { later = true; drawSync(); });
      f.append(i, ok, no);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!i.value.trim()) return;
        try { localStorage.setItem(TOKEN, i.value.trim()); } catch { /* ignore */ }
        push();
      });
      syncLine.append(f);
    }

    // ---------- drawing ----------
    function draw() {
      const all = book.items;
      const bought = all.filter((i) => i.bought);
      const wanted = all.filter((i) => !i.bought);

      // Summary: spent, still wanted, monthly average of what was spent.
      summary.replaceChildren();
      const cell = (label, lines, note) => {
        const c = el('div', 'lg-cell');
        c.append(el('span', 'lg-label', label));
        for (const l of lines) c.append(el('span', 'lg-figure', l));
        if (note) c.append(el('span', 'lg-note', note));
        summary.append(c);
      };
      cell('Spent', sumText(sums(bought, (i) => i.price)), `${bought.length} bought`);
      cell('Still wanted', sumText(sums(wanted, (i) => i.price)), `${wanted.length} waiting`);
      // Months counted from the first entry to now, so quiet months pull the average down.
      const first = all.reduce((m, i) => Math.min(m, i.added || Infinity), Infinity);
      let span = 1;
      if (first < Infinity) {
        const a = new Date(first), b = new Date();
        span = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
      }
      const avg = sums(bought, (i) => i.price / span);
      cell('Per month', sumText(avg), `over ${span} ${span === 1 ? 'month' : 'months'}`);

      // Tabs.
      tabs.replaceChildren();
      for (const [id, label, n] of [['all', 'All', all.length], ['wanted', 'Not bought', wanted.length], ['bought', 'Bought', bought.length]]) {
        const t = el('button', 'lg-tab'); t.type = 'button';
        t.setAttribute('role', 'tab');
        t.setAttribute('aria-selected', String(tab === id));
        t.append(el('span', '', label), el('span', 'lg-tab-n', String(n)));
        t.addEventListener('click', () => { tab = id; confirmId = null; draw(); });
        tabs.append(t);
      }

      // Entries: newest first.
      const rows = (tab === 'bought' ? bought : tab === 'wanted' ? wanted : all).slice().sort((a, b) => b.no - a.no);
      list.replaceChildren();
      if (!rows.length) {
        const e = el('li', 'lg-empty', all.length ? 'Nothing here.' : 'No entries yet. Enter a title and a price above.');
        list.append(e);
      }
      for (const i of rows) {
        const li = el('li', 'lg-item' + (i.bought ? ' is-bought' : ''));
        const no = el('span', 'lg-no', `No.${String(i.no).padStart(3, '0')}`);
        const body = el('div', 'lg-body');
        body.append(el('span', 'lg-name', i.name));
        const meta = el('span', 'lg-meta', `Entered ${stamp(i.added)}`);
        if (i.bought) meta.append(el('span', 'lg-meta-b', ` · Bought ${stamp(i.bought)}`));
        body.append(meta);
        const p = el('span', 'lg-price', money(i.price, i.currency));
        const acts = el('div', 'lg-acts');
        const mark = el('button', 'lg-mark', i.bought ? '● Bought' : '○ Mark bought'); mark.type = 'button';
        mark.title = i.bought ? 'Undo: back to not bought' : 'Mark as bought';
        mark.addEventListener('click', () => { i.bought = i.bought ? 0 : Date.now(); confirmId = null; commit(); });
        const del = el('button', 'lg-link lg-del', confirmId === i.id ? 'Remove?' : '×'); del.type = 'button';
        del.title = 'Remove entry';
        del.addEventListener('click', () => {
          if (confirmId === i.id) { book.items = book.items.filter((x) => x.id !== i.id); confirmId = null; commit(); return; }
          confirmId = i.id; draw();
        });
        acts.append(mark, del);
        li.append(no, body, p, acts);
        list.append(li);
      }

      // Spending by month (by the month of purchase).
      months.replaceChildren();
      if (bought.length) {
        months.append(el('h2', 'lg-h2', 'By month of purchase'));
        const by = new Map();
        for (const i of bought) {
          const k = monthKey(i.bought);
          if (!by.has(k)) by.set(k, []);
          by.get(k).push(i);
        }
        const keys = [...by.keys()].sort().reverse();
        const max = Math.max(...keys.map((k) => by.get(k).reduce((s, i) => s + (i.currency === 'JPY' ? i.price / 20 : i.price), 0)));
        const t = el('ul', 'lg-mtable');
        for (const k of keys) {
          const items = by.get(k);
          const r = el('li', 'lg-mrow');
          const weight = items.reduce((s, i) => s + (i.currency === 'JPY' ? i.price / 20 : i.price), 0);
          const bar = el('span', 'lg-mbar'); bar.style.setProperty('--w', `${max ? (weight / max) * 100 : 0}%`);
          r.append(el('span', 'lg-mkey', k), bar, el('span', 'lg-mval', sumText(sums(items, (i) => i.price)).join(' + ')), el('span', 'lg-mn', `${items.length}`));
          t.append(r);
        }
        months.append(t);
      }
      drawSync();
    }

    draw();
    return wrap;
  }

  window.T3Ledger = { render };
})();
