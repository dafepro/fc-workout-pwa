import * as THREE from "three";
import { worldAssetUrl } from "../assets";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { markSilhouetteOccluder } from "./character-occlusion";
import { createBallShadow, createShadowMask } from "./ball-shadow";
import { footballGeometry } from "./football";
import { dressGoal } from "./pitch-goal";
import {
  pitchMarkings,
  cornerPennants,
  sidelineShadows,
} from "./pitch-markings";
import type { VisualOptions, WorldMap, WorldObject } from "zmap";
import {
  pitchConfig,
  pitchState,
  GOAL_HOLD_TICKS,
  GOAL_DISSOLVE_TICKS,
  BALL_RETURN_TICKS,
} from "../soccer.mjs";

export function createSoccerVisuals(map: WorldMap) {
  const pitches = (map.objects ?? []).filter((o) => o.behavior === "soccer");
  const mask = createShadowMask();
  const shade = sidelineShadows(map, mask);
  const balls = new Map<
    string,
    {
      mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      dissolve: { value: number };
      shadow: ReturnType<typeof createBallShadow>;
    }
  >();
  let worldScene: THREE.Scene | undefined;
  const fields: {
    pitch: WorldObject;
    ball: string;
    root: THREE.Group;
    goals: ReturnType<typeof dressGoal>[];
    markings: ReturnType<typeof pitchMarkings>;
    flags: ReturnType<typeof cornerPennants>;
    digits: THREE.InstancedMesh;
    panels: THREE.MeshStandardMaterial[];
    burgundy: number;
    gold: number;
  }[] = [];
  const owned = new Set<
    THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh
  >();
  let goalSource: THREE.Group, boardSource: THREE.Group;
  const segmentGeometry = new THREE.BoxGeometry(0.37, 0.086, 0.052);
  const digitMaterial = new THREE.MeshStandardMaterial({
    color: "#fff0c2",
    emissive: "#eed89b",
    emissiveIntensity: 0.3,
    roughness: 0.4,
  });
  owned.add(segmentGeometry);
  owned.add(digitMaterial);
  owned.add(shade);
  owned.add(shade.geometry);
  owned.add(shade.material);
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 0, 1);
  const digitMasks = [
    0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f,
  ];
  const segments = [
    [0, 0.42, 0],
    [0.2, 0.21, 1],
    [0.2, -0.21, 1],
    [0, -0.42, 0],
    [-0.2, -0.21, 1],
    [-0.2, 0.21, 1],
    [0, 0, 0],
  ];
  function updateDigits(mesh: THREE.InstancedMesh, scores: number[]) {
    let index = 0;
    scores.forEach((score, side) => {
      const chars = String(score).padStart(2, "0"),
        scale = Math.min(1.32, 2.6 / (chars.length * 0.62));
      for (let digit = 0; digit < chars.length; digit++)
        for (let segment = 0; segment < 7; segment++) {
          const [x, y, vertical] = segments[segment];
          if (!(digitMasks[Number(chars[digit])] & (1 << segment))) continue;
          rotation.setFromAxisAngle(axis, (vertical * Math.PI) / 2);
          matrix.compose(
            new THREE.Vector3(
              (side ? 1.58 : -1.58) +
                (x + (digit - (chars.length - 1) / 2) * 0.62) * scale,
              2.99 + y * scale,
              0.38,
            ),
            rotation,
            new THREE.Vector3().setScalar(scale),
          );
          mesh.setMatrixAt(index++, matrix);
        }
    });
    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  return {
    async load(signal?: AbortSignal) {
      const models = await Promise.allSettled(
        (["pitchGoal", "pitchScoreboard"] as const).map(async (role) => {
          const response = await fetch(worldAssetUrl(role), {
            signal: signal
              ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
              : AbortSignal.timeout(30000),
          });
          if (!response.ok) throw Error("Pitch item unavailable");
          const root = (
            await new GLTFLoader().parseAsync(await response.arrayBuffer(), "")
          ).scene;
          root.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              owned.add(o.geometry);
              for (const m of Array.isArray(o.material)
                ? o.material
                : [o.material])
                owned.add(m);
            }
          });
          return root;
        }),
      );
      const sources = models.map((result) => {
        if (result.status === "rejected") throw result.reason;
        return result.value;
      });
      [goalSource, boardSource] = sources;
    },
    toy(id: string) {
      const toy = map.toys.find((t) => t.id === id)!;
      const onPitch = pitches.some((o) => pitchConfig(o).ball === id);
      const dissolve = { value: 0 };
      const m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.76,
        transparent: onPitch,
      });
      if (onPitch) {
        m.onBeforeCompile = (shader) => {
          shader.uniforms.dissolve = dissolve;
          shader.vertexShader = shader.vertexShader
            .replace(
              "#include <common>",
              "#include <common>\nvarying vec3 vBallPosition;",
            )
            .replace(
              "#include <begin_vertex>",
              "#include <begin_vertex>\nvBallPosition=position;",
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              "#include <common>",
              "#include <common>\nuniform float dissolve; varying vec3 vBallPosition;",
            )
            .replace(
              "#include <alphatest_fragment>",
              "#include <alphatest_fragment>\nfloat grain=fract(sin(dot(floor(vBallPosition*80.0),vec3(12.9898,78.233,45.164)))*43758.5453); if(grain<dissolve) discard;",
            );
        };
        m.customProgramCacheKey = () => "pitch-ball-dissolve-v1";
      }
      const mesh = new THREE.Mesh(
        footballGeometry(
          toy.radius,
          onPitch ? "#fff9e8" : toy.color,
          onPitch ? "#152036" : "#fff9e8",
        ),
        m,
      );
      mesh.name = id;
      const shadow = createBallShadow(map, toy.radius, mask);
      worldScene?.add(shadow.mesh);
      balls.set(id, { mesh, dissolve, shadow });
      // WorldView owns toy geometry/material disposal.
      return mesh;
    },
    scenery(scene: THREE.Scene) {
      worldScene = scene;
      scene.add(shade);
      for (const ball of balls.values()) scene.add(ball.shadow.mesh);
      for (const pitch of pitches) {
        const c = pitchConfig(pitch),
          root = boardSource.clone(true);
        root.name = `${pitch.id}:scoreboard`;
        root.userData.worldObject = pitch.id;
        root.position.set(
          pitch.position.x - 5,
          pitch.position.y,
          pitch.position.z - c.halfWidth - 3,
        );
        // The old deep visor eclipsed the raised names at the fixed camera angle.
        const visor = root.getObjectByName("scoreboard-visor")!;
        visor.scale.z = 0.7;
        visor.position.z = 0.065;
        const digits = new THREE.InstancedMesh(
          segmentGeometry,
          digitMaterial,
          84,
        );
        digits.name = "Modeled score digits";
        owned.add(digits);
        const panels = ["burgundy", "gold"].map((side) => {
          const label = root.getObjectByName(
            `scoreboard-label-${side.toUpperCase()}`,
          )!;
          label.scale.set(1.55, 1, 1.55);
          label.position.y = 3.79;
          if (side === "gold") {
            const text = label as THREE.Mesh;
            text.material = new THREE.MeshBasicMaterial({ color: "#211423" });
            owned.add(text.material);
          }
          const panel = root.getObjectByName(
            `scoreboard-${side}-panel`,
          ) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
          panel.material = panel.material.clone();
          panel.material.emissive.copy(panel.material.color);
          panel.material.emissiveIntensity = 0;
          owned.add(panel.material);
          return panel.material;
        });
        root.add(digits);
        updateDigits(digits, [0, 0]);
        markSilhouetteOccluder(root);
        const markings = pitchMarkings(pitch);
        const flags = cornerPennants(pitch);
        owned.add(flags.mesh.geometry);
        owned.add(flags.mesh.material);
        owned.add(markings.geometry);
        owned.add(markings.material);
        scene.add(root, markings, flags.mesh);
        const goals = [];
        for (const sign of [-1, 1]) {
          const goal = goalSource.clone(true);
          goal.name = `${pitch.id}:goal:${sign > 0 ? "burgundy" : "gold"}`;
          goal.userData.worldObject = pitch.id;
          goal.position.set(
            pitch.position.x + sign * (c.halfLength + 0.45),
            pitch.position.y,
            pitch.position.z,
          );
          goal.rotation.y = sign < 0 ? Math.PI : 0;
          goals.push(dressGoal(goal, sign, owned));
          scene.add(goal);
        }
        fields.push({
          pitch,
          ball: c.ball,
          root,
          goals,
          markings,
          flags,
          digits,
          panels,
          burgundy: 0,
          gold: 0,
        });
      }
    },
    frame(context: Parameters<NonNullable<VisualOptions["frame"]>>[0]) {
      const tick = context.presentationTick ?? context.state.tick;
      for (const field of fields) {
        const value = context.state.objects?.instances[field.pitch.id];
        if (!value) continue;
        const state = pitchState(value);
        const age = Math.max(0, tick - state.started);
        const ball = balls.get(field.ball);
        if (ball) {
          ball.dissolve.value =
            state.phase === "goal"
              ? Math.max(
                  0,
                  Math.min(1, (age - GOAL_HOLD_TICKS) / GOAL_DISSOLVE_TICKS),
                )
              : 0;
          const opacity =
            state.phase === "return"
              ? Math.max(0, Math.min(1, age / BALL_RETURN_TICKS))
              : 1;
          ball.mesh.visible =
            !context.reducedMotion ||
            state.phase === "play" ||
            (state.phase === "goal" && age < GOAL_HOLD_TICKS);
          ball.mesh.material.opacity = context.reducedMotion ? 1 : opacity;
        }
        const scoringEnd =
          state.phase === "goal"
            ? Math.sign(state.anchor.x - field.pitch.position.x)
            : 0;
        for (const net of field.goals) {
          net.update(scoringEnd, age, state.anchor.z, context.reducedMotion);
        }
        field.flags.update(context.reducedMotion ? 0 : tick);
        field.panels[0].emissiveIntensity = scoringEnd === 1 ? 0.65 : 0;
        field.panels[1].emissiveIntensity = scoringEnd === -1 ? 0.38 : 0;
        if (field.gold !== state.gold || field.burgundy !== state.burgundy) {
          field.gold = state.gold;
          field.burgundy = state.burgundy;
          updateDigits(field.digits, [field.burgundy, field.gold]);
        }
      }
      for (const { mesh, shadow, dissolve } of balls.values())
        shadow.update(
          mesh.position,
          mesh.visible ? mesh.material.opacity * (1 - dissolve.value) : 0,
        );
    },
    dispose() {
      for (const ball of balls.values()) ball.shadow.dispose();
      shade.removeFromParent();
      mask.dispose();
      for (const field of fields) {
        field.root.removeFromParent();
        field.markings.removeFromParent();
        field.flags.mesh.removeFromParent();
        for (const goal of field.goals) goal.root.removeFromParent();
      }
      for (const resource of owned) resource.dispose();
      fields.length = 0;
      worldScene = undefined;
      balls.clear();
      owned.clear();
    },
  };
}
