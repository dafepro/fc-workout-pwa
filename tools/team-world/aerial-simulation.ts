import {
  bodyAt,
  idleInput,
  initialSimulation,
  stepWorld,
  type WorldMap,
} from "zmap/core";

/** Real shared simulation snapshots for the animation review, with no relay or mocks. */
export function strikeSimulation(
  kind: "header" | "bicycle" | "ground",
  moving: boolean,
  floor: number,
) {
  const kickWindup = 0.2,
    radius = 0.3,
    gravity = 5.4;
  const contactHeight = kind === "header" ? 2.1 : 3;
  const map: WorldMap = {
    version: 1,
    id: "strike-review",
    bounds: { x: -50, z: -50, width: 100, depth: 100 },
    spawn: { x: 0, y: floor, z: 0 },
    kickWindup,
    surfaces: [
      {
        id: "floor",
        x: -50,
        z: -50,
        width: 100,
        depth: 100,
        y: floor,
        thickness: 0.2,
      },
    ],
    blockers: [],
    triggers: [],
    placementZones: [],
    protectedZones: [],
    toys: [
      {
        id: "review-ball",
        home:
          kind === "ground"
            ? { x: 1.35, y: floor, z: moving ? 1.26 : 0 }
            : {
                x: 0.3,
                // Simulation stores the ball's bottom. Aim its centre at contact.
                y:
                  floor +
                  contactHeight -
                  radius +
                  0.5 * gravity * kickWindup ** 2,
                z: moving ? 1.72 : 0.6,
              },
        radius,
        color: "#fff",
        sleep: "home",
        gravity,
        strike: { speed: 6.1, closeSpeed: 2.8, closeLift: 8.4 },
        restitution: 0.5,
        rollingResistance: 1,
      },
    ],
  };
  const state = initialSimulation(map);
  state.players.motion = bodyAt(map.spawn);
  const frames = [];
  for (let tick = 0; tick <= 50; tick++) {
    stepWorld(map, state, {
      motion: {
        ...idleInput(),
        z: moving ? 1 : 0,
        sprint: moving,
        kick: tick === 0,
      },
    });
    frames.push(structuredClone(state));
  }
  return { map, frames };
}
