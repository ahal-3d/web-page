import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Builds a closed, watertight double-walled vase geometry suitable for 3D printing.
 */
export function buildWatertightVaseGeometry(
  heightMm: number,
  radiusMm: number,
  wallThickMm = 2.4,
  radialSegments = 64,
  heightSegments = 40
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const rOutBase = Math.max(20, radiusMm);
  const rInBase = Math.max(12, rOutBase - wallThickMm);

  // Outer profile (bottom to top)
  for (let i = 0; i <= heightSegments; i++) {
    const t = i / heightSegments;
    const y = t * heightMm;
    const bulge = 1 + 0.14 * Math.sin(t * Math.PI);
    pts.push(new THREE.Vector2(rOutBase * bulge, y));
  }
  // Top rim
  pts.push(new THREE.Vector2(rInBase * (1 + 0.14 * Math.sin(Math.PI)), heightMm));
  // Inner profile (top down to floor)
  for (let i = heightSegments; i >= 1; i--) {
    const t = i / heightSegments;
    const y = Math.max(3.0, t * heightMm);
    const bulge = 1 + 0.14 * Math.sin(t * Math.PI);
    pts.push(new THREE.Vector2(rInBase * bulge, y));
  }
  pts.push(new THREE.Vector2(0, 3.0));
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(rOutBase, 0));

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  return toCreasedNormals(geo, Math.PI / 6);
}

/**
 * Rotates Y-up Three.js vase geometry to Z-up for slicer-ready STL/3MF export.
 */
export function toWatertightZUpExport(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const cloned = geo.clone();
  cloned.rotateX(Math.PI / 2);
  return cloned;
}
