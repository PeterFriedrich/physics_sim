import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collide2D, contactGeometry } from '../site/js/physics/momentum2d.js';

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const ek = (m, v) => 0.5 * m * (v.x * v.x + v.y * v.y);

test('test_collisions2d_momentum_conserved_in_both_components', () => {
  for (const e of [0, 0.5, 1]) {
    for (const b of [-0.15, 0, 0.07, 0.19]) {
      const s = { m1: 2, v1: 3, m2: 1.5, b, R: 0.1, e };
      const r = collide2D(s);
      close(s.m1 * r.v1f.x + s.m2 * r.v2f.x, s.m1 * s.v1);
      close(s.m1 * r.v1f.y + s.m2 * r.v2f.y, 0);
    }
  }
});

test('test_collisions2d_elastic_conserves_kinetic_energy', () => {
  const s = { m1: 2, v1: 3, m2: 1.5, b: 0.08, R: 0.1, e: 1 };
  const r = collide2D(s);
  close(ek(2, r.v1f) + ek(1.5, r.v2f), 0.5 * 2 * 9);
});

test('test_collisions2d_equal_mass_elastic_glancing_leaves_at_90_degrees', () => {
  // The classic result: equal masses, target at rest, elastic, off-centre.
  const r = collide2D({ m1: 1, v1: 4, m2: 1, b: 0.1, R: 0.1, e: 1 });
  close(r.v1f.x * r.v2f.x + r.v1f.y * r.v2f.y, 0, 1e-9);
});

test('test_collisions2d_head_on_is_one_dimensional', () => {
  const r = collide2D({ m1: 1, v1: 4, m2: 1, b: 0, R: 0.1, e: 1 });
  close(r.v1f.x, 0);
  close(r.v2f.x, 4);
  close(r.v2f.y, 0);
});

test('test_collisions2d_target_moves_along_line_of_centres', () => {
  const b = 0.12;
  const r = collide2D({ m1: 1, v1: 2, m2: 3, b, R: 0.1, e: 0.7 });
  const g = contactGeometry(b, 0.1);
  close(r.v2f.x * g.ny - r.v2f.y * g.nx, 0, 1e-9); // v2' ∥ n
  assert.ok(r.v2f.y < 0, 'hit above centre → target goes below the axis');
});

test('test_collisions2d_stick_together_moves_off_along_original_line', () => {
  const r = collide2D({ m1: 3, v1: 2, m2: 1, b: 0.1, R: 0.1, e: 1, stick: true });
  close(r.v1f.x, 1.5);
  close(r.v1f.y, 0);
  assert.deepEqual(r.v1f, r.v2f);
});

test('test_collisions2d_miss', () => {
  assert.equal(collide2D({ m1: 1, v1: 2, m2: 1, b: 0.25, R: 0.1, e: 1 }).hit, false);
  // Same velocity: they never close, so no collision whatever the aim.
  assert.equal(collide2D({ m1: 1, v1: 2, m2: 1, v2: { x: 2, y: 0 }, b: 0, R: 0.1, e: 1 }).hit, false);
});

test('test_collisions2d_moving_target_conserves_momentum_in_both_components', () => {
  for (const e of [0, 0.5, 1]) {
    for (const v2 of [{ x: -1.5, y: 0.5 }, { x: 0, y: 3 }, { x: 1, y: -2 }]) {
      for (const b of [-0.15, 0, 0.12]) {
        const s = { m1: 2, v1: 3, m2: 1.5, v2, b, R: 0.1, e };
        const r = collide2D(s);
        assert.ok(r.hit);
        close(s.m1 * r.v1f.x + s.m2 * r.v2f.x, s.m1 * s.v1 + s.m2 * v2.x);
        close(s.m1 * r.v1f.y + s.m2 * r.v2f.y, s.m2 * v2.y);
      }
    }
  }
});

test('test_collisions2d_moving_target_elastic_conserves_kinetic_energy', () => {
  const v2 = { x: -1, y: 2.5 };
  const r = collide2D({ m1: 2, v1: 3, m2: 1.5, v2, b: 0.08, R: 0.1, e: 1 });
  close(ek(2, r.v1f) + ek(1.5, r.v2f), 0.5 * 2 * 9 + ek(1.5, v2));
});

test('test_collisions2d_perpendicular_stick_matches_hand_calculation', () => {
  // 2.0 kg at 3.0 m/s east meets 1.5 kg at 4.0 m/s north and they stick:
  // p = 6.0 kg·m/s each way, so v′ = 6.0/3.5 = 1.71 m/s per component, at 45°.
  const r = collide2D({ m1: 2, v1: 3, m2: 1.5, v2: { x: 0, y: 4 }, b: 0.05, R: 0.1, e: 1, stick: true });
  close(r.v1f.x, 6 / 3.5);
  close(r.v1f.y, 6 / 3.5);
  assert.deepEqual(r.v1f, r.v2f);
});

test('test_collisions2d_moving_target_is_rest_case_seen_from_moving_frame', () => {
  // Disc 2 at 1 m/s along +x is the at-rest collision with everything shifted by +1 m/s.
  const rest = collide2D({ m1: 1.2, v1: 2, m2: 0.8, b: 0.07, R: 0.1, e: 0.5 });
  const moving = collide2D({ m1: 1.2, v1: 3, m2: 0.8, v2: { x: 1, y: 0 }, b: 0.07, R: 0.1, e: 0.5 });
  close(moving.v1f.x, rest.v1f.x + 1);
  close(moving.v1f.y, rest.v1f.y);
  close(moving.v2f.x, rest.v2f.x + 1);
  close(moving.v2f.y, rest.v2f.y);
});

test('test_collisions2d_contact_offset_is_across_line_of_approach', () => {
  const u = { x: 1, y: 1 }; // approach at 45°
  const g = contactGeometry(0.1, 0.1, u);
  close(Math.hypot(g.x1, g.y1), 0.2); // centres 2R apart
  close((g.x1 * -u.y + g.y1 * u.x) / Math.hypot(u.x, u.y), 0.1); // perpendicular distance = b, to the left
});
