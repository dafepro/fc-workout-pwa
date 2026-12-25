import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { initialSimulation, stepWorld } from "zmap/core";
import type { WorldMap } from "zmap";
import source from "../world.json";
import manifest from "../../../assets/team-world/manifest.json";
import { soccerBehavior } from "../soccer.mjs";
import { createSoccerVisuals } from "./soccer";

const map = {
  ...source,
  objects: source.objects.filter((o) => o.behavior === "soccer"),
} as unknown as WorldMap;

it("grounds each practice ball and confines goal feedback to the scoring end and pitch, including late joins", async () => {
  const scene = new THREE.Scene();
  const visuals = createSoccerVisuals(map);
  vi.stubGlobal("fetch", async (url: string) => {
    const file = manifest.files.find(
      (f) => f.publicName && url.endsWith("/" + f.publicName),
    );
    if (!file) throw Error("Unknown pitch asset");
    return new Response(await readFile(file.source));
  });
  try {
    await visuals.load();
  } finally {
    vi.unstubAllGlobals();
  }
  const state = initialSimulation(map, [soccerBehavior]);
  const ball = state.toys["practice-ball"];
  ball.x = -8 - 15 + 0.5;
  ball.vx = -30;
  ball.z += 1;
  function step(n: number) {
    for (let i = 0; i < n; i++)
      stepWorld(map, state, {}, [], [], [], [soccerBehavior]);
  }
  step(8);
  for (const { id, radius } of map.toys) {
    const mesh = visuals.toy(id);
    const { x, y, z } = state.toys[id];
    mesh.position.set(x, y + radius, z);
    scene.add(mesh);
  }
  visuals.scenery(scene);
  function frame(reducedMotion = false) {
    visuals.frame({
      state,
      time: 0,
      reducedMotion,
      viewport: new THREE.Vector2(320, 540),
    });
  }
  frame();
  const shadows = () =>
    scene.children.filter((o) => o.name === "Noon ball shadow" && o.visible);
  expect(shadows()).toHaveLength(map.toys.length);
  const bursts = () =>
    scene.getObjectsByProperty("name", "Goal ribbons").filter((o) => o.visible);
  expect(bursts().map((o) => o.parent?.name)).toEqual(["main-pitch:goal:gold"]);
  const board = scene.getObjectByName("main-pitch:scoreboard")!;
  const digits = board.getObjectByName(
    "Modeled score digits",
  ) as THREE.InstancedMesh;
  expect(digits.count).toBe(20); // 00 - 01
  const paint = scene.getObjectByName("main-pitch:markings")!;
  const bounds = new THREE.Box3().setFromObject(paint);
  expect(bounds.min.z).toBeCloseTo(3);
  expect(bounds.max.z).toBeCloseTo(23);
  expect(bounds.min.y).toBeGreaterThan(0.016);
  expect(bounds.max.y).toBeLessThan(0.05);
  const flags = scene.getObjectByName("main-pitch:pennants") as THREE.Mesh;
  const cloth = flags.geometry.getAttribute("position");
  const flutter = cloth.array.slice();
  const shade = scene.getObjectByName(
    "Sideline shadows",
  ) as THREE.InstancedMesh;
  expect(shade.count).toBeGreaterThan(0);
  const panel = (side: string) =>
    (
      board.getObjectByName("scoreboard-" + side + "-panel") as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial
      >
    ).material;
  expect(panel("gold").emissiveIntensity).toBeGreaterThan(
    panel("burgundy").emissiveIntensity,
  );
  frame(true);
  expect(cloth.array).not.toEqual(flutter);
  const still = cloth.array.slice();
  expect(bursts()).toHaveLength(0);
  step(30);
  frame(true);
  expect(cloth.array).toEqual(still);
  expect(shadows()).toHaveLength(map.toys.length - 1);
  step(45);
  frame();
  expect(bursts()).toHaveLength(0);
  expect(panel("gold").emissiveIntensity).toBe(0);
  expect(shadows()).toHaveLength(map.toys.length);
  const released = vi.fn();
  digits.addEventListener("dispose", released);
  visuals.dispose();
  expect(shade.parent).toBeNull();
  expect(flags.parent).toBeNull();
  expect(paint.parent).toBeNull();
  expect(shadows()).toHaveLength(0);
  expect(released).toHaveBeenCalledOnce();
});
