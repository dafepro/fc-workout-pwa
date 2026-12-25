import * as THREE from "three";
import { supportAt, top } from "zmap/core";
import type { Body, Vec3, WorldMap } from "zmap";
import type { Surface } from "zmap/core";

export function createShadowMask() {
  const size = 64,
    pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(
        ((x + 0.5) / size) * 2 - 1,
        ((y + 0.5) / size) * 2 - 1,
      );
      const alpha = 1 - THREE.MathUtils.smoothstep(distance, 0.36, 0.98);
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      pixels[i + 3] = Math.round(alpha * 255);
    }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function shadowPlane(texture: THREE.DataTexture) {
  const material = new THREE.MeshBasicMaterial({
    color: "#14241a",
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.renderOrder = 1;
  mesh.visible = false;
  return mesh;
}

function project(
  mesh: ReturnType<typeof shadowPlane>,
  slope: number,
  extent: number,
  facing = 0,
) {
  // Undo the player's heading first, so the plane follows the world-space ramp.
  mesh.rotation.set(-Math.PI / 2 - Math.atan(slope), -facing, 0, "YXZ");
  mesh.scale.set(extent, extent * Math.hypot(1, slope), 1);
}

export function createCharacterShadow(mask: THREE.DataTexture) {
  const mesh = shadowPlane(mask);
  mesh.name = "Player contact shadow";
  return {
    mesh,
    update(
      body: Body,
      support: Surface | undefined,
      offset?: Vec3,
      facing = body.facing,
    ) {
      mesh.visible = !!support;
      if (!support) return;
      mesh.position.set(offset?.x ?? 0, 0, offset?.z ?? 0);
      const z =
        body.z +
        mesh.position.z * Math.cos(facing) -
        mesh.position.x * Math.sin(facing);
      const floor = top(support, z);
      mesh.position.applyAxisAngle(
        THREE.Object3D.DEFAULT_UP,
        facing - body.facing,
      );
      const lift = Math.max(0, body.y - floor);
      mesh.position.y = floor - body.y + 0.05;
      project(
        mesh,
        support.slope ?? 0,
        0.56 + Math.min(lift, 3) * 0.11,
        body.facing,
      );
      mesh.material.opacity = 0.38 / (1 + lift);
    },
  };
}

export function createBallShadow(
  map: WorldMap,
  radius: number,
  mask?: THREE.DataTexture,
) {
  const texture = mask ?? createShadowMask();
  const mesh = shadowPlane(texture);
  mesh.name = "Noon ball shadow";
  return {
    mesh,
    update(center: Vec3, visibility: number) {
      const surface = supportAt(
        map,
        center.x,
        center.z,
        center.y - radius + 0.05,
      );
      mesh.visible = !!surface && visibility > 0.001;
      if (!surface) return;
      const floor = top(surface, center.z),
        altitude = Math.max(0, center.y - radius - floor),
        extent = radius + 0.09 + Math.min(altitude, 12) * 0.028,
        slope = surface.slope ?? 0;
      // Clear the campus turf and chalk geometry (up to 3.6 cm above support).
      mesh.position.set(center.x, floor + 0.05, center.z);
      project(mesh, slope, extent);
      mesh.material.opacity = (0.68 / (1 + altitude * 0.08)) * visibility;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      if (!mask) texture.dispose();
    },
  };
}
