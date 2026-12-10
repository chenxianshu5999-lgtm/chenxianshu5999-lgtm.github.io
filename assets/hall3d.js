// Walk-in 3D gallery. Opened from the Gallery page ("Walk in"). Loaded only
// when asked for, so the normal gallery stays light.
//
// Scale: one unit is one metre. Every picture hangs at its real size, worked
// out from the Size field (F/P/M/S canvas numbers, "a × b cm", or common paper
// sizes). Works with no size get a stand-in size per category (see DEFAULT_LONG)
// and the label leaves the size out, as the gallery does.
//
// Layout and route: a vestibule, then one room per category in the gallery's
// order (a category too long for one room continues in a second). Each room is
// entered at the south end of its west wall and left at the south end of its
// east wall. Works run clockwise: up the west wall, along the north wall, down
// the east wall to the exit, so the visit reads left to right and ends at the
// door to the next room. The south wall carries the room's title.
//
// Pure black and white, like the rest of the site: unlit white rooms drawn with
// black lines (the inner hall inverts them). Pictures have no frames.

import * as THREE from './vendor/three.module.min.js';

const EYE = 1.6;          // eye height
const CENTRE = 1.45;      // hanging centre line
const DOOR_W = 1.6, DOOR_H = 2.6, DOOR_OFF = 0.7; // door width, height, distance from the south corner
const WALL_T = 0.24;      // wall thickness between rooms
const CORNER = 0.9;       // nothing hangs closer than this to a corner
const NEAR_DOOR = 0.5;    // ... or to a door
const LABEL_W = 0.15, LABEL_H = 0.094, LABEL_GAP = 0.1;
const FONT = '"Atkinson Hyperlegible", "PingFang SC", "Hiragino Sans", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

// Japanese canvas standards, long × short side in cm.
const STD = {
  F: { 0: [18, 14], 1: [22.7, 15.8], 2: [24, 19], 3: [27.3, 22], 4: [33.3, 24.2], 6: [41, 31.8], 8: [45.5, 38], 10: [53, 45.5], 12: [60.6, 50], 15: [65.2, 53], 20: [72.7, 60.6], 25: [80.3, 65.2], 30: [91, 72.7], 40: [100, 80.3], 50: [116.7, 91], 60: [130.3, 97], 80: [145.5, 112], 100: [162, 130.3], 120: [194, 130.3], 130: [194, 162], 150: [227.3, 181.8], 200: [259, 194], 300: [291, 218], 500: [333.3, 248.5] },
  P: { 4: [33.3, 22], 6: [41, 27.3], 8: [45.5, 33.3], 10: [53, 41], 12: [60.6, 45.5], 15: [65.2, 50], 20: [72.7, 53], 25: [80.3, 60.6], 30: [91, 65.2], 40: [100, 72.7], 50: [116.7, 80.3], 60: [130.3, 89.4], 80: [145.5, 97], 100: [162, 112], 120: [194, 112], 150: [227.3, 162], 200: [259, 181.8] },
  M: { 4: [33.3, 19], 6: [41, 24.2], 8: [45.5, 27.3], 10: [53, 33.3], 12: [60.6, 41], 15: [65.2, 45.5], 20: [72.7, 50], 25: [80.3, 53], 30: [91, 60.6], 40: [100, 65.2], 50: [116.7, 72.7], 60: [130.3, 80.3], 80: [145.5, 89.4], 100: [162, 97], 120: [194, 97] },
};
const PAPER = [
  [/木炭紙判|木炭纸判|木炭紙|木炭纸/, 65], [/A1/i, 84.1], [/A2/i, 59.4], [/A3/i, 42], [/A4/i, 29.7], [/A5/i, 21],
  [/B2/i, 72.8], [/B3/i, 51.5], [/B4/i, 36.4], [/B5/i, 25.7], [/四つ切|四开/, 54.2], [/八つ切|八开/, 38.2],
];
// Stand-in long side (cm) for works with no size, by category.
const DEFAULT_LONG = { Oil: 72.7, Illustration: 42, Training: 54.2, Draft: 29.7, Concept: 29.7 };

// Size field -> long side in metres, or null.
function longSide(size) {
  if (!size) return null;
  const s = String(size);
  const two = s.match(/(\d+(?:\.\d+)?)\s*[×xX*✕]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?/);
  if (two) {
    const k = two[3] === 'mm' ? 0.001 : two[3] === 'm' ? 1 : 0.01;
    return Math.max(+two[1], +two[2]) * k;
  }
  const std = s.match(/([FPMS])\s*(\d+)/i);
  if (std) {
    const kind = std[1].toUpperCase(), n = +std[2];
    const t = STD[kind === 'S' ? 'F' : kind];
    if (t && t[n]) return t[n][0] / 100;
  }
  for (const [re, cm] of PAPER) if (re.test(s)) return cm / 100;
  return null;
}

function dims(w) {
  const r = w.ratio > 0 ? w.ratio : 1;
  const given = longSide(w.size);
  const L = given || (DEFAULT_LONG[w.category] || 42) / 100;
  const paper = !/油|oil|板|综合|綜合|mixed|丙烯|acryl/i.test(w.medium || '') && w.category !== 'Oil';
  return { w: r >= 1 ? L : L * r, h: r >= 1 ? L / r : L, depth: paper ? 0.004 : 0.035, estimated: !given };
}

