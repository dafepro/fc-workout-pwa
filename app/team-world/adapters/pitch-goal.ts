import * as THREE from "three";
import { markSilhouetteOccluder } from "./character-occlusion";
import { GOAL_HOLD_TICKS } from "../soccer.mjs";

type PitchMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export const endColor = (sign: number) =>
  new THREE.Color(sign > 0 ? "#ae1946" : "#ffaf19");

export function dressGoal(
  root: THREE.Group,
  sign: number,
  owned: Set<THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh>,
) {
  const frame = root.getObjectByName("goal-frame") as PitchMesh;
  const net = root.getObjectByName("goal-net") as PitchMesh;
  for (const child of root.children)
    if (child !== net) markSilhouetteOccluder(child);

  // Paint the existing uprights and bar without adding overlapping sleeves.
  const team = endColor(sign);
  frame.material = frame.material.clone();
  frame.material.emissive.copy(team);
  owned.add(frame.material);
  frame.material.onBeforeCompile = (shader) => {
    shader.uniforms.team = { value: team };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFrame;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFrame=position.yz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 vFrame; uniform vec3 team;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float along = vFrame.x < 2.3 ? vFrame.x : 2.4 - abs(vFrame.y);
        if (along < 0.48 || (along > 0.58 && along < 0.70) || along > 1.92)
          diffuseColor.rgb = team;`,
      );
  };
  frame.material.customProgramCacheKey = () => "pitch-frame-bands";

  // Hold the outer ropes on the supports. The pulse spreads from the shot's
  // lateral position, mirrored into the negative end's rotated model.
  const impact = new THREE.Vector2(-1, 0);
  net.material = net.material.clone();
  owned.add(net.material);
  net.material.onBeforeCompile = (shader) => {
    shader.uniforms.impact = { value: impact };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec2 impact;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        if (impact.x >= 0.0) {
          float slack = smoothstep(0.7,1.3,position.x) *
            (1.0 - smoothstep(1.92,2.35,abs(position.z))) *
            smoothstep(0.1,0.6,position.y) * (1.0 - smoothstep(1.45,1.95,position.y));
          float d = length(position.yz - vec2(0.7,impact.y));
          float t = max(impact.x - d * 3.0, 0.0);
          transformed.x += 0.68 * slack * sin(t * 0.56) * exp(-t * 0.16 - d * 0.94);
        }`,
      );
  };
  net.material.customProgramCacheKey = () => "pitch-net-wave";

  const ribbons = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.09, 0.24, 0.025),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    18,
  );
  owned.add(ribbons);
  owned.add(ribbons.geometry);
  owned.add(ribbons.material);
  ribbons.name = "Goal ribbons";
  ribbons.frustumCulled = false;
  ribbons.visible = false;
  const ivory = new THREE.Color("#fff7cc");
  for (let i = 0; i < ribbons.count; i++)
    ribbons.setColorAt(i, i % 3 ? team : ivory);
  root.add(ribbons);
  const piece = new THREE.Object3D();
  return {
    root,
    update(scoringEnd: number, age: number, z: number, reduced: boolean) {
      const scored = scoringEnd === sign;
      const animate = scored && !reduced && age < GOAL_HOLD_TICKS;
      impact.set(animate ? age : -1, (z - root.position.z) * sign);
      frame.material.emissiveIntensity = scored ? 0.65 : 0;
      ribbons.visible = animate;
      if (!animate) return;
      // Derive the whole burst from the shared tick so late arrivals see the same arc.
      const t = age / GOAL_HOLD_TICKS;
      for (let i = 0; i < ribbons.count; i++) {
        const angle = i * 2.4;
        piece.position.set(
          0.3 + Math.sin(angle) * t * 1.6,
          2.4 + (4 + (i % 4)) * t - 6 * t * t,
          (i % 2 ? 1 : -1) * (2.3 + Math.cos(angle) * t * 2.1),
        );
        piece.rotation.set(angle + t * 8, t * 11, angle + t * 5);
        piece.scale.setScalar(1 - THREE.MathUtils.smoothstep(t, 0.6, 1));
        piece.updateMatrix();
        ribbons.setMatrixAt(i, piece.matrix);
      }
      ribbons.instanceMatrix.needsUpdate = true;
    },
  };
}
