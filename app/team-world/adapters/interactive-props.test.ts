import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { switchBehavior, type WorldMap, type Zoomap } from "zmap";
import { initialSimulation } from "zmap/core";
import source from "../world.json";
import { loadInteractiveProps } from "./interactive-props";

it("picks the lamp's solid post and lantern, leaving the light pool available to walk through", async () => {
  const map = {
    ...source,
    objects: source.objects.filter((o) => o.id === "courtyard-lamp"),
  } as unknown as WorldMap;
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(
        await readFile("assets/team-world/kenney/lampSquareFloor.glb"),
      ),
  );
  const props = await loadInteractiveProps(map).finally(() =>
    vi.unstubAllGlobals(),
  );
  const scene = new THREE.Scene();
  props.scenery(scene);
  scene.updateMatrixWorld();
  const state = initialSimulation(map, [switchBehavior]);
  state.players.local = {
    ...map.spawn,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: 0,
    gesture: 0,
  };
  state.objects!.instances["courtyard-lamp"] = { on: true, changedTick: 0 };
  props.frame({
    state,
    time: 0,
    reducedMotion: false,
    viewport: new THREE.Vector2(400, 400),
  });
  const origin = scene.getObjectByName("courtyard-lamp")!.position;
  const pool = scene.getObjectByName("Lamp pool") as THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  >;
  expect(pool.visible).toBe(true);
  expect(pool.position.y).toBeGreaterThan(0.021);
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100);
  camera.position.copy(origin).add(new THREE.Vector3(16, 19, 16));
  camera.lookAt(origin);
  camera.updateMatrixWorld();
  const interact = vi.fn();
  const world = {
    state,
    status: "ready",
    session: "local",
    interact,
    options: { catalog: [] },
    durable: { items: [] },
    view: {
      camera,
      canvas: { getBoundingClientRect: () => new DOMRect(0, 0, 400, 400) },
    },
  } as unknown as Zoomap;
  function hit(x: number, y: number) {
    const point = new THREE.Vector3(x, y, 0).add(origin).project(camera);
    return props.interactAt(world, (1 + point.x) * 200, (1 - point.y) * 200);
  }
  expect(hit(0, 1)).toBe(true);
  expect(hit(0, 2.1)).toBe(true);
  expect(hit(1, 0.029)).toBe(false);
  expect(interact).toHaveBeenCalledTimes(2);
  const release = vi.fn();
  pool.material.map!.addEventListener("dispose", release);
  props.dispose();
  props.dispose();
  expect(release).toHaveBeenCalledOnce();
});
