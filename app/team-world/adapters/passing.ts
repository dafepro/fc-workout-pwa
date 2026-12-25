import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { VisualOptions, WorldObject } from "zmap";
import { courtConfig, gateHits, GATE_HALF_WIDTH } from "../passing.mjs";

type Frame = Parameters<NonNullable<VisualOptions["frame"]>>[0];

const chalk = "#fff4d6",
  ink = "#133b40",
  gold = "#ffbf4e",
  lime = "#c2f557";
const courtSize = 11,
  courtX = 1.5,
  courtZ = -3.25;
const span = GATE_HALF_WIDTH + 0.19;

function courtPaint(court: WorldObject) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const brush = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const scale = canvas.width / courtSize;
  brush.scale(scale, scale);
  brush.translate(courtSize / 2 - courtX, courtSize / 2 - courtZ);
  const { gates } = courtConfig(court);
  function ring(x: number, z: number, r: number) {
    brush.beginPath();
    brush.arc(x, z, r, 0, 2 * Math.PI);
    brush.stroke();
  }
  function draw(hits: number[]) {
    brush.save();
    brush.clearRect(-4, -8.75, 11, 11);
    brush.beginPath();
    brush.roundRect(-3.98, -8.7, 10.94, 10.9, 1.2);
    brush.clip();
    brush.fillStyle = "#21686b";
    brush.fillRect(-4, -8.75, 11, 11);
    brush.save();
    brush.rotate(-Math.PI / 4);
    brush.fillStyle = "#57bdaa33";
    for (let i = -12; i < 12; i += 2.2) brush.fillRect(i, -16, 1.1, 32);
    brush.restore();
    brush.lineWidth = 0.085;
    brush.strokeStyle = chalk;
    brush.beginPath();
    brush.roundRect(-3.78, -8.52, 10.55, 10.53, 1);
    brush.stroke();
    brush.lineWidth = 0.05;
    brush.strokeStyle = "#bae2d188";
    ring(courtX, courtZ, 2.06);
    ring(courtX, courtZ, 1.86);
    // A mirrored pair of arrows marks a gate as playable from either end.
    gates.forEach((gate, i) => {
      brush.save();
      brush.translate(gate.x, gate.z);
      if (gate.axis === "x") brush.rotate(-Math.PI / 2);
      brush.fillStyle = ink;
      brush.beginPath();
      brush.roundRect(-span - 0.32, -0.33, span * 2 + 0.64, 0.66, 0.29);
      brush.fill();
      brush.fillStyle = hits[i] ? lime : gold;
      for (const side of [-1, 1]) {
        brush.save();
        brush.scale(side, side);
        brush.fillRect(0.48, -0.048, 0.98, 0.096);
        brush.beginPath();
        brush.moveTo(-0.35, 0.64);
        brush.lineTo(0, 0.47);
        brush.lineTo(0.35, 0.64);
        brush.lineTo(0.35, 0.78);
        brush.lineTo(0, 0.61);
        brush.lineTo(-0.35, 0.78);
        brush.fill();
        brush.restore();
      }
      brush.beginPath();
      brush.arc(0, 0, 0.43, 0, Math.PI * 2);
      brush.fill();
      brush.rotate(gate.axis === "x" ? Math.PI / 4 : -Math.PI / 4);
      brush.fillStyle = ink;
      if (hits[i]) {
        brush.lineWidth = 0.095;
        brush.strokeStyle = ink;
        brush.beginPath();
        brush.moveTo(-0.22, 0);
        brush.lineTo(-0.055, 0.16);
        brush.lineTo(0.235, -0.17);
        brush.stroke();
      } else {
        brush.textAlign = "center";
        brush.font = "bold 54px sans-serif";
        brush.scale(0.01, 0.01);
        brush.fillText(String(i + 1), 0, 19);
      }
      brush.restore();
    });
    brush.restore();
    texture.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(courtSize, courtSize),
    new THREE.MeshBasicMaterial({
      map: texture,
      alphaTest: 0.5,
      toneMapped: false,
    }),
  );
  mesh.name = "Passing court paint";
  mesh.position.set(courtX, 0.021, courtZ);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  return { mesh, draw, texture };
}

function conePair() {
  const parts: THREE.BufferGeometry[] = [];
  const layer = (
    x: number,
    base: number,
    height: number,
    lower: number,
    upper: number,
    color: string,
  ) => {
    const piece = new THREE.CylinderGeometry(
      upper,
      lower,
      height,
      10,
    ).translate(x, base + height / 2, 0);
    const tint = new THREE.Color(color);
    const colors = new THREE.Float32BufferAttribute(
      new Float32Array(piece.attributes.position.count * 3),
      3,
    );
    for (let i = 0; i < colors.count; i++)
      colors.setXYZ(i, tint.r, tint.g, tint.b);
    piece.setAttribute("color", colors);
    parts.push(piece);
  };
  for (const x of [-span, span]) {
    layer(x, 0, 0.075, 0.29, 0.265, "#102636");
    layer(x, 0.075, 0.21, 0.215, 0.16, "#ff6828");
    layer(x, 0.285, 0.12, 0.16, 0.13, chalk);
    layer(x, 0.405, 0.16, 0.13, 0.09, "#ff6828");
    layer(x, 0.565, 0.09, 0.09, 0.067, chalk);
    layer(x, 0.655, 0.06, 0.067, 0.053, "#ff6828");
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return geometry;
}

export function createPassingCourt(scene: THREE.Scene, court: WorldObject) {
  const paint = courtPaint(court),
    geometry = conePair();
  const markers = courtConfig(court).gates.map((gate, index) => {
    const pair = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.83,
        flatShading: true,
      }),
    );
    pair.name = "Passing gate " + (index + 1);
    pair.position.set(gate.x, 0.023, gate.z);
    pair.rotation.y = gate.axis === "x" ? Math.PI / 2 : 0;
    scene.add(pair);
    return pair;
  });
  scene.add(paint.mesh);
  let previous = -1;
  return {
    frame({ state, presentationTick, reducedMotion }: Frame) {
      const value = state.objects?.instances[court.id];
      if (!value) return;
      const hits = gateHits(value);
      const mask = hits.reduce(
        (bits, hit, i) => (hit ? bits | (1 << i) : bits),
        0,
      );
      if (previous !== mask) {
        paint.draw(hits);
        markers.forEach((pair, i) =>
          pair.material.emissive.set(hits[i] ? "#6fc93c" : "#000000"),
        );
        previous = mask;
      }
      const completed = hits.every(Boolean) ? Math.max(...hits) : 0;
      markers.forEach((pair, i) => {
        const start = completed || hits[i];
        const age = (presentationTick ?? state.tick) - start;
        pair.scale.y =
          !reducedMotion && start && age >= 0 && age < 20
            ? 1 + 0.35 * Math.sin(age * 0.47) * Math.exp(-age * 0.12)
            : 1;
      });
    },
    dispose() {
      for (const pair of markers) {
        pair.removeFromParent();
        pair.material.dispose();
      }
      geometry.dispose();
      paint.mesh.removeFromParent();
      paint.mesh.geometry.dispose();
      paint.mesh.material.dispose();
      paint.texture.dispose();
    },
  };
}
