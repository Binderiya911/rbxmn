import course from './coast-line.mjs';

export const LAP = course.length;
export const CIRCUIT = course.points;
import { FLEET, STARTER, setup } from './coast-fleet.mjs';
export { FLEET, STARTER, vehicle, PARTS } from './coast-fleet.mjs';
export const FINISH = 2 * LAP;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const N = CIRCUIT.length;
const sample = (i) => CIRCUIT[(i + N) % N];
const rates = CIRCUIT.map((p, i) => {
  const a = sample(i - 3),
    b = sample(i + 3);
  const dx = p[0] - a[0],
    dy = p[1] - a[1],
    ex = b[0] - p[0],
    ey = b[1] - p[1];
  return { bend: Math.atan2(dy * ex - dx * ey, dx * ex + dy * ey) / 6, slope: (b[2] - a[2]) / 12 };
});
// Match the smoothed lateral axis used by Blender at each cross-section.
const normals = CIRCUIT.map((_, i) => {
  const a = sample(i - 1),
    b = sample(i + 1);
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    length = Math.hypot(dx, dy);
  return [dy / length, dx / length];
});
export function road(d) {
  const t = ((((d / LAP) % 1) + 1) % 1) * N,
    i = Math.floor(t),
    a = sample(i),
    b = sample(i + 1);
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    n0 = normals[i],
    n1 = normals[(i + 1) % N];
  return {
    x: a[0] + dx * (t - i),
    z: -a[1] - dy * (t - i),
    h: a[2] + (b[2] - a[2]) * (t - i),
    nx: n0[0] + (n1[0] - n0[0]) * (t - i),
    nz: n0[1] + (n1[1] - n0[1]) * (t - i)
  };
}
const lane = (d) => rates[Math.floor(((((d / LAP) % 1) + 1) % 1) * N) % N];
// Announce a sustained tight bend roughly one second before turn-in.
export function nextTurn(d, v) {
  if (v < 16 || d + v > FINISH) return 0;
  const bend = (lane(d + v * 0.78).bend + lane(d + v * 1.15).bend + lane(d + v * 1.55).bend) / 3;
  return Math.abs(bend) > 0.015 ? Math.sign(bend) : 0;
}
const drivers = ['Таны машин', 'Echo', 'Kite', 'Bolt'];
const car = (i, kit, model) => ({
  model,
  spec: setup(model, kit),
  name: drivers[i],
  kit,
  d: [0, 5.65, 5.65, 0][i],
  x: [-2, 2, -2, 2][i],
  v: 0,
  vx: 0,
  steer: 0,
  nitro: 70,
  boost: 0,
  hit: 0,
  drift: false,
  draft: false,
  brake: false,
  arrival: null
});
export function rank(s) {
  const me = s.cars[0];
  return (
    1 +
    s.cars
      .slice(1)
      .filter((r) => (r.arrival !== null ? me.arrival === null || r.arrival < me.arrival : r.d > me.d)).length
  );
}

