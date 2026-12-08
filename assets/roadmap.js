// Roadmap — first screen of the hidden Register.
// Drawn after the owner's hand sketch (the lower, refined half is the one that counts).
// A glass plate that leans a little toward the pointer; every dot opens in place.
// Dots near the pointer drift toward it, and the segments tied to them stretch.
(() => {
  const W = 1000, H = 620;
  const NS = 'http://www.w3.org/2000/svg';
  const REACH = 150;   // how far (in drawing units) a dot feels the pointer
  const PULL = 22;     // the most a dot will travel

  // Clickable dots. note / link may be left empty.
  const NODES = [
    { id: 'summer',  line: 'aala', x: 280, y: 52,  name: '夏夜' },
    { id: 'aala',    line: 'aala', x: 400, y: 80,  name: 'aala', note: '短线，可以蹦到别的线上。' },
    { id: 'split',   line: 'aala', x: 880, y: 40,  name: '分解母虫之夜' },
    { id: 'sky',     line: 'aala', x: 880, y: 220, name: '天上蠕虫馆' },
    { id: 'snow',    line: 'sini', x: 90,  y: 300, name: '雪山' },
    { id: 'annih',   line: 'sini', x: 250, y: 300, name: '湮灭学概论', note: '往下连着超长期复原路线。' },
    { id: 'mobius',  line: 'sini', x: 430, y: 300, name: '莫比斯' },
    { id: 'limb',    line: 'sini', x: 600, y: 300, name: '幻肢', note: '一名员工的精神发病录。超文本视觉小说，试玩版。', link: '#phantom-limb' },
    { id: 'moon',    line: 'sini', x: 690, y: 258, name: '月亮' },
    { id: 'alpha',   line: 'sini', x: 780, y: 360, name: 'α-Time' },
    { id: 'sini',    line: 'sini', x: 820, y: 300, name: 'sini', note: '拉法蒂斯拉法蒂尼。' },
    { id: 'moonghost', line: 'nia', x: 190, y: 500, name: '月鬼', note: '死言、月鬼、石德里泽。' },
    { id: 'schling', line: 'nia',  x: 470, y: 500, name: '思林伯格', note: 'Noe、leng。' },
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
    // sini
    [node('snow'), node('annih')],
    [node('annih'), node('mobius')],
    [node('mobius'), node('limb')],
    [node('limb'), node('sini')],
    [() => mix(at('limb'), at('sini'), 90 / 220), node('moon')],
    [() => mix(at('limb'), at('sini'), 180 / 220), node('alpha')],
    // nia
    [() => [at('moonghost')[0] + 12, at('moonghost')[1]], fixed(236, 500)],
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
    ['moonghost', 54, 6, '月鬼', 'start'],
    ['moonghost', 0, 40, '石德里泽', 'middle', '', 'moonghost'],
    ['schling', 0, 58, '思林伯格', 'middle'],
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
    o.push(T(0, 87, 'aala', 'start', 'rm-line'), T(96, 114, '箱盒讨论的形式', 'start', 'rm-small', 'aala'));
    o.push(HIT(-6, 60, 90, 40, 'aala'));
    o.push(T(0, 307, 'sini', 'start', 'rm-line'));
    o.push(L(398, 234, 462, 234), L(430, 206, 430, 262)); // Mobius mark
    o.push(T(250, 416, '超长期复原路线', 'middle', 'rm-small', 'annih'));
    o.push(T(0, 507, 'nia', 'start', 'rm-line'));
    o.push(L(14, 522, 14, 580, true, 'nia'), T(0, 606, '像个托儿所', 'start', 'rm-small', 'nia'));
    o.push(HIT(-6, 480, 70, 40, 'nia'));
    o.push(T(120, 470, '死言', 'start', '', 'moonghost'));
    o.push(T(556, 484, 'Noe', 'start', 'rm-latin', 'schling'), T(556, 522, 'leng', 'start', 'rm-latin', 'schling'));
    o.push('<rect x="640" y="488" width="12" height="12" class="rm-box"/>', T(662, 500, '访客'));
    for (const [x, a, b] of [[730, 'K', 'β-Time'], [790, 'R', '幻肢'], [850, 'M9', '语言支']]) {
      o.push(T(x, 500, a, 'middle', 'rm-latin', 'visit'), P(`M${x} 510 c -6 10, 6 16, 0 26`, 'visit'), T(x, 558, b, 'middle', '', 'visit'));
    }
    o.push(HIT(630, 470, 260, 110, 'visit'));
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
    for (const n of NODES) { n.dx = 0; n.dy = 0; n.tx = 0; n.ty = 0; }
    const stage = make('div', 'rm-stage');
    const plate = make('div', 'rm-plate');
    const sheen = make('div', 'rm-sheen');
    const field = make('div', 'rm-field');
    field.innerHTML = `<svg class="rm-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true" xmlns="${NS}">${staticMarks()}</svg>`;
    const svg = field.firstChild;
    plate.append(field, sheen);
    stage.append(plate);

    // live parts
    const segEls = SEGS.map(() => svg.appendChild(svgEl('line', {})));
    const dashEls = DASHES.map(([, , k]) => svg.appendChild(svgEl('line', k ? { class: 'rm-dash rm-sub', 'data-g': k } : { class: 'rm-dash' })));
    const curveEls = CURVES.map((f, i) => svg.appendChild(svgEl('path', i === 0 ? { class: 'rm-dash' } : (CURVE_GROUPS[i] ? { class: 'rm-sub', 'data-g': CURVE_GROUPS[i] } : {}))));
    const arrow = svg.appendChild(svgEl('path', {}));
    const tagEls = TAGS.map(([, , , t, a, cls, k]) => {
      const e = svgEl('text', { 'text-anchor': a });
      const c = [cls, k && 'rm-sub'].filter(Boolean).join(' ');
      if (c) e.setAttribute('class', c);
      if (k) e.setAttribute('data-g', k);
      e.textContent = t;
      return svg.appendChild(e);
    });
    const btns = {};

    const draw = () => {
      SEGS.forEach(([a, b], i) => {
        const [x1, y1] = a(), [x2, y2] = b();
        const e = segEls[i];
        e.setAttribute('x1', x1); e.setAttribute('y1', y1); e.setAttribute('x2', x2); e.setAttribute('y2', y2);
      });
      DASHES.forEach(([a, b], i) => {
        const [x1, y1] = a(), [x2, y2] = b();
        const e = dashEls[i];
        e.setAttribute('x1', x1); e.setAttribute('y1', y1); e.setAttribute('x2', x2); e.setAttribute('y2', y2);
      });
      CURVES.forEach((f, i) => curveEls[i].setAttribute('d', f()));
      const [sx, sy] = at('split');
      arrow.setAttribute('d', `M${sx - 28} ${sy + 2} L${sx - 14} ${sy + 13} L${sx - 30} ${sy + 18}`);
      TAGS.forEach(([id, dx, dy], i) => {
        const [x, y] = at(id);
        tagEls[i].setAttribute('x', x + dx); tagEls[i].setAttribute('y', y + dy);
      });
      for (const n of NODES) {
        const b = btns[n.id];
        const [x, y] = at(n.id);
        b.style.left = `${(x / W) * 100}%`;
        b.style.top = `${(y / H) * 100}%`;
        if (open && open.btn === b) { open.card.style.left = b.style.left; open.card.style.top = b.style.top; }
      }
    };

    let open = null;
    const close = () => {
      if (!open) return;
      open.btn.classList.remove('is-open');
      if (!open.btn.matches(':hover')) shown(open.id, false);
      open.btn.setAttribute('aria-expanded', 'false');
      const card = open.card;
      card.classList.remove('is-in');
      setTimeout(() => card.remove(), 260);
      open = null;
    };

    NODES.forEach((n, i) => {
      const b = make('button', 'rm-dot');
      b.type = 'button';
      b.setAttribute('aria-label', n.name);
      b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const same = open && open.btn === b;
        close();
        if (same) return;
        const card = make('div', 'rm-card' + (n.x > 640 ? ' is-left' : '') + (n.y > 420 ? ' is-up' : ''));
        card.style.left = b.style.left;
        card.style.top = b.style.top;
        card.append(
          make('p', 'rm-card-tag', `${n.line.toUpperCase()} / ${String(i + 1).padStart(2, '0')}`),
          make('p', 'rm-card-title', n.name),
        );
        if (n.note) card.append(make('p', 'rm-card-note', n.note));
        if (n.link) {
          const a = make('a', 'rm-card-link', 'Enter →');
          a.href = n.link;
          card.append(a);
        }
        card.addEventListener('click', (ev) => ev.stopPropagation());
        field.append(card);
        requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('is-in')));
        b.classList.add('is-open');
        b.setAttribute('aria-expanded', 'true');
        open = { btn: b, card, id: n.id };
      });
      btns[n.id] = b;
      field.append(b);
    });
    draw();

    // fold / unfold second-level marks
    const held = new Set();
    const shown = (k, on) => {
      if (on) held.add(k); else held.delete(k);
      svg.querySelectorAll(`.rm-sub[data-g="${k}"]`).forEach((e) => e.classList.toggle('is-on', held.has(k)));
    };
    for (const n of NODES) {
      const b = btns[n.id];
      b.addEventListener('pointerenter', () => shown(n.id, true));
      b.addEventListener('pointerleave', () => { if (!(open && open.btn === b)) shown(n.id, false); });
      b.addEventListener('focus', () => shown(n.id, true));
      b.addEventListener('blur', () => { if (!(open && open.btn === b)) shown(n.id, false); });
    }
    svg.querySelectorAll('.rm-hit').forEach((r) => {
      const k = r.dataset.hit;
      r.addEventListener('pointerenter', () => shown(k, true));
      r.addEventListener('pointerleave', () => shown(k, false));
    });
    stage.addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(pointer: fine)').matches;
    if (still || !fine) return stage;

    // Lean toward the pointer and let nearby dots drift to it, both eased.
    let tx = 0, ty = 0, x = 0, y = 0, mx = 50, my = 50, raf = 0, px = null, py = null;
    const aim = () => {
      for (const n of NODES) {
        n.tx = 0; n.ty = 0;
        if (px == null || (open && open.btn === btns[n.id])) continue;
        const vx = px - n.x, vy = py - n.y, d = Math.hypot(vx, vy);
        if (d < REACH && d > 0.01) {
          const k = Math.pow(1 - d / REACH, 2);
          const m = Math.min(PULL * k, d * 0.6);
          n.tx = (vx / d) * m; n.ty = (vy / d) * m;
        }
      }
    };
    const step = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      plate.style.transform = `rotateX(${(-y * 5).toFixed(3)}deg) rotateY(${(x * 7).toFixed(3)}deg)`;
      sheen.style.setProperty('--mx', `${mx.toFixed(1)}%`);
      sheen.style.setProperty('--my', `${my.toFixed(1)}%`);
      let moving = Math.abs(tx - x) + Math.abs(ty - y) > 0.0005;
      for (const n of NODES) {
        n.dx += (n.tx - n.dx) * 0.14;
        n.dy += (n.ty - n.dy) * 0.14;
        if (Math.abs(n.tx - n.dx) + Math.abs(n.ty - n.dy) > 0.02) moving = true;
      }
      draw();
      raf = moving ? requestAnimationFrame(step) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    window.addEventListener('pointermove', (e) => {
      if (!stage.isConnected) return;
      const r = stage.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      mx = ((e.clientX - r.left) / r.width) * 100;
      my = ((e.clientY - r.top) / r.height) * 100;
      const f = svg.getBoundingClientRect();
      px = ((e.clientX - f.left) / f.width) * W;
      py = ((e.clientY - f.top) / f.height) * H;
      aim();
      kick();
    }, { passive: true });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; px = py = null; aim(); kick(); });
    return stage;
  };
})();
