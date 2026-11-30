import { collide2D } from '../physics/momentum2d.js';
import { momentum, kineticEnergy } from '../physics/momentum.js';
import { magnitude, directionDeg } from '../physics/vectors.js';
import { fitCanvas, makeView, theme, clear, grid, arrow, line, text, subText } from '../lib/canvas.js';
import { section, slider, choice, readouts } from '../lib/controls.js';
import { createClock } from '../lib/clock.js';
import { fmt, snap } from '../lib/format.js';

// Table and vector diagram stack on phones.
export const tallOnMobile = true;

export const equations = [
  { html: 'Σp<sub>x</sub> before = Σp<sub>x</sub> after', what: 'conserve each component separately' },
  { html: 'Σp<sub>y</sub> before = Σp<sub>y</sub> after', what: '' },
  { html: 'p<sub>x</sub> = p cos θ, &nbsp; p<sub>y</sub> = p sin θ', what: 'resolve each momentum vector' },
  { html: 'p⃗<sub>1</sub> + p⃗<sub>2</sub> = p⃗<sub>1</sub>′ + p⃗<sub>2</sub>′', what: 'tip-to-tail: both pairs end at the same total' },
];

export const prompts = [
  'Hit off-centre. Before looking at the readouts, sketch the tip-to-tail momentum diagram.',
  'Equal masses, elastic: measure the angle between the two outgoing paths. Try several aims.',
  'Use the readouts for disc 1 after the collision to calculate disc 2’s velocity by components. Check it.',
  'Aim above the centre of disc 2. Which way does disc 2 go? Why along that line?',
  'Make them stick together. Where is the momentum triangle now?',
  'Give disc 2 a speed at 90° and make them stick: a car crash at an intersection. Find the wreck’s velocity by hand first.',
];

export const legend = [
  { color: 'series-a', label: 'disc 1' },
  { color: 'series-b', label: 'disc 2' },
  { color: 'total', label: 'total momentum' },
];

const R = 0.1; // disc radius, m
// Discs start within these bounds, as far back from the contact point as fits.
const START = { x: 1.0, y: 0.6 };
const TABLE = { xMin: -1.15, xMax: 1.15, yMin: -0.75, yMax: 0.75 };
const TYPES = [
  { value: 'elastic', label: 'Elastic (Ek conserved)' },
  { value: 'inelastic', label: 'Inelastic (some Ek lost)' },
  { value: 'stick', label: 'Perfectly inelastic (stick together)' },
];

// "3.00 m/s at 25.0° above +x"
function polar(x, y, unit, scale) {
  const m = snap(magnitude(x, y), scale);
  if (m === 0) return `0 ${unit}`;
  const d = directionDeg(x, y);
  const signed = d > 180 ? d - 360 : d;
  const a = Math.abs(snap(signed, 180));
  const where = a === 0 ? 'along +x' : `at ${fmt(a, 3)}° ${signed > 0 ? 'above' : 'below'} +x`;
  return `${fmt(m)}${unit ? ` ${unit}` : ''} ${where}`;
}

