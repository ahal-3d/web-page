import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getManifoldSync } from './manifoldInit';

export interface SilhouetteMaskOptions {
  mode: 'solid' | 'threshold';
  tolerance: number;      // 1..100 (for 'solid' background flood-fill)
  threshold: number;      // 0..255 (for 'threshold' luminance)
  scale: number;          // 0.5..1.3 (default 0.85)
  verticalOffset: number; // -0.3..0.3
  invert: boolean;
}

export interface ShadowLampDimensions {
  boxWidth: number;       // W (mm), e.g. 100
  boxHeight: number;      // H (mm), e.g. 100
  boxDepth: number;       // D (mm), e.g. 52
  wallThickness: number;  // T (mm), e.g. 2.0
  zLed: number;           // e.g. 44
  wallSpan: number;       // Projection area size on Z = 0 wall (mm), e.g. 520
  backingLayer: number;   // 0 or 0.2 (mm) translucent backing for floating islands
}

export type BatteryType = '2xAA' | '3xAA';
export type WallSide = 'right' | 'left' | 'top' | 'bottom';

export interface MaskResult {
  grid: Uint8Array;       // 512x512 binary mask (1 = solid shadow, 0 = open light)
  size: number;           // 512
  previewDataUrl: string; // Crisp B&W mask preview for the sidebar
}

type Pt2 = [number, number];
const GRID_SIZE = 512;

/**
 * 1. White-padded 512x512 silhouette mask extractor (fixes PNG alpha & border-touching bugs).
 */
