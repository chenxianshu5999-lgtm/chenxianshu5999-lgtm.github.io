// Walk-in 3D gallery for the oil paintings. Opened from the Gallery page
// ("Walk in"); loaded only when asked for, so the normal gallery stays light.
//
// Scale: one unit is one metre. Every painting hangs at its real size, worked
// out from the Size field (F/P/M/S canvas numbers, or "a × b cm"). A painting
// with no size hangs as an F30 for now, and its label leaves the size out.
//
// The rooms follow a small contemporary gallery: warm white plaster walls with
// a shadow gap at the floor, a pale oak floor, a white ceiling with black
// track lights, one warm spotlight per painting, a leather bench in the middle.
// The inner hall is the same room in charcoal on dark concrete.
//
// Route: a small entrance, then the room(s). You enter at the south end of the
// west wall and the paintings run clockwise (west, north, east, then south
// wall), so the visit reads left to right and ends back by the door. A longer
// run continues into a second room through a door at the south end of the
// east wall.

import * as THREE from './vendor/three.module.min.js';

// The whole hall is built at real size and then shown a little larger than
// life (rooms, paintings, furniture alike), with your eye kept at 1.6 m, so
// everything reads bigger on a screen. Inside the code, positions stay in
// real-size metres.
const SCALE = 1.15;
const EYE = 1.6 / SCALE;  // eye height, in real-size metres
const CENTRE = 1.45;      // hanging centre line
const DOOR_W = 1.5, DOOR_H = 2.3, DOOR_OFF = 0.7; // door width, height, distance from the south corner
const WALL_T = 0.24;      // wall thickness between rooms
const CORNER = 0.8;       // nothing hangs closer than this to a corner
const NEAR_DOOR = 0.5;    // ... or to a door
const LABEL_W = 0.13, LABEL_H = 0.052, LABEL_GAP = 0.12;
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
const DEFAULT_LONG = { Oil: 91, Illustration: 42, Training: 54.2, Draft: 29.7, Concept: 29.7 };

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

