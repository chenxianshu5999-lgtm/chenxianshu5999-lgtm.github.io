// T3: a wish list for paid knowledge — books, courses, papers, subscriptions.
// Type a name and a price, it becomes an entry stamped with the time it was
// registered. Mark it bought and its price moves into the spent total (the
// time of purchase is stamped too), so the page can say how much goes to
// knowledge per month.
//
// The list is locked with a key (密钥). content/wishlist.json in the public
// repository holds only ciphertext: AES-GCM, with the key derived from the
// passphrase by PBKDF2 and a random salt. A device that has been given the key
// keeps the derived key and opens the list by itself from then on, until the
// key is changed (a new key comes with a new salt, so old devices lock again).
//
// Every change is kept in this browser at once, then encrypted and written to
// content/wishlist.json with the same GitHub token the Study Board and the
// admin use, so other devices see it.

(function () {
  const REPO = 'chenxianshu5999-lgtm/chenxianshu5999-lgtm.github.io';
  const PATH = 'content/wishlist.json';
  const BRANCH = 'main';
  const LOCAL = 'substanz-t3-ledger';
  const TOKEN = 'substanz-gh-token';
  const CUR = 'substanz-t3-currency';
  const CURRENCIES = ['CNY', 'JPY'];
  const DEVKEY = 'substanz-t3-key'; // { salt, raw } kept on a device that knows the key
  const ITER = 250000;

  // ---------- crypto ----------
  const enc = new TextEncoder(), dec = new TextDecoder();
  const toB64 = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
  const fromB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  async function derive(phrase, salt, iter) {
    const base = await crypto.subtle.importKey('raw', enc.encode(phrase.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 256));
  }
  const aes = (raw, use) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]);
  async function seal(raw, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(raw, 'encrypt'), enc.encode(JSON.stringify(obj))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    return toB64(out);
  }
  async function open(raw, data) {
    const b = fromB64(data);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await aes(raw, 'decrypt'), b.slice(12));
    return JSON.parse(dec.decode(pt));
  }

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
  // <input type="datetime-local"> speaks local time as YYYY-MM-DDTHH:MM.
  const toLocal = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fromLocal = (v) => { const t = new Date(v).getTime(); return Number.isFinite(t) ? t : 0; };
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
    const wrap = el('div', 'ledger');
    const head = el('div', 'view-head');
    head.append(el('p', 'lg-kicker', 'T3 — Wanted Readings'), el('h1', 'view-title', 'Desiderata'));
    head.append(el('p', 'view-lede', 'What I would pay to know. Each entry is dated when it is entered, and again when it is bought.'));
    wrap.append(head);
    const file = data.wishlist || {};
    if (!(window.crypto && crypto.subtle)) { wrap.append(el('p', 'lg-msg', 'This browser cannot open locked pages.')); return wrap; }
    const gate = el('div', 'lg-gate');
    wrap.append(gate);

    const dk = read(DEVKEY);
    if (file.data && dk && dk.salt === file.salt) {
      open(fromB64(dk.raw), file.data).then(
        (plain) => { gate.remove(); ledger(wrap, file, clean(plain), dk); },
        () => lockScreen(),
      );
    } else if (file.data) lockScreen();
    else setScreen();
    return wrap;

    // The list is locked: ask for the key once on this device.
    function lockScreen() {
      gate.replaceChildren();
      const f = el('form', 'lg-form lg-lock');
      const i = el('input', 'lg-in lg-in-name'); i.type = 'password'; i.autocomplete = 'off'; i.placeholder = 'Key'; i.setAttribute('aria-label', 'Key');
      const b = el('button', 'lg-btn', 'Open'); b.type = 'submit';
      const m = el('p', 'lg-msg', 'Enter the key once. This device will remember it until the key is changed.');
      f.append(i, b); gate.append(f, m);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!i.value) return;
        m.textContent = 'Opening…';
        try {
          const raw = await derive(i.value, fromB64(file.salt), +file.iter || ITER);
          const plain = await open(raw, file.data);
          const key = { salt: file.salt, iter: +file.iter || ITER, raw: toB64(raw) };
          write(DEVKEY, key);
          gate.remove();
          ledger(wrap, file, clean(plain), key);
        } catch { m.textContent = 'Wrong key.'; i.select(); }
      });
      setTimeout(() => i.focus(), 0);
    }

    // Nothing locked yet: choose the key. Anything already on the list (from
    // before it was locked, or kept in this browser) is carried over.
    function setScreen() {
      gate.replaceChildren();
      const f = el('form', 'lg-form lg-lock');
      const a = el('input', 'lg-in lg-in-name'); a.type = 'password'; a.autocomplete = 'new-password'; a.placeholder = 'Choose a key'; a.setAttribute('aria-label', 'Choose a key');
      const c = el('input', 'lg-in lg-in-name'); c.type = 'password'; c.autocomplete = 'new-password'; c.placeholder = 'Once more'; c.setAttribute('aria-label', 'Repeat the key');
      const b = el('button', 'lg-btn', 'Lock'); b.type = 'submit';
      const m = el('p', 'lg-msg', 'Choose a key for this list. Only the encrypted list is published; every device asks for the key once.');
      f.append(a, c, b); gate.append(f, m);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!a.value) { a.focus(); return; }
        if (a.value !== c.value) { m.textContent = 'The two keys differ.'; c.select(); return; }
        m.textContent = 'Locking…';
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const raw = await derive(a.value, salt, ITER);
        const key = { salt: toB64(salt), iter: ITER, raw: toB64(raw) };
        write(DEVKEY, key);
        const local = read(LOCAL);
        const start = clean({ items: [...clean(file).items, ...(local ? clean(local).items : [])].filter((x, n, all) => all.findIndex((y) => y.id === x.id) === n), updated: 0 });
        gate.remove();
        ledger(wrap, {}, start, key, true);
      });
      setTimeout(() => a.focus(), 0);
    }
  }

  function ledger(wrap, file, site, key, fresh) {
    const local = read(LOCAL);
    const lc = local && clean(local);
    let book = clean(lc && lc.updated > site.updated && file.salt === key.salt ? lc : site);
    if (fresh) book.updated = Date.now();
    let tab = 'all';
    let confirmId = null;
    let pushTimer = 0;
    let pushing = false;
    let later = false; // the visitor said 'Later' to the token prompt this visit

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
    const add = el('button', 'lg-btn', 'Add'); add.type = 'submit';
    // When it was entered: now, unless changed by hand (for things bought or
    // wanted before this list existed). Untouched, it keeps following the clock.
    const when = el('input', 'lg-in lg-in-when'); when.type = 'datetime-local'; when.setAttribute('aria-label', 'Entered at');
    let whenTouched = false;
    const tick = () => { if (!whenTouched) when.value = toLocal(Date.now()); };
    tick();
    const clock = setInterval(() => { if (form.dataset.placed && !form.isConnected) { clearInterval(clock); return; } tick(); }, 20000);
    when.addEventListener('input', () => { whenTouched = true; });
    const nowBtn = el('button', 'lg-link lg-now', 'now'); nowBtn.type = 'button'; nowBtn.title = 'Back to the current time';
    nowBtn.addEventListener('click', () => { whenTouched = false; tick(); });
    const whenBox = el('label', 'lg-when');
    whenBox.append(el('span', 'lg-when-l', 'Entered'), when, nowBtn);
    form.append(name, price, cur, whenBox, add);
    requestAnimationFrame(() => { form.dataset.placed = '1'; });
    const msg = el('p', 'lg-msg');
    wrap.append(form, msg);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const n = name.value.trim();
      const p = parseFloat(price.value.replace(/[,，\s¥￥]/g, ''));
      if (!n) { name.focus(); return; }
      if (!(p >= 0)) { price.focus(); say('Price must be a number.'); return; }
      const no = book.items.reduce((m, i) => Math.max(m, i.no), 0) + 1;
      book.items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), no, name: n, price: p, currency: cur.value, added: whenTouched ? (fromLocal(when.value) || Date.now()) : Date.now(), bought: 0 });
      name.value = ''; price.value = ''; whenTouched = false; tick(); name.focus();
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
      const text = JSON.stringify({ v: 1, salt: key.salt, iter: key.iter || ITER, updated: out.updated, data: await seal(fromB64(key.raw), out) }, null, 2) + '\n';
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
      const cell = (label, lines, note, hero) => {
        const c = el('div', hero ? 'lg-cell lg-hero' : 'lg-cell');
        c.append(el('span', 'lg-label', label));
        for (const l of lines) c.append(el('span', 'lg-figure', l));
        if (note) c.append(el('span', 'lg-note', note));
        summary.append(c);
      };
      cell('Spent', sumText(sums(bought, (i) => i.price)), `${bought.length} bought`, true);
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
      const rows = (tab === 'bought' ? bought : tab === 'wanted' ? wanted : all).slice().sort((a, b) => (b.added - a.added) || (b.no - a.no));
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
        // Either date can be corrected: tap it and pick another.
        const meta = el('span', 'lg-meta');
        const dateBtn = (label, field) => {
          const b = el('button', 'lg-date', `${label} ${stamp(i[field])}`); b.type = 'button'; b.title = 'Change this time';
          b.addEventListener('click', () => {
            const inp = el('input', 'lg-in lg-date-in'); inp.type = 'datetime-local'; inp.value = toLocal(i[field]);
            const done = () => { const t = fromLocal(inp.value); if (t && t !== i[field]) { i[field] = t; commit(); } else draw(); };
            inp.addEventListener('change', done);
            inp.addEventListener('blur', done);
            inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') draw(); });
            b.replaceWith(inp); inp.focus();
          });
          return b;
        };
        meta.append(dateBtn('Entered', 'added'));
        if (i.bought) meta.append(el('span', '', ' · '), dateBtn('Bought', 'bought'));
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

    // Change the key: a new salt, so every other device locks until given the new key.
    const keyLine = el('p', 'lg-sync');
    const ck = el('button', 'lg-link', 'Change key'); ck.type = 'button';
    keyLine.append(ck);
    wrap.append(keyLine);
    ck.addEventListener('click', () => {
      keyLine.replaceChildren();
      const f = el('form', 'lg-token');
      const a = el('input', 'lg-in'); a.type = 'password'; a.autocomplete = 'new-password'; a.placeholder = 'New key';
      const c = el('input', 'lg-in'); c.type = 'password'; c.autocomplete = 'new-password'; c.placeholder = 'Once more';
      const ok = el('button', 'lg-btn', 'Change'); ok.type = 'submit';
      const no = el('button', 'lg-link', 'Cancel'); no.type = 'button';
      const m = el('span', '');
      f.append(a, c, ok, no, m); keyLine.append(f);
      no.addEventListener('click', () => { keyLine.replaceChildren(ck); });
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!a.value) return;
        if (a.value !== c.value) { m.textContent = 'The two keys differ.'; return; }
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const raw = await derive(a.value, salt, ITER);
        key = { salt: toB64(salt), iter: ITER, raw: toB64(raw) };
        write(DEVKEY, key);
        keyLine.replaceChildren(ck);
        commit();
      });
      a.focus();
    });

    draw();
    if (fresh) commit();
  }

  window.T3Ledger = { render };
})();