// Metres along the course and offset from the centre line. Identical integration for all drivers.
export function rally(s, random, kit = 0, easy = false, model = STARTER) {
  const choices = FLEET.filter((v) => v.id !== model);
  const draw = () => choices.splice(Math.floor(random() * choices.length), 1)[0].id;
  const cars = [car(0, kit, model), car(1, 2, draw()), car(2, 8, draw()), car(3, 4, draw())];
  s.record = { split: 0, top: 0, drift: 0, draft: 0, bursts: 0, combo: 0, best: 0, last: -90, wall: 0 };
  let priorDrift = false,
    priorDraft = false;
  const record = s.record;
  s.cars = cars;
  const tactics = cars.map(() => random() * 6.28);
  function ai(r, i) {
    const look = lane(r.d + 12 + r.v * 0.35).bend;
    const hold = Math.sin(r.d / 49 + tactics[i]);
    let line = clamp(look * 120, -3.1, 3.1) + hold * 1.25 + (i - 2) * 1.4;
    const ahead = cars.find(
      (o) => o !== r && o.arrival === null && o.d > r.d && o.d - r.d < 18 && Math.abs(o.x - r.x) < 2.6
    );
    if (ahead) line = ahead.x > 0 ? ahead.x - 3.5 : ahead.x + 3.5;
    const desire = clamp((line - r.x) * 0.43 - r.vx * 0.16 + lane(r.d).bend * r.v * r.v * 0.014, -1, 1);
    const danger = Math.abs(look);
    const target = (easy ? 38 : 42) + i * 0.73 + 1.35 * hold - Math.max(0, danger - 0.008) * 295;
    const braking = r.v > target + 2 && danger > 0.013;
    return [
      desire,
      r.v < target && !braking,
      braking,
      r.nitro >= [0, 65, 48, 82][i] && danger < 0.012 && r.v > 24
    ];
  }
  function step(r, i, steer, throttle, brake, boost, handbrake = false) {
    const { bend, slope } = lane(r.d);
    r.hit = Math.max(0, r.hit - 1);
    const spec = r.spec;
    r.steer += (steer - r.steer) * spec.steer;
    r.brake = brake;
    r.drift = brake && Math.abs(r.steer) > (handbrake ? 0.14 : 0.38) && r.v > 15;
    r.draft = cars.some(
      (o) =>
        o !== r &&
        o.arrival === null &&
        o.d - r.d > 4.3 &&
        o.d - r.d < 19 &&
        Math.abs(r.x - o.x) < 1.85 &&
        r.v > 16
    );
    if (r.boost > 0) r.boost--;
    else if (boost && r.nitro >= 40 && r.v > 4) {
      r.boost = spec.boost;
      r.nitro -= 40;
      if (!i) s.fx = 'boost';
    } else
      r.nitro = Math.min(100, r.nitro + (r.v > 8 ? 0.15 : 0) + (r.drift ? 0.81 : 0) + (r.draft ? 0.43 : 0));
    const dirt = Math.abs(r.x) > 6.85;
    const top = dirt ? spec.dirt : r.boost ? spec.speed + 14 : spec.speed;
    const drag = (r.v / top) ** 2;
    const accel = brake ? (r.drift ? (handbrake ? -3 : -5) : -21) : r.boost ? 22 : throttle ? spec.accel : -3;
    const friction = r.boost && !brake ? 18 : spec.accel - 1;
    r.v = clamp(
      r.v + (accel - friction * drag - 8 * slope - (r.v > top ? 14 : 0) + (r.draft ? 2 : 0)) / 30,
      0,
      spec.speed + 15
    );
    const grip = spec.grip * (dirt ? 0.76 : 1);
    const turn = r.steer * (r.drift ? (handbrake ? 42 : 37) : 30) * grip * Math.min(1, r.v / 10);
    const outward = bend * r.v * r.v * (easy && Math.abs(r.steer) > 0.05 ? 0.33 : 0.365);
    const assist = Math.sign(r.x) * Math.max(0, Math.abs(r.x) - (easy ? 6.55 : 6.9)) * (easy ? 5 : 4);
    r.vx += (turn - outward - assist - (r.drift ? spec.slip : 3.25) * r.vx) / 30;
    r.x += r.vx / 30;
    if (Math.abs(r.x) > 8.45) {
      r.x = clamp(r.x, -8.45, 8.45);
      r.vx *= -0.32;
      if (!r.hit) {
        r.v *= spec.impact;
        r.hit = 17;
        if (!i) s.fx = 'hit';
      }
    }
    // Drag continues during body contact, even on a high-clearance rally truck.
    if (Math.abs(r.x) > 8.2 && r.hit) r.v = Math.max(0, r.v - 0.64);
    const delta = Math.max(0, r.v - 0.085 * Math.abs(r.vx)) / 30 / clamp(1 - bend * r.x, 0.84, 1.16);
    r.d += delta;
    if (!i && r.d >= LAP && !record.split) record.split = s.frame - (r.d - LAP) / Math.max(0.00001, delta);
    if (r.d >= FINISH) r.arrival = s.frame - (r.d - FINISH) / Math.max(0.00001, delta);
  }
  return (mask, edges, axis) => {
    for (const [i, r] of cars.entries()) {
      if (r.arrival !== null) continue;
      if (i === 0)
        step(
          r,
          i,
          axis ? clamp(axis / 100, -1, 1) : ((mask >> 1) & 1) - (mask & 1),
          !!(mask & 4),
          !!(mask & 40),
          !!(mask & 16),
          !!(mask & 32)
        );
      else step(r, i, ...ai(r, i));
    }
    for (let i = 0; i < 4; i++)
      for (let j = i + 1; j < 4; j++) {
        const a = cars[i],
          b = cars[j];
        if (a.arrival !== null || b.arrival !== null) continue;
        const dx = b.x - a.x,
          dz = b.d - a.d;
        const depth = (a.spec.length + b.spec.length) / 2,
          width = (a.spec.width + b.spec.width) / 2;
        if (Math.abs(dz) >= depth || Math.abs(dx) >= width) continue;
        if (Math.abs(dz) > depth * 0.76 && Math.abs(dx) < width * 0.79) {
          const back = dz > 0 ? a : b,
            front = dz > 0 ? b : a;
          const impulse = Math.max(0, back.v - front.v);
          back.v -= impulse * 0.79;
          front.v += impulse * 0.21;
          back.d = front.d - depth;
        } else {
          const shift = (dx >= 0 ? 1 : -1) * (width + 0.01 - Math.abs(dx)) * 0.5;
          a.x = clamp(a.x - shift, -8.45, 8.45);
          b.x = clamp(b.x + shift, -8.45, 8.45);
          a.vx -= shift * 2;
          b.vx += shift * 2;
        }
      }
    const me = cars[0];
    record.top = Math.max(me.v, record.top);
    if (me.drift) record.drift++;
    if (me.draft) record.draft++;
    if (s.fx === 'boost') record.bursts++;
    if (s.fx === 'hit') {
      record.wall++;
      record.combo = 0;
    }
    if (s.frame - record.last > 90) record.combo = 0;
    if (!me.hit && ((me.drift && !priorDrift) || (me.draft && !priorDraft) || s.fx === 'boost')) {
      record.combo = Math.min(record.combo + 1, 9);
      record.best = Math.max(record.best, record.combo);
      record.last = s.frame;
    }
    priorDrift = me.drift;
    priorDraft = me.draft;
    s.hurt = me.hit;
    if (me.arrival !== null) {
      s.won = rank(s) === 1;
      s.lost = !s.won;
    }
  };
}