// ---------- procedural surfaces ----------
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
function canvasTex(w, h, draw, repeatM) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.metres = repeatM; // one tile covers this many metres
  return t;
}
// Painted plaster: an even colour with faint mottling and fine grain.
function plaster(base, amp) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r = rnd(7);
    for (let i = 0; i < 60; i++) {
      const x = r() * w, y = r() * h, rad = 40 + r() * 120;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const a = (r() - 0.5) * amp * 0.004;
      gr.addColorStop(0, a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.save(); g.translate(dx, dy); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); g.restore(); }
    }
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amp * 0.8; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
  }, 2.5);
}
// Oak boards, 18 cm wide, running along the rooms.
function oak() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rnd(11), boards = 12, bh = h / boards; // 12 boards = 2.16 m
    for (let b = 0; b < boards; b++) {
      let x = -r() * w;
      while (x < w) {
        const len = w * (0.45 + r() * 0.6);
        const tone = r();
        const c = [226 + tone * 8 - 4, 204 + tone * 8 - 4, 172 + tone * 7 - 3].map(Math.round);
        g.fillStyle = `rgb(${c})`;
        g.fillRect(x, b * bh, len, bh);
        // grain
        for (let k = 0; k < 26; k++) {
          const y0 = b * bh + r() * bh, amp2 = 1 + r() * 3, ph = r() * 6, fr = 0.004 + r() * 0.01;
          g.strokeStyle = `rgba(${r() < 0.5 ? '150,115,80' : '240,225,200'},${0.025 + r() * 0.045})`;
          g.lineWidth = 0.6 + r() * 1.4;
          g.beginPath();
          for (let xx = Math.max(0, x); xx < Math.min(w, x + len); xx += 8) {
            const yy = y0 + Math.sin(xx * fr + ph) * amp2;
            if (xx === Math.max(0, x)) g.moveTo(xx, yy); else g.lineTo(xx, yy);
          }
          g.stroke();
        }
        g.fillStyle = 'rgba(110,80,55,0.22)'; g.fillRect(x, b * bh, 1.2, bh); // board end
        x += len;
      }
      g.fillStyle = 'rgba(110,80,55,0.2)'; g.fillRect(0, b * bh, w, 1.2); // seam
    }
    // tile the board ends across the wrap
  }, 2.16);
}
// Polished concrete for the inner hall.
function concrete() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#56524d'; g.fillRect(0, 0, w, h);
    const r = rnd(5);
    for (let i = 0; i < 220; i++) {
      const x = r() * w, y = r() * h, rad = 20 + r() * 120, a = (r() - 0.5) * 0.12;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, a > 0 ? `rgba(255,250,240,${a})` : `rgba(0,0,0,${-a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
  }, 3);
}
// Soft shadow a painting casts on the wall (rectangle fills the middle 80%).
function shadowTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.filter = 'blur(9px)';
  g.fillStyle = '#000'; g.fillRect(26, 26, 204, 204);
  const t = new THREE.CanvasTexture(cv);
  return t;
}

export async function openHall({ works, inner = false, md, onClose }) {
  try { await document.fonts.load(`400 40px ${FONT}`); } catch { /* system fonts */ }
  const ink = inner ? '#ffffff' : '#000000'; // interface only
  const look = inner
    ? { wall: plaster('#34322f', 7), floor: concrete(), floorRough: 0.42, ceil: '#1d1c1b', gap: '#0c0c0c', bench: '#121212', track: '#0b0b0b', vinyl: '#d9d5ce', card: '#34322f', cardInk: '#ddd9d2', side: '#2a2724', hemi: [0xbdb8b0, 0x55504a, 0.9] }
    : { wall: plaster('#efede8', 5), floor: oak(), floorRough: 0.5, ceil: '#dcd9d2', gap: '#2a2725', bench: '#2c2a28', track: '#151515', vinyl: '#3a3835', card: '#fbfaf6', cardInk: '#2b2927', side: '#e6dfd2', hemi: [0xfffaf3, 0xe4ddd2, 2.1] };

  // ---------- plan ----------
  // A work marked "backOf" is the back of another canvas: it is not hung on
  // its own but shown when that painting is picked up and turned over.
  const backs = new Map();
  for (const w of works) if (w.backOf && w.backOf !== w.title && works.some((o) => o.title === w.backOf)) backs.set(w.backOf, w);
  const hung = works.filter((w) => !(w.backOf && backs.get(w.backOf) === w));
  const items = hung.map((work) => ({ work, back: backs.get(work.title) || null, ...dims(work) }));
  const cols = items.map((it) => ({ items: [it], w: it.w + LABEL_GAP + LABEL_W, gap: Math.max(0.6, 0.22 * it.w + 0.4) }));
  for (const c of cols) { const it = c.items[0]; it.cy = Math.max(CENTRE, 0.5 + it.h / 2); }

  // Usable wall runs for a room W deep (z) and L long (x). The last room uses
  // its south wall too, so the visit comes back round to the door.
  const runs = (W, L, last) => {
    const side = W - CORNER - (DOOR_OFF + DOOR_W + NEAR_DOOR);
    return last ? [side, L - 2 * CORNER, W - 2 * CORNER, L - 2 * CORNER] : [side, L - 2 * CORNER, side];
  };
  function fill(list, W, L, last) {
    const caps = runs(W, L, last), walls = caps.map(() => []);
    let i = 0;
    for (let k = 0; k < caps.length; k++) {
      let used = 0;
      while (i < list.length) {
        const c = list[i];
        const need = (walls[k].length ? used : c.gap) + c.w + c.gap;
        if (need > caps[k]) break;
        used = need; walls[k].push(c); i++;
      }
    }
    return { n: i, walls, caps };
  }
  const cands = [];
  for (let W = 6; W <= 12.01; W += 0.5) for (let L2 = 6; L2 <= 16.01; L2 += 0.5) {
    if (L2 < W * 0.9 || L2 > W * 1.7) continue;
    cands.push([W, L2]);
  }
  cands.sort((a, b) => a[0] * a[1] - b[0] * b[1]);

  const rooms = [];
  let x = 0;
  rooms.push({ title: inner ? 'Inner hall' : 'Oil Paintings', vestibule: true, x0: x, L: 4.4, W: 5.6, H: 3.3, walls: [] });
  x += 4.4 + WALL_T;
  let rest = cols;
  while (rest.length) {
    let pick = null;
    for (const [W, L2] of cands) { const f = fill(rest, W, L2, true); if (f.n === rest.length) { pick = { W, L: L2, f, last: true }; break; } }
    if (!pick) { pick = { W: 12, L: 16, f: fill(rest, 12, 16, false), last: false }; if (!pick.f.n) break; }
    const done = rest.slice(0, pick.f.n);
    rest = rest.slice(pick.f.n);
    let topY = 0;
    for (const c of done) for (const it of c.items) topY = Math.max(topY, it.cy + it.h / 2);
    const H = Math.max(3.5, Math.ceil((topY + 0.9) * 10) / 10);
    rooms.push({ title: 'Oil', x0: x, L: pick.L, W: pick.W, H, walls: pick.f.walls, count: done.length, last: pick.last });
    x += pick.L + WALL_T;
  }
  const real = rooms.filter((r) => !r.vestibule);
  if (real.length > 1) real.forEach((r, i) => { r.title = `Oil${ROMAN[i + 1]}`; });
  rooms[rooms.length - 1].last = true;
  rooms.forEach((r, i) => { r.i = i; r.x1 = r.x0 + r.L; r.zN = -r.W; r.westDoor = i > 0; r.eastDoor = i < rooms.length - 1; });
  const DZ1 = -(DOOR_OFF + DOOR_W), DZ0 = -DOOR_OFF, DZC = (DZ0 + DZ1) / 2;

  // ---------- renderer ----------
  const root = document.createElement('div');
  root.className = 'hall3d is-real' + (inner ? ' is-inner' : '');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '3D gallery');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(new THREE.Color(look.ceil), 1);
  const canvas = renderer.domElement;
  canvas.className = 'hall-gl';
  canvas.tabIndex = 0;
  root.append(canvas);

  const scene = new THREE.Scene();
  const world = new THREE.Group();
  world.scale.setScalar(SCALE);
  scene.add(world);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
  camera.rotation.order = 'YXZ';
  const disposables = [];
  const keep = (...a) => { disposables.push(...a); return a[0]; };

  // ---------- architecture ----------
  // Surfaces are collected per material, with UVs in metres so the textures
  // keep their real scale everywhere.
  const buf = () => ({ p: [], uv: [] });
  const B = { wall: buf(), floor: buf(), ceil: buf(), gap: buf() };
  const quad = (b, pts, uvs) => {
    const [a, c2, c3, d] = pts, [ua, ub, uc, ud] = uvs;
    b.p.push(...a, ...c2, ...c3, ...a, ...c3, ...d);
    b.uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };
  const flat = (b, x0, z0, x1, z1, y) => quad(b, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  // Vertical face from (x0,z0) to (x1,z1), y0..y1. u runs along the wall.
  const wall = (x0, z0, x1, z1, y0, y1, b = B.wall) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const u0 = alongX ? x0 : z0, u1 = alongX ? x1 : z1;
    quad(b, [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]);
    if (y0 === 0 && b === B.wall) quad(B.gap, [[x0, 0, z0], [x1, 0, z1], [x1, 0.014, z1], [x0, 0.014, z0]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  };
  for (const r of rooms) {
    const { x0, x1, zN, H } = r, zS = 0;
    flat(B.floor, x0, zS, x1, zN, 0); flat(B.ceil, x0, zS, x1, zN, H);
    wall(x0, zN, x1, zN, 0, H); wall(x0, zS, x1, zS, 0, H);
    for (const [wx, door] of [[x0, r.westDoor], [x1, r.eastDoor]]) {
      if (door) { wall(wx, zN, wx, DZ1, 0, H); wall(wx, DZ0, wx, zS, 0, H); wall(wx, DZ1, wx, DZ0, DOOR_H, H); }
      else wall(wx, zN, wx, zS, 0, H);
    }
    if (r.eastDoor) {
      const a = x1, b = x1 + WALL_T;
      flat(B.floor, a, DZ1, b, DZ0, 0); flat(B.wall, a, DZ1, b, DZ0, DOOR_H);
      wall(a, DZ1, b, DZ1, 0, DOOR_H); wall(a, DZ0, b, DZ0, 0, DOOR_H);
    }
  }
  const surface = (b, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.computeVertexNormals();
    keep(g, mat);
    const m = new THREE.Mesh(g, mat);
    world.add(m);
    return m;
  };
  const scaled = (t) => { t.repeat.set(1 / t.userData.metres, 1 / t.userData.metres); t.anisotropy = 8; return keep(t); };
  const wallMesh = surface(B.wall, new THREE.MeshStandardMaterial({ map: scaled(look.wall), roughness: 0.94, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const floorMesh = surface(B.floor, new THREE.MeshStandardMaterial({ map: scaled(look.floor), roughness: look.floorRough, side: THREE.DoubleSide }));
  const ceilMesh = surface(B.ceil, new THREE.MeshStandardMaterial({ color: look.ceil, roughness: 1, side: THREE.DoubleSide }));
  surface(B.gap, new THREE.MeshBasicMaterial({ color: look.gap, side: THREE.DoubleSide }));
  const solids = [wallMesh, floorMesh, ceilMesh];

  // Bench in the middle of each room, facing the north wall.
  const benches = [];
  const benchMat = keep(new THREE.MeshStandardMaterial({ color: look.bench, roughness: 0.55 }));
  const legMat = keep(new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.4, metalness: 0.6 }));
  for (const r of rooms) {
    if (r.vestibule || r.W < 7 || r.L < 7) continue;
    const bw = 1.8, bd = 0.46, bh = 0.44, cx = r.x0 + r.L / 2, cz = r.zN + r.W * 0.55;
    const seat = new THREE.Mesh(keep(new THREE.BoxGeometry(bw, 0.1, bd)), benchMat);
    seat.position.set(cx, bh - 0.05, cz); world.add(seat); solids.push(seat);
    const legGeo = keep(new THREE.BoxGeometry(0.06, bh - 0.1, bd - 0.08));
    for (const dx of [-bw / 2 + 0.14, bw / 2 - 0.14]) { const l = new THREE.Mesh(legGeo, legMat); l.position.set(cx + dx, (bh - 0.1) / 2, cz); world.add(l); }
    benches.push({ xa: cx - bw / 2 - 0.25, xb: cx + bw / 2 + 0.25, za: cz - bd / 2 - 0.25, zb: cz + bd / 2 + 0.25 });
  }

  // ---------- light ----------
  world.add(new THREE.HemisphereLight(look.hemi[0], look.hemi[1], look.hemi[2]));
  // A soft general wash from the ceiling of each room.
  for (const r of rooms) {
    for (const fx of r.vestibule ? [0.5] : [0.25, 0.75]) {
      const p = new THREE.PointLight(0xfff2e0, (inner ? 3 : 7) * (r.vestibule ? 0.6 : 1) * SCALE * SCALE, 0, 2);
      p.position.set(r.x0 + r.L * fx, r.H - 0.4, r.zN / 2);
      world.add(p);
    }
  }

  // ---------- text ----------
  function textPlane(lines, wM, hM, cw, opts = {}) {
    const px = cw / wM, ch = Math.round(hM * px);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d');
    if (opts.bg) { g.fillStyle = opts.bg; g.fillRect(0, 0, cw, ch); }
    const pad = (opts.pad || 0) * px;
    g.fillStyle = opts.ink; g.textBaseline = 'top';
    let y = pad;
    for (const ln of lines) {
      g.font = `${ln.bold ? 700 : 400} ${Math.round(ln.size * px)}px ${FONT}`;
      let row = '';
      const out = [];
      for (const ch2 of String(ln.text)) {
        if (g.measureText(row + ch2).width > cw - pad * 2 && row) { out.push(row); row = ''; }
        row += ch2;
      }
      out.push(row);
      for (const o of out) { if (y + ln.size * px > ch) break; g.fillText(o, pad, y); y += ln.size * px * 1.3; }
      y += (ln.after || 0) * px;
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: !opts.bg, roughness: 0.9 });
    const geo = new THREE.PlaneGeometry(wM, hM);
    keep(tex, mat, geo);
    return new THREE.Mesh(geo, mat);
  }
  const onWall = (m, x2, y2, z2, n, off = 0.003) => {
    m.position.set(x2 + n[0] * off, y2, z2 + n[2] * off);
    m.rotation.y = Math.atan2(n[0], n[2]);
    world.add(m);
    return m;
  };
  function labelFor(it) {
    const w = it.work;
    const meta = [w.year, w.medium, it.estimated ? '' : w.size].filter(Boolean).join(' · ');
    return textPlane([{ text: w.title || 'Untitled', size: 0.0115, after: 0.003 }, ...(meta ? [{ text: meta, size: 0.0082 }] : [])],
      LABEL_W, LABEL_H, 896, { bg: look.card, ink: look.cardInk, pad: 0.009 });
  }

  // ---------- paintings ----------
  const stops = [], pickables = [];
  const shadowMap = keep(shadowTex());
  const sideMat = keep(new THREE.MeshStandardMaterial({ color: look.side, roughness: 0.9 }));
  const fixtureMat = keep(new THREE.MeshStandardMaterial({ color: look.track, roughness: 0.45, metalness: 0.4 }));
  const fixtureGeo = keep(new THREE.CylinderGeometry(0.038, 0.032, 0.15, 20).rotateX(Math.PI / 2));
  const stemGeo = keep(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 8));
  for (const r of rooms) {
    if (r.vestibule) continue;
    const side = runs(r.W, r.L, r.last);
    const defs = [
      { start: [r.x0, DZ1 - NEAR_DOOR], dir: [0, -1], n: [1, 0, 0], len: side[0], depth: r.L },
      { start: [r.x0 + CORNER, r.zN], dir: [1, 0], n: [0, 0, 1], len: side[1], depth: r.W },
      { start: [r.x1, r.zN + CORNER], dir: [0, 1], n: [-1, 0, 0], len: side[2], depth: r.L },
      { start: [r.x1 - CORNER, 0], dir: [-1, 0], n: [0, 0, -1], len: side[3], depth: r.W },
    ];
    const offTrack = Math.min(1.25, (r.H - CENTRE) * Math.tan(Math.PI / 6) + 0.05);
    r.walls.forEach((list, k) => {
      if (!list.length) return;
      const d = defs[k];
      const S = list.reduce((a, c) => a + c.w, 0);
      const gapMax = Math.max(...list.map((c) => c.gap)) * 2.2;
      const g = Math.min((d.len - S) / (list.length + 1), gapMax);
      let s = (d.len - (S + g * (list.length - 1))) / 2;
      const along = [];
      for (const c of list) {
        const it = c.items[0];
        const a = s + it.w / 2;
        const px = d.start[0] + d.dir[0] * a, pz = d.start[1] + d.dir[1] * a;
        const mesh = makePainting(it);
        mesh.position.set(px + d.n[0] * it.depth / 2, it.cy, pz + d.n[2] * it.depth / 2);
        mesh.rotation.y = Math.atan2(d.n[0], d.n[2]);
        world.add(mesh);
        // Soft shadow below and behind the canvas.
        const sh = new THREE.Mesh(keep(new THREE.PlaneGeometry(it.w / 0.8 + 0.04, it.h / 0.8 + 0.04)),
          keep(new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadowMap, transparent: true, opacity: inner ? 0.55 : 0.32, depthWrite: false })));
        onWall(sh, px, it.cy - 0.045, pz, d.n, 0.002);
        const shadowOpacity = sh.material.opacity;
        // Label to the right, at about 1.3 m or the bottom of the painting.
        const la = s + it.w + LABEL_GAP + LABEL_W / 2;
        const ly = Math.max(0.55, Math.min(1.3, it.cy - it.h / 2 + LABEL_H / 2));
        const lab = onWall(labelFor(it), d.start[0] + d.dir[0] * la, ly, d.start[1] + d.dir[1] * la, d.n, 0.004);
        // Track spotlight aimed at the painting.
        const fx = px + d.n[0] * offTrack, fz = pz + d.n[2] * offTrack, fy = r.H - 0.17;
        const dist = Math.hypot(offTrack, fy - it.cy);
        const spot = new THREE.SpotLight(0xffecd6, (inner ? 20 : 13) * Math.max(1, dist * dist / 4.4) * SCALE * SCALE, 0,
          Math.min(0.8, Math.atan((Math.max(it.w, it.h) * 0.66 + 0.2) / dist)), 0.9, 2);
        spot.position.set(fx, fy, fz);
        spot.target.position.set(px, it.cy, pz);
        world.add(spot, spot.target);
        const head = new THREE.Mesh(fixtureGeo, fixtureMat);
        head.position.set(fx, fy, fz); head.lookAt(px, it.cy, pz); world.add(head);
        const stem = new THREE.Mesh(stemGeo, fixtureMat);
        stem.position.set(fx, r.H - 0.07, fz); world.add(stem);
        along.push([fx, fz]);
        const stop = { it, room: r, mesh, centre: [px, it.cy, pz], n: d.n, wallDepth: d.depth, index: stops.length, shadow: sh, shadowOpacity, home: { p: mesh.position.clone(), ry: mesh.rotation.y } };
        mesh.userData.stop = stop;
        stop.label = { x: lab.position.x, y: ly, z: lab.position.z, n: d.n };
        lab.userData.labelOf = stop;
        stops.push(stop); pickables.push(mesh, lab);
        s += c.w + g;
      }
      // The track the lights hang from, along this wall.
      const a0 = along[0], a1 = along[along.length - 1];
      const ext = 0.4, len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) + ext * 2;
      const rail = new THREE.Mesh(keep(new THREE.BoxGeometry(d.dir[0] ? len : 0.035, 0.03, d.dir[0] ? 0.035 : len)), fixtureMat);
      rail.position.set((a0[0] + a1[0]) / 2, r.H - 0.015, (a0[1] + a1[1]) / 2);
      world.add(rail);
    });
  }
  function makePainting(it) {
    const geo = keep(new THREE.BoxGeometry(it.w, it.h, it.depth));
    const front = keep(new THREE.MeshStandardMaterial({ color: look.side, roughness: 0.62 }));
    const back = it.back ? keep(new THREE.MeshStandardMaterial({ color: look.side, roughness: 0.8 })) : sideMat;
    const m = new THREE.Mesh(geo, [sideMat, sideMat, sideMat, sideMat, front, back]);
    m.userData.front = front;
    if (it.back) m.userData.back = back;
    return m;
  }

  // Entrance text, as vinyl lettering on the wall facing you.
  {
    const r = rooms[0];
    const years = stops.map((s) => parseInt(s.it.work.year, 10)).filter((n) => n > 0);
    const span = years.length ? (Math.min(...years) === Math.max(...years) ? String(years[0]) : `${Math.min(...years)}–${Math.max(...years)}`) : '';
    const t = textPlane([
      { text: r.title, size: 0.2, after: 0.05 },
      { text: [`${stops.length} works`, span].filter(Boolean).join(' · '), size: 0.06, after: 0.12 },
      { text: '→', size: 0.13 },
    ], 2.2, 1.0, 1024, { ink: look.vinyl });
    onWall(t, r.x1, 1.75, r.zN + 0.6 + 1.1, [-1, 0, 0]);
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
  function goTo(to, endYaw, endPitch, onArrive, endShift = 0, endY = EYE) {
    const pts = route(to);
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    glide = { pts, i: 1, total, left: total, t: 0, endYaw, endPitch, onArrive, endShift, endY };
  }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));

  function viewFor(stop) {
    const it = stop.it, fy = THREE.MathUtils.degToRad(camera.fov);
    const fx = 2 * Math.atan(Math.tan(fy / 2) * camera.aspect);
    const dH = it.h / 0.68 / (2 * Math.tan(fy / 2));
    const dW = it.w / 0.9 / (2 * Math.tan(fx / 2));
    const d = Math.min(Math.max(dH, dW, 0.85), stop.wallDepth - 0.8);
    // The camera stays level and the frame is shifted instead (like a shift
    // lens), so the picture keeps its right angles and sits above the caption.
    const yNow = (it.cy - EYE) / (d * Math.tan(fy / 2));
    return { x: stop.centre[0] + stop.n[0] * d, z: stop.centre[2] + stop.n[2] * d, yaw: Math.atan2(stop.n[0], stop.n[2]), pitch: 0, shift: yNow - 0.2 };
  }
  function focusStop(stop, after) {
    if (!stop) return;
    dropHeld(true);
    const v = viewFor(stop);
    setFocus(null);
    goTo([v.x, v.z], v.yaw, v.pitch, () => { setFocus(stop); if (after) after(); }, v.shift);
    lastStop = stop.index;
    updateCount();
  }
  let lastStop = -1;
  // A double-sided canvas can be taken off the wall, turned over by dragging,
  // and hung back with a tap. The caption follows whichever side faces you.
  let held = null;
  function lift(stop) {
    if (!stop.it.back) return;
    // The canvas comes far enough off the wall to turn freely, and you step
    // back by the same amount, so it stays the same size on screen.
    const v = viewFor(stop);
    const dNow = (v.x - stop.centre[0]) * stop.n[0] + (v.z - stop.centre[2]) * stop.n[2];
    const room = Math.max(0, stop.wallDepth - 0.7 - dNow);
    const want = stop.it.w / 2 + 0.14;
    const back = Math.min(want, room);
    const pull = Math.max(0.2, Math.min(want, dNow + back - 0.5));
    held = { stop, pull, back, k: 0, dir: 1, ang: 0, tilt: 0, angT: 0, tiltT: 0, showingBack: false };
    if (back > 0.01) goTo([v.x + stop.n[0] * back, v.z + stop.n[2] * back], v.yaw, 0, null, v.shift);
    loadBack(stop);
    fillInfo(stop.it.work, stop);
  }
  function putBack() {
    if (!held) return;
    held.dir = -1; held.angT = Math.round(held.ang / (Math.PI * 2)) * Math.PI * 2; held.tiltT = 0;
    if (focus === held.stop && held.back > 0.01) { const v = viewFor(held.stop); goTo([v.x, v.z], v.yaw, 0, null, v.shift); }
  }
  function dropHeld(instant) {
    if (!held) return;
    if (!instant) { putBack(); return; }
    const st = held.stop;
    st.mesh.position.copy(st.home.p); st.mesh.rotation.set(0, st.home.ry, 0);
    st.shadow.material.opacity = st.shadowOpacity;
    held = null;
  }
  const _n = new THREE.Vector3();
  function holdFrame(dt) {
    const h = held, st = h.stop, m = st.mesh;
    h.k = Math.min(1, Math.max(0, h.k + h.dir * dt * 1.8));
    h.ang = damp(h.ang, h.angT, 10, dt); h.tilt = damp(h.tilt, h.tiltT, 10, dt);
    const e = h.k * h.k * (3 - 2 * h.k);
    m.position.set(st.home.p.x + st.n[0] * h.pull * e, st.home.p.y + 0.03 * e, st.home.p.z + st.n[2] * h.pull * e);
    m.rotation.set(h.tilt * e, st.home.ry + h.ang * e, 0, 'YXZ');
    st.shadow.material.opacity = st.shadowOpacity * (1 - e);
    // Which side faces the camera?
    _n.set(0, 0, 1).applyQuaternion(m.quaternion);
    const back = _n.x * (pos.x - m.position.x) + _n.y * (pos.y - m.position.y) + _n.z * (pos.z - m.position.z) < 0;
    if (back !== h.showingBack) { h.showingBack = back; if (focus === st) fillInfo(back ? st.it.back : st.it.work, st); }
    if (h.dir < 0 && h.k === 0 && Math.abs(h.ang - h.angT) < 0.01) {
      held = null; dropHeldDone(st);
    }
  }
  function dropHeldDone(st) {
    st.mesh.position.copy(st.home.p); st.mesh.rotation.set(0, st.home.ry, 0);
    st.shadow.material.opacity = st.shadowOpacity;
    if (focus === st) fillInfo(st.it.work, st);
  }
  // Labels: a tap brings the camera down to the label, square on and close
  // enough to read; the next tap goes back to where you were.
  let reading = null;
  function readLabel(stop) {
    const L = stop.label, fy = THREE.MathUtils.degToRad(camera.fov);
    const fx = 2 * Math.atan(Math.tan(fy / 2) * camera.aspect);
    const d = Math.max(0.16, LABEL_W / 0.6 / (2 * Math.tan(fx / 2)), LABEL_H / 0.45 / (2 * Math.tan(fy / 2)));
    reading = { stop, back: { x: pos.x, z: pos.z, y: pos.y, yaw, pitch, shift, focus } };
    setFocus(null);
    goTo([L.x + L.n[0] * d, L.z + L.n[2] * d], Math.atan2(L.n[0], L.n[2]), 0, null, 0, L.y);
  }
  function stopReading() {
    const b = reading.back;
    reading = null;
    goTo([b.x, b.z], b.yaw, b.pitch, b.focus ? () => setFocus(b.focus) : null, b.focus ? b.shift : 0, b.focus ? EYE : b.y);
  }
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
    reading = null; dropHeld(true);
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
    fillInfo(stop.it.work, stop);
    loadHi(stop);
    updateCount();
  }
  function fillInfo(w, stop) {
    info.replaceChildren();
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
    if (stop && stop.it.back) {
      info.append(ui('p', 'hall-note', held && held.stop === stop
        ? (held.showingBack ? 'Back of the canvas. Drag to turn it, tap to hang it back.' : 'Drag to turn it over, tap to hang it back.')
        : 'This canvas has a back. Tap the painting to take it off the wall.'));
    }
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
        if (stop.it.back) loadBack(stop);
      }).catch(() => tex.delete(stop)).finally(() => { active--; pump(); });
    }
  }
  function loadBack(stop) {
    if (stop.backTex || !stop.it.back) return;
    stop.backTex = 'loading';
    const p = stop.it.back.image || '';
    readImage(p.startsWith('/') ? p.slice(1) : p, 1600).then((t) => {
      if (closed) { t.dispose(); return; }
      stop.backTex = t;
      const b = stop.mesh.userData.back;
      b.map = t; b.color.set(0xffffff); b.needsUpdate = true;
    }).catch(() => { stop.backTex = null; });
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
        f.map = null; f.color.set(look.side); f.needsUpdate = true;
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
      else { const f = h.stop.mesh.userData.front; f.map = null; f.color.set(look.side); f.needsUpdate = true; }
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
    if (!drag.moved) { drag.moved = true; if (!held) glide = null; quiet(); }
    if (held && held.dir > 0) {
      held.angT += dx * (Math.PI / Math.max(240, canvas.clientWidth * 0.45));
      held.tiltT = Math.min(0.5, Math.max(-0.5, held.tiltT + dy * 0.004));
      drag.x = e.clientX; drag.y = e.clientY;
      return;
    }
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
    if (held) { quiet(); putBack(); return; }
    if (reading) { quiet(); stopReading(); return; }
    const hit = ray.intersectObjects([...solids, ...pickables], false)[0];
    if (!hit) return;
    quiet();
    if (hit.object.userData.labelOf) { readLabel(hit.object.userData.labelOf); return; }
    if (hit.object.userData.stop) {
      const st = hit.object.userData.stop;
      if (st.it.back) { if (focus === st && !glide) lift(st); else focusStop(st, () => lift(st)); return; }
      focusStop(st); return;
    }
    const p = hit.point.clone().divideScalar(SCALE);
    if (hit.object === floorMesh) { walkTo(p.x, p.z); return; }
    // A wall or bench: walk to just in front of it.
    const d = ray.ray.direction, h = Math.hypot(d.x, d.z) || 1;
    walkTo(p.x - (d.x / h) * 0.9, p.z - (d.z / h) * 0.9);
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (held) return;
    glide = null; reading = null; if (focus) setFocus(null); quiet();
    move(-e.deltaY * 0.005, 0);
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
    if (e.key === 'Escape') { if (held) putBack(); else if (reading) stopReading(); else if (focus) setFocus(null); else close(); e.preventDefault(); return; }
    if (e.key === 'n' || e.key === 'PageDown' || e.key === ' ') { step(1); e.preventDefault(); return; }
    if (e.key === 'p' || e.key === 'PageUp') { step(-1); e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k); glide = null; reading = null; dropHeld(true); if (focus) setFocus(null); quiet(); e.preventDefault();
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
    camera.fov = w >= h ? 38 : 52;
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
      const sp = 2.8 * dt, turn = 2.0 * dt;
      if (keys.has('arrowleft')) yaw += turn;
      if (keys.has('arrowright')) yaw -= turn;
      move((keys.has('w') || keys.has('arrowup') ? sp : 0) - (keys.has('s') || keys.has('arrowdown') ? sp : 0),
        (keys.has('d') ? sp : 0) - (keys.has('a') ? sp : 0));
    }
    if (glide) {
      const g = glide;
      g.t += dt;
      const speed = Math.min(3.3, 0.6 + g.left * 2.0) * Math.min(1, 0.4 + g.t * 2.0);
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
      pos.y = damp(pos.y, moving && g.left > 0.9 ? EYE : g.endY, 5, dt);
      if (!moving && Math.abs(wrap(yaw - g.endYaw)) < 0.004 && Math.abs(pitch - g.endPitch) < 0.004 && Math.abs(pos.y - g.endY) < 0.003) {
        yaw = g.endYaw; pitch = g.endPitch; shift = g.endShift; pos.y = g.endY; glide = null;
        if (g.onArrive) g.onArrive();
      }
    }
    // Lens shift: eases to the glide's target, and back to none when walking freely.
    const wantShift = glide ? (glide.i < glide.pts.length && glide.left > 1.1 ? 0 : glide.endShift) : (focus ? shift : 0);
    shift = damp(shift, wantShift, 6, dt);
    if (held) holdFrame(dt);
    if (!glide && !reading) pos.y = damp(pos.y, EYE, 5, dt);
    camera.position.copy(pos).multiplyScalar(SCALE);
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
    for (const st of stops) if (st.backTex && st.backTex.isTexture) st.backTex.dispose();
    for (const d of disposables) d.dispose();
    renderer.dispose();
    root.remove();
    document.documentElement.style.overflow = prevOverflow;
    if (!fromPop && history.state && history.state.hall3d) history.back();
    if (onClose) onClose();
  }
  // Handles for scripted checks: jump to a painting without the walk.
  const snap = (i) => { const st = stops[i], v = viewFor(st); glide = null; pos.x = v.x; pos.z = v.z; yaw = v.yaw; pitch = 0; shift = v.shift; setFocus(st); lastStop = i; };
  return { close, rooms, stops, camera, go: (i) => focusStop(stops[i]), snap };
}
