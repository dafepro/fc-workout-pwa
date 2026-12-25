import * as THREE from "three";

/** One draw for the twelve pentagons, twenty hexagons and recessed seams. */
export function footballGeometry(radius: number, base: string, patch: string) {
  const ico = new THREE.IcosahedronGeometry(1, 0);
  const vertices: THREE.Vector3[] = [],
    faces: number[][] = [];
  const positions = ico.getAttribute("position");
  for (let i = 0; i < positions.count; i += 3) {
    const face: number[] = [];
    for (let j = 0; j < 3; j++) {
      const v = new THREE.Vector3().fromBufferAttribute(positions, i + j);
      let index = vertices.findIndex((p) => p.distanceToSquared(v) < 0.00001);
      if (index < 0) {
        index = vertices.length;
        vertices.push(v);
      }
      face.push(index);
    }
    faces.push(face);
  }
  ico.dispose();
  const edge = (a: number, b: number) =>
    vertices[a]
      .clone()
      .multiplyScalar(2)
      .add(vertices[b])
      .normalize()
      .multiplyScalar(radius);
  const geometry = new THREE.BufferGeometry(),
    buffer: number[] = [],
    colors: number[] = [];
  const panels = [new THREE.Color(base), new THREE.Color(patch)];
  const seam = new THREE.Color("#172436");
  const panel = (points: THREE.Vector3[], material: number) => {
    const center = points
      .reduce((v, p) => v.add(p), new THREE.Vector3())
      .divideScalar(points.length);
    if (
      points[1]
        .clone()
        .sub(points[0])
        .cross(points[2].clone().sub(points[0]))
        .dot(center) < 0
    )
      points.reverse();
    center.setLength(radius);
    const rim = points.map((point) =>
      point.clone().lerp(center, 0.08).setLength(radius),
    );
    for (const point of points) point.multiplyScalar(0.985);
    const color = panels[material];
    const vertex = (p: THREE.Vector3, tint = color) => {
      buffer.push(p.x, p.y, p.z);
      colors.push(tint.r, tint.g, tint.b);
    };
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      vertex(center);
      vertex(rim[i]);
      vertex(rim[j]);
      vertex(rim[i]);
      vertex(points[i], seam);
      vertex(points[j], seam);
      vertex(rim[i]);
      vertex(points[j], seam);
      vertex(rim[j]);
    }
  };
  for (const [a, b, c] of faces)
    panel(
      [edge(a, b), edge(b, a), edge(b, c), edge(c, b), edge(c, a), edge(a, c)],
      0,
    );
  vertices.forEach((v, a) => {
    const neighbors = [
      ...new Set(faces.filter((f) => f.includes(a)).flat()),
    ].filter((b) => b !== a);
    const points = neighbors.map((b) => edge(a, b));
    const normal = v.clone().normalize(),
      u = points[0]
        .clone()
        .sub(v.clone().multiplyScalar(points[0].dot(v) / v.lengthSq()))
        .normalize(),
      w = new THREE.Vector3().crossVectors(normal, u);
    points.sort(
      (p, q) => Math.atan2(p.dot(w), p.dot(u)) - Math.atan2(q.dot(w), q.dot(u)),
    );
    panel(points, 1);
  });
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(buffer, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
