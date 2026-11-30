// Glancing collision of two discs (Physics 30 Unit A). Disc 1 moves along +x at
// v1; disc 2 moves with velocity v2 = { x, y } (zero for a target at rest). Both
// have radius R. The aim offset b is measured across the line of approach — the
// direction of v1 − v2, i.e. disc 1's motion as seen from disc 2 — and is + when
// disc 1 passes to the left of that line (above disc 2's centre when v2 = 0).
// At contact the impulse acts along the line of centres, which is what makes the
// outgoing directions depend on the aim.
// e: coefficient of restitution along the line of centres (1 elastic).
// stick: the discs lock together — what Physics 30 calls perfectly inelastic.
// (e = 0 alone is NOT that: the discs would still slide apart sideways.)

// Disc 1's centre at contact, relative to disc 2's centre, and the unit normal n
// from disc 1 to disc 2. u is the relative velocity v1 − v2 (only its direction
// matters). Null for a miss or when the discs never close.
export function contactGeometry(b, R, u = { x: 1, y: 0 }) {
  const s = Math.hypot(u.x, u.y);
  if (Math.abs(b) >= 2 * R || s === 0) return null;
  const ux = u.x / s;
  const uy = u.y / s;
  const back = Math.sqrt(4 * R * R - b * b); // how far behind disc 2, along u
  const x1 = -back * ux - b * uy;
  const y1 = -back * uy + b * ux;
  return { x1, y1, nx: -x1 / (2 * R), ny: -y1 / (2 * R) };
}

export function collide2D({ m1, v1, m2, v2 = { x: 0, y: 0 }, b, R, e, stick = false }) {
  const g = contactGeometry(b, R, { x: v1 - v2.x, y: -v2.y });
  if (!g) return { hit: false, v1f: { x: v1, y: 0 }, v2f: { ...v2 } };
  const n = { x: g.nx, y: g.ny };
  if (stick) {
    const M = m1 + m2;
    const v = { x: (m1 * v1 + m2 * v2.x) / M, y: (m2 * v2.y) / M };
    return { hit: true, stuck: true, contact: g, n, v1f: v, v2f: { ...v } };
  }
  const vn = (v1 - v2.x) * n.x - v2.y * n.y; // closing speed along the normal
  const J = ((1 + e) * vn) / (1 / m1 + 1 / m2);
  return {
    hit: true,
    contact: g,
    n,
    v1f: { x: v1 - (J / m1) * n.x, y: -(J / m1) * n.y },
    v2f: { x: v2.x + (J / m2) * n.x, y: v2.y + (J / m2) * n.y },
    J,
  };
}