export function mount(ui) {
  const d1 = section(ui.controls, 'Disc 1 (moves along +x)');
  const m1 = slider(d1, { label: 'Mass m<sub>1</sub>', min: 0.5, max: 5, step: 0.1, value: 1, unit: 'kg' });
  const v1 = slider(d1, { label: 'Speed v<sub>1</sub>', min: 0.5, max: 4, step: 0.1, value: 2, unit: 'm/s' });
  const b = slider(d1, { label: 'Aim offset (+ = above centre)', min: -19, max: 19, step: 1, value: 10, unit: 'cm' });
  const d2 = section(ui.controls, 'Disc 2');
  const m2 = slider(d2, { label: 'Mass m<sub>2</sub>', min: 0.5, max: 5, step: 0.1, value: 1, unit: 'kg' });
  const v2 = slider(d2, { label: 'Speed v<sub>2</sub> (0 = at rest)', min: 0, max: 4, step: 0.1, value: 0, unit: 'm/s' });
  const a2 = slider(d2, { label: 'Direction of v<sub>2</sub> (from +x, + = counter-clockwise)', min: -180, max: 180, step: 5, value: 90, unit: '°' });
  const kind = section(ui.controls, 'Collision');
  const type = choice(kind, { label: 'Type', options: TYPES, value: 'elastic' });

  const out = readouts(ui.readouts, [
    { id: 'v1f', label: 'v<sub>1</sub>′' },
    { id: 'v2f', label: 'v<sub>2</sub>′' },
    { id: 'pb', label: 'Σp' },
    { id: 'pa', label: 'Σp′' },
    { id: 'pxyb', label: 'Σp<sub>x</sub>, Σp<sub>y</sub>' },
    { id: 'pxy', label: 'Σp<sub>x</sub>′, Σp<sub>y</sub>′' },
    { id: 'ek', label: 'ΣE<sub>k</sub> → ΣE<sub>k</sub>′' },
  ]);
  ui.readouts.insertAdjacentHTML('beforeend', '<p style="margin:8px 0 0;font-size:12px;color:var(--c-muted)">Primes are after the collision; momentum in kg·m/s. Discs are 20 cm across; the impulse acts along the line joining their centres at contact. When disc 2 moves, the aim offset is measured across disc 1’s path as seen from disc 2.</p>');

  const canvas = fitCanvas(ui.canvas);
  const clock = createClock(ui.transport, { frame: draw });
  [m1, v1, b, m2, v2, a2, type].forEach((c) => c.onChange(() => (clock.pause(), clock.reset())));

  function draw(clk) {
    const { ctx, w, h } = canvas;
    const th = theme();
    const bm = b.value / 100;
    const rad = (a2.value * Math.PI) / 180;
    const u2 = v2.value === 0 ? { x: 0, y: 0 } : { x: v2.value * Math.cos(rad), y: v2.value * Math.sin(rad) };
    const s = { m1: m1.value, v1: v1.value, m2: m2.value, v2: u2, b: bm, R, e: type.value === 'elastic' ? 1 : 0.5, stick: type.value === 'stick' };
    const r = collide2D(s);
    const u1 = { x: s.v1, y: 0 };

    // Contact happens with disc 2 at the origin; run each disc back from there.
    const c1 = r.hit ? { x: r.contact.x1, y: r.contact.y1 } : { x: -0.6, y: bm };
    const c2 = { x: 0, y: 0 };
    const lead = (c, v) => Math.min(
      v.x > 0 ? (c.x + START.x) / v.x : v.x < 0 ? (START.x - c.x) / -v.x : Infinity,
      v.y > 0 ? (c.y + START.y) / v.y : v.y < 0 ? (START.y - c.y) / -v.y : Infinity,
    );
    const tc = r.hit ? Math.min(lead(c1, u1), lead(c2, u2)) : Infinity;
    const at = (c, v, dt) => ({ x: c.x + v.x * dt, y: c.y + v.y * dt });
    const t0 = r.hit ? -tc : 0; // time relative to contact at the start
    const before = clk.t < tc;
    const dt = clk.t + t0;
    const p1 = before ? at(c1, u1, dt) : at(c1, r.v1f, dt);
    const p2 = before ? at(c2, u2, dt) : at(c2, r.v2f, dt);
    const off = (p) => Math.abs(p.x) > TABLE.xMax + R || Math.abs(p.y) > TABLE.yMax + R;
    if (clk.running && ((off(p1) && off(p2)) || clk.t > 12)) clk.pause();

    clear(ctx, w, h);
    const narrow = w < 560;
    const tableRect = narrow ? { w, h: h * 0.52 } : { w: w * 0.62, h };
    const view = makeView(tableRect, TABLE, { pad: 12 });
    grid(ctx, view, TABLE, 0.25);
    // Incoming paths, start to contact.
    if (r.hit) {
      const s1 = at(c1, u1, t0);
      const s2 = at(c2, u2, t0);
      line(ctx, view.px(s1.x), view.py(s1.y), view.px(c1.x), view.py(c1.y), { color: th.grid, width: 1.5, dash: [5, 5] });
      if (v2.value > 0) line(ctx, view.px(s2.x), view.py(s2.y), view.px(0), view.py(0), { color: th.grid, width: 1.5, dash: [5, 5] });
    }

    const disc = (p, color, label) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(view.px(p.x), view.py(p.y), R * view.sx, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, label, view.px(p.x), view.py(p.y), { color: '#fff', size: 12, weight: 700, align: 'center' });
    };
    // Trails from the contact point.
    if (!before && r.hit) {
      line(ctx, view.px(c1.x), view.py(c1.y), view.px(p1.x), view.py(p1.y), { color: th.seriesA, width: 2, dash: [4, 4] });
      line(ctx, view.px(0), view.py(0), view.px(p2.x), view.py(p2.y), { color: th.seriesB, width: 2, dash: [4, 4] });
    }
    disc(p2, th.seriesB, '2');
    disc(p1, th.seriesA, '1');
    if (!r.hit) text(ctx, 'Same velocity — the discs never meet.', 12, 18, { color: th.muted, size: 13 });

    // Momentum vector diagram: before (p1 then p2) and after (p1′ then p2′), tip to tail.
    const q = (m, v) => ({ x: momentum(m, v.x), y: momentum(m, v.y) });
    const b1 = q(s.m1, u1);
    const b2 = q(s.m2, u2);
    const a1 = q(s.m1, r.v1f);
    const a2v = q(s.m2, r.v2f);
    const tot = { x: b1.x + b2.x, y: b1.y + b2.y };
    const panel = narrow ? { x: 0, y: h * 0.52, w, h: h * 0.48 } : { x: w * 0.62, y: 0, w: w * 0.38, h };
    ctx.fillStyle = th.bg;
    ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
    text(ctx, 'Momentum vectors (tip to tail)', panel.x + 12, panel.y + 16, { color: th.muted, size: 12, weight: 650 });
    const rowH = (panel.h - 30) / 2;
    const rows = [
      { y: panel.y + 30, name: 'before', p: b1, pp: b2, l1: 'p_1', l2: 'p_2' },
      { y: panel.y + 30 + rowH, name: 'after', p: a1, pp: a2v, l1: 'p_1′', l2: 'p_2′' },
    ];
    const box = (row) => {
      const xs = [0, row.p.x, row.p.x + row.pp.x];
      const ys = [0, row.p.y, row.p.y + row.pp.y];
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    // One scale for both rows, so before and after arrows compare directly.
    const k = Math.min(...rows.map((row) => {
      const bb = box(row);
      return Math.min((panel.w * 0.7) / Math.max(bb.x1 - bb.x0, 1e-9), (rowH * 0.6) / Math.max(bb.y1 - bb.y0, 1e-9));
    }));
    const afterShown = !before && r.hit;
    for (const row of rows) {
      const bb = box(row);
      const ox = panel.x + panel.w * 0.5 - ((bb.x0 + bb.x1) / 2) * k;
      const oy = row.y + rowH * 0.55 + ((bb.y0 + bb.y1) / 2) * k;
      text(ctx, row.name, panel.x + 12, row.y + 4, { color: th.muted, size: 11 });
      arrow(ctx, ox, oy, tot.x * k, -tot.y * k, { color: th.total, width: 1.5, dash: [4, 4] });
      if (row.name === 'after' && !afterShown) {
        text(ctx, 'press Play to collide', panel.x + 12, row.y + 20, { color: th.muted, size: 11 });
        continue;
      }
      arrow(ctx, ox, oy, row.p.x * k, -row.p.y * k, { color: th.seriesA, width: 3, label: row.l1 });
      if (row.pp.x !== 0 || row.pp.y !== 0) {
        arrow(ctx, ox + row.p.x * k, oy - row.p.y * k, row.pp.x * k, -row.pp.y * k, { color: th.seriesB, width: 3, label: row.l2 });
      }
    }

    const scale = Math.max(magnitude(b1.x, b1.y), magnitude(b2.x, b2.y));
    const vScale = Math.max(s.v1, v2.value);
    const ekB = kineticEnergy(s.m1, s.v1) + kineticEnergy(s.m2, v2.value);
    const ekA = kineticEnergy(s.m1, magnitude(r.v1f.x, r.v1f.y)) + kineticEnergy(s.m2, magnitude(r.v2f.x, r.v2f.y));
    const sumA = { x: a1.x + a2v.x, y: a1.y + a2v.y };
    out.set('v1f', afterShown ? polar(r.v1f.x, r.v1f.y, 'm/s', vScale) : '—');
    out.set('v2f', afterShown ? polar(r.v2f.x, r.v2f.y, 'm/s', vScale) : '—');
    out.set('pb', polar(tot.x, tot.y, '', scale));
    out.set('pa', afterShown ? polar(sumA.x, sumA.y, '', scale) : '—');
    out.set('pxyb', `${fmt(snap(tot.x, scale))}, ${fmt(snap(tot.y, scale))}`);
    out.set('pxy', afterShown ? `${fmt(snap(sumA.x, scale))}, ${fmt(snap(sumA.y, scale))}` : '—');
    out.set('ek', afterShown ? `${fmt(ekB)} J → ${fmt(snap(ekA, ekB))} J` : `${fmt(ekB)} J`);
    clk.setTimeLabel(`t = ${clk.t.toFixed(2)} s`);
  }
}
