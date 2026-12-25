import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  objectInteractionAvailable,
  type WorldMap,
  type Zoomap,
  type VisualOptions,
} from "zmap";
import { worldCopy } from "../copy";
import { worldAssetUrl } from "../assets";
import { createShadowMask } from "./ball-shadow";

type Frame = Parameters<NonNullable<VisualOptions["frame"]>>[0];
export type ItemAction = {
  object: string;
  action: string;
  label: string;
  shortLabel: string;
  disabled: boolean;
};

/** Square-section post, reflective bands and canopy in the existing 35cm socket. */
function lampPost() {
  const ink = "#142634",
    graphite = "#31535a",
    stripe = "#ffbc45";
  const profile: [number, number, string][] = [
    [0.175, 0, ink],
    [0.175, 0.1, ink],
    [0.135, 0.15, graphite],
    [0.125, 0.31, graphite],
    [0.125, 0.32, stripe],
    [0.125, 0.38, stripe],
    [0.125, 0.39, ink],
    [0.09, 0.44, ink],
    [0.078, 1.52, graphite],
    [0.09, 1.53, stripe],
    [0.09, 1.61, stripe],
    [0.09, 1.62, ink],
    [0.175, 1.77, ink],
    [0.175, 1.83, graphite],
    [0.115, 1.84, ink],
    [0.115, 2.245, ink],
    [0.175, 2.25, graphite],
    [0.175, 2.32, ink],
    [0.08, 2.4, graphite],
    [0, 2.4, graphite],
  ];
  const geometry = new THREE.LatheGeometry(
    profile.map(
      ([halfWidth, y]) => new THREE.Vector2(halfWidth * Math.SQRT2, y),
    ),
    4,
    Math.PI / 4,
  );
  const colors = profile.map(([, , color]) => new THREE.Color(color));
  const tint = new THREE.Float32BufferAttribute(
    new Float32Array(geometry.attributes.position.count * 3),
    3,
  );
  for (let i = 0; i < tint.count; i++) {
    const color = colors[i % colors.length];
    tint.setXYZ(i, color.r, color.g, color.b);
  }
  geometry.setAttribute("color", tint);
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.65,
      metalness: 0.2,
    }),
  );
}

/** Each approved prop supplies its own presentation and labels over the shared interaction contract. */
export async function loadInteractiveProps(map: WorldMap) {
  const definition = map.objects!.find((o) => o.id === "courtyard-lamp")!;
  const response = await fetch(worldAssetUrl("lamp"), {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Courtyard lamp unavailable");
  const source = (
    await new GLTFLoader().parseAsync(
      await response.arrayBuffer(),
      location.href,
    )
  ).scene;
  const root = new THREE.Group();
  root.name = "courtyard-lamp";
  const bounds = new THREE.Box3().setFromObject(source),
    center = bounds.getCenter(new THREE.Vector3());
  source.scale.set(2.65, 0.7, 2.65);
  source.position
    .set(-center.x, -bounds.min.y, -center.z)
    .multiply(source.scale);
  source.position.y += 1.68;
  const solid = lampPost();
  solid.add(source);
  root.add(solid);
  root.position.copy(definition.position);
  const shades: THREE.MeshStandardMaterial[] = [];
  source.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of materials) {
        if (m.name === "lamp") {
          m.color.set("#ebc782");
          shades.push(m as THREE.MeshStandardMaterial);
        } else m.color.set("#142634");
      }
    }
  });
  const light = new THREE.PointLight("#ffd58c", 0, 5, 2);
  light.position.set(0, 2.05, 0);
  root.add(light);
  // Keep both washes depth-tested and outside the solid tap target.
  const mask = createShadowMask();
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function wash(color: string, opacity: number, size: number) {
    const mesh = new THREE.Mesh(
      plane,
      new THREE.MeshBasicMaterial({
        map: mask,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    mesh.scale.setScalar(size);
    mesh.position.y = 0.029;
    root.add(mesh);
    return mesh;
  }
  const pool = wash("#ffcd64", 0.34, 3.3);
  pool.name = "Lamp pool";
  pool.visible = false;
  wash("#0c1d24", 0.62, 0.98).renderOrder = 1;
  let current = false,
    closed = false;
  const ray = new THREE.Raycaster();
  return {
    scenery(scene: THREE.Scene) {
      scene.add(root);
    },
    frame({ state }: Frame) {
      const on =
        (state.objects?.instances[definition.id] as { on: boolean } | undefined)
          ?.on ?? false;
      if (on === current) return;
      current = on;
      light.intensity = on ? 8 : 0;
      pool.visible = on;
      for (const m of shades) {
        m.emissive.set(on ? "#ffd58c" : "#000000");
        m.emissiveIntensity = on ? 1.5 : 0;
      }
    },
    actions(world: Zoomap): ItemAction[] {
      if (world.status !== "ready") return [];
      return (map.actionCatalog?.interactions ?? [])
        .filter((e) => e.object === definition.id)
        .filter((e) =>
          objectInteractionAvailable(
            map,
            world.state,
            world.session,
            e.object,
            e.action,
            world.durable.items,
            world.options.catalog,
          ),
        )
        .map((e) => ({
          object: e.object,
          action: e.action,
          label: current ? worldCopy.lamp.off : worldCopy.lamp.on,
          shortLabel: current
            ? worldCopy.lamp.shortOff
            : worldCopy.lamp.shortOn,
          disabled: (() => {
            const tick = (
              world.state.objects?.instances[e.object] as {
                changedTick: number;
              }
            ).changedTick;
            return tick > 0 && world.state.tick - tick < 9;
          })(),
        }));
    },
    interactAt(world: Zoomap, x: number, y: number) {
      const rect = world.view.canvas.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(
          ((x - rect.left) / rect.width) * 2 - 1,
          1 - ((y - rect.top) / rect.height) * 2,
        ),
        world.view.camera,
      );
      if (
        !ray
          .intersectObject(solid, true)
          .some((hit) => hit.object instanceof THREE.Mesh)
      )
        return false;
      const action = this.actions(world).find(
        (a) => a.object === definition.id,
      );
      if (!action) return false;
      if (!action.disabled) world.interact(action.object, action.action);
      return true;
    },
    dispose() {
      if (closed) return;
      closed = true;
      root.removeFromParent();
      mask.dispose();
      const materials = new Set<THREE.Material>(),
        geometries = new Set<THREE.BufferGeometry>();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) geometries.add(m.geometry);
        if (m.material)
          for (const x of Array.isArray(m.material) ? m.material : [m.material])
            materials.add(x);
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      root.clear();
    },
  };
}
