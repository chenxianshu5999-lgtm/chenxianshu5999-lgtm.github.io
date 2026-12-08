// Roadmap — first screen of the hidden Register.
// Drawn after the owner's hand sketch (the lower, refined half is the one that counts).
// A glass plate that leans a little toward the pointer; every dot opens in place.
(() => {
  const W = 1000, H = 620;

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

  const T = (x, y, t, a = 'start', cls = '') =>
    `<text x="${x}" y="${y}" text-anchor="${a}"${cls ? ` class="${cls}"` : ''}>${t}</text>`;
  const L = (x1, y1, x2, y2, dash) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${dash ? ' class="rm-dash"' : ''}/>`;
  const P = (d, dash) => `<path d="${d}"${dash ? ' class="rm-dash"' : ''}/>`;

  function strokes() {
    const o = [];
    // aala
    o.push(T(0, 87, 'aala', 'start', 'rm-line'));
    o.push(L(90, 80, 400, 80), L(280, 80, 280, 52), T(280, 38, '夏夜', 'middle'));
    o.push(T(96, 114, '箱盒讨论的形式', 'start', 'rm-small'));
    o.push(P('M408 74 C 560 0, 760 10, 864 52', true), P('M852 42 L866 53 L850 58'));
    o.push(L(880, 40, 880, 220), T(864, 34, '〈分解〉', 'end'), T(864, 234, '〈天上〉', 'end'));
    // sini
    o.push(T(0, 307, 'sini', 'start', 'rm-line'));
    o.push(L(90, 300, 820, 300));
    for (const [x, n] of [[90, '雪山'], [250, '湮灭学概论'], [600, '幻肢']]) o.push(T(x, 334, n, 'middle'));
    o.push(T(430, 284, '莫比斯', 'middle'));
    o.push(L(398, 234, 462, 234), L(430, 206, 430, 262)); // Mobius mark
    o.push(L(690, 300, 690, 258), T(690, 244, '月亮', 'middle'));
    o.push(L(780, 300, 780, 360), T(780, 390, 'α-Time', 'middle', 'rm-latin'));
    o.push(L(250, 344, 250, 392, true), T(250, 416, '超长期复原路线', 'middle', 'rm-small'));
    // nia
    o.push(T(0, 507, 'nia', 'start', 'rm-line'));
    o.push(L(14, 522, 14, 580, true), T(0, 606, '像个托儿所', 'start', 'rm-small'));
    o.push(P('M150 474 C 170 478, 184 488, 188 496'), T(120, 470, '死言'));
    o.push(L(202, 500, 236, 500), T(244, 506, '月鬼'), T(190, 540, '石德里泽', 'middle'));
    o.push(P('M478 496 C 500 482, 520 478, 548 478'), P('M478 504 C 500 514, 520 516, 548 516'));
    o.push(T(556, 484, 'Noe', 'start', 'rm-latin'), T(556, 522, 'leng', 'start', 'rm-latin'));
    o.push(T(470, 558, '思林伯格', 'middle'));
    // visitors
    o.push('<rect x="640" y="488" width="12" height="12" class="rm-box"/>', T(662, 500, '访客'));
    for (const [x, a, b] of [[730, 'K', 'β-Time'], [790, 'R', '幻肢'], [850, 'M9', '语言支']]) {
      o.push(T(x, 500, a, 'middle', 'rm-latin'), P(`M${x} 510 c -6 10, 6 16, 0 26`), T(x, 558, b, 'middle'));
    }
    // hill of devices
    o.push(T(962, 34, '○ □ • △', 'middle', 'rm-legend'));
    o.push(`<text x="962" y="62" class="rm-v">器件之丘（可以随时取用的超越性工具）</text>`);
    return `<svg class="rm-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${o.join('')}</svg>`;
  }

  const make = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  window.buildRoadmap = function buildRoadmap() {
    const stage = make('div', 'rm-stage');
    const plate = make('div', 'rm-plate');
    const sheen = make('div', 'rm-sheen');
    const field = make('div', 'rm-field');
    field.innerHTML = strokes();
    plate.append(field, sheen);
    stage.append(plate);

    let open = null;
    const close = () => {
      if (!open) return;
      open.btn.classList.remove('is-open');
      open.btn.setAttribute('aria-expanded', 'false');
      const card = open.card;
      card.classList.remove('is-in');
      setTimeout(() => card.remove(), 260);
      open = null;
    };

    NODES.forEach((n, i) => {
      const b = make('button', 'rm-dot');
      b.type = 'button';
      b.style.left = `${(n.x / W) * 100}%`;
      b.style.top = `${(n.y / H) * 100}%`;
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
        const tag = make('p', 'rm-card-tag', `${n.line.toUpperCase()} / ${String(i + 1).padStart(2, '0')}`);
        const title = make('p', 'rm-card-title', n.name);
        card.append(tag, title);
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
        open = { btn: b, card };
      });
      field.append(b);
    });
    stage.addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    // Lean toward the pointer, eased.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(pointer: fine)').matches;
    if (!still && fine) {
      let tx = 0, ty = 0, x = 0, y = 0, mx = 50, my = 50, raf = 0;
      const step = () => {
        x += (tx - x) * 0.08;
        y += (ty - y) * 0.08;
        plate.style.transform = `rotateX(${(-y * 5).toFixed(3)}deg) rotateY(${(x * 7).toFixed(3)}deg)`;
        sheen.style.setProperty('--mx', `${mx.toFixed(1)}%`);
        sheen.style.setProperty('--my', `${my.toFixed(1)}%`);
        raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.0005 ? requestAnimationFrame(step) : 0;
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
        kick();
      }, { passive: true });
      stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
    }
    return stage;
  };
})();