export function extractWallSilhouetteMask(
  source: HTMLImageElement | HTMLCanvasElement,
  opts: SilhouetteMaskOptions
): MaskResult {
  const N = GRID_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, N, N);

  const srcW = 'naturalWidth' in source && source.naturalWidth ? source.naturalWidth : source.width;
  const srcH = 'naturalHeight' in source && source.naturalHeight ? source.naturalHeight : source.height;

  const maxDim = N * 0.85 * Math.max(0.4, Math.min(1.3, opts.scale));
  const aspect = srcW / Math.max(1, srcH);
  const drawW = aspect >= 1 ? maxDim : maxDim * aspect;
  const drawH = aspect >= 1 ? maxDim / aspect : maxDim;
  const drawX = (N - drawW) * 0.5;
  const drawY = (N - drawH) * 0.5 - opts.verticalOffset * N;

  ctx.drawImage(source, drawX, drawY, drawW, drawH);

  const imgData = ctx.getImageData(0, 0, N, N);
  const data = imgData.data;
  const mask = new Uint8Array(N * N);

  if (opts.mode === 'solid') {
    const visited = new Uint8Array(N * N);
    const queue = new Int32Array(N * N);
    let head = 0;
    let tail = 0;
    const maxDist = opts.tolerance * 3.2;

    const tryPush = (x: number, y: number) => {
      if (x < 0 || x >= N || y < 0 || y >= N) return;
      const idx = y * N + x;
      if (visited[idx]) return;
      const p = idx * 4;
      const dist = (255 - data[p]) + (255 - data[p + 1]) + (255 - data[p + 2]);
      if (dist <= maxDist) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let i = 0; i < N; i++) {
      tryPush(i, 0);
      tryPush(i, N - 1);
      tryPush(0, i);
      tryPush(N - 1, i);
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % N;
      const y = (idx - x) / N;
      tryPush(x + 1, y);
      tryPush(x - 1, y);
      tryPush(x, y + 1);
      tryPush(x, y - 1);
    }

    for (let i = 0; i < N * N; i++) {
      const isShadow = visited[i] === 0 ? 1 : 0;
      mask[i] = opts.invert ? 1 - isShadow : isShadow;
    }
  } else {
    for (let i = 0; i < N * N; i++) {
      const p = i * 4;
      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      const isShadow = lum < opts.threshold ? 1 : 0;
      mask[i] = opts.invert ? 1 - isShadow : isShadow;
    }
  }

  for (let i = 0; i < N * N; i++) {
    const p = i * 4;
    const val = mask[i] ? 17 : 255;
    data[p] = val;
    data[p + 1] = val;
    data[p + 2] = val;
    data[p + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  return { grid: mask, size: N, previewDataUrl: canvas.toDataURL('image/png') };
}

/**
 * 2. Strictly-oriented Marching Squares + 2-pass Chaikin smoothing in 512x512 wall space.
 */
function traceSmoothedWallContours(mask: Uint8Array, N: number, wallSpan: number): Pt2[][] {
  const nextMap = new Map<string, Pt2[]>();
  const key = (x: number, y: number) => `${Math.round(x * 2)},${Math.round(y * 2)}`;
  const addDir = (a: Pt2, b: Pt2) => {
    const ka = key(a[0], a[1]);
    if (!nextMap.has(ka)) nextMap.set(ka, []);
    nextMap.get(ka)!.push(b);
  };

  const at = (x: number, y: number) =>
    x < 0 || x >= N || y < 0 || y >= N ? 0 : mask[y * N + x];

  for (let y = -1; y < N; y++) {
    for (let x = -1; x < N; x++) {
      const tl = at(x, y);
      const tr = at(x + 1, y);
      const br = at(x + 1, y + 1);
      const bl = at(x, y + 1);
      const state = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (state === 0 || state === 15) continue;

      const top: Pt2 = [x + 0.5, y];
      const right: Pt2 = [x + 1, y + 0.5];
      const bottom: Pt2 = [x + 0.5, y + 1];
      const left: Pt2 = [x, y + 0.5];

      switch (state) {
        case 1:  addDir(left, bottom); break;
        case 2:  addDir(bottom, right); break;
        case 3:  addDir(left, right); break;
        case 4:  addDir(right, top); break;
        case 5:  addDir(left, top); addDir(right, bottom); break;
        case 6:  addDir(bottom, top); break;
        case 7:  addDir(left, top); break;
        case 8:  addDir(top, left); break;
        case 9:  addDir(top, bottom); break;
        case 10: addDir(top, right); addDir(bottom, left); break;
        case 11: addDir(top, right); break;
        case 12: addDir(right, left); break;
        case 13: addDir(right, bottom); break;
        case 14: addDir(bottom, left); break;
      }
    }
  }

  const loops: Pt2[][] = [];
  for (const [startKey, list] of nextMap.entries()) {
    while (list.length > 0) {
      const firstNext = list.pop()!;
      const [sx2, sy2] = startKey.split(',').map(Number);
      const loop: Pt2[] = [[sx2 / 2, sy2 / 2]];
      let curr: Pt2 = firstNext;

      while (loop.length < 30000) {
        const ck = key(curr[0], curr[1]);
        if (ck === startKey) break;
        loop.push(curr);
        const candidates = nextMap.get(ck);
        if (!candidates || candidates.length === 0) break;
        curr = candidates.pop()!;
      }

      if (loop.length >= 6) {
        let smooth = loop;
        for (let pass = 0; pass < 2; pass++) {
          const nextLoop: Pt2[] = [];
          for (let i = 0; i < smooth.length; i++) {
            const p0 = smooth[i];
            const p1 = smooth[(i + 1) % smooth.length];
            nextLoop.push([0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]]);
            nextLoop.push([0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]]);
          }
          smooth = nextLoop;
        }
        loops.push(
          smooth.map(([gx, gy]) => [
            ((gx / N) - 0.5) * wallSpan,
            (0.5 - (gy / N)) * wallSpan,
          ])
        );
      }
    }
  }
  return loops;
}

