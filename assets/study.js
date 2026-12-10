// 学习板: a board of study notes. Type a note in the box, it lands on the board
// as a card; drag cards anywhere, link them like a mind map, mark progress.
//
// Everyone sees the board published in content/study.json. Changes made here
// are kept in this browser first (a draft) and go live with Publish, which
// commits the file to the site's GitHub repository with the same token the
// admin (/admin/) uses. If this browser is not signed in to the admin, Publish
// asks for a GitHub token once and keeps it in this browser.

(function () {
  const REPO = 'chenxianshu5999-lgtm/chenxianshu5999-lgtm.github.io';
  const PATH = 'content/study.json';
  const BRANCH = 'main';
  const DRAFT = 'substanz-study-draft';
  const LAST = 'substanz-study-published'; // our own last publish, until the host catches up
  const TOKEN = 'substanz-gh-token';
  const ZOOM = 'substanz-study-zoom';
  const ZMIN = 0.3, ZMAX = 2;
  const MARKS = ['○', '◐', '●'];
  const STATES = ['To do', 'In progress', 'Done'];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
  const clean = (b) => ({
    cards: (b && b.cards || []).filter((c) => c && c.id).map((c) => ({ id: c.id, text: String(c.text || ''), x: Math.round(+c.x || 0), y: Math.round(+c.y || 0), state: +c.state || 0 })),
    links: (b && b.links || []).filter((l) => Array.isArray(l) && l.length === 2),
    updated: (b && b.updated) || 0,
  });

  function published(data) {
    const site = clean(data.study);
    const mine = read(LAST);
    return mine && mine.updated > site.updated ? clean(mine) : site;
  }

  function token() {
    try {
      const u = JSON.parse(localStorage.getItem('sveltia-cms.user') || 'null');
      if (u && u.token) return u.token;
    } catch { /* ignore */ }
    return localStorage.getItem(TOKEN) || '';
  }

  function render(data) {
    const base = published(data);
    const draft = read(DRAFT);
    let board = clean(draft || base);
    let selected = null;

    const wrap = el('div', 'study');
    const head = el('div', 'view-head');
    head.append(el('h1', 'view-title', 'Study Board'));
    wrap.append(head);

    // Input row.
    const form = el('form', 'study-form');
    const input = el('textarea', 'study-input');
    input.rows = 1;
    input.placeholder = 'New note (Enter to add)';
    input.setAttribute('aria-label', 'New note');
    const add = el('button', 'study-btn', 'Add');
    add.type = 'submit';
    form.append(input, add);

    // Status row: draft state, publish, discard.
    const bar = el('p', 'study-bar');

    const scroller = el('div', 'sb-wrap');
    const surface = el('div', 'sb-surface');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('sb-links');
    surface.append(svg);
    // The surface is scaled with a transform; the sizer gives the scroller the
    // scaled size to scroll over.
    const sizer = el('div', 'sb-sizer');
    sizer.append(surface);
    scroller.append(sizer);
    let zoom = Math.min(ZMAX, Math.max(ZMIN, +read(ZOOM) || 1));

    // Zoom controls: − / percentage (tap to reset) / +.
    const tools = el('div', 'sb-tools');
    const zOut = el('button', 'study-link sb-z', '−'); zOut.type = 'button'; zOut.setAttribute('aria-label', 'Zoom out');
    const zVal = el('button', 'study-link sb-zval', '100%'); zVal.type = 'button'; zVal.title = 'Back to 100%';
    const zIn = el('button', 'study-link sb-z', '+'); zIn.type = 'button'; zIn.setAttribute('aria-label', 'Zoom in');
    tools.append(zOut, zVal, zIn);
    wrap.append(tools);
    // The input sits under the board, where you are looking when you add.
    wrap.append(scroller, form, bar);
    const help = el('p', 'study-help', 'Drag a card to move it. Tap a card to select it; a new note goes next to the selected card and is linked to it. Double-tap to edit. Tap the circle to mark progress (○ to do, ◐ in progress, ● done). Drag the small dot on a card onto another card to link or unlink them. Zoom with − / +, a pinch, or Ctrl/⌘ + scroll; tap the percentage to go back to 100%. ⌘/Ctrl + Z undoes, ⌘/Ctrl + Shift + Z redoes.');
    wrap.append(help);

    const nodes = new Map();
    const byId = (id) => board.cards.find((c) => c.id === id);

    // Undo / redo: every saved change is a step (up to 200).
    const snap = () => JSON.stringify({ cards: board.cards, links: board.links });
    let hist = [snap()], hi = 0;
    function record() {
      const s2 = snap();
      if (s2 === hist[hi]) return;
      hist = hist.slice(0, hi + 1);
      hist.push(s2);
      if (hist.length > 200) hist.shift();
      hi = hist.length - 1;
    }
    function restore(i) {
      if (i < 0 || i >= hist.length) return;
      hi = i;
      const o = JSON.parse(hist[i]);
      board.cards = o.cards; board.links = o.links;
      selected = null;
      build();
      write(DRAFT, dirty() ? board : null);
      drawBar(); syncCount();
    }

    // ---------- saving ----------
    const dirty = () => JSON.stringify({ c: board.cards, l: board.links }) !== JSON.stringify({ c: base.cards, l: base.links });
    function save() {
      record();
      write(DRAFT, dirty() ? board : null);
      drawBar();
      syncCount();
    }
    // The menu count follows the notes on the board, drafts included.
    function syncCount() {
      const n = document.querySelector('a[data-view="study"] .nav-count');
      if (n) n.textContent = String(board.cards.length);
    }
    function drawBar(msg) {
      bar.replaceChildren();
      if (msg) { bar.append(el('span', 'study-msg', msg)); return; }
      if (!dirty()) { bar.append(el('span', 'study-msg', board.cards.length ? `${board.cards.length} ${board.cards.length === 1 ? 'note' : 'notes'}` : '')); return; }
      bar.append(el('span', 'study-msg', 'Unpublished changes (kept in this browser)'), el('span', 'study-sep', ' – '));
      const pub = el('button', 'study-link', 'Publish'); pub.type = 'button';
      pub.addEventListener('click', publish);
      const dis = el('button', 'study-link', 'Discard'); dis.type = 'button';
      dis.addEventListener('click', () => {
        board = clean(base); selected = null; write(DRAFT, null); build(); drawBar(); syncCount(); record();
      });
      bar.append(pub, el('span', 'study-sep', ' – '), dis);
    }
    async function publish() {
      let t = token();
      if (!t) { askToken(); return; }
      drawBar('Publishing…');
      const out = { cards: board.cards, links: board.links, updated: Date.now() };
      const text = JSON.stringify(out, null, 2) + '\n';
      const api = `https://api.github.com/repos/${REPO}/contents/${PATH}`;
      const hdr = { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json' };
      try {
        const cur = await fetch(`${api}?ref=${BRANCH}&t=${Date.now()}`, { headers: hdr, cache: 'no-store' });
        if (cur.status === 401) { localStorage.removeItem(TOKEN); askToken('That token was not accepted. Paste a new one:'); return; }
        const sha = cur.ok ? (await cur.json()).sha : undefined;
        const res = await fetch(api, {
          method: 'PUT', headers: hdr,
          body: JSON.stringify({ message: 'Study board update', content: btoa(unescape(encodeURIComponent(text))), branch: BRANCH, ...(sha ? { sha } : {}) }),
        });
        if (!res.ok) throw new Error(String(res.status));
        write(LAST, out); write(DRAFT, null);
        base.cards = JSON.parse(JSON.stringify(board.cards)); base.links = JSON.parse(JSON.stringify(board.links)); base.updated = out.updated;
        drawBar('Published. The public page updates within a minute or two.');
        syncCount();
        setTimeout(() => drawBar(), 6000);
      } catch (e) {
        drawBar(`Could not publish (${e.message}). Your changes are still kept in this browser.`);
        setTimeout(() => drawBar(), 8000);
      }
    }
    function askToken(prompt) {
      bar.replaceChildren();
      const f = el('form', 'study-token');
      f.append(el('span', 'study-msg', prompt || 'Paste a GitHub token with write access to the site (the same kind the admin uses):'));
      const i = el('input'); i.type = 'password'; i.autocomplete = 'off'; i.className = 'study-input study-input-token';
      const ok = el('button', 'study-btn', 'Publish'); ok.type = 'submit';
      const no = el('button', 'study-link', 'Cancel'); no.type = 'button';
      no.addEventListener('click', () => drawBar());
      f.append(i, ok, no);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!i.value.trim()) return;
        try { localStorage.setItem(TOKEN, i.value.trim()); } catch { /* ignore */ }
        publish();
      });
      bar.append(f);
      i.focus();
    }

    // ---------- drawing ----------
    function sizeBoard() {
      let w = 0, h = 0;
      for (const c of board.cards) {
        const n = nodes.get(c.id);
        w = Math.max(w, c.x + (n ? n.offsetWidth : 200));
        h = Math.max(h, c.y + (n ? n.offsetHeight : 60));
      }
      const bw = Math.max(scroller.clientWidth / zoom, w + 600), bh = Math.max(scroller.clientHeight / zoom, h + 400);
      surface.style.width = `${bw}px`; surface.style.height = `${bh}px`;
      surface.style.transform = `scale(${zoom})`;
      sizer.style.width = `${bw * zoom}px`; sizer.style.height = `${bh * zoom}px`;
      zVal.textContent = `${Math.round(zoom * 100)}%`;
    }
    function centre(c) {
      const n = nodes.get(c.id);
      return [c.x + (n ? n.offsetWidth / 2 : 0), c.y + (n ? n.offsetHeight / 2 : 0)];
    }
    function drawLinks() {
      svg.replaceChildren();
      svg.setAttribute('width', surface.offsetWidth); svg.setAttribute('height', surface.offsetHeight);
      for (const l of board.links) {
        const a = byId(l[0]), b = byId(l[1]);
        if (!a || !b) continue;
        const [x1, y1] = centre(a), [x2, y2] = centre(b);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x1); line.setAttribute('y1', y1); line.setAttribute('x2', x2); line.setAttribute('y2', y2);
        svg.append(line);
      }
      if (temp) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', temp[0]); line.setAttribute('y1', temp[1]); line.setAttribute('x2', temp[2]); line.setAttribute('y2', temp[3]);
        line.classList.add('is-temp');
        svg.append(line);
      }
    }
    function place(c) {
      const n = nodes.get(c.id);
      n.style.transform = `translate(${c.x}px, ${c.y}px)`;
    }
    function select(id) {
      selected = id;
      for (const [k, n] of nodes) n.classList.toggle('is-selected', k === id);
    }

    function cardNode(c) {
      const n = el('div', 'note');
      n.dataset.id = c.id;
      const mark = el('button', 'note-mark', MARKS[c.state] || MARKS[0]);
      mark.type = 'button';
      mark.title = STATES[c.state] || STATES[0];
      mark.setAttribute('aria-label', `Progress: ${STATES[c.state] || STATES[0]}`);
      mark.addEventListener('click', (e) => {
        e.stopPropagation();
        c.state = ((c.state || 0) + 1) % 3;
        mark.textContent = MARKS[c.state]; mark.title = STATES[c.state];
        mark.setAttribute('aria-label', `Progress: ${STATES[c.state]}`);
        n.classList.toggle('is-done', c.state === 2);
        save();
      });
      const text = el('div', 'note-text', c.text);
      const dot = el('span', 'note-dot');
      dot.title = 'Drag onto another card to link';
      const del = el('button', 'note-del', '×');
      del.type = 'button';
      del.setAttribute('aria-label', 'Delete note');
      del.addEventListener('click', (e) => { e.stopPropagation(); remove(c.id); });
      n.append(mark, text, dot, del);
      n.classList.toggle('is-done', c.state === 2);

      // Editing.
      const edit = () => {
        if (text.isContentEditable) return;
        text.contentEditable = 'true';
        n.classList.add('is-editing');
        text.focus();
        const r = document.createRange(); r.selectNodeContents(text); r.collapse(false);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      };
      const stopEdit = () => {
        if (!text.isContentEditable) return;
        text.contentEditable = 'false';
        n.classList.remove('is-editing');
        const v = text.innerText.replace(/\n+$/, '').trim();
        if (!v) { remove(c.id); return; }
        c.text = v; text.textContent = v;
        save(); drawLinks(); sizeBoard();
      };
      text.addEventListener('blur', stopEdit);
      text.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); text.blur(); }
        if (e.key === 'Escape') { text.textContent = c.text; text.blur(); }
      });
      n.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) edit(); });

      // Dragging the card; a short tap selects it, a second tap within a moment edits.
      let drag = null, lastTap = 0;
      n.addEventListener('pointerdown', (e) => {
        if (e.button || e.target.closest('button') || text.isContentEditable) return;
        if (e.target === dot) { startLink(e, c); return; }
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: c.x, y: c.y, moved: false };
        n.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      n.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        n.classList.add('is-dragging');
        c.x = Math.max(0, Math.round(drag.x + dx / zoom)); c.y = Math.max(0, Math.round(drag.y + dy / zoom));
        place(c); drawLinks();
      });
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const moved = drag.moved;
        drag = null;
        n.classList.remove('is-dragging');
        if (moved) { save(); sizeBoard(); drawLinks(); return; }
        const now = Date.now();
        if (now - lastTap < 400 && selected === c.id) { edit(); lastTap = 0; return; }
        lastTap = now;
        select(c.id);
      };
      n.addEventListener('pointerup', end);
      n.addEventListener('pointercancel', end);
      return n;
    }

    // Linking: drag from a card's dot to another card. Linking two cards that
    // are already linked unlinks them.
    let temp = null;
    function startLink(e, from) {
      e.preventDefault(); e.stopPropagation();
      const rect = () => surface.getBoundingClientRect();
      const [fx, fy] = centre(from);
      const move = (ev) => {
        const r = rect();
        temp = [fx, fy, (ev.clientX - r.left) / zoom, (ev.clientY - r.top) / zoom];
        drawLinks();
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        temp = null;
        const hit = document.elementFromPoint(ev.clientX, ev.clientY);
        const to = hit && hit.closest && hit.closest('.note');
        if (to && to.dataset.id !== from.id) {
          const i = board.links.findIndex((l) => (l[0] === from.id && l[1] === to.dataset.id) || (l[1] === from.id && l[0] === to.dataset.id));
          if (i >= 0) board.links.splice(i, 1); else board.links.push([from.id, to.dataset.id]);
          save();
        }
        drawLinks();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      move(e);
    }

    function remove(id) {
      board.cards = board.cards.filter((c) => c.id !== id);
      board.links = board.links.filter((l) => l[0] !== id && l[1] !== id);
      const n = nodes.get(id); if (n) n.remove();
      nodes.delete(id);
      if (selected === id) selected = null;
      save(); drawLinks(); sizeBoard();
    }

    function build() {
      for (const n of nodes.values()) n.remove();
      nodes.clear();
      for (const c of board.cards) { const n = cardNode(c); nodes.set(c.id, n); surface.append(n); place(c); }
      requestAnimationFrame(() => { sizeBoard(); drawLinks(); });
    }

    // New notes: next to the selected card (and linked to it), otherwise in
    // the middle of what is on screen.
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let x, y;
      const parent = selected && byId(selected);
      if (parent) {
        const pn = nodes.get(parent.id);
        const kids = board.links.filter((l) => l[0] === parent.id).length;
        x = parent.x + (pn ? pn.offsetWidth : 180) + 70;
        y = parent.y + kids * 64 - 20;
      } else {
        x = scroller.scrollLeft / zoom + Math.min(scroller.clientWidth / zoom / 2 - 90, 60);
        y = scroller.scrollTop / zoom + 40;
      }
      // Step down until the new card does not sit on top of another one.
      x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y));
      const hits = (yy) => board.cards.some((o) => {
        const on = nodes.get(o.id), ow = on ? on.offsetWidth : 180, oh = on ? on.offsetHeight : 40;
        return x < o.x + ow + 12 && x + 200 > o.x - 12 && yy < o.y + oh + 12 && yy + 44 > o.y - 12;
      });
      for (let k = 0; k < 60 && hits(y); k++) y += 28;
      const c = { id, text: v, x, y, state: 0 };
      board.cards.push(c);
      if (parent) board.links.push([parent.id, id]);
      const n = cardNode(c); nodes.set(id, n); surface.append(n); place(c);
      input.value = ''; input.style.height = '';
      save();
      requestAnimationFrame(() => { sizeBoard(); drawLinks(); });
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    input.addEventListener('input', () => { input.style.height = ''; input.style.height = `${input.scrollHeight}px`; });

    // Empty board: tap deselects; drag with a mouse pans.
    let pan = null;
    surface.addEventListener('pointerdown', (e) => {
      if (e.target !== surface && e.target !== svg && !(e.target instanceof SVGElement)) return;
      select(null);
      if (e.pointerType !== 'mouse' || e.button) return;
      pan = { x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop };
      surface.classList.add('is-panning');
    });
    window.addEventListener('pointermove', (e) => {
      if (!pan) return;
      scroller.scrollLeft = pan.l - (e.clientX - pan.x); scroller.scrollTop = pan.t - (e.clientY - pan.y);
    });
    window.addEventListener('pointerup', () => { pan = null; surface.classList.remove('is-panning'); });

    // Zooming keeps the point under the cursor (or between the fingers) still.
    function setZoom(z, cx, cy) {
      z = Math.min(ZMAX, Math.max(ZMIN, z));
      if (Math.abs(z - zoom) < 0.001) return;
      if (cx == null) { cx = scroller.clientWidth / 2; cy = scroller.clientHeight / 2; }
      const bx = (scroller.scrollLeft + cx) / zoom, by = (scroller.scrollTop + cy) / zoom;
      zoom = z;
      write(ZOOM, Math.round(z * 100) / 100);
      sizeBoard();
      scroller.scrollLeft = bx * z - cx; scroller.scrollTop = by * z - cy;
    }
    const local = (e) => { const r = scroller.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    scroller.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return; // trackpad pinch arrives as ctrl + wheel
      e.preventDefault();
      const [cx, cy] = local(e);
      setZoom(zoom * Math.exp(-e.deltaY * 0.01), cx, cy);
    }, { passive: false });
    let pinch = null;
    scroller.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 2) return;
      const [a, b] = e.touches;
      pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoom };
    }, { passive: true });
    scroller.addEventListener('touchmove', (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [a, b] = e.touches;
      const r = scroller.getBoundingClientRect();
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      setZoom(pinch.z * d / pinch.d, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top);
    }, { passive: false });
    scroller.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = null; });
    zOut.addEventListener('click', () => setZoom(zoom / 1.25));
    zIn.addEventListener('click', () => setZoom(zoom * 1.25));
    zVal.addEventListener('click', () => setZoom(1));
    document.addEventListener('keydown', (e) => {
      if (!wrap.isConnected) return;
      // While typing, the text box keeps its own undo.
      if (document.activeElement && (document.activeElement.isContentEditable || /input|textarea/i.test(document.activeElement.tagName))) return;
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && (k === 'z' || k === 'y')) {
        e.preventDefault();
        if (k === 'y' || e.shiftKey) restore(hi + 1); else restore(hi - 1);
        return;
      }
      if (!selected) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(selected); }
    });

    build();
    drawBar();
    return wrap;
  }

  // This browser's draft counts too, so the number matches what you see on the board.
  window.StudyBoard = { render, count: (data) => clean(read(DRAFT) || published(data)).cards.length };
})();
