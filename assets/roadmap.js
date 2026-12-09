// Roadmap — first screen of the hidden Register.
// Drawn after the owner's hand sketch (the lower, refined half is the one that counts).
// Three bands (aala / sini / nia), each leaning toward the pointer on its own.
// Dots near the pointer drift toward it, and the segments tied to them stretch.
(() => {
  const W = 1000, H = 620;
  const NS = 'http://www.w3.org/2000/svg';
  const REACH = 150;   // how far (in drawing units) a dot feels the pointer
  const PULL = 22;     // the most a dot will travel
  const OPEN_MS = 120000; // once fully open, a line / the visitors stay open this long

  // Dots. A note unfolds with the dot's other second-level marks; a link makes the dot a door.
  const NODES = [
    { id: 'summer',  line: 'aala', x: 280, y: 52,  name: '夏夜' },
    { id: 'aala',    line: 'aala', x: 400, y: 80,  name: 'aala', note: '短线，可以蹦到别的线上。' },
    { id: 'split',   line: 'aala', x: 880, y: 40,  name: '分解母虫之夜' },
    { id: 'sky',     line: 'aala', x: 880, y: 220, name: '天上蠕虫馆' },
    { id: 'snow',    line: 'sini', x: 90,  y: 300, name: '雪山' },
    { id: 'annih',   line: 'sini', x: 250, y: 300, name: '湮灭学概论' },
    { id: 'mobius',  line: 'sini', x: 430, y: 300, name: '莫比斯' },
    { id: 'limb',    line: 'sini', x: 600, y: 300, name: '幻肢', note: '一名员工的精神发病录。超文本视觉小说，试玩版。', link: '#phantom-limb' },
    { id: 'moon',    line: 'sini', x: 690, y: 258, name: '月亮' },
    { id: 'alpha',   line: 'sini', x: 780, y: 360, name: 'α-Time' },
    { id: 'sini',    line: 'sini', x: 820, y: 300, name: 'sini' },
    { id: 'moonghost', line: 'nia', x: 190, y: 500, name: '月鬼' },
    { id: 'schling', line: 'nia',  x: 470, y: 500, name: '思林伯格' },
  ];
  const N = Object.fromEntries(NODES.map((n) => [n.id, n]));
  // live position of a dot (rest position + drift)
  const at = (id) => { const n = N[id]; return [n.x + (n.dx || 0), n.y + (n.dy || 0)]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const fixed = (x, y) => () => [x, y];
  const node = (id) => () => at(id);

  // Segments that bend with the dots. Each end is a function returning [x, y].
  const SEGS = [
    // aala
    [fixed(90, 80), node('aala')],
    [() => mix([90, 80], at('aala'), 190 / 310), node('summer')],
    [node('split'), node('sky')],
    // sini (the third field says how it folds)
    [node('snow'), node('annih'), 'sini'],
    [node('annih'), node('mobius'), 'sini'],
    [node('mobius'), node('limb'), 'sini'],
    [node('limb'), node('sini'), 'sini'],
    [() => mix(at('limb'), at('sini'), 90 / 220), node('moon'), 'moon'],
    [() => mix(at('limb'), at('sini'), 180 / 220), node('alpha'), 'alpha'],
    // nia
    [() => [at('moonghost')[0] + 12, at('moonghost')[1]], fixed(236, 500), 'sub:moonghost'],
  ];
  const DASHES = [
    [() => [at('annih')[0], 344], fixed(250, 392), 'annih'],
  ];
  // Curves: functions returning a path string.
  const CURVE_GROUPS = [null, 'moonghost', 'schling', 'schling'];
  const CURVES = [
    () => { const [x, y] = at('aala'); return `M${x + 8} ${y - 6} C 560 0, 760 10, ${at('split')[0] - 16} ${at('split')[1] + 12}`; },
    () => { const [x, y] = at('moonghost'); return `M150 474 C 170 478, ${x - 6} ${y - 12}, ${x - 2} ${y - 4}`; },
    () => { const [x, y] = at('schling'); return `M${x + 8} ${y - 4} C ${x + 30} ${y - 18}, 520 478, 548 478`; },
    () => { const [x, y] = at('schling'); return `M${x + 8} ${y + 4} C ${x + 30} ${y + 14}, 520 516, 548 516`; },
  ];
  // Labels that ride with a dot: [node id, dx, dy, text, anchor, class]
  const TAGS = [
    ['summer', 0, -14, '夏夜', 'middle'],
    ['split', -16, -6, '〈分解〉', 'end'],
    ['sky', -16, 14, '〈天上〉', 'end'],
    ['snow', 0, 34, '雪山', 'middle'],
    ['annih', 0, 34, '湮灭学概论', 'middle'],
    ['mobius', 0, -16, '莫比斯', 'middle'],
    ['limb', 0, 34, '幻肢', 'middle'],
    ['moon', 0, -14, '月亮', 'middle'],
    ['alpha', 0, 30, 'α-Time', 'middle', 'rm-latin'],
    ['moonghost', 54, 6, '月鬼', 'start', '', 'moonghost'],
    ['moonghost', 0, 40, '石德里泽', 'middle'],
    ['schling', 0, 58, '思林伯格', 'middle'],
    // notes (second level)
    ['aala', 12, 34, '短线，可以蹦到别的线上。', 'start', 'rm-small', 'aala'],
    ['limb', 0, 56, '一名员工的精神发病录。超文本视觉小说，试玩版。', 'middle', 'rm-small', 'limb'],
      ];

  // Second-level marks carry a group (g); they stay folded until something of theirs is hovered.
  function staticMarks() {
    const g = (k) => (k ? ` class="rm-sub" data-g="${k}"` : '');
    const T = (x, y, t, a = 'start', cls = '', k) =>
      `<text x="${x}" y="${y}" text-anchor="${a}"${cls ? ` class="${cls}${k ? ' rm-sub' : ''}"` : (k ? ' class="rm-sub"' : '')}${k ? ` data-g="${k}"` : ''}>${t}</text>`;
    const L = (x1, y1, x2, y2, dash, k) =>
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${dash ? 'rm-dash' : ''}${k ? ' rm-sub' : ''}"${k ? ` data-g="${k}"` : ''}/>`;
    const P = (d, k) => `<path d="${d}"${g(k)}/>`;
    const HIT = (x, y, w, h, k) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="rm-hit" data-hit="${k}"/>`;
    const o = [];
    // full names: second level, they come with the line unfolding
    o.push(T(-28, 110, '拉法蒂亚亚斯特拉', 'start', 'rm-full', 'name-aala'), T(-28, 330, '拉法蒂斯拉法蒂尼', 'start', 'rm-full', 'name-sini'), T(-28, 530, '拉法蒂尼拉法蒂亚', 'start', 'rm-full', 'name-nia'));
    o.push(T(0, 87, 'aala', 'start', 'rm-line'), T(118, 114, '箱盒讨论的形式', 'start', 'rm-small', 'aala'));
    o.push(HIT(-6, 60, 90, 40, 'aala'));
    o.push(T(0, 307, 'sini', 'start', 'rm-line'));
    // Mobius mark: a Cartesian frame, x to the right, y up
    // Mobius mark, after the MOBIS logotype: x / y axes with filled tips, two arcs, the name in the first quadrant
    o.push('<g class="rm-sub rm-axes" data-g="mobius" x="430" y="232"><line x1="345" y1="232" x2="545" y2="232"/><line x1="400" y1="262" x2="400" y2="137"/><path class="rm-tip" d="M555 232 L538.5 225.2 L543.2 232 L538.5 238.8 Z"/><path class="rm-tip" d="M400 127 L393.2 143.5 L400 138.8 L406.8 143.5 Z"/><path d="M381 232 Q 400 212, 400 186"/><path d="M419 232 Q 400 252, 400 278"/><path class="rm-logo" style="stroke-width:1.5" d="M410.00 227.00L410.00 211.80Q410.00 210.00 411.80 210.00L423.20 210.00Q425.00 210.00 425.00 211.80L425.00 227.00M417.50 210.00V227.00"/><path class="rm-logo" style="stroke-width:1.6" d="M432.40 210.00L440.60 210.00Q442.80 210.00 442.80 212.20L442.80 224.80Q442.80 227.00 440.60 227.00L432.40 227.00Q430.20 227.00 430.20 224.80L430.20 212.20Q430.20 210.00 432.40 210.00Z"/><path class="rm-logo" style="stroke-width:1.6" d="M449.24 210.00L456.76 210.00Q458.20 210.00 458.20 211.44L458.20 216.55Q458.20 217.99 456.76 217.99L449.24 217.99Q447.80 217.99 447.80 216.55L447.80 211.44Q447.80 210.00 449.24 210.00ZM449.60 217.99L458.60 217.99Q460.40 217.99 460.40 219.79L460.40 225.20Q460.40 227.00 458.60 227.00L449.60 227.00Q447.80 227.00 447.80 225.20L447.80 219.79Q447.80 217.99 449.60 217.99Z"/><path class="rm-logo" style="stroke-width:1.6" d="M468.60 210.00V227.00M464.80 210.00H472.40M464.80 227.00H472.40"/><path class="rm-logo" style="stroke-width:1.6" d="M488.80 210.00L478.60 210.00Q476.80 210.00 476.80 211.80L476.80 216.19Q476.80 217.99 478.60 217.99L487.00 217.99Q488.80 217.99 488.80 219.79L488.80 225.20Q488.80 227.00 487.00 227.00L476.80 227.00"/></g>');
    o.push(T(250, 416, '超长期复原路线', 'middle', 'rm-small', 'annih'));
    o.push(T(0, 507, 'nia', 'start', 'rm-line'));
    o.push(L(14, 544, 14, 584, true, 'nia'), T(0, 606, '像个托儿所', 'start', 'rm-small', 'nia'));
    o.push(HIT(-6, 480, 70, 40, 'nia'));
    o.push(T(120, 470, '死言', 'start', '', 'moonghost'));
    o.push(T(556, 484, 'Noe', 'start', 'rm-latin', 'schling'), T(556, 522, 'leng', 'start', 'rm-latin', 'schling'));
    o.push('<rect x="640" y="488" width="12" height="12" class="rm-box"/>', T(662, 500, '访客'));
    // under 访客: what the bottom row stands for
    o.push(P('M677 510 c -6 10, 6 16, 0 26', 'visit'), T(677, 558, '存在形式', 'middle', '', 'visit'));
    for (const [x, a, b] of [[744, 'K', 'β-Time'], [804, 'R', '幻肢'], [864, 'M9', '语言支']]) {
      o.push(T(x, 500, a, 'middle', 'rm-latin', 'visit'), P(`M${x} 510 c -6 10, 6 16, 0 26`, 'visit'), T(x, 558, b, 'middle', '', 'visit'));
    }
    o.push(HIT(630, 470, 270, 110, 'visit'));
    o.push(T(962, 34, '○ □ • △', 'middle', 'rm-legend', 'hill'));
    o.push(`<text x="962" y="62" class="rm-v">器件之丘</text>`);
    o.push(`<text x="962" y="150" class="rm-v rm-sub" data-g="hill">（可以随时取用的超越性工具）</text>`);
    o.push(HIT(935, 50, 55, 110, 'hill'));
    return o.join('');
  }

  const make = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const svgEl = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  };

  window.buildRoadmap = function buildRoadmap() {
    buildRoadmap.n = buildRoadmap.n || 0;
    for (const n of NODES) { n.dx = 0; n.dy = 0; n.tx = 0; n.ty = 0; }
    const stage = make('div', 'rm-stage');
    const plate = make('div', 'rm-plate');
    const sheen = make('div', 'rm-sheen');
    const field = make('div', 'rm-field');
    const holder = document.createElement('div');
    holder.innerHTML = `<svg viewBox="0 0 ${W} ${H}" xmlns="${NS}">${staticMarks()}</svg>`;
    const svg = holder.firstChild;   // built here, then dealt out to the three bands
    plate.append(field, sheen);
    stage.append(plate);

    // live parts
    const segEls = SEGS.map(([, , k]) => svg.appendChild(svgEl('line',
      k && k.startsWith('sub:') ? { class: 'rm-sub', 'data-g': k.slice(4) } : {})));
    // aala's hop is drawn out / drawn back through a mask
    const mid = `rmMask${++buildRoadmap.n}`;
    const defs = svg.insertBefore(svgEl('defs', {}), svg.firstChild);
    const mask = defs.appendChild(svgEl('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -50, y: -50, width: W + 100, height: H + 100 }));
    const maskPath = mask.appendChild(svgEl('path', { stroke: '#fff', 'stroke-width': 8, fill: 'none' }));
    const dashEls = DASHES.map(([, , k]) => svg.appendChild(svgEl('line', k ? { class: 'rm-dash rm-sub', 'data-g': k } : { class: 'rm-dash' })));
    const curveEls = CURVES.map((f, i) => svg.appendChild(svgEl('path', i === 0 ? { class: 'rm-dash' } : (CURVE_GROUPS[i] ? { class: 'rm-sub', 'data-g': CURVE_GROUPS[i] } : {}))));
    curveEls[0].setAttribute('mask', `url(#${mid})`);
    const arrow = svg.appendChild(svgEl('path', { class: 'rm-arrow' }));
    const tagEls = TAGS.map(([, , , t, a, cls, k]) => {
      const e = svgEl('text', { 'text-anchor': a });
      const c = [cls, k && 'rm-sub'].filter(Boolean).join(' ');
      if (c) e.setAttribute('class', c);
      if (k) e.setAttribute('data-g', k);
      e.textContent = t;
      return svg.appendChild(e);
    });
    const btns = {};
    const btnHome = new Map();
    const pin = (k, el) => {
      if (pinned.has(k)) {
        pinned.delete(k);
        if (!(el && el.matches(':hover'))) shown(k, false);
      } else {
        shown(k, true);
        pinned.add(k);
      }
      if (el) el.classList.toggle('is-pinned', pinned.has(k));
    };
    // A door (a dot with a link) opens only after being held for HOLD ms; a ring fills meanwhile.
    // A short press just pins it like any other dot.
    const HOLD = 5000;
    const door = (b, n) => {
      const C = 2 * Math.PI * 17;
      b.insertAdjacentHTML('beforeend',
        `<svg class="rm-ring" viewBox="-20 -20 40 40" aria-hidden="true"><circle r="17" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>`);
      const ring = b.querySelector('circle');
      let t0 = 0, raf = 0, p = 0, going = false;
      const paint = () => { ring.setAttribute('stroke-dashoffset', `${C * (1 - p)}`); b.style.setProperty('--hold', p.toFixed(3)); };
      const tick = (now) => {
        if (going) {
          p = Math.min(1, (now - t0) / HOLD);
          paint();
          if (p >= 1) { going = false; b.classList.add('is-through'); setTimeout(() => { location.hash = n.link; }, 380); return; }
        } else {
          p = Math.max(0, p - 0.06);   // let go: the ring runs back
          paint();
          if (p <= 0) { raf = 0; b.classList.remove('is-holding'); return; }
        }
        raf = requestAnimationFrame(tick);
      };
      const start = (e) => {
        if (e.button != null && e.button !== 0) return;
        going = true; t0 = performance.now() - p * HOLD;
        b.classList.add('is-holding');
        if (!raf) raf = requestAnimationFrame(tick);
      };
      const stop = () => { going = false; if (!raf) raf = requestAnimationFrame(tick); };
      b.addEventListener('pointerdown', (e) => { start(e); try { b.setPointerCapture(e.pointerId); } catch (_) {} });
      b.addEventListener('pointerup', stop);
      b.addEventListener('pointercancel', stop);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(e); } });
      b.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') stop(); });
      let downAt = 0;
      b.addEventListener('pointerdown', () => { downAt = performance.now(); });
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (performance.now() - downAt < 300) pin(n.id, b);   // a tap pins
      });
    };
    const unpin = (k) => {
      if (!pinned.has(k)) return;
      pinned.delete(k);
      shown(k, false);
      const b = btns[k]; if (b) b.classList.remove('is-pinned');
    };
    // fold / unfold second-level marks
    const held = new Set();
    // A click pins a group open; it stays until its line folds it away (or a second click).
    const pinned = new Set();
    const shown = (k, on) => {
      if (!on && pinned.has(k)) return;
      if (on) held.add(k); else held.delete(k);
      field.querySelectorAll(`.rm-sub[data-g="${k}"]`).forEach((e) => e.classList.toggle('is-on', held.has(k)));
    };

    // Fold state. sini shows the stretch [A, B] of its length (drawing units);
    // the two branches grow out of it (KM, KA); aala's hop is drawn to D.
    const F = { A: 90, B: 90, KM: 0, KA: 0, D: 0 };
    const ON_SINI = new Set(['snow', 'annih', 'mobius', 'limb', 'sini']);
    const visible = (id) => {
      if (ON_SINI.has(id)) return F.B > F.A && N[id].x >= F.A - 0.5 && N[id].x <= F.B + 0.5;
      if (id === 'moon') return F.KM > 0.98;
      if (id === 'alpha') return F.KA > 0.98;
      return true;
    };
    const setLine = (e, p, q) => {
      e.setAttribute('x1', p[0]); e.setAttribute('y1', p[1]); e.setAttribute('x2', q[0]); e.setAttribute('y2', q[1]);
    };
    const draw = () => {
      SEGS.forEach(([a, b, k], i) => {
        let p = a(), q = b();
        const e = segEls[i];
        if (k === 'sini') {
          const span = q[0] - p[0] || 1;
          const t1 = Math.max(0, Math.min(1, (F.A - p[0]) / span));
          const t2 = Math.max(0, Math.min(1, (F.B - p[0]) / span));
          if (t2 <= t1) { e.style.display = 'none'; return; }
          e.style.display = '';
          [p, q] = [mix(p, q, t1), mix(p, q, t2)];
        } else if (k === 'moon' || k === 'alpha') {
          const kk = k === 'moon' ? F.KM : F.KA;
          if (kk <= 0) { e.style.display = 'none'; return; }
          e.style.display = '';
          q = mix(p, q, kk);
        }
        setLine(e, p, q);
      });
      DASHES.forEach(([a, b], i) => setLine(dashEls[i], a(), b()));
      CURVES.forEach((f, i) => curveEls[i].setAttribute('d', f()));
      // aala's hop
      maskPath.setAttribute('d', curveEls[0].getAttribute('d'));
      const len = maskPath.getTotalLength();
      maskPath.setAttribute('stroke-dasharray', `${len} ${len}`);
      maskPath.setAttribute('stroke-dashoffset', `${len * (1 - F.D)}`);
      const [sx, sy] = at('split');
      arrow.setAttribute('d', `M${sx - 28} ${sy + 2} L${sx - 14} ${sy + 13} L${sx - 30} ${sy + 18}`);
      arrow.style.opacity = F.D > 0.97 ? 1 : 0;
      TAGS.forEach(([id, dx, dy, , , , k], i) => {
        const [x, y] = at(id);
        tagEls[i].setAttribute('x', x + dx); tagEls[i].setAttribute('y', y + dy);
        if (!k) tagEls[i].style.opacity = visible(id) ? 1 : 0;
      });
      for (const n of NODES) {
        const b = btns[n.id];
        const [x, y] = at(n.id);
        b.style.left = `${(x / W) * 100}%`;
        b.style.top = `${(y / H) * 100}%`;
        const v = visible(n.id);
        if (b.classList.contains('is-gone') === v) {
          b.classList.toggle('is-gone', !v);
          if (!v) { pinned.delete(n.id); b.classList.remove('is-pinned'); if (held.has(n.id)) shown(n.id, false); }
        }
      }
    };

    NODES.forEach((n) => {
      const b = make(n.link ? 'a' : 'button', 'rm-dot' + (n.link ? ' is-door' : ''));
      if (n.link) b.href = n.link; else b.type = 'button';
      b.setAttribute('aria-label', n.name);
      // touch: a tap folds / unfolds
      if (!n.link) b.addEventListener('click', (e) => { e.stopPropagation(); pin(n.id, b); });
      else door(b, n);
      btns[n.id] = b;
      btnHome.set(b, n);
    });
    draw();

    // ---- split into three bands, each its own layer that leans on its own ----
    const BANDS = [
      { k: 'aala', cy: 130, half: 110 },
      { k: 'sini', cy: 320, half: 120 },
      { k: 'nia', cy: 535, half: 95 },
    ];
    const bandOf = (x0, y0) => ((x0 >= 850 && y0 < 260) || y0 < 180 ? 0 : y0 < 440 ? 1 : 2);
    const where = (e) => {
      const t = e.tagName;
      if (t === 'line') return [+e.getAttribute('x1'), +e.getAttribute('y1')];
      if (t === 'path') { const m = /M\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/.exec(e.getAttribute('d') || ''); return m ? [+m[1], +m[2]] : [0, 0]; }
      return [+e.getAttribute('x') || 0, +e.getAttribute('y') || 0];
    };
    for (const B of BANDS) {
      B.layer = make('div', 'rm-layer');
      B.layer.style.transformOrigin = `50% ${(B.cy / H) * 100}%`;
      B.svg = svgEl('svg', { class: 'rm-svg', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
      B.layer.append(B.svg);
      field.append(B.layer);
      B.x = 0; B.y = 0; B.tx = 0; B.ty = 0;
    }
    for (const e of Array.from(svg.children)) {
      if (e.tagName === 'defs') { BANDS[0].svg.append(e); continue; }
      BANDS[bandOf(...where(e))].svg.append(e);
    }
    svg.remove();
    for (const [b, n] of btnHome) BANDS[bandOf(n.x, n.y)].layer.append(b);

    for (const n of NODES) {
      const b = btns[n.id];
      b.addEventListener('pointerenter', () => shown(n.id, true));
      b.addEventListener('pointerleave', () => shown(n.id, false));
      b.addEventListener('focus', () => shown(n.id, true));
      b.addEventListener('blur', () => shown(n.id, false));
    }
    // Visitors: their own zone. Entering it opens them; they stay open for OPEN_MS, then fold.
    // After folding, leave and come back to open them again.
    let visitTimer = 0;
    const openVisit = () => {
      if (held.has('visit')) return;
      shown('visit', true);
      clearTimeout(visitTimer);
      visitTimer = setTimeout(() => shown('visit', false), OPEN_MS + 450);
    };
    field.querySelectorAll('.rm-hit').forEach((r) => {
      const k = r.dataset.hit;
      if (k === 'visit') { r.addEventListener('pointerenter', openVisit); return; }
      r.addEventListener('pointerenter', () => shown(k, true));
      r.addEventListener('click', (e) => { e.stopPropagation(); pin(k, r); });
      r.addEventListener('pointerleave', () => shown(k, false));
    });

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(pointer: fine)').matches;

    // ---- unfolding / folding, one machine per line, each with its own zone ----
    // closed -> opening -> open (OPEN_MS) -> closing -> closed
    const S0 = 90, S1 = 820, MOON = 690, ALPHA = 780;
    const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    const cl = (t) => Math.max(0, Math.min(1, t));
    // zones in drawing units (y): aala above 180, sini 180–440, nia below (nia does not fold)
    const zoneOf = (yy) => (yy == null ? null : yy < 180 ? 'aala' : yy < 440 ? 'sini' : 'nia');
    const M = {
      aala: { mode: 'closed', tp: 0, again: false, timer: 0 },
      sini: { mode: 'closed', tp: 0, again: false, timer: 0 },
      nia: { mode: 'closed', tp: 0, again: false, timer: 0 },   // nia does not fold; only its name comes and goes
    };
    const nameOn = (k, on) => field.querySelectorAll(`.rm-sub[data-g="name-${k}"]`).forEach((e) => e.classList.toggle('is-on', on));
    const openUp = (k) => {
      const m = M[k];
      if (!m) return;
      if (m.mode === 'closing') { m.again = true; return; }
      if (m.mode !== 'closed') return;
      nameOn(k, true);
      if (k === 'nia') { hold(m, 'nia'); return; }
      m.mode = 'opening'; m.tp = 0; kick();
    };
    const hold = (m, k) => {
      m.mode = 'open';
      clearTimeout(m.timer);
      m.timer = setTimeout(() => {
        const key = k || Object.keys(M).find((x) => M[x] === m);
        nameOn(key, false);
        if (key === 'nia') { m.mode = 'closed'; return; }
        m.mode = 'closing'; m.tp = 0; kick();
      }, OPEN_MS);
    };
    const settle = (k) => { const m = M[k]; m.mode = 'closed'; if (m.again) { m.again = false; openUp(k); } };
    const fold = (dt) => {
      let busy = false;
      const a = M.aala, s = M.sini;
      if (a.mode === 'opening') {
        a.tp += dt; busy = true;
        F.D = ease(cl(a.tp / 1.2));
        if (F.D >= 1) hold(a);
      } else if (a.mode === 'closing') {
        a.tp += dt; busy = true;
        F.D = 1 - ease(cl(a.tp / 0.9));
        if (F.D <= 0) { F.D = 0; unpin('aala'); unpin('summer'); settle('aala'); }
      }
      if (s.mode === 'opening') {
        s.tp += dt; busy = true;
        F.A = S0;
        F.B = S0 + (S1 - S0) * ease(cl(s.tp / 1.8));
        if (F.B >= MOON) F.KM = Math.min(1, F.KM + dt / 0.45);
        if (F.B >= ALPHA) F.KA = Math.min(1, F.KA + dt / 0.45);
        if (s.tp >= 1.8 && F.KM >= 1 && F.KA >= 1) hold(s);
      } else if (s.mode === 'closing') {
        s.tp += dt; busy = true;
        F.B = S1;
        let x0 = S0 + (S1 - S0) * ease(cl(s.tp / 1.8));
        if (x0 >= MOON - 130) F.KM = Math.max(0, F.KM - dt / 0.35);
        if (x0 >= ALPHA - 130) F.KA = Math.max(0, F.KA - dt / 0.35);
        if (F.KM > 0) x0 = Math.min(x0, MOON - 4);   // a branch goes home before the line passes it
        if (F.KA > 0) x0 = Math.min(x0, ALPHA - 4);
        F.A = x0;
        if (F.A >= S1 - 0.5) { F.A = F.B = S0; F.KM = F.KA = 0; settle('sini'); }
      }
      return busy;
    };

    // ---- lean toward the pointer, nearby dots drift to it ----
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0, px = null, py = null, last = 0;
    const aim = () => {
      for (const n of NODES) {
        n.tx = 0; n.ty = 0;
        if (px == null) continue;
        const vx = px - n.x, vy = py - n.y, d = Math.hypot(vx, vy);
        if (d < REACH && d > 0.01) {
          const k = Math.pow(1 - d / REACH, 2);
          const m = Math.min(PULL * k, d * 0.6);
          n.tx = (vx / d) * m; n.ty = (vy / d) * m;
        }
      }
    };
    const step = (now) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      let moving = false;
      for (const B of BANDS) {
        B.tx = 0; B.ty = 0;
        if (px != null) {
          const off = Math.abs(py - B.cy);
          const w = Math.max(0, 1 - Math.max(0, off - B.half) / 160);   // fades out beyond the band
          B.tx = Math.max(-1, Math.min(1, (px - W / 2) / (W / 2))) * w;
          B.ty = Math.max(-1, Math.min(1, (py - B.cy) / (B.half + 60))) * w;
        }
        B.x += (B.tx - B.x) * 0.08;
        B.y += (B.ty - B.y) * 0.08;
        B.layer.style.transform = `rotateX(${(-B.y * 9).toFixed(3)}deg) rotateY(${(B.x * 9).toFixed(3)}deg)`;
        if (Math.abs(B.tx - B.x) + Math.abs(B.ty - B.y) > 0.0005) moving = true;
      }
      for (const n of NODES) {
        n.dx += (n.tx - n.dx) * 0.14;
        n.dy += (n.ty - n.dy) * 0.14;
        if (Math.abs(n.tx - n.dx) + Math.abs(n.ty - n.dy) > 0.02) moving = true;
      }
      if (fold(dt)) moving = true;
      draw();
      if (moving) raf = requestAnimationFrame(step); else { raf = 0; last = 0; }
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };

    if (still) {
      // no motion: show everything at once, fold back after the same OPEN_MS
      const show = (k) => {
        const m = M[k];
        if (!m || m.mode === 'open') return;
        nameOn(k, true);
        if (k === 'aala') F.D = 1; else if (k === 'sini') Object.assign(F, { A: S0, B: S1, KM: 1, KA: 1 });
        draw(); m.mode = 'open';
        m.timer = setTimeout(() => {
          nameOn(k, false);
          if (k === 'aala') F.D = 0; else if (k === 'sini') Object.assign(F, { A: S0, B: S0, KM: 0, KA: 0 });
          draw(); m.mode = 'closed';
        }, OPEN_MS);
      };
      let zone = null;
      stage.addEventListener('pointermove', (e) => {
        const f = field.getBoundingClientRect();
        const z = zoneOf(((e.clientY - f.top) / f.height) * H);
        if (z !== zone) { zone = z; show(z); }
      });
      stage.addEventListener('pointerleave', () => { zone = null; });
      new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { show('aala'); show('sini'); show('nia'); openVisit(); } }), { threshold: 0.15 }).observe(stage);
      return stage;
    }

    if (!fine) {
      new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { openUp('aala'); openUp('sini'); openUp('nia'); openVisit(); } }), { threshold: 0.15 }).observe(stage);
      return stage;
    }
    let zone = null;
    window.addEventListener('pointermove', (e) => {
      if (!stage.isConnected) return;
      const r = stage.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      const f = field.getBoundingClientRect();
      px = ((e.clientX - f.left) / f.width) * W;
      py = ((e.clientY - f.top) / f.height) * H;
      // entering a line's zone (from outside it) unfolds that line
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      const z = inside ? zoneOf(py) : null;
      if (z !== zone) { zone = z; if (z) openUp(z); }
      aim();
      kick();
    }, { passive: true });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; px = py = null; zone = null; aim(); kick(); });
    return stage;
  };
})();