function signedArea(poly: Pt2[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

function pointInPolygon(pt: Pt2, poly: Pt2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > pt[1] !== yj > pt[1] &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonCentroid(poly: Pt2[]): Pt2 {
  let cx = 0;
  let cy = 0;
  for (const [x, y] of poly) {
    cx += x;
    cy += y;
  }
  return [cx / poly.length, cy / poly.length];
}

function clipPolygonHalfPlane(poly: Pt2[], a: number, b: number, c: number): Pt2[] {
  if (poly.length === 0) return [];
  const out: Pt2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const next = poly[(i + 1) % poly.length];
    const d1 = a * curr[0] + b * curr[1] + c;
    const d2 = a * next[0] + b * next[1] + c;
    if (d1 >= 0) out.push(curr);
    if ((d1 >= 0 && d2 < 0) || (d1 < 0 && d2 >= 0)) {
      const t = d1 / (d1 - d2);
      out.push([curr[0] + t * (next[0] - curr[0]), curr[1] + t * (next[1] - curr[1])]);
    }
  }
  return out;
}

function classifyContoursByNesting(loops: Pt2[][]): { solids: Pt2[][]; holes: Pt2[][] } {
  const valid = loops.filter((l) => Math.abs(signedArea(l)) > 0.5);
  const solids: Pt2[][] = [];
  const holes: Pt2[][] = [];
  for (let i = 0; i < valid.length; i++) {
    const testPt = valid[i][0];
    let depth = 0;
    for (let j = 0; j < valid.length; j++) {
      if (i === j) continue;
      if (Math.abs(signedArea(valid[j])) > Math.abs(signedArea(valid[i])) && pointInPolygon(testPt, valid[j])) {
        depth++;
      }
    }
    if (depth % 2 === 0) solids.push(valid[i]);
    else holes.push(valid[i]);
  }
  return { solids, holes };
}

/**
 * Orients a flat wall panel (u in X, z in Y, thickness T in +Z) strictly INSIDE [-hw, +hw] x [-hh, +hh].
 */
function orientWallGeometry(
  geo: THREE.BufferGeometry,
  side: WallSide,
  hw: number,
  hh: number
) {
  geo.rotateX(Math.PI / 2); // (u, z, t) -> (u, -t, z)
  if (side === 'top') {
    geo.translate(0, hh, 0);
  } else if (side === 'bottom') {
    geo.rotateZ(Math.PI);
    geo.translate(0, -hh, 0);
  } else if (side === 'right') {
    geo.rotateZ(-Math.PI / 2);
    geo.translate(hw, 0, 0);
  } else {
    geo.rotateZ(Math.PI / 2);
    geo.translate(-hw, 0, 0);
  }
}

function ensureSignedLoop(pts: Pt2[], wantCCW: boolean): [number, number][] {
  const area = signedArea(pts);
  const arr = pts.map(([x, y]): [number, number] => [x, y]);
  if ((wantCCW && area < 0) || (!wantCCW && area > 0)) {
    arr.reverse();
  }
  return arr;
}

function manifoldToIndexedGeometry(manifoldObj: any): THREE.BufferGeometry {
  const mesh = manifoldObj.getMesh();
  const numProp = mesh.numProp || 3;
  const vertCount = mesh.vertProperties.length / numProp;
  const positions = new Float32Array(vertCount * 3);
  for (let i = 0; i < vertCount; i++) {
    positions[i * 3] = mesh.vertProperties[i * numProp];
    positions[i * 3 + 1] = mesh.vertProperties[i * numProp + 1];
    positions[i * 3 + 2] = mesh.vertProperties[i * numProp + 2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  geo.computeVertexNormals();
  return geo;
}

function shapeToManifold(M: any, outer: Pt2[], holes: Pt2[][], depth: number, zOffset = 0): any | null {
  try {
    const polys: [number, number][][] = [ensureSignedLoop(outer, true)];
    for (const h of holes) {
      if (h.length >= 3) polys.push(ensureSignedLoop(h, false));
    }
    const cs = new M.CrossSection(polys);
    const extruded = cs.extrude(depth);
    cs.delete();
    if (zOffset !== 0) {
      const moved = extruded.translate([0, 0, zOffset]);
      extruded.delete();
      return moved;
    }
    return extruded;
  } catch {
    return null;
  }
}

export interface SplitWallPanel {
  side: WallSide;
  width: number;
  height: number;
  flatGeometry: THREE.BufferGeometry;
  assembledGeometry: THREE.BufferGeometry;
  backingFlatGeometry: THREE.BufferGeometry | null;
  backingAssembledGeometry: THREE.BufferGeometry | null;
}

/**
 * 3. Builds 4 separate flat silhouette wall panels (NO corner collisions).
 *    Top & Bottom span full W; Left & Right span H - 2*T - 0.4mm to fit cleanly between them.
 */
export function buildOpenFrontWallPanels(
  maskResult: MaskResult,
  dims: ShadowLampDimensions
): SplitWallPanel[] {
  const { boxWidth: W, boxHeight: H, boxDepth: D, wallThickness: T, zLed, wallSpan, backingLayer } = dims;
  const hw = W * 0.5;
  const hh = H * 0.5;

  const wallLoops = traceSmoothedWallContours(maskResult.grid, maskResult.size, wallSpan);
  const { solids: solidLoops, holes: holeLoops } = classifyContoursByNesting(wallLoops);

  const sides: WallSide[] = ['top', 'bottom', 'left', 'right'];
  const panels: SplitWallPanel[] = [];

  const clipAndProject = (loop: Pt2[], side: WallSide, halfU: number, inset = 0): Pt2[] => {
    let clipped = loop;
    if (side === 'right') {
      clipped = clipPolygonHalfPlane(clipped, 1, 0, -(hw + inset));
      clipped = clipPolygonHalfPlane(clipped, H, -W, -inset);
      clipped = clipPolygonHalfPlane(clipped, H, W, -inset);
    } else if (side === 'left') {
      clipped = clipPolygonHalfPlane(clipped, -1, 0, -(hw + inset));
      clipped = clipPolygonHalfPlane(clipped, -H, -W, -inset);
      clipped = clipPolygonHalfPlane(clipped, -H, W, -inset);
    } else if (side === 'top') {
      clipped = clipPolygonHalfPlane(clipped, 0, 1, -(hh + inset));
      clipped = clipPolygonHalfPlane(clipped, -H, W, -inset);
      clipped = clipPolygonHalfPlane(clipped, H, W, -inset);
    } else {
      clipped = clipPolygonHalfPlane(clipped, 0, -1, -(hh + inset));
      clipped = clipPolygonHalfPlane(clipped, -H, -W, -inset);
      clipped = clipPolygonHalfPlane(clipped, H, -W, -inset);
    }
    if (clipped.length < 3) return [];

    const projected: Pt2[] = [];
    for (const [wx, wy] of clipped) {
      if (side === 'right' || side === 'left') {
        const planeX = side === 'right' ? hw : -hw;
        const s = planeX / wx;
        const uRaw = (side === 'right' ? -wy : wy) * s;
        const u = Math.max(-(halfU - 0.5), Math.min(halfU - 0.5, uRaw));
        const z = zLed * (1 - s);
        projected.push([u, Math.max(2.0 + inset, Math.min(D - 1.5 - inset, z))]);
      } else {
        const planeY = side === 'top' ? hh : -hh;
        const s = planeY / wy;
        const uRaw = (side === 'bottom' ? -wx : wx) * s;
        const u = Math.max(-(halfU - 0.5), Math.min(halfU - 0.5, uRaw));
        const z = zLed * (1 - s);
        projected.push([u, Math.max(2.0 + inset, Math.min(D - 1.5 - inset, z))]);
      }
    }
    return Math.abs(signedArea(projected)) >= 0.25 ? projected : [];
  };

  for (const side of sides) {
    const spanU = side === 'right' || side === 'left' ? H - T * 2 - 0.4 : W;
    const halfU = spanU * 0.5;
    const geosToMerge: THREE.BufferGeometry[] = [];

    const projSolids = solidLoops
      .map((l) => clipAndProject(l, side, halfU, 0))
      .filter((p) => p.length >= 3);

    const projHoles = holeLoops
      .map((l) => clipAndProject(l, side, halfU, 0.15))
      .filter((p) => p.length >= 3);

    const M = getManifoldSync();
    let mergedFlat: THREE.BufferGeometry;

    if (M) {
      const wallManifolds: any[] = [];
      for (const solid of projSolids) {
        const matchingHoles = projHoles.filter((h) =>
          pointInPolygon(polygonCentroid(h), solid)
        );
        const m = shapeToManifold(M, solid, matchingHoles, T, 0);
        if (m) wallManifolds.push(m);
      }
      // Solid 2.5mm bottom mounting strip + 2 alignment tabs (aligners)
      let strip = M.CrossSection.square([spanU, 2.5], true)
        .translate([0, 1.25])
        .extrude(T);
      const tabOffset = Math.max(8, spanU * 0.3);
      const tabL = M.CrossSection.square([5.0, 2.0], true)
        .translate([-tabOffset, -0.8])
        .extrude(T);
      const tabR = M.CrossSection.square([5.0, 2.0], true)
        .translate([tabOffset, -0.8])
        .extrude(T);
      const stripWithTabs = strip.add(tabL).add(tabR);
      strip.delete();
      tabL.delete();
      tabR.delete();
      wallManifolds.push(stripWithTabs);

      let unified = wallManifolds[0];
      for (let i = 1; i < wallManifolds.length; i++) {
        const next = unified.add(wallManifolds[i]);
        unified.delete();
        wallManifolds[i].delete();
        unified = next;
      }

      // Ensure each wall is strictly a SINGLE connected piece (bridge any floating island to bottom rail)
      const pieces = unified.decompose();
      if (pieces.length > 1) {
        for (const piece of pieces) {
          const bbox = piece.boundingBox();
          if (bbox.min[1] > 2.0) {
            const cx = (bbox.min[0] + bbox.max[0]) * 0.5;
            const bridgeH = bbox.min[1] + 1.0;
            const bridge = M.CrossSection.square([2.4, bridgeH], true)
              .translate([cx, bridgeH * 0.5])
              .extrude(T);
            const next = unified.add(bridge);
            unified.delete();
            bridge.delete();
            unified = next;
          }
          piece.delete();
        }
      } else {
        pieces.forEach((p: any) => p.delete());
      }

      mergedFlat = manifoldToIndexedGeometry(unified);
      unified.delete();
    } else {
      for (const solid of projSolids) {
        const shape = new THREE.Shape();
        solid.forEach(([u, z], idx) => (idx === 0 ? shape.moveTo(u, z) : shape.lineTo(u, z)));
        shape.closePath();

        for (const hole of projHoles) {
          if (pointInPolygon(polygonCentroid(hole), solid)) {
            const holePath = new THREE.Path();
            hole.forEach(([u, z], idx) =>
              idx === 0 ? holePath.moveTo(u, z) : holePath.lineTo(u, z)
            );
            holePath.closePath();
            shape.holes.push(holePath);
          }
        }

        const patchGeo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
        geosToMerge.push(patchGeo.toNonIndexed());
      }

      const bottomStrip = new THREE.BoxGeometry(spanU, 2.5, T);
      bottomStrip.translate(0, 1.25, T * 0.5);
      geosToMerge.push(bottomStrip.toNonIndexed());

      mergedFlat = mergeVertices(mergeGeometries(geosToMerge)!, 1e-4);
      mergedFlat.computeVertexNormals();
    }

    const assembled = mergedFlat.clone();
    orientWallGeometry(assembled, side, hw, hh);

    // Optional 0.2mm translucent backing sheet for floating islands (never casts shadow in preview)
    let backingFlatGeometry: THREE.BufferGeometry | null = null;
    let backingAssembledGeometry: THREE.BufferGeometry | null = null;
    if (backingLayer > 0) {
      const bShape = new THREE.Shape();
      bShape.moveTo(-halfU + 0.5, 1.0);
      bShape.lineTo(halfU - 0.5, 1.0);
      bShape.lineTo(halfU - 0.5, D - 0.5);
      bShape.lineTo(-halfU + 0.5, D - 0.5);
      bShape.closePath();
      const bRaw = new THREE.ExtrudeGeometry(bShape, { depth: backingLayer, bevelEnabled: false });
      backingFlatGeometry = mergeVertices(bRaw, 1e-4);
      backingFlatGeometry.computeVertexNormals();
      backingAssembledGeometry = backingFlatGeometry.clone();
      orientWallGeometry(backingAssembledGeometry, side, hw, hh);
    }

    panels.push({
      side,
      width: spanU,
      height: D,
      flatGeometry: mergedFlat,
      assembledGeometry: assembled,
      backingFlatGeometry,
      backingAssembledGeometry,
    });
  }

  return panels;
}

/**
 * 4. Builds the Open-Front Baseplate (with exact T+0.5mm slip-fit groove & wall-mount keyhole),
 *    2xAA/3xAA Battery Bay + bottom KCD11 switch slot, Sharp Tapered Hollow Cone Pole,
 *    and the Socketed LED Glare Cap (5.3mm ID blind socket for 5mm LED).
 */
export function buildOpenFrontBaseAndCone(
  dims: ShadowLampDimensions,
  batteryType: BatteryType = '2xAA'
): {
  baseAssembly: THREE.BufferGeometry[];
  ledGlareCap: THREE.BufferGeometry;
} {
  const { boxWidth: W, boxHeight: H, wallThickness: T, zLed } = dims;
  const hw = W * 0.5;
  const hh = H * 0.5;
  const clear = 0.25;
  const outerRimW = hw + clear + 2.0;
  const outerRimH = hh + clear + 2.0;

  const bayInnerW = 59.0;
  const bayInnerH = batteryType === '3xAA' ? 50.0 : 34.0;
  const wallT = 2.0;
  const hwOut = bayInnerW * 0.5 + wallT;
  const hhOut = bayInnerH * 0.5 + wallT;
  const hwIn = bayInnerW * 0.5;
  const hhIn = bayInnerH * 0.5;
  const bayInnerZ = 15.5;
  const bayRoofZ = bayInnerZ + wallT; // 17.5mm

  const M = getManifoldSync();
  const baseAssembly: THREE.BufferGeometry[] = [];
  let ledGlareCap: THREE.BufferGeometry;

  if (M) {
    // 1. SEPARATE BASE PLATE (Z = 0..2mm) with battery cutout, keyhole, and 4 box-locating connector pins
    const plateOuter: Pt2[] = [
      [-outerRimW, -outerRimH],
      [outerRimW, -outerRimH],
      [outerRimW, outerRimH],
      [-outerRimW, outerRimH],
    ];
    const bayCutPoly: Pt2[] = [
      [-hwIn, -hhIn],
      [hwIn, -hhIn],
      [hwIn, hhIn],
      [-hwIn, hhIn],
    ];
    const plateHoles: Pt2[][] = [bayCutPoly];

    const innerLipInH = hh - T - clear - 1.8;
    const topMargin = innerLipInH - hhOut;
    if (topMargin >= 11.0) {
      const khY = hhOut + topMargin * 0.42;
      const holePts: Pt2[] = [];
      const rBig = 3.8;
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        holePts.push([Math.cos(a) * rBig, khY + Math.sin(a) * rBig]);
      }
      plateHoles.push(holePts);
    }

    let plateM = shapeToManifold(M, plateOuter, plateHoles, wallT, 0);
    // 4 raised connector tabs on Base Plate for the 5-sided Battery Box
    const pinPositions: [number, number][] = [
      [-hwOut - 2.2, -hhOut + 6],
      [hwOut + 2.2, -hhOut + 6],
      [-hwOut - 2.2, hhOut - 6],
      [hwOut + 2.2, hhOut - 6],
    ];
    for (const [px, py] of pinPositions) {
      const pin = M.Manifold.cube([3.2, 6.0, 4.0], true).translate([px, py, wallT + 2.0]);
      const next = plateM.add(pin);
      plateM.delete();
      pin.delete();
      plateM = next;
    }
    baseAssembly.push(manifoldToIndexedGeometry(plateM));
    plateM.delete();

    // 2. SEPARATE 5-SIDED BATTERY BOX (4 walls + roof = 5 sides, open bottom) with Cone Socket Connector on roof
    const swHalfW = 13.5 * 0.5;
    const bayPoly: Pt2[] = [
      [swHalfW, -hhOut],
      [hwOut, -hhOut],
      [hwOut, hhOut],
      [-hwOut, hhOut],
      [-hwOut, -hhOut],
      [-swHalfW, -hhOut],
      [-swHalfW, -hhIn],
      [-hwIn, -hhIn],
      [-hwIn, hhIn],
      [hwIn, hhIn],
      [hwIn, -hhIn],
      [swHalfW, -hhIn],
    ];
    const bayM = shapeToManifold(M, bayPoly, [], bayInnerZ, 0);

    // Flush/sunken Cone Socket Connector inside the Battery Box roof (outer roof face stays 100% flat!)
    // Internal reinforcing collar extends inward (Z = bayInnerZ - 3.0 .. bayRoofZ), with a 10.6mm ID socket + 3.2mm wire hole
    const roofPoly: Pt2[] = [
      [-hwOut, -hhOut],
      [hwOut, -hhOut],
      [hwOut, hhOut],
      [-hwOut, hhOut],
    ];
    const socketHolePts: Pt2[] = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      socketHolePts.push([Math.cos(a) * 5.3, Math.sin(a) * 5.3]);
    }
    const roofM = shapeToManifold(M, roofPoly, [socketHolePts], wallT, bayInnerZ);

    // Internal socket collar (recessed inward below bayRoofZ, never protruding outward)
    const collarOuter = M.Manifold.cylinder(4.5, 8.0, 8.0, 40).translate([0, 0, bayRoofZ - 4.5]);
    const collarSocket = M.Manifold.cylinder(3.5, 5.3, 5.3, 40).translate([0, 0, bayRoofZ - 3.5]);
    const collarWire = M.Manifold.cylinder(5.5, 1.6, 1.6, 32).translate([0, 0, bayRoofZ - 5.0]);
    const socketM = collarOuter.subtract(collarSocket).subtract(collarWire);
    collarOuter.delete();
    collarSocket.delete();
    collarWire.delete();

    let box5M = bayM.add(roofM).add(socketM);
    bayM.delete();
    roofM.delete();
    socketM.delete();
    baseAssembly.push(manifoldToIndexedGeometry(box5M));
    box5M.delete();

    // 3. SEPARATE PRINTABLE CONE POLE (Z = 0 flat on build plate; 10.0mm OD x 3.5mm tenon sinks into box socket)
    const zTip = Math.max(bayRoofZ + 8.0, zLed - 3.0);
    const coneH = zTip - bayRoofZ + 3.5;
    const outerCone = M.Manifold.cylinder(coneH, 5.0, 4.2, 48);
    const bore = M.Manifold.cylinder(coneH + 2, 1.6, 1.6, 32).translate([0, 0, -1]);
    const ledCup = M.Manifold.cylinder(3.0, 2.6, 2.6, 32).translate([0, 0, coneH - 2.5]);
    const coneM = outerCone.subtract(bore).subtract(ledCup);
    outerCone.delete();
    bore.delete();
    ledCup.delete();
    baseAssembly.push(manifoldToIndexedGeometry(coneM));
    coneM.delete();

    // 4. Socketed LED Glare Cap strictly resting on Z = 0..5.0mm
    const capOuter = M.Manifold.cylinder(5.0, 5.0, 5.0, 40);
    const capSocket = M.Manifold.cylinder(3.5, 2.65, 2.65, 32).translate([0, 0, 1.8]);
    const capM = capOuter.subtract(capSocket);
    capOuter.delete();
    capSocket.delete();
    ledGlareCap = manifoldToIndexedGeometry(capM);
    capM.delete();
  } else {
    const plateShape = new THREE.Shape();
    plateShape.moveTo(-outerRimW, -outerRimH);
    plateShape.lineTo(outerRimW, -outerRimH);
    plateShape.lineTo(outerRimW, outerRimH);
    plateShape.lineTo(-outerRimW, outerRimH);
    plateShape.closePath();

    const bayCut = new THREE.Path();
    bayCut.moveTo(-hwIn, -hhIn);
    bayCut.lineTo(-hwIn, hhIn);
    bayCut.lineTo(hwIn, hhIn);
    bayCut.lineTo(hwIn, -hhIn);
    bayCut.closePath();
    plateShape.holes.push(bayCut);

    const plate = new THREE.ExtrudeGeometry(plateShape, { depth: wallT, bevelEnabled: false });
    baseAssembly.push(mergeVertices(plate, 1e-4));

    const zTip = Math.max(bayRoofZ + 8.0, zLed - 3.0);
    const cone = new THREE.CylinderGeometry(4.2, 5.0, zTip - bayRoofZ + 4.0, 32);
    cone.rotateX(Math.PI / 2);
    cone.translate(0, 0, (zTip - bayRoofZ + 4.0) * 0.5);
    baseAssembly.push(mergeVertices(cone, 1e-4));

    const capRaw = new THREE.CylinderGeometry(5.0, 5.0, 5.0, 32);
    capRaw.rotateX(Math.PI / 2);
    capRaw.translate(0, 0, 2.5);
    ledGlareCap = mergeVertices(capRaw, 1e-4);
    ledGlareCap.computeVertexNormals();
  }

  return { baseAssembly, ledGlareCap };
}

export interface ShadowLampBuildOptions {
  mode?: 'preview' | 'export';
  material?: THREE.Material;
}

/**
 * 5. Single source of truth for Customer 3D Preview & Admin Support-Free .3mf Export.
 */
export function buildShadowLampSceneGroup(
  maskResult: MaskResult,
  dims: ShadowLampDimensions,
  batteryType: BatteryType = '2xAA',
  options: ShadowLampBuildOptions = {}
): THREE.Group {
  const {
    mode = 'preview',
    material = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.65,
      metalness: 0.05,
    }),
  } = options;

  const backingMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
    transparent: true,
    opacity: 0.25,
  });

  const root = new THREE.Group();
  root.name = 'ShadowLampOpenFrontRoot';

  const panels = buildOpenFrontWallPanels(maskResult, dims);
  const { baseAssembly, ledGlareCap } = buildOpenFrontBaseAndCone(dims, batteryType);

  if (mode === 'preview') {
    for (const p of panels) {
      const m = new THREE.Mesh(p.assembledGeometry, material);
      m.name = `Wall_${p.side}`;
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);

      if (p.backingAssembledGeometry) {
        const bm = new THREE.Mesh(p.backingAssembledGeometry, backingMat);
        bm.name = `Backing_${p.side}`;
        bm.castShadow = false;
        bm.userData.noShadow = true;
        bm.receiveShadow = false;
        root.add(bm);
      }
    }

    for (const geo of baseAssembly) {
      const m = new THREE.Mesh(geo, material);
      m.castShadow = false;
      m.userData.noShadow = true;
      m.receiveShadow = true;
      root.add(m);
    }

    const glareCapMesh = new THREE.Mesh(ledGlareCap, material);
    glareCapMesh.name = 'LED_GlareCap';
    glareCapMesh.rotation.x = Math.PI;
    glareCapMesh.position.set(0, 0, dims.zLed + 2.2);
    glareCapMesh.castShadow = false;
    glareCapMesh.userData.noShadow = true;
    glareCapMesh.receiveShadow = true;
    root.add(glareCapMesh);
  } else {
    // Spread separated Base Plate, 5-Sided Battery Box, Cone Pole, 4 Single-Piece Walls, and Glare Cap flat on Z = 0
    const partNames = ['Part1_BasePlate', 'Part2_BatteryBox_5Sided', 'Part3_ConePole'];
    baseAssembly.forEach((geo, idx) => {
      const m = new THREE.Mesh(geo, material);
      m.name = partNames[idx] || `Part_${idx + 1}`;
      if (idx === 1) m.position.set(0, -(dims.boxHeight + 14), 0);
      if (idx === 2) m.position.set(-dims.boxWidth * 0.5 - 16, dims.boxHeight * 0.5 + 14, 0);
      root.add(m);
    });

    let cursorX = dims.boxWidth * 0.5 + 18;
    for (const p of panels) {
      const panelGroup = new THREE.Group();
      panelGroup.name = `WallFlat_${p.side}`;
      panelGroup.add(new THREE.Mesh(p.flatGeometry, material));
      if (p.backingFlatGeometry) {
        panelGroup.add(new THREE.Mesh(p.backingFlatGeometry, material));
      }
      panelGroup.position.set(cursorX + p.width * 0.5, -dims.boxDepth * 0.5, 0);
      root.add(panelGroup);
      cursorX += p.width + 10;
    }

    const capMesh = new THREE.Mesh(ledGlareCap, material);
    capMesh.name = 'Part6_LEDGlareCap';
    capMesh.position.set(0, dims.boxHeight * 0.5 + 14, 0);
    root.add(capMesh);
  }

  root.updateMatrixWorld(true);
  return root;
}

export const DEFAULT_SHADOW_LAMP_DIMS: ShadowLampDimensions = {
  boxWidth: 100,
  boxHeight: 100,
  boxDepth: 52,
  wallThickness: 2.0,
  zLed: 44,
  wallSpan: 520,
  backingLayer: 0, // OFF by default — true open-air cutouts for sharp shadows
};

/**
 * Safely collects world-transformed, non-empty BufferGeometries from a THREE.Group.
 * Prevents crashes when optional parts (like the 0.2mm backing layer) are disabled/null.
 */
export function collectExportableGeometries(root: THREE.Object3D): {
  name: string;
  geometry: THREE.BufferGeometry;
}[] {
  root.updateMatrixWorld(true);
  const results: { name: string; geometry: THREE.BufferGeometry }[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geo = obj.geometry as THREE.BufferGeometry | null | undefined;
    const pos = geo?.attributes?.position;
    if (!geo || !pos || pos.count === 0) return;

    const cloned = geo.clone();
    cloned.applyMatrix4(obj.matrixWorld);
    const indexed = cloned.index ? cloned : mergeVertices(cloned, 1e-4);
    results.push({
      name: obj.name || 'Part',
      geometry: indexed,
    });
  });

  return results;
}
