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
  const ZMIN = 0.1, ZMAX = 2;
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
    // Selection: any number of cards, or one link.
    const sel = new Set();
    let selLink = null;
    let multi = false; // "Select" switch: taps add to the selection, touch drags a box
    const one = () => (sel.size === 1 ? [...sel][0] : null);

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
    // Cards, links and the selection box live in the origin, which sits inside
    // the surface at (ox, oy): the board has open room on every side, and card
    // coordinates may be negative.
    const origin = el('div', 'sb-origin');
    origin.append(svg);
    surface.append(origin);
    let ox = 0, oy = 0, bw = 0, bh = 0;
    const ROOM = 2400;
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
    // Left of the zoom: what can be done to the current selection.
    const group = el('span', 'sb-group');
    const mSel = el('button', 'study-link sb-multi', 'Select'); mSel.type = 'button';
    mSel.title = 'Keep adding to the selection: tap cards, or drag a box (also on touch)';
    mSel.setAttribute('aria-pressed', 'false');
    mSel.addEventListener('click', () => {
      multi = !multi;
      mSel.classList.toggle('is-on', multi);
      mSel.setAttribute('aria-pressed', String(multi));
      scroller.classList.toggle('is-multi', multi);
    });
    tools.append(group, mSel, zOut, zVal, zIn);
    wrap.append(tools);
    // The input sits under the board, where you are looking when you add.
    wrap.append(scroller, form, bar);
    const help = el('p', 'study-help');
    for (const t of [
      'Cards: drag to move, double-tap to edit, tap the circle to mark progress (○ to do, ◐ in progress, ● done). A new note goes next to the selected card and is linked to it.',
      'Selecting: drag a box on the empty board, or Shift/⌘ + tap to add or remove a card; ⌘/Ctrl + A takes everything, Esc lets go. Selected cards move together (arrow keys nudge them), and the row above the board marks, stacks, unlinks or deletes them at once. On touch, turn on Select first.',
      'Links: drag the dot on a card, or Alt/Option + drag from anywhere on it, onto another card to link (again to unlink). Let go on the empty board to make a new linked card. With several cards selected, one drag links them all. Tap a line to select it, then Delete removes it.',
      'Moving around: scroll, or hold Space (or the middle button) and drag. Zoom with − / +, a pinch, or Ctrl/⌘ + scroll. ⌘/Ctrl + Z undoes, ⌘/Ctrl + Shift + Z redoes.',
    ]) help.append(el('span', 'study-help-line', t));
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
      sel.clear(); selLink = null;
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
        board = clean(base); sel.clear(); selLink = null; write(DRAFT, null); build(); drawBar(); syncCount(); record();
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
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const c of board.cards) {
        const n = nodes.get(c.id);
        x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y);
        x1 = Math.max(x1, c.x + (n ? n.offsetWidth : 200));
        y1 = Math.max(y1, c.y + (n ? n.offsetHeight : 60));
      }
      if (!board.cards.length) { x0 = y0 = x1 = y1 = 0; }
      // Open room around the cards: at least ROOM, and at least one screenful.
      const mx = Math.max(ROOM, Math.ceil(scroller.clientWidth / zoom)), my = Math.max(ROOM, Math.ceil(scroller.clientHeight / zoom));
      const nox = mx - x0, noy = my - y0;
      bw = x1 - x0 + 2 * mx; bh = y1 - y0 + 2 * my;
      surface.style.width = `${bw}px`; surface.style.height = `${bh}px`;
      surface.style.transform = `scale(${zoom})`;
      sizer.style.width = `${bw * zoom}px`; sizer.style.height = `${bh * zoom}px`;
      // When the origin moves, scroll by the same amount so the view stays put.
      const dl = (nox - ox) * zoom, dt = (noy - oy) * zoom;
      ox = nox; oy = noy;
      origin.style.transform = `translate(${ox}px, ${oy}px)`;
      if (dl) scroller.scrollLeft += dl;
      if (dt) scroller.scrollTop += dt;
      zVal.textContent = `${Math.round(zoom * 100)}%`;
    }
    function centre(c) {
      const n = nodes.get(c.id);
      return [c.x + (n ? n.offsetWidth / 2 : 0), c.y + (n ? n.offsetHeight / 2 : 0)];
    }
    const SVG = 'http://www.w3.org/2000/svg';
    function seg(x1, y1, x2, y2, cls) {
      const line = document.createElementNS(SVG, 'line');
      line.setAttribute('x1', x1); line.setAttribute('y1', y1); line.setAttribute('x2', x2); line.setAttribute('y2', y2);
      if (cls) line.setAttribute('class', cls);
      svg.append(line);
      return line;
    }
    function drawLinks() {
      svg.replaceChildren();
      svg.setAttribute('width', bw); svg.setAttribute('height', bh);
      svg.setAttribute('viewBox', `${-ox} ${-oy} ${bw} ${bh}`);
      svg.style.left = `${-ox}px`; svg.style.top = `${-oy}px`;
      for (const l of board.links) {
        const a = byId(l[0]), b = byId(l[1]);
        if (!a || !b) continue;
        const [x1, y1] = centre(a), [x2, y2] = centre(b);
        seg(x1, y1, x2, y2, l === selLink ? 'is-selected' : '');
        // A wide invisible line on top takes the taps.
        const hit = seg(x1, y1, x2, y2, 'sb-hit');
        hit.addEventListener('pointerdown', (e) => {
          if (e.button) return;
          e.stopPropagation(); e.preventDefault();
          selectLink(l);
        });
      }
      for (const t of temp) seg(t[0], t[1], t[2], t[3], 'is-temp');
    }
    function place(c) {
      const n = nodes.get(c.id);
      n.style.transform = `translate(${c.x}px, ${c.y}px)`;
    }

    // ---------- selection ----------
    function paint() {
      for (const [k, n] of nodes) n.classList.toggle('is-selected', sel.has(k));
      drawGroup();
    }
    function select(ids, add) {
      if (!add) sel.clear();
      for (const id of [].concat(ids || [])) sel.add(id);
      if (selLink) { selLink = null; drawLinks(); }
      paint();
    }
    function toggle(id) {
      if (sel.has(id)) sel.delete(id); else sel.add(id);
      if (selLink) { selLink = null; drawLinks(); }
      paint();
    }
    function selectLink(l) {
      sel.clear(); selLink = l;
      paint(); drawLinks();
    }
    const picked = () => board.cards.filter((c) => sel.has(c.id));
    function drawGroup() {
      group.replaceChildren();
      const btn = (label, title, fn) => {
        const b = el('button', 'study-link', label); b.type = 'button'; b.title = title;
        b.addEventListener('click', fn);
        return b;
      };
      if (selLink) {
        group.append(el('span', 'sb-n', '1 link'), btn('Remove', 'Remove this link (Delete)', removeLink));
        return;
      }
      if (sel.size < 2) return;
      group.append(el('span', 'sb-n', `${sel.size} selected`));
      MARKS.forEach((m, i) => group.append(btn(m, `Mark all: ${STATES[i]}`, () => {
        for (const c of picked()) c.state = i;
        save(); build();
      })));
      group.append(
        btn('Stack', 'Line them up in a column', stack),
        btn('Unlink', 'Remove the links between them', () => {
          board.links = board.links.filter((l) => !(sel.has(l[0]) && sel.has(l[1])));
          save(); drawLinks();
        }),
        btn('Delete', 'Delete them (Delete)', () => removeMany([...sel])),
      );
    }
    // Stack: same left edge, top to bottom in their current order, even gaps.
    function stack() {
      const cs = picked().sort((a, b) => a.y - b.y || a.x - b.x);
      if (cs.length < 2) return;
      const x = Math.min(...cs.map((c) => c.x));
      let y = cs[0].y;
      for (const c of cs) {
        const n = nodes.get(c.id);
        c.x = x; c.y = Math.round(y); place(c);
        y += (n ? n.offsetHeight : 40) + 14;
      }
      save(); sizeBoard(); drawLinks();
    }
    function removeLink() {
      if (!selLink) return;
      board.links = board.links.filter((l) => l !== selLink);
      selLink = null;
      save(); drawLinks(); paint();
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
      del.title = 'Delete this note';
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
      n.addEventListener('dblclick', (e) => { if (!e.target.closest('button') && !e.shiftKey && !e.metaKey && !multi) edit(); });
      n._edit = edit;

      // Dragging the card (and, if it is part of a selection, the rest of the
      // selection with it); a short tap selects it, a second tap within a moment edits.
      let drag = null, lastTap = 0;
      n.addEventListener('pointerdown', (e) => {
        if (e.button || e.target.closest('button') || text.isContentEditable) return;
        if (e.target === dot || e.altKey) { startLink(e, c); return; }
        const ids = sel.has(c.id) ? [...sel] : [c.id];
        drag = {
          id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false,
          add: e.shiftKey || e.metaKey || multi,
          start: ids.map((id) => byId(id)).filter(Boolean).map((o) => [o, o.x, o.y]),
        };
        n.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      n.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        if (!drag.moved) {
          drag.moved = true;
          n.classList.add('is-dragging');
          if (!sel.has(c.id)) select(c.id, drag.add);
        }
        const bx = dx / zoom, by = dy / zoom;
        for (const [o, x, y] of drag.start) { o.x = Math.round(x + bx); o.y = Math.round(y + by); place(o); }
        drawLinks();
      });
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const { moved, add } = drag;
        drag = null;
        n.classList.remove('is-dragging');
        if (moved) { save(); sizeBoard(); drawLinks(); return; }
        if (add) { toggle(c.id); return; }
        const now = Date.now();
        if (now - lastTap < 400 && one() === c.id) { edit(); lastTap = 0; return; }
        lastTap = now;
        select(c.id);
      };
      n.addEventListener('pointerup', end);
      n.addEventListener('pointercancel', end);
      return n;
    }

    // Linking: drag from a card's dot (or Alt + drag from the card) to another
    // card. Linking two cards that are already linked unlinks them. If the card
    // is part of a selection, every selected card is linked to the target.
    // Letting go on the empty board makes a new card there, already linked.
    let temp = [];
    const linked = (a, b) => board.links.findIndex((l) => (l[0] === a && l[1] === b) || (l[1] === a && l[0] === b));
    const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    function startLink(e, from) {
      e.preventDefault(); e.stopPropagation();
      const from0 = sel.has(from.id) && sel.size > 1 ? picked() : [from];
      const ids = new Set(from0.map((c) => c.id));
      const starts = from0.map(centre);
      const at = (ev) => { const r = origin.getBoundingClientRect(); return [(ev.clientX - r.left) / zoom, (ev.clientY - r.top) / zoom]; };
      const under = (ev) => {
        const hit = document.elementFromPoint(ev.clientX, ev.clientY);
        const to = hit && hit.closest && hit.closest('.note');
        return to && !ids.has(to.dataset.id) ? to : null;
      };
      const sx = e.clientX, sy = e.clientY;
      let target = null;
      const aim = (to) => {
        if (target === to) return;
        if (target) target.classList.remove('is-target');
        target = to;
        if (target) target.classList.add('is-target');
      };
      const move = (ev) => {
        const [x, y] = at(ev);
        temp = starts.map(([fx, fy]) => [fx, fy, x, y]);
        aim(under(ev));
        drawLinks();
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        temp = [];
        const to = ev.type === 'pointerup' ? under(ev) : null;
        aim(null);
        if (to) {
          const tid = to.dataset.id;
          const missing = from0.filter((c) => linked(c.id, tid) < 0);
          if (missing.length) for (const c of missing) board.links.push([c.id, tid]);
          else for (const c of from0) board.links.splice(linked(c.id, tid), 1);
          save();
        } else if (ev.type === 'pointerup' && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 40) {
          const hit = document.elementFromPoint(ev.clientX, ev.clientY);
          if (hit && scroller.contains(hit) && !hit.closest('.note')) {
            // Not saved until it has text; left empty, it goes away again.
            const [x, y] = at(ev);
            const c = { id: newId(), text: '', x: Math.round(x - 20), y: Math.round(y - 18), state: 0 };
            board.cards.push(c);
            for (const f of from0) board.links.push([f.id, c.id]);
            const n = cardNode(c); nodes.set(c.id, n); origin.append(n); place(c);
            select(c.id);
            sizeBoard();
            n._edit();
          }
        }
        drawLinks();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      move(e);
    }

    function removeMany(ids) {
      const gone = new Set(ids);
      board.cards = board.cards.filter((c) => !gone.has(c.id));
      board.links = board.links.filter((l) => !gone.has(l[0]) && !gone.has(l[1]));
      for (const id of gone) {
        const n = nodes.get(id); if (n) n.remove();
        nodes.delete(id); sel.delete(id);
      }
      selLink = null;
      save(); drawLinks(); sizeBoard(); paint();
    }
    const remove = (id) => removeMany([id]);

    function build() {
      for (const n of nodes.values()) n.remove();
      nodes.clear();
      for (const c of board.cards) { const n = cardNode(c); nodes.set(c.id, n); origin.append(n); place(c); }
      for (const id of [...sel]) if (!nodes.has(id)) sel.delete(id);
      paint();
      requestAnimationFrame(() => { sizeBoard(); drawLinks(); });
    }

    // New notes: next to the selected card (and linked to it), otherwise in
    // the middle of what is on screen.
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      const id = newId();
      let x, y;
      const parent = one() && byId(one());
      if (parent) {
        const pn = nodes.get(parent.id);
        const kids = board.links.filter((l) => l[0] === parent.id).length;
        x = parent.x + (pn ? pn.offsetWidth : 180) + 70;
        y = parent.y + kids * 64 - 20;
      } else {
        x = scroller.scrollLeft / zoom - ox + Math.min(scroller.clientWidth / zoom / 2 - 90, 60);
        y = scroller.scrollTop / zoom - oy + 40;
      }
      // Step down until the new card does not sit on top of another one.
      x = Math.round(x); y = Math.round(y);
      const hits = (yy) => board.cards.some((o) => {
        const on = nodes.get(o.id), ow = on ? on.offsetWidth : 180, oh = on ? on.offsetHeight : 40;
        return x < o.x + ow + 12 && x + 200 > o.x - 12 && yy < o.y + oh + 12 && yy + 44 > o.y - 12;
      });
      for (let k = 0; k < 60 && hits(y); k++) y += 28;
      const c = { id, text: v, x, y, state: 0 };
      board.cards.push(c);
      if (parent) board.links.push([parent.id, id]);
      const n = cardNode(c); nodes.set(id, n); origin.append(n); place(c);
      input.value = ''; input.style.height = '';
      save();
      requestAnimationFrame(() => { sizeBoard(); drawLinks(); });
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    input.addEventListener('input', () => { input.style.height = ''; input.style.height = `${input.scrollHeight}px`; });

    // Empty board: tap deselects; drag draws a selection box (Shift/⌘ adds to
    // what is selected). Space + drag, or the middle button, pans. Touch scrolls
    // as usual unless the Select switch is on.
    let pan = null, box = null, space = false;
    const marquee = el('div', 'sb-marquee');
    const spot = (e) => { const r = origin.getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
    surface.addEventListener('pointerdown', (e) => {
      if (e.target !== surface && e.target !== svg && !(e.target instanceof SVGElement)) return;
      const ae = document.activeElement;
      if (ae && ae.isContentEditable) ae.blur();
      if (e.pointerType === 'mouse' && (e.button === 1 || (space && !e.button))) {
        e.preventDefault();
        pan = { x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop };
        surface.classList.add('is-panning');
        return;
      }
      if (e.button) return;
      const add = e.shiftKey || e.metaKey || multi;
      if (e.pointerType === 'touch' && !multi) { select(null); return; }
      e.preventDefault();
      const [x, y] = spot(e);
      box = { id: e.pointerId, x, y, add, keep: add ? new Set(sel) : new Set(), moved: false };
    });
    window.addEventListener('pointermove', (e) => {
      if (pan) { scroller.scrollLeft = pan.l - (e.clientX - pan.x); scroller.scrollTop = pan.t - (e.clientY - pan.y); return; }
      if (!box || e.pointerId !== box.id) return;
      const [x, y] = spot(e);
      if (!box.moved && Math.hypot(x - box.x, y - box.y) * zoom < 5) return;
      if (!box.moved) { box.moved = true; origin.append(marquee); }
      const l = Math.min(x, box.x), t = Math.min(y, box.y), w = Math.abs(x - box.x), h = Math.abs(y - box.y);
      marquee.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px;border-width:${1 / zoom}px`;
      const ids = new Set(box.keep);
      for (const c of board.cards) {
        const n = nodes.get(c.id);
        if (n && c.x < l + w && c.x + n.offsetWidth > l && c.y < t + h && c.y + n.offsetHeight > t) ids.add(c.id);
      }
      select([...ids]);
    });
    const endBox = (e) => {
      pan = null; surface.classList.remove('is-panning');
      if (!box || (e.pointerId != null && e.pointerId !== box.id)) return;
      if (!box.moved && !box.add) select(null);
      box = null;
      marquee.remove();
    };
    window.addEventListener('pointerup', endBox);
    window.addEventListener('pointercancel', endBox);

    // Zooming keeps the point under the cursor (or between the fingers) still.
    function setZoom(z, cx, cy) {
      z = Math.min(ZMAX, Math.max(ZMIN, z));
      if (Math.abs(z - zoom) < 0.001) return;
      if (cx == null) { cx = scroller.clientWidth / 2; cy = scroller.clientHeight / 2; }
      const bx = (scroller.scrollLeft + cx) / zoom - ox, by = (scroller.scrollTop + cy) / zoom - oy;
      zoom = z;
      write(ZOOM, Math.round(z * 100) / 100);
      sizeBoard();
      scroller.scrollLeft = (bx + ox) * z - cx; scroller.scrollTop = (by + oy) * z - cy;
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
    const typing = () => document.activeElement && (document.activeElement.isContentEditable || /input|textarea/i.test(document.activeElement.tagName));
    document.addEventListener('keyup', (e) => {
      if (e.key === ' ') { space = false; scroller.classList.remove('is-space'); }
    });
    document.addEventListener('keydown', (e) => {
      if (!wrap.isConnected) return;
      // While typing, the text box keeps its own keys and its own undo.
      if (typing()) return;
      const k = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && (k === 'z' || k === 'y')) {
        e.preventDefault();
        if (k === 'y' || e.shiftKey) restore(hi + 1); else restore(hi - 1);
        return;
      }
      if (mod && k === 'a') { e.preventDefault(); select(board.cards.map((c) => c.id)); return; }
      if (e.key === ' ' && scroller.matches(':hover')) { e.preventDefault(); space = true; scroller.classList.add('is-space'); return; }
      if (e.key === 'Escape') { select(null); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selLink) { e.preventDefault(); removeLink(); } else if (sel.size) { e.preventDefault(); removeMany([...sel]); }
        return;
      }
      // Arrow keys nudge the selection (Shift: one pixel at a time).
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow && sel.size && !mod) {
        e.preventDefault();
        const cs = picked(), step = e.shiftKey ? 1 : 10;
        const dx = arrow[0] * step, dy = arrow[1] * step;
        for (const c of cs) { c.x += dx; c.y += dy; place(c); }
        save(); sizeBoard(); drawLinks();
      }
    });

    build();
    drawBar();
    return wrap;
  }

  // This browser's draft counts too, so the number matches what you see on the board.
  window.StudyBoard = { render, count: (data) => clean(read(DRAFT) || published(data)).cards.length };
})();
