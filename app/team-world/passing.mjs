import { canOccupyPlayer, supportAt } from "zmap/core";

/** @typedef {{axis:"x"|"z",x:number,z:number}} Gate */
/** @typedef {{balls:string[],gates:Gate[]}} Court */
/** @param {import("zmap").WorldObject} object */
export const courtConfig = (object) => /** @type {Court} */ (object.config);
/** @param {import("zmap").ObjectValue} value */
export const gateHits = (value) => /** @type {{hits:number[]}} */ (value).hits;

export const GATE_HALF_WIDTH = 1.4;
const FINISH_TICKS = 90;
const RETURN_TICKS = 240;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Zoomap creates each new body at the same point. Only separate stationary
// arrivals at that exact point, leaving teammates free to cross during play.
function* arrivalSpots({ x, y, z }) {
  yield { x: x + 1.95, y, z: z - 1.45 };
  yield { x: x - 1.35, y, z };
  for (const r of [3.2, 4.8, 6.4]) {
    const slots = Math.floor((2 * Math.PI * r) / 1.55);
    for (let i = 0; i < slots; i++) {
      const angle = (2 * Math.PI * i) / slots;
      yield { x: x + r * Math.cos(angle), y, z: z + r * Math.sin(angle) };
    }
  }
}

function spreadArrivals({ players, toys }, map) {
  const bodies = Object.values(players),
    spawn = map.spawn;
  let occupied = false;
  for (const body of bodies) {
    if (body.x !== spawn.x || body.z !== spawn.z || body.y !== spawn.y)
      continue;
    if (occupied && !body.vx && !body.vz && !body.kick) {
      for (const spot of arrivalSpots(spawn)) {
        if (
          bodies.some((other) => distance(other, spot) < 1.15) ||
          Object.values(toys).some((t) => distance(t, spot) < 0.85) ||
          !supportAt(map, spot.x, spot.z, spot.y + 0.02) ||
          !canOccupyPlayer(map, spot)
        )
          continue;
        Object.assign(body, spot);
        break;
      }
    }
    occupied = true;
  }
}

function returnStray(simulation, toy, idle, i, held) {
  const ball = simulation.toys[toy.id];
  if (
    held ||
    Math.hypot(ball.vx, ball.vy, ball.vz) > 0.01 ||
    distance(toy.home, ball) < 0.55 ||
    Object.values(simulation.players).some(
      (p) => distance(p, ball) < 2.2 || distance(p, toy.home) < 0.85,
    )
  ) {
    idle[i] = 0;
    return;
  }
  if (++idle[i] < RETURN_TICKS) return;
  idle[i] = 0;
  if (
    Object.values(simulation.toys).some(
      (other) => other !== ball && distance(other, toy.home) < 0.9,
    )
  )
    return;
  Object.assign(ball, toy.home, {
    vx: 0,
    vy: 0,
    vz: 0,
    teleportEpoch: (ball.teleportEpoch ?? 0) + 1,
  });
}

// A sweep lasts just one fixed step. Keep the temporary positions out of snapshots.
const starts = new WeakMap();
function crossed(gate, from, to, radius) {
  const along = gate.axis,
    across = along === "z" ? "x" : "z";
  const a = from[along] - gate[along],
    b = to[along] - gate[along];
  if (
    Math.sign(a) === Math.sign(b) ||
    a === 0 ||
    Math.abs(b - a) < 0.01 ||
    Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) > 1.5
  )
    return false;
  const f = a / (a - b);
  const lateral = from[across] + f * (to[across] - from[across]);
  const bottom = from.y + f * (to.y - from.y);
  return (
    Math.abs(lateral - gate[across]) + radius <= GATE_HALF_WIDTH &&
    bottom >= -0.02 &&
    bottom <= 0.5
  );
}

/** @type {import("zmap").ObjectBehavior} */
export const passingBehavior = {
  id: "passing",
  version: 1,
  validateConfig(value, object, map) {
    const { balls, gates } = courtConfig(object);
    if (
      Object.keys(value).length !== 2 ||
      object.rotation !== 0 ||
      object.position.y !== 0 ||
      !Array.isArray(balls) ||
      balls.length !== 3 ||
      new Set(balls).size !== balls.length ||
      balls.some(
        (id) =>
          !map.toys.some((t) => t.id === id) ||
          map.objects.some(
            (o) => o.behavior === "soccer" && o.config.ball === id,
          ),
      ) ||
      !Array.isArray(gates) ||
      gates.length !== 3 ||
      gates.some(
        (g) =>
          !g ||
          Object.keys(g).length !== 3 ||
          !["x", "z"].includes(g.axis) ||
          !Number.isFinite(g.x) ||
          !Number.isFinite(g.z) ||
          Math.hypot(g.x - object.position.x, g.z - object.position.z) > 6,
      )
    )
      throw Error("Invalid passing court");
  },
  initialState: () => ({ hits: [0, 0, 0], idle: [0, 0, 0] }),
  validState(value, object, _map, tick) {
    const hits = value && gateHits(value);
    return (
      Array.isArray(hits) &&
      Object.keys(value).length === 2 &&
      Array.isArray(value.idle) &&
      value.idle.length === 3 &&
      value.idle.every(
        (t) =>
          Number.isSafeInteger(t) && t >= 0 && t <= tick && t < RETURN_TICKS,
      ) &&
      hits.length === courtConfig(object).gates.length &&
      hits.every((t) => Number.isSafeInteger(t) && t >= 0 && t <= tick) &&
      (!hits.every(Boolean) || tick - Math.max(...hits) < FINISH_TICKS)
    );
  },
  validEvent: () => false,
  step({ state, object, simulation, map }) {
    spreadArrivals(simulation, map);
    const hits = gateHits(state);
    if (
      hits.every(Boolean) &&
      simulation.tick - Math.max(...hits) >= FINISH_TICKS
    )
      hits.fill(0);
    starts.set(
      state,
      courtConfig(object).balls.map((id) => {
        const { x, y, z, teleportEpoch } = simulation.toys[id];
        return { x, y, z, teleportEpoch };
      }),
    );
  },
  afterStep({ object, state, simulation, map, toyHeld }) {
    const { balls, gates } = courtConfig(object),
      hits = gateHits(state);
    const before = starts.get(state);
    balls.forEach((id, i) => {
      const ball = simulation.toys[id],
        start = before[i];
      const toy = map.toys.find((t) => t.id === id);
      const held = toyHeld(id);
      returnStray(simulation, toy, state.idle, i, held);
      if (held || start.teleportEpoch !== ball.teleportEpoch) return;
      const radius = toy.radius;
      gates.forEach((gate, j) => {
        if (!hits[j] && crossed(gate, start, ball, radius))
          hits[j] = simulation.tick;
      });
    });
  },
};
