import { MathUtils } from "three";
import {
  SPRINT_SPEED,
  type Body,
  type Simulation,
  type WorldMap,
} from "zmap/core";
import { pitchConfig, pitchState } from "../soccer.mjs";

const delta = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Per-player presentation, in radians. This never turns the simulation body. */
export function createCharacterMotion() {
  const pose = {
    facing: 0,
    lean: 0,
    headYaw: 0,
    headPitch: 0,
    shot: undefined as number | undefined,
  };
  let lastTime: number | undefined,
    heading = 0,
    shot: number | undefined;
  let previousKick = 0;
  return (
    body: Body,
    time: number,
    state: Simulation,
    map: WorldMap | undefined,
    reduced: boolean,
    busy = false,
  ) => {
    const gap = lastTime === undefined ? Infinity : time - lastTime;
    lastTime = time;
    const reset = reduced || gap < 0 || gap > 0.25;
    const dt = reset ? 0 : Math.min(gap, 0.1);
    if (reset) heading = body.facing;
    const turn = delta(body.facing - heading);
    heading += turn * (1 - Math.exp(-18 * dt));
    pose.facing = heading;

    // Ground shots leave along the contact vector, which can differ from the
    // running direction. Hold the contact heading as the player runs past.
    const kick = body.kick ?? 0;
    if (reset || kick > previousKick + 0.05) shot = undefined;
    previousKick = kick;
    if (!reduced && !busy && kick > 0 && body.strike?.kind === "ground") {
      const until = kick - 0.5 + (map?.kickWindup ?? 0.2);
      if (shot === undefined || until >= -1e-6) {
        const dx = body.strike.target.x - body.x - body.vx * until;
        const dz = body.strike.target.z - body.z - body.vz * until;
        const aim = Math.hypot(dx, dz) > 0.1 ? Math.atan2(dx, dz) : body.facing;
        const from = shot ?? heading;
        shot = from + delta(aim - from);
      }
      const weight =
        MathUtils.smoothstep(0.5 - kick, 0, 0.135) *
        MathUtils.smoothstep(kick, 0, 0.25);
      // Resume steering from contact, so crossing ±π can't unwind a full turn.
      if (weight === 1) heading = shot;
      pose.facing = MathUtils.lerp(heading, shot, weight);
    } else shot = undefined;
    pose.shot = shot;

    if (reset || busy || body.gesture > 0) {
      pose.lean = pose.headYaw = pose.headPitch = 0;
      return pose;
    }
    // Let the authored windup blend from the last gaze without a one-frame snap.
    if (kick > 0) {
      const fade = Math.exp(-25 * dt);
      pose.lean *= fade;
      pose.headYaw *= fade;
      pose.headPitch *= fade;
      return pose;
    }
    const pace = Math.min(1, Math.hypot(body.vx, body.vz) / SPRINT_SPEED);
    pose.lean = MathUtils.damp(
      pose.lean,
      -Math.sin(turn) * pace * 0.34,
      14,
      dt,
    );
    let yaw = 0,
      pitch = 0,
      nearest = 9;
    for (const toy of map?.toys ?? []) {
      if (!toy.strike) continue;
      const ball = state.toys[toy.id];
      if (!ball) continue;
      const dx = ball.x - body.x,
        dz = ball.z - body.z,
        distance = Math.hypot(dx, dz);
      if (distance >= nearest) continue;
      const angle = delta(Math.atan2(dx, dz) - heading);
      const attention =
        (1 - MathUtils.smoothstep(distance, 5, 9)) *
        (1 - MathUtils.smoothstep(Math.abs(angle), 1.2, 2.1));
      if (!attention) continue;
      const pitchObject = map?.objects?.find(
        (o) => o.behavior === "soccer" && pitchConfig(o).ball === toy.id,
      );
      const value = pitchObject && state.objects?.instances[pitchObject.id];
      if (value && pitchState(value).phase !== "play") continue;
      nearest = distance;
      const height = ball.y + toy.radius;
      yaw = MathUtils.clamp(angle, -0.7, 0.7) * attention;
      pitch =
        MathUtils.clamp(
          Math.atan2(body.y + 1.81 - height, distance),
          -0.5,
          0.36,
        ) * attention;
    }
    pose.headYaw = MathUtils.damp(pose.headYaw, yaw, 9, dt);
    pose.headPitch = MathUtils.damp(pose.headPitch, pitch, 9, dt);
    return pose;
  };
}
