import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  bodyAt,
  idleInput,
  initialSimulation,
  stepWorld,
  supportAt,
} from "zmap/core";
import type { WorldMap } from "zmap";
import source from "../world.json";
import { worldBehaviors } from "../behaviors.mjs";
import { createCharacterMotion } from "./character-motion";
import { createCharacterShadow, createShadowMask } from "./ball-shadow";

const map = source as unknown as WorldMap;
const pitch = map.toys.find((t) => t.id === "practice-ball")!;

describe("field player presentation", () => {
  it("releases a backward pass across the angle seam without turning a second time", () => {
    const state = initialSimulation(map, worldBehaviors);
    const body = (state.players.player = bodyAt({
      ...pitch.home,
      x: pitch.home.x - 0.01,
      z: pitch.home.z + 1.35,
    }));
    const update = createCharacterMotion();
    for (let i = 0; i <= 17; i++) {
      stepWorld(
        map,
        state,
        {
          player: {
            ...idleInput(),
            kick: i === 0,
            x: i > 6 ? -0.01 : 0,
            z: i > 6 ? -1 : 0,
          },
        },
        [],
        [],
        [],
        worldBehaviors,
      );
      const { facing } = update(body, i / 30, state, map, false);
      if (i >= 6) expect(Math.cos(facing)).toBeLessThan(-0.9);
    }
  });

  it("turns into a sideways ground shot even for a peer joining at contact, then releases", () => {
    const state = initialSimulation(map, worldBehaviors);
    const body = (state.players.player = bodyAt({
      ...pitch.home,
      x: pitch.home.x - 1.4,
    }));
    const update = createCharacterMotion();
    for (let i = 0; i <= 6; i++) {
      stepWorld(
        map,
        state,
        { player: { ...idleInput(), kick: i === 0 } },
        [],
        [],
        [],
        worldBehaviors,
      );
      update(body, i / 30, state, map, false);
    }
    const ball = state.toys[pitch.id];
    expect(ball.vx).toBeGreaterThan(5);
    const snapshot = structuredClone(state);
    for (const observer of [update, createCharacterMotion()]) {
      const pose = observer(body, 0.2, state, map, false);
      expect(pose.facing).toBeCloseTo(Math.atan2(ball.vx, ball.vz));
    }
    expect(state).toEqual(snapshot);
    expect(update(body, 0.2, state, map, true).facing).toBe(body.facing);
    for (let i = 7; i <= 22; i++) {
      stepWorld(
        map,
        state,
        { player: idleInput() },
        [],
        [],
        [],
        worldBehaviors,
      );
      update(body, i / 30, state, map, false);
    }
    expect(update(body, 22 / 30, state, map, false).facing).toBeCloseTo(
      body.facing,
    );
  });

  it("leans into cuts and watches the lofted ball, yielding to emotes, equipment and reduced motion", () => {
    const state = initialSimulation(map, worldBehaviors);
    const ball = state.toys[pitch.id];
    ball.y = 4;
    const body = bodyAt({ ...pitch.home, x: ball.x - 3, z: ball.z - 4 });
    const update = createCharacterMotion();
    const step = (frame: number, reduced = false, busy = false) =>
      update(body, frame / 60, state, map, reduced, busy);
    for (let i = 0; i < 30; i++) step(i);
    const gaze = step(30);
    expect(gaze.headYaw).toBeGreaterThan(0.25);
    expect(gaze.headPitch).toBeLessThan(-0.1);
    const initialYaw = gaze.headYaw;
    body.kick = 0.5;
    expect(step(30).headYaw).toBeCloseTo(initialYaw);
    body.kick = 0;
    body.facing = Math.PI / 2;
    body.vx = 5.4;
    expect(step(31).lean).toBeLessThan(0);
    expect(step(32, false, true)).toMatchObject({
      lean: 0,
      headYaw: 0,
      headPitch: 0,
    });
    expect(step(33, true)).toMatchObject({
      facing: body.facing,
      lean: 0,
      headYaw: 0,
      headPitch: 0,
    });
  });

  it("grounds a jumping character's soft shadow on a sloping ramp for any facing", () => {
    const body = bodyAt({ x: -6, y: 1.2, z: -4 });
    const support = supportAt(map, body.x, body.z, body.y + 0.25);
    const root = new THREE.Group();
    const mask = createShadowMask();
    const shadow = createCharacterShadow(mask);
    root.add(shadow.mesh);
    shadow.update(body, support);
    const opacity = shadow.mesh.material.opacity;
    body.y += 0.6;
    body.facing = Math.PI / 3;
    root.position.set(body.x, body.y, body.z);
    root.rotation.y = body.facing;
    shadow.update(body, support);
    const at = (y: number) =>
      shadow.mesh.localToWorld(new THREE.Vector3(0, y, 0));
    expect(at(0).y).toBeCloseTo(1.25);
    expect(at(1).y - at(0).y).toBeCloseTo((at(1).z - body.z) * support.slope!);
    expect(shadow.mesh.material.opacity).toBeLessThan(opacity);
    shadow.update(body, undefined);
    expect(shadow.mesh.visible).toBe(false);
    shadow.mesh.geometry.dispose();
    shadow.mesh.material.dispose();
    mask.dispose();
  });
});
