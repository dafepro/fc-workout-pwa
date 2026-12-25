import * as THREE from "three";
import type { WorldObject, WorldMap } from "zmap";
import { pitchConfig } from "../soccer.mjs";
import { endColor } from "./pitch-goal";

/** Match the campus GLB's 3m boxes and 10cm lines. Keep the lawn texture visible. */
export function pitchMarkings(pitch: WorldObject) {
  const { halfLength: length, halfWidth: width } = pitchConfig(pitch);
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const grass = new THREE.Color("#11584a");
  const chalk = new THREE.Color("#fdf7da");
  function strip(
    steps: number,
    point: (i: number, edge: number) => [number, number],
    stripe = false,
  ) {
    for (let i = 0; i <= steps; i++) {
      const index = positions.length / 3;
      for (let edge = 0; edge <= 1; edge++) {
        const [x, z] = point(i / steps, edge);
        // The turf is at 16mm, chalk tops at 36mm and shadow planes at 50mm.
        positions.push(x, stripe ? 0.02 : 0.04, z);
        const color = stripe ? grass : chalk;
        colors.push(color.r, color.g, color.b, stripe ? 0.18 : 0.94);
      }
      if (i)
        indices.push(index - 2, index - 1, index, index, index - 1, index + 1);
    }
  }
  const lanes = Math.round(length / 3);
  const size = length / lanes;
  for (let i = 0; i < lanes; i++)
    strip(
      1,
      (t, edge) => [-length + (2 * i + 0.5 + edge) * size, (2 * t - 1) * width],
      true,
    );
  const angle = Math.acos((3 - 2.15) / 1.85);
  for (const sign of [-1, 1]) {
    const spot = sign * (length - 2.15);
    strip(20, (t, edge) => [
      spot + Math.cos(t * 2 * Math.PI) * 0.17 * edge,
      Math.sin(t * 2 * Math.PI) * 0.17 * edge,
    ]);
    strip(24, (t, edge) => [
      spot - sign * Math.cos((2 * t - 1) * angle) * (1.8 + edge * 0.1),
      Math.sin((2 * t - 1) * angle) * (1.8 + edge * 0.1),
    ]);
    for (const side of [-1, 1])
      strip(12, (t, edge) => [
        sign * (length - Math.cos((t * Math.PI) / 2) * (0.7 + edge * 0.1)),
        side * (width - Math.sin((t * Math.PI) / 2) * (0.7 + edge * 0.1)),
      ]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  mesh.material.forceSinglePass = true;
  mesh.name = `${pitch.id}:markings`;
  mesh.position.copy(pitch.position);
  mesh.renderOrder = -1;
  return mesh;
}

/** Flexible markers sit just beyond the touchlines and do not obstruct play. */
export function cornerPennants(pitch: WorldObject) {
  const { halfLength, halfWidth } = pitchConfig(pitch);
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const fabric: { index: number; u: number; z: number }[] = [];
  const pole = new THREE.Color("#243838");
  const ivory = new THREE.Color("#fff5cf");
  function vertex(x: number, y: number, z: number, c: THREE.Color) {
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
  }
  for (const end of [-1, 1]) {
    const team = endColor(end);
    for (const side of [-1, 1]) {
      const x = end * (halfLength + 0.14),
        z = side * (halfWidth + 0.14);
      for (let i = 0; i <= 4; i++) {
        const a = (i * Math.PI) / 2;
        const n = positions.length / 3;
        for (const y of [0, 1.55])
          vertex(x + Math.cos(a) * 0.046, y, z + Math.sin(a) * 0.046, pole);
        if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
      for (let i = 0; i <= 6; i++) {
        const u = i / 6;
        const n = positions.length / 3;
        fabric.push({ index: n, u, z });
        const tint = i === 1 ? ivory : team;
        for (const edge of [-1, 1])
          vertex(
            x + 0.83 * u,
            1.31 - 0.05 * u + edge * 0.23 * (1 - u),
            z,
            tint,
          );
        if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  const vertices = new THREE.Float32BufferAttribute(positions, 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  geometry.setAttribute("position", vertices);
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  mesh.name = `${pitch.id}:pennants`;
  mesh.position.copy(pitch.position);
  let lastTick = -1;
  return {
    mesh,
    update(tick: number) {
      if (lastTick === tick) return;
      lastTick = tick;
      for (const { index, u, z } of fabric) {
        const wave = z + u * (0.14 * Math.sin(0.13 * tick - u * 5 + z) - 0.2);
        vertices.setZ(index, wave);
        vertices.setZ(index + 1, wave);
      }
      vertices.needsUpdate = true;
    },
  };
}

/** Reuse the contact mask on the authored bench and scoreboard footprints. */
export function sidelineShadows(map: WorldMap, mask: THREE.Texture) {
  const footprints = map.blockers.filter(
    (b) =>
      (b.height === 1.2 && Math.min(b.width, b.depth) === 0.72) ||
      (b.height === 3 && b.width === 0.9 && b.depth === 0.9) ||
      (b.height === 2.4 && b.width === 6.5 && b.depth === 0.48),
  );
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: mask,
      transparent: true,
      depthWrite: false,
      color: "#14241a",
      opacity: 0.32,
      toneMapped: false,
    }),
    footprints.length,
  );
  mesh.name = "Sideline shadows";
  const matrix = new THREE.Matrix4();
  footprints.forEach((b, i) => {
    const raised = b.height === 2.4;
    const size = raised ? 1.9 : 0.95;
    matrix.makeScale(b.width * 1.22 + size, 1, b.depth * 1.22 + size);
    matrix.setPosition(
      b.x + b.width / 2 + (raised ? 0.35 : 0.07),
      (raised ? b.y - 1.95 : b.y) + 0.035,
      b.z + b.depth / 2 - (raised ? 0.35 : 0.07),
    );
    mesh.setMatrixAt(i, matrix);
  });
  return mesh;
}
