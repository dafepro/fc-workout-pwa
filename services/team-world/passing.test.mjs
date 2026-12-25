import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialSimulation,
  canOccupyPlayer,
  stepWorld,
  validSimulation,
  validateMap,
} from "zmap/core";
import { worldBehaviors } from "../../app/team-world/behaviors.mjs";
import map from "../../app/team-world/world.json" with { type: "json" };

function setup() {
  validateMap(map, worldBehaviors);
  const state = initialSimulation(map, worldBehaviors);
  const court = map.objects.find((o) => o.behavior === "passing");
  const progress = state.objects.instances[court.id];
  const step = (count = 1, inputs = {}) => {
    for (let n = 0; n < count; n++)
      stepWorld(map, state, inputs, [], [], [], worldBehaviors);
  };
  return { state, progress, step, gates: court.config.gates };
}

test("a kick from arrival clears a gate and the next player can finish after a checkpoint", () => {
  const { state, progress, step, gates } = setup();
  state.players.first = {
    ...map.spawn,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: 0,
    gesture: 0,
  };
  step(1, { first: { x: 0, z: 0, kick: true, wave: false } });
  step(25);
  assert.ok(progress.hits[0] > 0);
  assert.deepEqual(progress.hits.slice(1), [0, 0]);
  const first = progress.hits[0];
  const checkpoint = structuredClone(state);
  for (const index of [0, 2, 1]) {
    const gate = gates[index];
    for (const s of [state, checkpoint]) {
      Object.assign(s.toys["blue-ball"], {
        x: gate.x,
        z: gate.z,
        y: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        [gate.axis]: gate[gate.axis] + 0.08,
        ["v" + gate.axis]: -5,
      });
      stepWorld(map, s, {}, [], [], [], worldBehaviors);
    }
    assert.deepEqual(state, checkpoint);
  }
  assert.equal(progress.hits[0], first);
  assert.ok(progress.hits.every((t) => t > 0));
  assert.equal(validSimulation(state, map, ["first"], worldBehaviors), true);
  assert.equal(state.objects.instances["main-pitch"].burgundy, 0);
  step(89);
  assert.ok(progress.hits.every((t) => t > 0));
  step();
  assert.deepEqual(progress.hits, [0, 0, 0]);
});

test("the gate ignores misses, lofts, parked balls, and pitch play", () => {
  const { state, progress, step, gates } = setup();
  const gate = gates[0];
  for (const miss of [{ x: gate.x + 1.32 }, { y: 1.6 }, { vz: 0, z: gate.z }]) {
    Object.assign(state.toys.ball, {
      x: gate.x,
      z: gate.z - 0.08,
      y: 0,
      vz: 6,
      ...miss,
    });
    step();
    assert.deepEqual(progress.hits, [0, 0, 0]);
  }
  Object.assign(state.toys.ball, map.toys.find((t) => t.id === "ball").home);
  Object.assign(state.toys["practice-ball"], {
    x: gate.x,
    z: gate.z - 0.08,
    y: 0,
    vz: 6,
  });
  step();
  assert.deepEqual(progress.hits, [0, 0, 0]);
});

test("passing gates reject unknown balls and impossible room progress", () => {
  const { state, progress } = setup();
  const invalid = structuredClone(map);
  invalid.objects.find((o) => o.behavior === "passing").config.balls[0] =
    "practice-ball";
  assert.throws(() => validateMap(invalid, worldBehaviors));
  for (const hits of [[0, 0], [0, -1, 0], [0, 1, 0], [0, 0, 0, 0], null]) {
    progress.hits = hits;
    assert.equal(validSimulation(state, map, [], worldBehaviors), false);
  }
});

const playerAt = ({ x, z }, facing = 0) => ({
  x,
  y: 0,
  z,
  vx: 0,
  vy: 0,
  vz: 0,
  facing,
  gesture: 0,
});

test("each court ball can clear its lane with one kick and stop on the court", () => {
  const { state, progress, step } = setup();
  for (const [id, x, z, facing] of [
    ["ball", -2, -3, 0],
    ["blue-ball", 5.1, -1.65, -Math.PI / 2],
    ["cannon-ball", 7.35, -6.35, -Math.PI / 2],
  ]) {
    state.players[id] = playerAt({ x, z }, facing);
    step(1, { [id]: { x: 0, z: 0, kick: true, wave: false } });
    step(77);
    const ball = state.toys[id];
    assert.ok(
      Math.hypot(ball.vx, ball.vz) < 0.01 && ball.x > -3.7 && ball.z < 2,
      id,
    );
  }
  assert.ok(progress.hits.every(Boolean));
});

test("teammates arrive side by side without moving the first player or stacking on the next", () => {
  const { state, step } = setup();
  for (let i = 0; i < 20; i++) {
    const id = "teammate-" + i;
    state.players[id] = playerAt(map.spawn);
    step();
  }
  const players = Object.values(state.players);
  assert.equal(players[0].x, map.spawn.x);
  assert.equal(players[0].z, map.spawn.z);
  const lamp = map.objects.find((o) => o.id === "courtyard-lamp").position;
  const second = players[1];
  assert.ok(
    Math.abs(second.x - second.z - (lamp.x - lamp.z)) > 1.2,
    "new player is visible beside the lamp",
  );
  assert.ok(
    Math.hypot(second.x - lamp.x, second.z - lamp.z) < 2,
    "second player can switch the lamp",
  );
  for (const a of players) assert.ok(canOccupyPlayer(map, a));
  for (const a of players)
    for (const b of players)
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1);
  assert.equal(
    validSimulation(state, map, Object.keys(state.players), worldBehaviors),
    true,
  );
});

test("a stranded ball returns after a quiet interval, never from a player or into a blocked home", () => {
  const { state, step } = setup();
  const ball = state.toys.ball,
    home = map.toys.find((t) => t.id === "ball").home;
  ball.x = 1;
  state.players.nearby = playerAt(ball);
  step(250);
  assert.equal(ball.x, 1);
  state.players.nearby = playerAt(home);
  step(250);
  assert.equal(ball.x, 1);
  state.players.nearby = playerAt(map.spawn);
  step(50);
  const checkpoint = structuredClone(state);
  step(195);
  for (let i = 0; i < 195; i++)
    stepWorld(map, checkpoint, {}, [], [], [], worldBehaviors);
  assert.deepEqual(checkpoint, state);
  assert.ok(Math.hypot(ball.x - home.x, ball.z - home.z) < 0.001);
  assert.equal(ball.teleportEpoch, 1);
  assert.equal(validSimulation(state, map, ["nearby"], worldBehaviors), true);
});

test("the yellow ball still feeds the cannon without awarding a gate or returning during the fuse", () => {
  const { state, step, progress } = setup();
  const ball = state.toys["cannon-ball"];
  state.players.kicker = playerAt({ x: 6, z: -7.7 });
  step(1, { kicker: { x: 0, z: 0, wave: false, kick: true } });
  step(18);
  assert.equal(
    state.objects.instances["courtyard-cannon"].balls["cannon-ball"].phase,
    "fuse",
  );
  assert.deepEqual(progress.hits, [0, 0, 0]);
  step(26);
  assert.ok(state.objects.events.some((e) => e.kind === "fire"));
  assert.ok(ball.vz > 8);
});