const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
const ROMAN = ['', ' I', ' II', ' III', ' IV', ' V', ' VI'];

export async function openHall({ works, categories, inner = false, md, onClose }) {
  try { await document.fonts.load(`400 40px ${FONT}`); } catch { /* fall back to system fonts */ }
  const ink = inner ? '#ffffff' : '#000000', paperCol = inner ? '#000000' : '#ffffff';
  const C = { bg: new THREE.Color(paperCol), line: new THREE.Color(ink) };

  // ---------- plan ----------
  const order = [...categories];
  for (const w of works) if (!order.includes(w.category)) order.push(w.category);
  const groups = order.map((c) => ({ label: c || 'Other', works: works.filter((w) => (w.category || 'Other') === (c || 'Other') || (!c && !w.category)) }))
    .filter((g) => g.works.length);

  // Columns: one work, or two stacked (salon hang) for long runs of small works.
  function columnsOf(g) {
    const items = g.works.map((work) => ({ work, ...dims(work) }));
    const avg = items.reduce((a, b) => a + Math.max(b.w, b.h), 0) / items.length;
    const tier = items.length > 24 && avg < 0.46;
    const cols = [];
    const colW = (its) => Math.max(...its.map((i) => i.w + LABEL_GAP + LABEL_W));
    if (tier) {
      for (let i = 0; i < items.length; i += 2) {
        const its = items.slice(i, i + 2);
        cols.push({ items: its, w: colW(its), gap: 0.42 });
      }
    } else {
      for (const it of items) cols.push({ items: [it], w: colW([it]), gap: Math.max(0.55, 0.22 * it.w + 0.38) });
    }
    // Vertical placement.
    for (const c of cols) {
      if (c.items.length === 1) {
        const it = c.items[0];
        it.cy = Math.max(CENTRE, 0.55 + it.h / 2);
      } else {
        const [a, b] = c.items, sp = 0.16;
        let top = CENTRE + (a.h + sp + b.h) / 2;
        if (top - a.h - sp - b.h < 0.45) top = 0.45 + a.h + sp + b.h;
        a.cy = top - a.h / 2; b.cy = top - a.h - sp - b.h / 2;
      }
    }
    return cols;
  }

  // Usable wall runs for a room W deep (z) and L long (x).
  const runs = (W, L, last) => {
    const side = W - CORNER - (DOOR_OFF + DOOR_W + NEAR_DOOR);
    return [side, L - 2 * CORNER, last ? W - 2 * CORNER : side];
  };
  // Greedy fill of the three runs; returns how many columns fit.
  function fill(cols, W, L, last) {
    const caps = runs(W, L, last), walls = [[], [], []];
    let i = 0;
    for (let k = 0; k < 3; k++) {
      let used = 0;
      while (i < cols.length) {
        const c = cols[i];
        const need = (walls[k].length ? used : c.gap) + c.w + c.gap;
        if (need > caps[k]) break;
        used = need; walls[k].push(c); i++;
      }
    }
    return { n: i, walls, caps };
  }

  const rooms = [];
  let x = 0;
  // Vestibule.
  rooms.push({ title: inner ? 'Inner hall' : 'Gallery', vestibule: true, x0: x, L: 5.6, W: 6.4, H: 3.4, walls: [[], [], []] });
  x += 5.6 + WALL_T;
  const allCols = groups.map((g) => ({ g, cols: columnsOf(g) }));
  // Room sizes to try, smallest first, kept to sensible proportions.
  const cands = [];
  for (let W = 6; W <= 13.01; W += 0.5) for (let L2 = 6; L2 <= 18.01; L2 += 0.5) {
    if (L2 < W * 0.75 || L2 > W * 1.6) continue;
    cands.push([W, L2]);
  }
  cands.sort((a, b) => a[0] * a[1] - b[0] * b[1]);
  const capMax = runs(13, 18, false).reduce((a, b) => a + b, 0);
  allCols.forEach(({ g, cols }, gi) => {
    const lastGroup = gi === allCols.length - 1;
    // A category too long for one room is cut into rooms of about equal length.
    const T = cols.reduce((a, c) => a + c.w + c.gap, 0);
    const n = Math.max(1, Math.ceil(T / (capMax * 0.85)));
    const chunks = [];
    let cur = [], acc = 0;
    for (const c of cols) {
      if (cur.length && acc + c.w + c.gap > (T / n) * (chunks.length + 1) + 0.01 && chunks.length < n - 1) { chunks.push(cur); cur = []; }
      cur.push(c); acc += c.w + c.gap;
    }
    chunks.push(cur);
    const made = [];
    for (let ci = 0; ci < chunks.length; ci++) {
      const chunk = chunks[ci];
      const finalChunk = ci === chunks.length - 1;
      let pick = null;
      for (const [W, L2] of cands) {
        const f = fill(chunk, W, L2, lastGroup && finalChunk);
        if (f.n === chunk.length) { pick = { W, L: L2, f }; break; }
      }
      if (!pick) {
        pick = { W: 13, L: 18, f: fill(chunk, 13, 18, false) };
        if (!pick.f.n) continue; // a work wider than any wall
        const spill = chunk.slice(pick.f.n);
        if (finalChunk) chunks.push(spill); else chunks[ci + 1] = spill.concat(chunks[ci + 1]);
      }
      const done = chunk.slice(0, pick.f.n);
      let topY = 0;
      for (const c of done) for (const it of c.items) topY = Math.max(topY, it.cy + it.h / 2);
      const H = Math.max(3.4, Math.ceil((topY + 0.95) * 10) / 10, pick.W >= 10 ? 4.2 : 0);
      const count = done.reduce((a, c) => a + c.items.length, 0);
      const room = { title: g.label, base: g.label, x0: x, L: pick.L, W: pick.W, H, walls: pick.f.walls, caps: pick.f.caps, count };
      rooms.push(room); made.push(room);
      x += pick.L + WALL_T;
    }
    if (made.length > 1) made.forEach((r, i) => { r.title = `${g.label}${ROMAN[i + 1] || ` ${i + 1}`}`; });
  });
  rooms[rooms.length - 1].last = true;
  rooms.forEach((r, i) => { r.i = i; r.x1 = r.x0 + r.L; r.zN = -r.W; r.westDoor = i > 0; r.eastDoor = !r.last; });
  const DZ1 = -(DOOR_OFF + DOOR_W), DZ0 = -DOOR_OFF, DZC = (DZ0 + DZ1) / 2;

  // ---------- scene ----------
  const root = document.createElement('div');
  root.className = 'hall3d' + (inner ? ' is-inner' : '');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '3D gallery');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(C.bg, 1);
  const canvas = renderer.domElement;
  canvas.className = 'hall-gl';
  canvas.tabIndex = 0;
  root.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 200);
  camera.rotation.order = 'YXZ';

  const faceMat = new THREE.MeshBasicMaterial({ color: C.bg, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const lineMat = new THREE.LineBasicMaterial({ color: C.line });
  const P = [], L = [];
  const quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
  const seg = (a, b) => L.push(...a, ...b);
  // A vertical wall face between two floor points, from y0 to y1.
  const wall = (x0, z0, x1, z1, y0, y1) => quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]);

  for (const r of rooms) {
    const { x0, x1, zN, H } = r, zS = 0;
    quad([x0, 0, zS], [x1, 0, zS], [x1, 0, zN], [x0, 0, zN]);
    quad([x0, H, zS], [x1, H, zS], [x1, H, zN], [x0, H, zN]);
    wall(x0, zN, x1, zN, 0, H); wall(x0, zS, x1, zS, 0, H);
    for (const [wx, door] of [[x0, r.westDoor], [x1, r.eastDoor]]) {
      if (door) {
        wall(wx, zN, wx, DZ1, 0, H); wall(wx, DZ0, wx, zS, 0, H); wall(wx, DZ1, wx, DZ0, DOOR_H, H);
        seg([wx, 0, zN], [wx, 0, DZ1]); seg([wx, 0, DZ0], [wx, 0, zS]);
        seg([wx, 0, DZ1], [wx, DOOR_H, DZ1]); seg([wx, 0, DZ0], [wx, DOOR_H, DZ0]); seg([wx, DOOR_H, DZ1], [wx, DOOR_H, DZ0]);
      } else {
        wall(wx, zN, wx, zS, 0, H); seg([wx, 0, zN], [wx, 0, zS]);
      }
      seg([wx, H, zN], [wx, H, zS]);
    }
    seg([x0, 0, zN], [x1, 0, zN]); seg([x0, 0, zS], [x1, 0, zS]);
    seg([x0, H, zN], [x1, H, zN]); seg([x0, H, zS], [x1, H, zS]);
    for (const [cx, cz] of [[x0, zN], [x1, zN], [x0, zS], [x1, zS]]) seg([cx, 0, cz], [cx, H, cz]);
    // Passage through the wall to the next room.
    if (r.eastDoor) {
      const a = x1, b = x1 + WALL_T;
      quad([a, 0, DZ1], [b, 0, DZ1], [b, 0, DZ0], [a, 0, DZ0]);
      quad([a, DOOR_H, DZ1], [b, DOOR_H, DZ1], [b, DOOR_H, DZ0], [a, DOOR_H, DZ0]);
      wall(a, DZ1, b, DZ1, 0, DOOR_H); wall(a, DZ0, b, DZ0, 0, DOOR_H);
      for (const z of [DZ1, DZ0]) { seg([a, 0, z], [b, 0, z]); seg([a, DOOR_H, z], [b, DOOR_H, z]); }
    }
  }

  // Benches in the larger rooms, facing the north wall.
  const benches = [];
  for (const r of rooms) {
    if (r.vestibule || r.W < 8 || r.L < 8) continue;
    const bw = 1.7, bd = 0.42, bh = 0.44, cx = r.x0 + r.L / 2, cz = r.zN + r.W * 0.55;
    const xa = cx - bw / 2, xb = cx + bw / 2, za = cz - bd / 2, zb = cz + bd / 2;
    quad([xa, bh, za], [xb, bh, za], [xb, bh, zb], [xa, bh, zb]);
    wall(xa, za, xb, za, 0, bh); wall(xa, zb, xb, zb, 0, bh); wall(xa, za, xa, zb, 0, bh); wall(xb, za, xb, zb, 0, bh);
    for (const y of [0, bh]) { seg([xa, y, za], [xb, y, za]); seg([xa, y, zb], [xb, y, zb]); seg([xa, y, za], [xa, y, zb]); seg([xb, y, za], [xb, y, zb]); }
    for (const [px, pz] of [[xa, za], [xb, za], [xa, zb], [xb, zb]]) seg([px, 0, pz], [px, bh, pz]);
    benches.push({ xa: xa - 0.25, xb: xb + 0.25, za: za - 0.25, zb: zb + 0.25 });
  }

  const faceGeo = new THREE.BufferGeometry();
  faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const faces = new THREE.Mesh(faceGeo, faceMat);
  scene.add(faces);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
  scene.add(new THREE.LineSegments(lineGeo, lineMat));

  // ---------- text on walls ----------
  const disposables = [faceGeo, lineGeo, faceMat, lineMat];
  function textPlane(lines, wM, hM, cw = 1024) {
    const px = cw / wM, ch = Math.round(hM * px);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d');
    g.fillStyle = ink; g.textBaseline = 'top';
    let y = 0;
    for (const ln of lines) {
      g.font = `${ln.bold ? 700 : 400} ${Math.round(ln.size * px)}px ${FONT}`;
      const words = String(ln.text);
      // wrap by characters when needed (CJK titles have no spaces)
      let row = '';
      const out = [];
      for (const ch2 of words) {
        if (g.measureText(row + ch2).width > cw && row) { out.push(row); row = ''; }
        row += ch2;
      }
      out.push(row);
      for (const o of out) { if (y + ln.size * px > ch) break; g.fillText(o, 0, y); y += ln.size * px * 1.3; }
      y += (ln.after || 0) * px;
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const geo = new THREE.PlaneGeometry(wM, hM);
    disposables.push(tex, mat, geo);
    return new THREE.Mesh(geo, mat);
  }
  // Place a plane flat on a wall: (x, y, z) is its centre, n the wall's inward normal.
  const onWall = (m, x2, y2, z2, n) => {
    m.position.set(x2 + n[0] * 0.003, y2, z2 + n[2] * 0.003);
    m.rotation.y = Math.atan2(n[0], n[2]);
    scene.add(m);
  };

  // ---------- pictures ----------
  const stops = [];      // the route, in order
  const pickables = [];
  for (const r of rooms) {
    if (r.vestibule) continue;
    const side = runs(r.W, r.L, r.last);
    // Wall runs, each with a start point, a reading direction and an inward normal.
    const defs = [
      { start: [r.x0, DZ1 - NEAR_DOOR], dir: [0, -1], n: [1, 0, 0], len: side[0], depth: r.L },
      { start: [r.x0 + CORNER, r.zN], dir: [1, 0], n: [0, 0, 1], len: side[1], depth: r.W },
      { start: [r.x1, r.zN + CORNER], dir: [0, 1], n: [-1, 0, 0], len: side[2], depth: r.L },
    ];
    r.walls.forEach((cols, k) => {
      if (!cols.length) return;
      const d = defs[k];
      const S = cols.reduce((a, c) => a + c.w, 0);
      const gapMax = Math.max(...cols.map((c) => c.gap)) * 2.4;
      const g = Math.min((d.len - S) / (cols.length + 1), gapMax);
      let s = (d.len - (S + g * (cols.length - 1))) / 2;
      for (const c of cols) {
        for (const it of c.items) {
          const along = s + it.w / 2;
          const px = d.start[0] + d.dir[0] * along, pz = d.start[1] + d.dir[1] * along;
          const mesh = makePicture(it);
          mesh.position.set(px + d.n[0] * it.depth / 2, it.cy, pz + d.n[2] * it.depth / 2);
          mesh.rotation.y = Math.atan2(d.n[0], d.n[2]);
          scene.add(mesh);
          // Label to the right, its top a little below the picture's centre.
          const lab = labelFor(it);
          const la = s + it.w + LABEL_GAP + LABEL_W / 2;
          const ly = Math.min(it.cy - it.h / 2 + LABEL_H / 2, 1.3);
          onWall(lab, d.start[0] + d.dir[0] * la, Math.max(ly, 0.5), d.start[1] + d.dir[1] * la, d.n);
          const stop = { it, w: it.w, room: r, mesh, centre: [px, it.cy, pz], n: d.n, wallDepth: d.depth, index: stops.length };
          mesh.userData.stop = stop;
          stops.push(stop);
          pickables.push(mesh);
        }
        s += c.w + g;
      }
    });
  }

  function makePicture(it) {
    const geo = new THREE.BoxGeometry(it.w, it.h, it.depth);
    const side = new THREE.MeshBasicMaterial({ color: C.bg });
    const front = new THREE.MeshBasicMaterial({ color: C.bg });
    const m = new THREE.Mesh(geo, [side, side, side, side, front, side]);
    // Lines: where the picture meets the wall, and its thickness. No frame on the face.
    const hw = it.w / 2, hh = it.h / 2, zb = -it.depth / 2, zf = it.depth / 2;
    const pts = [
      -hw, -hh, zb, hw, -hh, zb, hw, -hh, zb, hw, hh, zb, hw, hh, zb, -hw, hh, zb, -hw, hh, zb, -hw, -hh, zb,
    ];
    if (it.depth > 0.01) for (const [a, b] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) pts.push(a, b, zb, a, b, zf - 0.0005);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    m.add(new THREE.LineSegments(lg, lineMat));
    disposables.push(geo, side, front, lg);
    m.userData.front = front;
    return m;
  }


  // Wall label beside a work: title, then year · medium · size. Text only.
  function labelFor(it) {
    const w = it.work;
    const meta = [w.year, w.medium, it.estimated ? '' : w.size].filter(Boolean).join(' · ');
    return textPlane([{ text: w.title || 'Untitled', size: 0.0135, after: 0.003 }, ...(meta ? [{ text: meta, size: 0.0095 }] : [])], LABEL_W, LABEL_H, 320);
  }

  // Room titles on the south wall; the vestibule's text on its east wall.
  const years = (list) => {
    const ys = list.map((s) => parseInt(s.it.work.year, 10)).filter((n) => n > 0);
    if (!ys.length) return '';
    const a = Math.min(...ys), b = Math.max(...ys);
    return a === b ? String(a) : `${a}–${b}`;
  };
  for (const r of rooms) {
    if (r.vestibule) {
      const list = rooms.filter((o) => !o.vestibule).map((o) => ({ text: `${o.title}   ${o.count}`, size: 0.085 }));
      const t = textPlane([
        { text: r.title, size: 0.3, after: 0.06 },
        { text: `${stops.length} works · ${rooms.length - 1} rooms · ${years(stops)}`, size: 0.085, after: 0.22 },
        ...list,
        { text: '→', size: 0.2 },
      ], 2.6, 2.3, 1024);
      onWall(t, r.x1, 1.75, r.zN + 0.7 + 1.3, [-1, 0, 0]);
      continue;
    }
    const mine = stops.filter((s) => s.room === r);
    const t = textPlane([
      { text: r.title, size: 0.3, after: 0.05 },
      { text: [`${r.count} ${r.count === 1 ? 'work' : 'works'}`, years(mine)].filter(Boolean).join(' · '), size: 0.075 },
    ], 3.2, 0.7, 1024);
    onWall(t, r.x0 + Math.min(r.L / 2, 2.6 + 1.6), 1.85, 0, [0, 0, -1]);
  }

  // ---------- interface ----------
  const ui = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const top = ui('div', 'hall-top');
  const leave = ui('button', 'hall-btn', 'Leave'); leave.type = 'button';
  const where = ui('span', 'hall-where');
  const map = ui('canvas', 'hall-map');
  map.setAttribute('aria-label', 'Floor plan: tap to walk there');
  top.append(leave, where);
  root.append(top, map);
  const info = ui('div', 'hall-info'); info.hidden = true;
  const nav = ui('div', 'hall-nav');
  const prev = ui('button', 'hall-btn', '← Previous'); prev.type = 'button';
  const count = ui('span', 'hall-count');
  const next = ui('button', 'hall-btn', 'Next →'); next.type = 'button';
  nav.append(prev, count, next);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hint = ui('p', 'hall-hint', coarse
    ? 'Drag to look around. Tap the floor to walk, tap a picture to stand in front of it. Next follows the route.'
    : 'Drag to look around. Click the floor to walk, click a picture to stand in front of it. W A S D or arrow keys to move. Next follows the route.');
  root.append(info, nav, hint);
  document.body.append(root);
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  // ---------- movement ----------
  const pos = new THREE.Vector3(rooms[0].x0 + 0.9, EYE, -3.6);
  let yaw = yawOf(1, -0.12), pitch = 0;
  let glide = null, focus = null, hiTex = null, shift = 0;
  const R = 0.3;
  function walkable(x2, z2) {
    for (const b of benches) if (x2 > b.xa && x2 < b.xb && z2 > b.za && z2 < b.zb) return false;
    for (const r of rooms) {
      if (x2 >= r.x0 + R && x2 <= r.x1 - R && z2 >= r.zN + R && z2 <= -R) return true;
      if (r.eastDoor && x2 >= r.x1 - R - 0.01 && x2 <= r.x1 + WALL_T + R + 0.01 && z2 >= DZ1 + R && z2 <= DZ0 - R) return true;
    }
    return false;
  }
  const roomAt = (x2) => {
    for (const r of rooms) if (x2 <= r.x1 + WALL_T / 2) return r.i;
    return rooms.length - 1;
  };
  const clampIn = (x2, z2) => {
    const r = rooms[roomAt(x2)];
    return [Math.min(Math.max(x2, r.x0 + R + 0.05), r.x1 - R - 0.05), Math.min(Math.max(z2, r.zN + R + 0.05), -R - 0.05)];
  };
  // Does the straight walk a->b cross a bench?
  const hitsBench = (a, b) => benches.find((bn) => {
    for (let t = 0; t <= 1; t += 0.05) {
      const x2 = a[0] + (b[0] - a[0]) * t, z2 = a[1] + (b[1] - a[1]) * t;
      if (x2 > bn.xa && x2 < bn.xb && z2 > bn.za && z2 < bn.zb) return true;
    }
    return false;
  });
  function route(to) {
    const pts = [[pos.x, pos.z]];
    const a = roomAt(pos.x), b = roomAt(to[0]);
    if (a < b) for (let k = a; k < b; k++) pts.push([rooms[k].x1 - 0.7, DZC], [rooms[k + 1].x0 + 0.7, DZC]);
    if (a > b) for (let k = a; k > b; k--) pts.push([rooms[k].x0 + 0.7, DZC], [rooms[k - 1].x1 - 0.7, DZC]);
    pts.push(to);
    // Step round benches.
    for (let i = 0; i < pts.length - 1; i++) {
      const bn = hitsBench(pts[i], pts[i + 1]);
      if (!bn) continue;
      const corners = [[bn.xa - 0.05, bn.za - 0.05], [bn.xb + 0.05, bn.za - 0.05], [bn.xa - 0.05, bn.zb + 0.05], [bn.xb + 0.05, bn.zb + 0.05]];
      const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      const ok = corners.filter((c) => !hitsBench(pts[i], c) && !hitsBench(c, pts[i + 1]));
      const best = (ok.length ? ok : corners).sort((p, q) => len(pts[i], p) + len(p, pts[i + 1]) - len(pts[i], q) - len(q, pts[i + 1]))[0];
      pts.splice(i + 1, 0, best);
      i++;
    }
    return pts;
  }
  function goTo(to, endYaw, endPitch, onArrive, endShift = 0) {
    const pts = route(to);
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    glide = { pts, i: 1, total, left: total, t: 0, endYaw, endPitch, onArrive, endShift };
  }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));

  function viewFor(stop) {
    const it = stop.it, fy = THREE.MathUtils.degToRad(camera.fov);
    const fx = 2 * Math.atan(Math.tan(fy / 2) * camera.aspect);
    const dH = it.h / 0.56 / (2 * Math.tan(fy / 2));
    const dW = it.w / 0.84 / (2 * Math.tan(fx / 2));
    const d = Math.min(Math.max(dH, dW, 0.85), stop.wallDepth - 0.8);
    // The camera stays level and the frame is shifted instead (like a shift
    // lens), so the picture keeps its right angles and sits above the caption.
    const yNow = (it.cy - EYE) / (d * Math.tan(fy / 2));
    return { x: stop.centre[0] + stop.n[0] * d, z: stop.centre[2] + stop.n[2] * d, yaw: Math.atan2(stop.n[0], stop.n[2]), pitch: 0, shift: yNow - 0.24 };
  }
  function focusStop(stop) {
    if (!stop) return;
    const v = viewFor(stop);
    setFocus(null);
    goTo([v.x, v.z], v.yaw, v.pitch, () => setFocus(stop), v.shift);
    lastStop = stop.index;
    updateCount();
  }
  let lastStop = -1;
  function walkTo(x2, z2) {
    setFocus(null);
    let [tx, tz] = walkable(x2, z2) ? [x2, z2] : clampIn(x2, z2);
    if (!walkable(tx, tz)) return;
    const heading = yawOf(tx - pos.x, tz - pos.z);
    goTo([tx, tz], Math.hypot(tx - pos.x, tz - pos.z) > 0.3 ? heading : yaw, 0);
  }
  function near(stop, m) { const v = viewFor(stop); return Math.hypot(v.x - pos.x, v.z - pos.z) < m; }
  function nearestStop() {
    let best = null, bd = Infinity;
    for (const s of stops) {
      const v = viewFor(s), d = Math.hypot(v.x - pos.x, v.z - pos.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function step(dir) {
    if (!stops.length) return;
    let k;
    if (focus) k = focus.index + dir;
    else if (roomAt(pos.x) === 0) k = dir > 0 ? 0 : stops.length - 1; // from the vestibule: the start (or the end)
    else if (lastStop >= 0 && (glide || near(stops[lastStop], 3))) k = lastStop + dir;
    else { const n = nearestStop(); k = n.index + (dir > 0 ? 0 : -1); }
    k = (k + stops.length) % stops.length;
    focusStop(stops[k]);
  }
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));

  // ---------- info panel ----------
  function setFocus(stop) {
    if (hiTex && (!stop || hiTex.stop !== stop)) { dropHi(); }
    focus = stop;
    info.replaceChildren();
    info.hidden = !stop;
    root.classList.toggle('has-info', !!stop);
    if (!stop) { updateCount(); return; }
    const w = stop.it.work;
    const title = ui('h3', 'hall-title', w.title || 'Untitled');
    info.append(title);
    const dl = ui('dl', 'hall-fields');
    for (const [k, v] of [['Year', w.year], ['Medium', w.medium], ['Size', w.size]]) if (v) dl.append(ui('dt', '', k), ui('dd', '', String(v)));
    if (dl.children.length) info.append(dl);
    if (w.description) {
      const t = md ? md(w.description) : ui('p', '', w.description);
      t.classList.add('hall-text');
      if (w.secret) {
        t.hidden = true;
        title.classList.add('is-knock');
        let n = 0, last = 0;
        title.addEventListener('click', () => {
          const now = Date.now(); n = now - last < 600 ? n + 1 : 1; last = now;
          if (n === 3) { n = 0; t.hidden = !t.hidden; }
        });
      }
      info.append(t);
    }
    loadHi(stop);
    updateCount();
  }
  function updateCount() {
    const k = focus ? focus.index : lastStop;
    count.textContent = k >= 0 ? `${k + 1} / ${stops.length}` : `${stops.length} works`;
  }

  // ---------- textures ----------
  // Pictures in the room you are in and the rooms either side are loaded,
  // at a resolution that suits their real size; the one you stand before is
  // loaded again at full resolution.
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = new Map(); // stop -> texture | 'loading'
  let active = 0;
  const queue = [];
  function readImage(src, maxPx) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const s = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.naturalWidth * s)); cv.height = Math.max(1, Math.round(img.naturalHeight * s));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const t = new THREE.CanvasTexture(cv);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = Math.min(8, maxAniso);
        resolve(t);
      };
      img.onerror = reject;
      img.src = src;
    });
  }
  const srcOf = (stop) => { const p = stop.it.work.image || ''; return p.startsWith('/') ? p.slice(1) : p; };
  function apply(stop, t) {
    const f = stop.mesh.userData.front;
    f.map = t; f.color.set(0xffffff); f.needsUpdate = true;
  }
  function pump() {
    while (active < 3 && queue.length && !closed) {
      const stop = queue.shift();
      if (tex.get(stop) !== 'queued') continue;
      tex.set(stop, 'loading'); active++;
      const px = Math.round(Math.min(1024, Math.max(384, Math.max(stop.it.w, stop.it.h) * 1300)));
      readImage(srcOf(stop), px).then((t) => {
        if (closed || tex.get(stop) !== 'loading') { t.dispose(); return; }
        tex.set(stop, t);
        if (!(hiTex && hiTex.stop === stop && hiTex.t)) apply(stop, t);
      }).catch(() => tex.delete(stop)).finally(() => { active--; pump(); });
    }
  }
  function manage() {
    const ci = roomAt(pos.x);
    const want = stops.filter((s) => Math.abs(s.room.i - ci) <= 1 && !tex.has(s))
      .sort((a, b) => Math.hypot(a.centre[0] - pos.x, a.centre[2] - pos.z) - Math.hypot(b.centre[0] - pos.x, b.centre[2] - pos.z));
    for (const s of want) { tex.set(s, 'queued'); queue.push(s); }
    queue.sort((a, b) => Math.hypot(a.centre[0] - pos.x, a.centre[2] - pos.z) - Math.hypot(b.centre[0] - pos.x, b.centre[2] - pos.z));
    for (const [s, t] of tex) {
      if (Math.abs(s.room.i - ci) < 3) continue;
      if (t && t.isTexture) {
        t.dispose();
        const f = s.mesh.userData.front;
        f.map = null; f.color.copy(C.bg); f.needsUpdate = true;
      }
      tex.delete(s);
    }
    pump();
  }
  function loadHi(stop) {
    if (hiTex && hiTex.stop === stop) return;
    dropHi();
    const h = { stop, t: null };
    hiTex = h;
    readImage(srcOf(stop), 2048).then((t) => {
      if (closed || hiTex !== h) { t.dispose(); return; }
      h.t = t; apply(stop, t);
    }).catch(() => {});
  }
  function dropHi() {
    if (!hiTex) return;
    const h = hiTex; hiTex = null;
    if (h.t) {
      const low = tex.get(h.stop);
      if (low && low.isTexture) apply(h.stop, low);
      else { const f = h.stop.mesh.userData.front; f.map = null; f.color.copy(C.bg); f.needsUpdate = true; }
      h.t.dispose();
    }
  }

  // ---------- input ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) { drag.moved = true; glide = null; quiet(); }
    // Grab the view: the scene follows the finger.
    const k = THREE.MathUtils.degToRad(camera.fov) / canvas.clientHeight;
    yaw += dx * k; pitch = Math.min(1.2, Math.max(-1.2, pitch + dy * k));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = !drag.moved && e.type === 'pointerup';
    drag = null;
    if (tap) pick(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([faces, ...pickables], false)[0];
    if (!hit) return;
    quiet();
    if (hit.object.userData.stop) { focusStop(hit.object.userData.stop); return; }
    const p = hit.point;
    if (p.y < 0.02) { walkTo(p.x, p.z); return; }
    // A wall or bench: walk to just in front of it.
    const d = ray.ray.direction, h = Math.hypot(d.x, d.z) || 1;
    walkTo(p.x - (d.x / h) * 0.9, p.z - (d.z / h) * 0.9);
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    glide = null; if (focus) setFocus(null); quiet();
    move(-e.deltaY * 0.004, 0);
  }, { passive: false });
  function move(fwd, side) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const sx = Math.cos(yaw), sz = -Math.sin(yaw);
    const nx = pos.x + fx * fwd + sx * side, nz = pos.z + fz * fwd + sz * side;
    if (walkable(nx, nz)) { pos.x = nx; pos.z = nz; }
    else if (walkable(nx, pos.z)) pos.x = nx;
    else if (walkable(pos.x, nz)) pos.z = nz;
  }
  const keys = new Set();
  const onKey = (e) => {
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'Escape') { if (focus) setFocus(null); else close(); e.preventDefault(); return; }
    if (e.key === 'n' || e.key === 'PageDown' || e.key === ' ') { step(1); e.preventDefault(); return; }
    if (e.key === 'p' || e.key === 'PageUp') { step(-1); e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k); glide = null; if (focus) setFocus(null); quiet(); e.preventDefault();
    }
  };
  const onKeyUp = (e) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  let quieted = false;
  function quiet() { if (!quieted) { quieted = true; hint.classList.add('is-gone'); } }

  // ---------- floor plan ----------
  const plan = { minX: -0.2, maxX: x - WALL_T + 0.2, minZ: -Math.max(...rooms.map((r) => r.W)) - 0.2, maxZ: 0.2 };
  let mapScale = 1;
  function sizeMap() {
    const wpx = Math.min(240, window.innerWidth * 0.42);
    mapScale = wpx / (plan.maxX - plan.minX);
    const hpx = (plan.maxZ - plan.minZ) * mapScale;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    map.width = Math.round(wpx * dpr); map.height = Math.round(hpx * dpr);
    map.style.width = `${wpx}px`; map.style.height = `${hpx}px`;
  }
  const toMap = (x2, z2) => [(x2 - plan.minX) * mapScale, (z2 - plan.minZ) * mapScale];
  function drawMap() {
    const g = map.getContext('2d'), dpr = map.width / parseFloat(map.style.width);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, map.width, map.height);
    g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1;
    for (const r of rooms) {
      const [ax, az] = toMap(r.x0, r.zN), [bx, bz] = toMap(r.x1, 0);
      g.beginPath();
      // Walls with the door gaps left open.
      const [, d1] = toMap(0, DZ1), [, d0] = toMap(0, DZ0);
      g.moveTo(ax, az); g.lineTo(bx, az);
      if (r.eastDoor) { g.lineTo(bx, d1); g.moveTo(bx, d0); }
      g.lineTo(bx, bz); g.lineTo(ax, bz);
      if (r.westDoor) { g.lineTo(ax, d0); g.moveTo(ax, d1); }
      g.lineTo(ax, az);
      g.stroke();
    }
    for (const s of stops) {
      const [mx, mz] = toMap(s.centre[0] + s.n[0] * 0.45, s.centre[2] + s.n[2] * 0.45);
      const on = focus === s;
      g.fillRect(mx - (on ? 2 : 1), mz - (on ? 2 : 1), on ? 4 : 2, on ? 4 : 2);
    }
    const [px, pz] = toMap(pos.x, pos.z);
    g.beginPath(); g.arc(px, pz, 3.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(px, pz); g.lineTo(px - Math.sin(yaw) * 11, pz - Math.cos(yaw) * 11); g.stroke();
  }
  map.addEventListener('click', (e) => {
    const r = map.getBoundingClientRect();
    const x2 = (e.clientX - r.left) / mapScale + plan.minX, z2 = (e.clientY - r.top) / mapScale + plan.minZ;
    quiet(); walkTo(x2, z2);
  });

  // ---------- loop ----------
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    sizeMap();
  }
  const onResize = () => resize();
  window.addEventListener('resize', onResize);
  resize();

  let closed = false, raf = 0, lastT = performance.now(), manageT = 0, whereText = '';
  function frame(now) {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (keys.size) {
      const sp = 2.2 * dt, turn = 1.8 * dt;
      if (keys.has('arrowleft')) yaw += turn;
      if (keys.has('arrowright')) yaw -= turn;
      move((keys.has('w') || keys.has('arrowup') ? sp : 0) - (keys.has('s') || keys.has('arrowdown') ? sp : 0),
        (keys.has('d') ? sp : 0) - (keys.has('a') ? sp : 0));
    }
    if (glide) {
      const g = glide;
      g.t += dt;
      const speed = Math.min(2.6, 0.5 + g.left * 1.6) * Math.min(1, 0.35 + g.t * 1.6);
      let adv = speed * dt;
      while (adv > 0 && g.i < g.pts.length) {
        const [tx, tz] = g.pts[g.i];
        const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz);
        if (d <= adv) { pos.x = tx; pos.z = tz; adv -= d; g.left -= d; g.i++; }
        else { pos.x += (dx / d) * adv; pos.z += (dz / d) * adv; g.left -= adv; adv = 0; }
      }
      const moving = g.i < g.pts.length;
      let wantYaw = g.endYaw;
      if (moving && g.left > 1.1 && g.total > 1.6) {
        const [tx, tz] = g.pts[g.i];
        wantYaw = yawOf(tx - pos.x, tz - pos.z);
      }
      yaw = dampAngle(yaw, wantYaw, moving ? 4 : 7, dt);
      pitch = damp(pitch, moving && g.left > 1.1 ? 0 : g.endPitch, moving ? 3 : 7, dt);
      if (!moving && Math.abs(wrap(yaw - g.endYaw)) < 0.004 && Math.abs(pitch - g.endPitch) < 0.004) {
        yaw = g.endYaw; pitch = g.endPitch; shift = g.endShift; glide = null;
        if (g.onArrive) g.onArrive();
      }
    }
    // Lens shift: eases to the glide's target, and back to none when walking freely.
    const wantShift = glide ? (glide.i < glide.pts.length && glide.left > 1.1 ? 0 : glide.endShift) : (focus ? shift : 0);
    shift = damp(shift, wantShift, 6, dt);
    camera.position.copy(pos);
    camera.rotation.set(pitch, yaw, 0);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] = shift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    manageT -= dt;
    if (manageT <= 0) { manageT = 0.4; manage(); }
    const r = rooms[roomAt(pos.x)];
    if (r.title !== whereText) { whereText = r.title; where.textContent = r.title; }
    drawMap();
    renderer.render(scene, camera);
  }
  updateCount();
  raf = requestAnimationFrame(frame);
  canvas.focus({ preventScroll: true });

  // ---------- leaving ----------
  // The phone's back button leaves the hall rather than the gallery.
  history.pushState({ hall3d: true }, '', location.href);
  const onPop = () => close(true);
  window.addEventListener('popstate', onPop);
  leave.addEventListener('click', () => close());
  function close(fromPop) {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('popstate', onPop);
    dropHi();
    for (const t of tex.values()) if (t && t.isTexture) t.dispose();
    for (const d of disposables) d.dispose();
    renderer.dispose();
    root.remove();
    document.documentElement.style.overflow = prevOverflow;
    if (!fromPop && history.state && history.state.hall3d) history.back();
    if (onClose) onClose();
  }
  return { close, rooms, stops };
}
