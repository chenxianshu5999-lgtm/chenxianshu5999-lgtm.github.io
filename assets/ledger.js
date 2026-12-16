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
      added: +i.added || 0, bought: +i.bought || 0, img: i.img ? 1 : 0,
      ...(i.kind === 'fee' ? { kind: 'fee' } : {}),
    })),
    updated: +(b && b.updated) || 0,
    gone: [...new Set((b && b.gone || []).map(String))], // ids removed, so a merge does not bring them back
  });
  // Two copies of the list (this device's and the published one) become one:
  // every entry from either, the newer copy winning where both have it,
  // minus anything removed on either side.
  function merge(a, b) {
    const newer = a.updated >= b.updated ? a : b, older = newer === a ? b : a;
    const gone = new Set([...a.gone, ...b.gone]);
    const out = new Map();
    for (const i of older.items) if (!gone.has(i.id)) out.set(i.id, i);
    for (const i of newer.items) if (!gone.has(i.id)) out.set(i.id, i);
    const items = [...out.values()];
    // Entries made on two devices can share a number; renumber the later ones.
    const used = new Set();
    let top = items.reduce((m, i) => Math.max(m, i.no), 0);
    for (const i of items.slice().sort((x, y) => x.added - y.added)) { if (used.has(i.no)) i.no = ++top; used.add(i.no); }
    return { items, gone: [...gone], updated: newer.updated };
  }
  function token() {
    try {
      const u = JSON.parse(localStorage.getItem('sveltia-cms.user') || 'null');
      if (u && u.token) return u.token;
    } catch { /* ignore */ }
    return localStorage.getItem(TOKEN) || '';
  }

  // ---------- photos ----------
  // Each photo is a small JPEG, sealed with the same key and kept in its own
  // file, content/wishlist-img/<id>.txt, so the list itself stays small.
  const IMGDIR = 'content/wishlist-img';
  const IMGQ = 'substanz-t3-imgq'; // photos not yet uploaded: { id: sealed text, or null to delete }
  const VENDOR = 'assets/vendor/tesseract/';
  const loadScript = (src) => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = () => no(new Error('load')); document.head.append(sc); });
  async function readImage(file) {
    const bmp = await createImageBitmap(file);
    const draw = (max, type, q) => {
      const r = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      return type ? c.toDataURL(type, q) : c;
    };
    return { thumb: draw(520, 'image/jpeg', 0.78), big: draw(1800) };
  }
  // Text reading runs in the browser (Tesseract, Chinese + Japanese + English).
  // The reader is fetched from this site the first time a photo is used.
  // Two readers run side by side, one for Chinese and one for Japanese; the
  // Japanese reading is used when it finds kana, the Chinese one otherwise
  // (a single mixed reader turns Chinese characters into Japanese forms).
  let readers = null;
  async function readText(canvas, onStage) {
    if (!window.Tesseract) { onStage('first'); await loadScript(VENDOR + 'tesseract.min.js'); }
    if (!readers) {
      onStage('first');
      const base = new URL(VENDOR, location.href).href;
      const opt = { workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', gzip: true };
      readers = Promise.all([Tesseract.createWorker(['chi_sim', 'eng'], 1, opt), Tesseract.createWorker(['jpn', 'eng'], 1, opt)]);
      readers.catch(() => { readers = null; });
    }
    const [zhR, jaR] = await readers;
    onStage('read');
    const [zh, ja] = await Promise.all([zhR.recognize(canvas), jaR.recognize(canvas)]);
    const kana = (ja.data.text.match(/[\u3040-\u30ff]/g) || []).length;
    return { text: kana >= 4 ? ja.data.text : zh.data.text, ja: kana >= 4 };
  }
  // A guess at the title and price from the text of a shop screenshot.
  const CJK = '\u3040-\u30ff\u3400-\u9fff\uff00-\uffef';
  const UI = /购物车|加入|立即购买|运费|快递|月销|已售|评价|店铺|收藏|优惠|领券|券后|客服|分享|发货|包邮|カート|送料|ポイント|レビュー|在庫|お届け|購入|評価|配送|Amazon|返品/;
  function guess(read) {
    const raw = read.text;
    const join = new RegExp(`([${CJK}])\\s+(?=[${CJK}])`, 'g');
    const lines = raw.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').replace(join, '$1').trim()).filter(Boolean);
    const kana = read.ja;
    let price = '', currency = '';
    for (const l of lines) {
      // The yen/yuan sign is often read as a backslash or a Y.
      let m = l.match(/(?:[¥￥\\]|\bY)\s*(\d[\d,]*(?:\.\d{1,2})?)/);
      if (m) { price = m[1].replace(/,/g, ''); currency = kana ? 'JPY' : 'CNY'; break; }
      m = l.match(/([\d,]{2,})\s*円/);
      if (m) { price = m[1].replace(/,/g, ''); currency = 'JPY'; break; }
    }
    if (!price) { const l = lines.find((x) => /^\D{0,2}\d{1,6}\.\d{2}\b/.test(x)); if (l) price = l.match(/\d{1,6}\.\d{2}/)[0]; }
    let name = '', best = 0;
    for (const l of lines) {
      if (UI.test(l) || /[¥￥円]|^\D{0,2}\d/.test(l)) continue;
      const letters = (l.match(new RegExp(`[${CJK}A-Za-z]`, 'g')) || []).length;
      if (letters < 4 || letters / l.length < 0.5) continue;
      const score = Math.min(letters, 60);
      if (score > best) { best = score; name = l; }
    }
    return { name: name.slice(0, 80), price, currency };
  }

  // ---------- play ----------
  // Rough common scale for drawing only (never for totals): 1 CNY ≈ 20 JPY.
  const weightOf = (i) => (i.currency === 'JPY' ? i.price / 20 : i.price);
  const SPINES = ['#1f3c66', '#8a3b2e', '#2f5d50', '#b08a3e', '#5b4a72', '#3d6f8f', '#7a5c45', '#9c4f63', '#23262b', '#4f6b3a'];
  const hash = (t) => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Count a figure like "CNY 1,234" up from the last value shown in that place.
  function countUp(node, text, from) {
    const m = text.match(/^([A-Z]{3} )([\d,.]+)$/);
    if (!m || reduceMotion()) { node.textContent = text; return; }
    const to = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length;
    if (!(from >= 0) || from === to) { node.textContent = text; return; }
    const t0 = performance.now(), dur = 700;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      const v = from + (to - from) * e;
      node.textContent = m[1] + v.toLocaleString('en-US', { minimumFractionDigits: k < 1 ? 0 : dec, maximumFractionDigits: k < 1 ? 0 : dec });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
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
    // Ask the browser to keep this site's storage (the remembered key) instead of clearing it under pressure.
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { /* ignore */ }
    if (file.data && dk && dk.salt === file.salt) {
      open(fromB64(dk.raw), file.data).then(
        (plain) => { gate.remove(); ledger(wrap, file, clean(plain), dk); },
        () => lockScreen(),
      );
    } else if (file.data) lockScreen();
    // Nothing published yet, but this device already chose a key (it has not
    // synced, or the host has not caught up): open with what is kept here.
    else if (dk && read(LOCAL)) { gate.remove(); ledger(wrap, {}, clean(read(LOCAL)), dk, true); }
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
          const prev = read(DEVKEY);
          write(DEVKEY, key);
          gate.remove();
          ledger(wrap, file, clean(plain), key, false, prev, i.value);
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

  function ledger(wrap, file, site, key, fresh, prevKey, phrase) {
    const local = read(LOCAL);
    const lc = local && clean(local);
    let book = clean(lc ? merge(clean(lc), clean(site)) : site);
    // If this device holds entries the published copy lacks (made before it
    // could sync), the merged list is newer and goes out at the next sync.
    const sameAs = (x, y) => JSON.stringify(x.items.map((i) => i.id).sort()) === JSON.stringify(y.items.map((i) => i.id).sort());
    if (lc && !sameAs(book, site)) book.updated = Date.now();
    if (fresh) book.updated = Date.now();
    let tab = 'all';
    let confirmId = null;
    let pushTimer = 0;
    let pushing = false;
    let later = !!read('substanz-t3-later'); // 'Later' to the token prompt: don't ask again on this device
    const imgCache = new Map(); // id -> data URL, this visit
    const queue = read(IMGQ) || {};
    // Photos waiting to upload may have been sealed with this device's earlier
    // key; seal them again with the current one before they go out.
    // Which salt each waiting photo was sealed under, so that the key just
    // typed can open it again even if this device has changed keys since.
    const qsalt = read(IMGQ + '-salt') || {};
    // Photos that no key at hand could open are set aside, never thrown away.
    const stuck = read(IMGQ + '-stuck') || {};
    const resealing = (async () => {
      const tries = async (t, salt) => {
        try { return await open(fromB64(key.raw), t); } catch { /* not this key */ }
        try { if (prevKey) return await open(fromB64(prevKey.raw), t); } catch { /* nor that one */ }
        try { if (phrase && salt) return await open(await derive(phrase, fromB64(salt), ITER), t); } catch { /* nor the typed key under its old salt */ }
        return null;
      };
      for (const [id, t] of [...Object.entries(queue), ...Object.entries(stuck)]) {
        if (!t) continue;
        const v = await tries(t, qsalt[id]);
        if (v) { queue[id] = await seal(fromB64(key.raw), v); qsalt[id] = key.salt; delete stuck[id]; imgCache.set(id, v.d); }
        else { stuck[id] = t; delete queue[id]; }
      }
      write(IMGQ, queue); write(IMGQ + '-salt', qsalt); write(IMGQ + '-stuck', stuck);
      if (imgCache.size) draw();
    })();
    const saveQ = () => write(IMGQ, queue);
    async function getImg(id, k = key) {
      if (imgCache.has(id) && k === key) return imgCache.get(id);
      try {
        let text = queue[id];
        if (!text) {
          // The site itself takes a minute or two to publish a new photo, so
          // fall back to the repository's raw copy, then to the GitHub API.
          const srcs = [
            () => fetch(`${IMGDIR}/${id}.txt?t=${book.updated}`, { cache: 'no-cache' }),
            () => fetch(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/${IMGDIR}/${id}.txt?t=${Date.now()}`, { cache: 'no-store' }),
            async () => { await sharedReady; return tok() ? fetch(`https://api.github.com/repos/${REPO}/contents/${IMGDIR}/${id}.txt?ref=${BRANCH}`, { headers: { Authorization: `Bearer ${tok()}`, Accept: 'application/vnd.github.raw' }, cache: 'no-store' }) : { ok: false }; },
          ];
          for (const go of srcs) {
            try { const r = await go(); if (r.ok) { text = (await r.text()).trim(); if (text) break; } } catch { /* next */ }
          }
          if (!text) return null;
        }
        const d = (await open(fromB64(k.raw), text)).d;
        if (k === key) imgCache.set(id, d);
        return d;
      } catch { return null; }
    }
    async function setImg(id, d) { imgCache.set(id, d); queue[id] = await seal(fromB64(key.raw), { d }); qsalt[id] = key.salt; write(IMGQ + '-salt', qsalt); saveQ(); }
    function dropImg(id) { imgCache.delete(id); queue[id] = null; saveQ(); }
    // Editing for anyone with the key: a GitHub token sealed with the key and
    // kept inside the list itself (field tk). Opened only in memory, never stored.
    let sharedSealed = file.tk || '';
    let shared = '';
    const tok = () => token() || shared;
    let shareStopped = false;
    const sharedReady = sharedSealed ? open(fromB64(key.raw), sharedSealed).then((v) => { shared = (v && v.t) || ''; }, () => {}) : Promise.resolve();
    const pending = () => book.updated > site.updated || Object.keys(queue).length > 0;

    // ---------- summary ----------
    const summary = el('div', 'lg-summary');
    // The shelf: every entry as a book spine. Bought ones stand solid; wanted
    // ones are outlines of where they would go. Width follows the price.
    const shelf = el('section', 'lg-shelf');
    wrap.append(summary, shelf);
    const shown = new Map(); // figure label -> number last shown, for counting up
    let seen = null;         // ids drawn last time, to animate newcomers
    let justBought = null;   // id of the entry just marked bought, for the stamp

    // ---------- entry form ----------
    const form = el('form', 'lg-form');
    const name = el('input', 'lg-in lg-in-name'); name.placeholder = 'Title (book, course, paper…)'; name.setAttribute('aria-label', 'Title');
    // Photo: optional. Picking one shows it and reads the title and price off it.
    const pick = el('button', 'lg-pick'); pick.type = 'button'; pick.title = 'Add a photo (optional)'; pick.setAttribute('aria-label', 'Add a photo');
    const picker = el('input'); picker.type = 'file'; picker.accept = 'image/*'; picker.hidden = true;
    let formImg = null, auto = { name: '', price: '' }, readRun = 0;
    const paintPick = () => {
      pick.replaceChildren();
      pick.classList.toggle('has-img', !!formImg);
      if (formImg) { const im = el('img'); im.src = formImg; im.alt = ''; pick.append(im); }
      else pick.append(el('span', 'lg-pick-plus', '+'), el('span', 'lg-pick-l', 'Photo'));
    };
    paintPick();
    const unpick = el('button', 'lg-link lg-unpick', 'Remove photo'); unpick.type = 'button'; unpick.hidden = true;
    unpick.addEventListener('click', () => { formImg = null; readRun++; paintPick(); unpick.hidden = true; say(''); });
    pick.addEventListener('click', () => picker.click());
    picker.addEventListener('change', async () => {
      const f = picker.files[0]; picker.value = '';
      if (!f) return;
      const run = ++readRun;
      try {
        const { thumb, big } = await readImage(f);
        formImg = thumb; paintPick(); unpick.hidden = false;
        const text = await readText(big, (st) => { if (run === readRun) say(st === 'first' ? 'Loading the text reader (first time on this device, about 10 MB)…' : 'Reading the photo…', true); });
        if (run !== readRun) return;
        const g = guess(text);
        // Fill only what is empty, or what the last photo filled in.
        if (g.name && (!name.value.trim() || name.value === auto.name)) { name.value = g.name; auto.name = g.name; }
        if (g.price && (!price.value.trim() || price.value === auto.price)) { price.value = g.price; auto.price = g.price; }
        if (g.currency && g.price) cur.value = g.currency;
        say(g.name || g.price ? 'Read from the photo. Check the title and price.' : 'Could not read a title from this photo. Type it in.');
      } catch (e) {
        if (run === readRun) say(formImg ? 'Could not read the photo; the photo is kept. Type the title in.' : 'Could not open this image.');
      }
    });
    const row1 = el('div', 'lg-row1');
    row1.append(pick, picker, name);
    const price = el('input', 'lg-in lg-in-price'); price.placeholder = 'Price'; price.inputMode = 'decimal'; price.setAttribute('aria-label', 'Price');
    const cur = el('select', 'lg-in lg-in-cur'); cur.setAttribute('aria-label', 'Currency');
    for (const c of CURRENCIES) cur.append(new Option(c, c));
    cur.value = read(CUR) || 'CNY';
    cur.addEventListener('change', () => write(CUR, cur.value));
    // What the line is: a title to want, or a cost paid on the side (shipping,
    // customs, fees). A cost counts as spent at once and stays off the shelves.
    const kind = el('select', 'lg-in lg-in-cur lg-in-kind'); kind.setAttribute('aria-label', 'Kind');
    kind.append(new Option('Title', 'item'), new Option('Shipping / fee', 'fee'));
    const paintKind = () => { name.placeholder = kind.value === 'fee' ? 'What it was for (e.g. shipping for …)' : 'Title (book, course, paper…)'; whenL.textContent = kind.value === 'fee' ? 'Paid' : 'Entered'; };
    kind.addEventListener('change', () => paintKind());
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
    const whenL = el('span', 'lg-when-l', 'Entered');
    whenBox.append(whenL, when, nowBtn);
    form.append(row1, price, cur, kind, whenBox, add);
    paintKind();
    requestAnimationFrame(() => { form.dataset.placed = '1'; });
    const msg = el('p', 'lg-msg');
    const msgRow = el('div', 'lg-msgrow'); msgRow.append(msg, unpick);
    wrap.append(form, msgRow);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const n = name.value.trim();
      const p = parseFloat(price.value.replace(/[,，\s¥￥]/g, ''));
      if (!n) { name.focus(); return; }
      if (!(p >= 0)) { price.focus(); say('Price must be a number.'); return; }
      const no = book.items.reduce((m, i) => Math.max(m, i.no), 0) + 1;
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const at = whenTouched ? (fromLocal(when.value) || Date.now()) : Date.now();
      const isFee = kind.value === 'fee';
      book.items.push({ id, no, name: n, price: p, currency: cur.value, added: at, bought: isFee ? at : 0, img: formImg ? 1 : 0, ...(isFee ? { kind: 'fee' } : {}) });
      kind.value = 'item'; paintKind();
      if (formImg) setImg(id, formImg).then(() => { clearTimeout(pushTimer); pushTimer = setTimeout(push, 1500); });
      formImg = null; readRun++; auto = { name: '', price: '' }; paintPick(); unpick.hidden = true; say(''); cur.value = read(CUR) || 'CNY';
      name.value = ''; price.value = ''; whenTouched = false; tick(); name.focus();
      if (tab === 'bought' || tab === 'fees') tab = 'all';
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
      if (!tok() && later) { drawSync(); return; }
      pushTimer = setTimeout(push, 1500);
    }

    // ---------- sync ----------
    const syncLine = el('p', 'lg-sync');
    wrap.append(syncLine);
    function drawSync(text) {
      syncLine.replaceChildren();
      if (text) { syncLine.textContent = text; return; }
      if (!pending()) { syncLine.textContent = book.items.length ? 'Synced.' : ''; return; }
      syncLine.append(el('span', '', 'Saved in this browser, not yet synced. '));
      const b = el('button', 'lg-link', 'Sync now'); b.type = 'button';
      b.addEventListener('click', push);
      syncLine.append(b);
    }
    function refused(t) {
      pushing = false;
      if (t === shared && !token()) { shared = ''; drawSync('The shared editing token no longer works. Set a new one with “Share editing” below.'); return; }
      localStorage.removeItem(TOKEN); askToken('That token was not accepted. Paste a new one:');
    }
    async function push() {
      if (pushing) return;
      await resealing;
      await sharedReady;
      const t = tok();
      if (!t) { askToken(); return; }
      pushing = true;
      drawSync('Syncing…');
      const api = `https://api.github.com/repos/${REPO}/contents/${PATH}`;
      const hdr = { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json' };
      try {
        // Photos first, so the list never points at a photo that is not there yet.
        for (const [id, sealed] of Object.entries(queue)) {
          const ia = `https://api.github.com/repos/${REPO}/contents/${IMGDIR}/${id}.txt`;
          const ic = await fetch(`${ia}?ref=${BRANCH}&t=${Date.now()}`, { headers: hdr, cache: 'no-store' });
          if (ic.status === 401) { refused(t); return; }
          const isha = ic.ok ? (await ic.json()).sha : undefined;
          let r = { ok: true };
          if (sealed === null) {
            if (isha) r = await fetch(ia, { method: 'DELETE', headers: hdr, body: JSON.stringify({ message: 'T3 photo removed', sha: isha, branch: BRANCH }) });
          } else {
            r = await fetch(ia, { method: 'PUT', headers: hdr, body: JSON.stringify({ message: 'T3 photo', content: btoa(sealed), branch: BRANCH, ...(isha ? { sha: isha } : {}) }) });
          }
          if (!r.ok) throw new Error(String(r.status));
          if (queue[id] === sealed) { delete queue[id]; saveQ(); }
        }
        const now = await fetch(`${api}?ref=${BRANCH}&t=${Date.now()}`, { headers: hdr, cache: 'no-store' });
        if (now.status === 401) { refused(t); return; }
        const cur = now.ok ? await now.json() : null;
        const sha = cur ? cur.sha : undefined;
        // What is published right now may hold changes from another device:
        // fold them in first. If it was locked with a different key, stop
        // rather than overwrite it.
        let remote = null;
        try { remote = cur && cur.content ? JSON.parse(decodeURIComponent(escape(atob(cur.content.replace(/\n/g, ''))))) : null; } catch { remote = null; }
        if (remote && remote.data && remote.salt !== key.salt) {
          pushing = false;
          drawSync('The list was locked again with a different key on another device. Reload this page and enter that key; nothing here is lost.');
          return;
        }
        if (remote && remote.data && +remote.updated !== site.updated) {
          const theirs = clean(await open(fromB64(key.raw), remote.data));
          const mixed = clean(merge(clean(book), theirs));
          if (!sameAs(mixed, book) || mixed.gone.length !== book.gone.length) { mixed.updated = Math.max(Date.now(), book.updated); book = mixed; write(LOCAL, book); draw(); }
          if (remote.tk && !sharedSealed && !shareStopped) sharedSealed = remote.tk;
        }
        const out = { items: book.items, gone: book.gone, updated: book.updated };
        const text = JSON.stringify({ v: 1, salt: key.salt, iter: key.iter || ITER, updated: out.updated, data: await seal(fromB64(key.raw), out), ...(sharedSealed ? { tk: sharedSealed } : {}) }, null, 2) + '\n';
        const res = await fetch(api, {
          method: 'PUT', headers: hdr,
          body: JSON.stringify({ message: 'T3 ledger update', content: btoa(unescape(encodeURIComponent(text))), branch: BRANCH, ...(sha ? { sha } : {}) }),
        });
        if (!res.ok) throw new Error(String(res.status));
        site.items = JSON.parse(JSON.stringify(out.items)); site.gone = out.gone.slice(); site.updated = out.updated;
        drawSync();
      } catch (e) {
        drawSync(`Could not sync (${e.message}). Everything is still kept in this browser.`);
        setTimeout(() => drawSync(), 8000);
      }
      pushing = false;
      if (pending() && !syncLine.textContent.startsWith('Could not')) { clearTimeout(pushTimer); pushTimer = setTimeout(push, 1500); }
    }
    function askToken(prompt) {
      syncLine.replaceChildren();
      const f = el('form', 'lg-token');
      f.append(el('span', '', prompt || 'To sync across devices, paste a GitHub token with write access to the site (the same one the Study Board uses):'));
      const i = el('input', 'lg-in'); i.type = 'password'; i.autocomplete = 'off';
      const ok = el('button', 'lg-btn', 'Sync'); ok.type = 'submit';
      const no = el('button', 'lg-link', 'Later'); no.type = 'button';
      no.addEventListener('click', () => { later = true; write('substanz-t3-later', true); drawSync(); });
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
      const isFee = (i) => i.kind === 'fee';
      const titles = all.filter((i) => !isFee(i));
      const fees = all.filter(isFee);
      const bought = titles.filter((i) => i.bought);
      const wanted = titles.filter((i) => !i.bought);
      const paid = bought.concat(fees); // everything that money went out on

      // Summary: spent, still wanted, monthly average of what was spent.
      summary.replaceChildren();
      const cell = (label, lines, note, hero) => {
        const c = el('div', hero ? 'lg-cell lg-hero' : 'lg-cell');
        c.append(el('span', 'lg-label', label));
        lines.forEach((l, n) => {
          const f = el('span', 'lg-figure');
          const k = `${label}:${n}`, prev = shown.has(k) ? shown.get(k) : 0;
          const num = parseFloat((l.match(/[\d,.]+$/) || ['0'])[0].replace(/,/g, ''));
          countUp(f, l, prev);
          shown.set(k, num);
          c.append(f);
        });
        if (note) c.append(el('span', 'lg-note', note));
        summary.append(c);
      };
      cell('Spent', sumText(sums(paid, (i) => i.price)), `${bought.length} bought` + (fees.length ? ` · incl. shipping & fees ${sumText(sums(fees, (i) => i.price)).join(' + ')}` : ''), true);
      // How the whole list splits between bought and still wanted (rough common scale).
      const wb = bought.reduce((t, i) => t + weightOf(i), 0), ww = wanted.reduce((t, i) => t + weightOf(i), 0);
      const ratio = el('div', 'lg-ratio');
      const rb = el('span', 'lg-ratio-b');
      ratio.append(rb);
      ratio.title = titles.length ? `${Math.round((wb / (wb + ww || 1)) * 100)}% of the list's value bought` : '';
      summary.firstChild.append(ratio);
      requestAnimationFrame(() => requestAnimationFrame(() => { rb.style.width = `${(wb / (wb + ww || 1)) * 100}%`; }));
      cell('Still wanted', sumText(sums(wanted, (i) => i.price)), `${wanted.length} waiting`);
      // Months counted from the first entry to now, so quiet months pull the average down.
      const first = all.reduce((m, i) => Math.min(m, i.added || Infinity), Infinity);
      let span = 1;
      if (first < Infinity) {
        const a = new Date(first), b = new Date();
        span = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
      }
      const avg = sums(paid, (i) => i.price / span);
      cell('Per month', sumText(avg), `over ${span} ${span === 1 ? 'month' : 'months'}`);

      // Shelves: what has been bought on one, what is still wanted on another.
      shelf.replaceChildren();
      if (titles.length) {
        const maxW = Math.max(1, ...titles.map(weightOf));
        const shelfOf = (items, label, kind) => {
          const box = el('div', `lg-shelf-unit is-${kind}`);
          box.append(el('p', 'lg-shelf-note', `${label} · ${items.length}`));
          const row = el('div', 'lg-shelf-row');
          if (!items.length) row.append(el('span', 'lg-shelf-empty', kind === 'bought' ? 'Nothing bought yet.' : 'Nothing left to want.'));
          items.forEach((i, n) => {
            const h = hash(i.id);
            const sp = el('button', 'lg-spine' + (i.bought ? ' is-bought' : ''));
            sp.type = 'button';
            sp.style.setProperty('--c', SPINES[h % SPINES.length]);
            sp.style.setProperty('--w', `${Math.round(30 + 34 * Math.sqrt(weightOf(i) / maxW))}px`);
            sp.style.setProperty('--h', `${150 + (h >>> 4) % 56}px`);
            sp.style.setProperty('--d', `${Math.min(n, 30) * 25}ms`);
            if (seen && !seen.has(i.id)) sp.classList.add('is-new');
            if (justBought === i.id) sp.classList.add('is-drop');
            sp.append(el('span', 'lg-spine-t', i.name));
            sp.title = `${i.name} — ${money(i.price, i.currency)}${i.bought ? ' (bought)' : ''}`;
            sp.addEventListener('click', () => {
              if (!list.querySelector(`[data-id="${i.id}"]`)) { tab = 'all'; draw(); }
              const t2 = list.querySelector(`[data-id="${i.id}"]`);
              if (t2) { t2.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' }); t2.classList.remove('is-flash'); void t2.offsetWidth; t2.classList.add('is-flash'); }
            });
            row.append(sp);
          });
          box.append(row, el('div', 'lg-shelf-board'));
          shelf.append(box);
        };
        shelfOf(bought.slice().sort((x, y) => x.bought - y.bought), 'On the shelf', 'bought');
        shelfOf(wanted.slice().sort((x, y) => x.added - y.added), 'Still wanted', 'wanted');
      }

      // Tabs.
      tabs.replaceChildren();
      if (tab === 'fees' && !fees.length) tab = 'all';
      const tabList = [['all', 'All', all.length], ['wanted', 'Not bought', wanted.length], ['bought', 'Bought', bought.length]];
      if (fees.length) tabList.push(['fees', 'Shipping & fees', fees.length]);
      for (const [id, label, n] of tabList) {
        const t = el('button', 'lg-tab'); t.type = 'button';
        t.setAttribute('role', 'tab');
        t.setAttribute('aria-selected', String(tab === id));
        t.append(el('span', '', label), el('span', 'lg-tab-n', String(n)));
        t.addEventListener('click', () => { tab = id; confirmId = null; draw(); });
        tabs.append(t);
      }

      // Entries: newest first.
      const rows = (tab === 'bought' ? bought : tab === 'wanted' ? wanted : tab === 'fees' ? fees : all).slice().sort((a, b) => (b.added - a.added) || (b.no - a.no));
      list.replaceChildren();
      if (!rows.length) {
        const e = el('li', 'lg-empty', all.length ? 'Nothing here.' : 'No entries yet. Enter a title and a price above.');
        list.append(e);
      }
      for (const i of rows) {
        const li = el('li', 'lg-item' + (isFee(i) ? ' is-fee' : i.bought ? ' is-bought' : '') + (seen && !seen.has(i.id) ? ' is-new' : ''));
        li.dataset.id = i.id;
        li.style.setProperty('--c', SPINES[hash(i.id) % SPINES.length]);
        const noText = `No.${String(i.no).padStart(3, '0')}`;
        // The slot on the left: the photo if there is one, otherwise just the number.
        const no = el('button', 'lg-thumb' + (i.img ? ' has-img' : '')); no.type = 'button';
        no.title = i.img ? 'View photo' : 'Add a photo';
        no.append(el('span', 'lg-no', noText));
        let missing = false;
        if (i.img) getImg(i.id).then((d) => {
          // The entry says it has a photo but none can be found: say so, and let a tap add it again.
          if (!d) { missing = true; no.classList.add('is-missing'); no.title = 'Photo missing — tap to add it again'; no.replaceChildren(el('span', 'lg-pick-plus', '+'), el('span', 'lg-pick-l', 'Re-add')); return; }
          const im = el('img'); im.src = d; im.alt = ''; no.replaceChildren(im);
        });
        no.addEventListener('click', () => (i.img && !missing ? viewer(i) : choosePhoto(i)));
        const body = el('div', 'lg-body');
        body.append(el('span', 'lg-name', i.name));
        // Either date can be corrected: tap it and pick another.
        const meta = el('span', 'lg-meta');
        const dateBtn = (label, field) => {
          const b = el('button', 'lg-date', `${label} ${stamp(i[field])}`); b.type = 'button'; b.title = 'Change this time';
          b.addEventListener('click', () => {
            const inp = el('input', 'lg-in lg-date-in'); inp.type = 'datetime-local'; inp.value = toLocal(i[field]);
            const done = () => { const t = fromLocal(inp.value); if (t && t !== i[field]) { i[field] = t; if (isFee(i)) { i.added = t; i.bought = t; } commit(); } else draw(); };
            inp.addEventListener('change', done);
            inp.addEventListener('blur', done);
            inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') draw(); });
            b.replaceWith(inp); inp.focus();
          });
          return b;
        };
        if (i.img) meta.append(el('span', '', `${noText} · `));
        if (isFee(i)) meta.append(el('span', 'lg-fee-tag', 'Shipping / fee'), el('span', '', ' · '), dateBtn('Paid', 'bought'));
        else {
          meta.append(dateBtn('Entered', 'added'));
          if (i.bought) meta.append(el('span', '', ' · '), dateBtn('Bought', 'bought'));
        }
        body.append(meta);
        // The price can be corrected too: tap it, type the amount, Enter.
        const p = el('button', 'lg-price lg-price-btn', money(i.price, i.currency)); p.type = 'button'; p.title = 'Change the price';
        p.addEventListener('click', () => {
          const box = el('span', 'lg-price-edit');
          const inp = el('input', 'lg-in lg-price-in'); inp.inputMode = 'decimal'; inp.value = String(i.price); inp.setAttribute('aria-label', 'Price');
          const cs = el('select', 'lg-in lg-price-cur'); cs.setAttribute('aria-label', 'Currency');
          for (const c of CURRENCIES) cs.append(new Option(c, c));
          cs.value = i.currency;
          box.append(cs, inp);
          let over = false;
          const done = (keep) => {
            if (over) return; over = true;
            const v = parseFloat(inp.value.replace(/[,，\s¥￥]/g, ''));
            if (keep && v >= 0 && (v !== i.price || cs.value !== i.currency)) { i.price = v; i.currency = cs.value; commit(); } else draw();
          };
          // Leaving both fields saves; moving between them does not.
          const out = () => setTimeout(() => { if (!box.contains(document.activeElement)) done(true); }, 0);
          inp.addEventListener('blur', out); cs.addEventListener('blur', out);
          box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(true); } if (e.key === 'Escape') done(false); });
          p.replaceWith(box); inp.focus(); inp.select();
        });
        const acts = el('div', 'lg-acts');
        const mark = el('button', 'lg-mark', i.bought ? '● Bought' : '○ Mark bought'); mark.type = 'button';
        mark.title = i.bought ? 'Undo: back to not bought' : 'Mark as bought';
        mark.addEventListener('click', () => { i.bought = i.bought ? 0 : Date.now(); justBought = i.bought ? i.id : null; confirmId = null; commit(); });
        const del = el('button', 'lg-link lg-del', confirmId === i.id ? 'Remove?' : '×'); del.type = 'button';
        del.title = 'Remove entry';
        del.addEventListener('click', () => {
          if (confirmId === i.id) { if (i.img) dropImg(i.id); book.items = book.items.filter((x) => x.id !== i.id); book.gone.push(i.id); confirmId = null; commit(); return; }
          confirmId = i.id; draw();
        });
        if (isFee(i)) acts.append(del); else acts.append(mark, del);
        li.append(no, body, p, acts);
        // A library acquisition stamp on what has been bought.
        if (i.bought && !isFee(i)) {
          const d = new Date(i.bought);
          const st = el('span', 'lg-stamp' + (justBought === i.id ? ' is-new' : ''));
          st.append(el('span', 'lg-stamp-a', 'Acquired'), el('span', 'lg-stamp-d', `${d.getFullYear()}·${pad(d.getMonth() + 1)}·${pad(d.getDate())}`));
          st.style.setProperty('--r', `${-14 + (hash(i.id) % 9)}deg`);
          li.append(st);
        }
        list.append(li);
      }

      // Spending by month (by the month of purchase).
      months.replaceChildren();
      if (paid.length) {
        months.append(el('h2', 'lg-h2', 'By month of purchase'));
        const by = new Map();
        for (const i of paid) {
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
      seen = new Set(all.map((x) => x.id));
      justBought = null;
      drawSync();
    }

    // Change the key: a new salt, so every other device locks until given the new key.
    const keyLine = el('p', 'lg-sync');
    const ck = el('button', 'lg-link', 'Change key'); ck.type = 'button';
    const sh = el('button', 'lg-link', sharedSealed ? 'Editing shared with the key · stop' : 'Share editing'); sh.type = 'button';
    sh.title = 'Let anyone who enters the key also add and change entries, without a token of their own';
    keyLine.append(ck, el('span', '', '  ·  '), sh);
    const paintSh = () => { sh.textContent = sharedSealed ? 'Editing shared with the key · stop' : 'Share editing'; };
    sh.addEventListener('click', () => {
      if (sharedSealed) { sharedSealed = ''; shareStopped = true; if (!token()) shared = ''; paintSh(); commit(); return; }
      keyLine.replaceChildren();
      const f = el('form', 'lg-token');
      f.append(el('span', '', 'Paste a GitHub token that can write to this site only (a fine-grained token for this one repository, Contents: read and write). It is sealed with the key and travels with the list:'));
      const i = el('input', 'lg-in'); i.type = 'password'; i.autocomplete = 'off'; i.value = token();
      const ok = el('button', 'lg-btn', 'Share'); ok.type = 'submit';
      const no = el('button', 'lg-link', 'Cancel'); no.type = 'button';
      no.addEventListener('click', () => { keyLine.replaceChildren(ck, el('span', '', '  ·  '), sh); });
      f.append(i, ok, no); keyLine.append(f);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const v = i.value.trim();
        if (!v) return;
        shared = v; shareStopped = false; sharedSealed = await seal(fromB64(key.raw), { t: v });
        paintSh(); keyLine.replaceChildren(ck, el('span', '', '  ·  '), sh);
        commit();
      });
      i.focus();
    });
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
      no.addEventListener('click', () => { keyLine.replaceChildren(ck, el('span', '', '  ·  '), sh); });
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!a.value) return;
        if (a.value !== c.value) { m.textContent = 'The two keys differ.'; return; }
        m.textContent = 'Changing…';
        // Open every photo with the old key before switching, then seal them again.
        const photos = [];
        for (const it of book.items.filter((x) => x.img)) photos.push([it.id, await getImg(it.id)]);
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const raw = await derive(a.value, salt, ITER);
        key = { salt: toB64(salt), iter: ITER, raw: toB64(raw) };
        write(DEVKEY, key);
        for (const [id, d] of photos) if (d) await setImg(id, d);
        if (shared) sharedSealed = await seal(fromB64(key.raw), { t: shared });
        keyLine.replaceChildren(ck, el('span', '', '  ·  '), sh);
        commit();
      });
      a.focus();
    });

    // A photo for an entry that has none (or a new one in place of the old).
    function choosePhoto(i) {
      const f = el('input'); f.type = 'file'; f.accept = 'image/*';
      f.addEventListener('change', async () => {
        const fl = f.files[0];
        if (!fl) return;
        try { const { thumb } = await readImage(fl); await setImg(i.id, thumb); i.img = 1; commit(); }
        catch { say('Could not open this image.'); }
      });
      f.click();
    }
    // The photo, large, with the two things one might do to it.
    async function viewer(i) {
      const d = await getImg(i.id);
      const ov = el('div', 'lg-viewer');
      const box = el('div', 'lg-viewer-box');
      if (d) { const im = el('img'); im.src = d; im.alt = i.name; box.append(im); }
      else box.append(el('p', 'lg-msg', 'The photo is not available on this device yet.'));
      const bar = el('div', 'lg-viewer-bar');
      bar.append(el('span', 'lg-viewer-t', i.name));
      const rp = el('button', 'lg-link', 'Replace'); rp.type = 'button';
      rp.addEventListener('click', () => { ov.remove(); choosePhoto(i); });
      const rm = el('button', 'lg-link', 'Remove photo'); rm.type = 'button';
      rm.addEventListener('click', () => { dropImg(i.id); i.img = 0; ov.remove(); commit(); });
      const cl = el('button', 'lg-link', 'Close'); cl.type = 'button';
      cl.addEventListener('click', () => ov.remove());
      bar.append(rp, rm, cl);
      box.append(bar);
      ov.append(box);
      ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
      document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { ov.remove(); document.removeEventListener('keydown', esc); } });
      document.body.append(ov);
    }

    draw();
    if (fresh) commit();
    else if (pending()) pushTimer = setTimeout(push, 1500);
  }

  window.T3Ledger = { render };
})();
