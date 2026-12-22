import * as THREE from 'three';

interface Pt {
  x: number;
  y: number;
}

/**
 * Chaikin corner-cutting smoothing on a closed polygon.
 */
function chaikinSmooth(pts: Pt[], iterations = 2): Pt[] {
  let curr = pts;
  for (let it = 0; it < iterations; it++) {
    if (curr.length < 3) break;
    const next: Pt[] = [];
    for (let i = 0; i < curr.length; i++) {
      const p0 = curr[i];
      const p1 = curr[(i + 1) % curr.length];
      next.push({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y });
      next.push({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y });
    }
    curr = next;
  }
  return curr;
}

function polygonArea(pts: Pt[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    area += p1.x * p2.y - p2.x * p1.y;
  }
  return area / 2;
}

function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Extracts smooth closed contours from a 2D scalar grid (values >= 0.5 are solid)
 * using sub-pixel Marching Squares + Chaikin smoothing, and returns THREE.Shape[]
 * with holes properly nested.
 */
export function buildSmoothShapesFromField(
  nx: number,
  ny: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  sample: (x: number, y: number) => number
): THREE.Shape[] {
  // Pad by 1 cell of 0 (empty) around the perimeter so all solid contours close cleanly
  const gw = nx + 2;
  const gh = ny + 2;
  const field = new Float32Array(gw * gh);
  const dx = (maxX - minX) / (nx - 1);
  const dy = (maxY - minY) / (ny - 1);

  for (let iy = 0; iy < ny; iy++) {
    const y = minY + iy * dy;
    for (let ix = 0; ix < nx; ix++) {
      const x = minX + ix * dx;
      field[(iy + 1) * gw + (ix + 1)] = sample(x, y);
    }
  }

  const segs: [Pt, Pt][] = [];
  const iso = 0.5;

  const interp = (x1: number, y1: number, v1: number, x2: number, y2: number, v2: number): Pt => {
    const t = Math.abs(v2 - v1) < 1e-6 ? 0.5 : (iso - v1) / (v2 - v1);
    return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
  };

  for (let iy = 0; iy < gh - 1; iy++) {
    for (let ix = 0; ix < gw - 1; ix++) {
      const v0 = field[iy * gw + ix];
      const v1 = field[iy * gw + ix + 1];
      const v2 = field[(iy + 1) * gw + ix + 1];
      const v3 = field[(iy + 1) * gw + ix];

      let mask = 0;
      if (v0 >= iso) mask |= 1;
      if (v1 >= iso) mask |= 2;
      if (v2 >= iso) mask |= 4;
      if (v3 >= iso) mask |= 8;
      if (mask === 0 || mask === 15) continue;

      const x0 = minX + (ix - 1) * dx;
      const x1 = minX + ix * dx;
      const y0 = minY + (iy - 1) * dy;
      const y1 = minY + iy * dy;

      const e0 = () => interp(x0, y0, v0, x1, y0, v1); // bottom
      const e1 = () => interp(x1, y0, v1, x1, y1, v2); // right
      const e2 = () => interp(x1, y1, v2, x0, y1, v3); // top
      const e3 = () => interp(x0, y1, v3, x0, y0, v0); // left

      const add = (a: Pt, b: Pt) => segs.push([a, b]);
      switch (mask) {
        case 1: add(e3(), e0()); break;
        case 2: add(e0(), e1()); break;
        case 3: add(e3(), e1()); break;
        case 4: add(e1(), e2()); break;
        case 5: add(e3(), e0()); add(e1(), e2()); break;
        case 6: add(e0(), e2()); break;
        case 7: add(e3(), e2()); break;
        case 8: add(e2(), e3()); break;
        case 9: add(e2(), e0()); break;
        case 10: add(e0(), e1()); add(e2(), e3()); break;
        case 11: add(e2(), e1()); break;
        case 12: add(e1(), e3()); break;
        case 13: add(e1(), e0()); break;
        case 14: add(e0(), e3()); break;
      }
    }
  }

  // Chain segments into closed loops
  const key = (p: Pt) => `${Math.round(p.x * 1000)}_${Math.round(p.y * 1000)}`;
  const map = new Map<string, number[]>();
  segs.forEach(([a, b], idx) => {
    const ka = key(a);
    const kb = key(b);
    if (!map.has(ka)) map.set(ka, []);
    if (!map.has(kb)) map.set(kb, []);
    map.get(ka)!.push(idx);
    map.get(kb)!.push(idx);
  });

  const used = new Uint8Array(segs.length);
  const loops: Pt[][] = [];

  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const loop: Pt[] = [segs[i][0], segs[i][1]];
    let currPt = segs[i][1];
    const startKey = key(segs[i][0]);

    for (let guard = 0; guard < 10000; guard++) {
      const ck = key(currPt);
      if (ck === startKey && loop.length > 2) break;
      const candidates = map.get(ck) ?? [];
      let nextIdx = -1;
      for (const ci of candidates) {
        if (!used[ci]) {
          nextIdx = ci;
          break;
        }
      }
      if (nextIdx === -1) break;
      used[nextIdx] = 1;
      const [a, b] = segs[nextIdx];
      currPt = key(a) === ck ? b : a;
      loop.push(currPt);
    }

    if (loop.length >= 4) {
      loops.push(chaikinSmooth(loop, 2));
    }
  }

  // Separate outer shells and holes by containment
  const sorted = loops
    .map((pts) => ({ pts, area: Math.abs(polygonArea(pts)) }))
    .filter((l) => l.area > 0.5)
    .sort((a, b) => b.area - a.area);

  const depth = new Array<number>(sorted.length).fill(0);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = 0; j < sorted.length; j++) {
      if (i !== j && sorted[j].area > sorted[i].area) {
        if (pointInPolygon(sorted[i].pts[0], sorted[j].pts)) {
          depth[i]++;
        }
      }
    }
  }

  const shapes: THREE.Shape[] = [];
  const shapeByIdx = new Map<number, THREE.Shape>();

  for (let i = 0; i < sorted.length; i++) {
    if (depth[i] % 2 === 0) {
      const s = new THREE.Shape();
      sorted[i].pts.forEach((p, idx) => {
        if (idx === 0) s.moveTo(p.x, p.y);
        else s.lineTo(p.x, p.y);
      });
      s.closePath();
      shapes.push(s);
      shapeByIdx.set(i, s);
    }
  }

  for (let i = 0; i < sorted.length; i++) {
    if (depth[i] % 2 === 1) {
      // Find smallest even-depth parent containing this hole
      for (let j = i - 1; j >= 0; j--) {
        if (depth[j] === depth[i] - 1 && pointInPolygon(sorted[i].pts[0], sorted[j].pts)) {
          const parent = shapeByIdx.get(j);
          if (parent) {
            const hole = new THREE.Path();
            sorted[i].pts.forEach((p, idx) => {
              if (idx === 0) hole.moveTo(p.x, p.y);
              else hole.lineTo(p.x, p.y);
            });
            hole.closePath();
            parent.holes.push(hole);
          }
          break;
        }
      }
    }
  }

  return shapes;
}

/**
 * Extracts smooth closed 2D polygon rings ([x, y][][]) from a scalar field
 * for use with manifold-3d CrossSection.
 */
export function extractSmoothPolygonsFromField(
  nx: number,
  ny: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  sample: (x: number, y: number) => number
): [number, number][][] {
  const shapes = buildSmoothShapesFromField(nx, ny, minX, maxX, minY, maxY, sample);
  const polys: [number, number][][] = [];
  for (const s of shapes) {
    const outer = s.getPoints(1).map((p) => [p.x, p.y] as [number, number]);
    if (outer.length >= 3) polys.push(outer);
    for (const h of s.holes) {
      const hole = h.getPoints(1).map((p) => [p.x, p.y] as [number, number]);
      if (hole.length >= 3) polys.push(hole);
    }
  }
  return polys;
}
