import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getPrintFontUrl, PRINT_SAFE_FONTS } from '../config/fonts';
import { fontCharToPolygons, getVectorFontSync, loadVectorFont } from './vectorFont';

const CUSTOM_FONT_URL_PREFIX = 'custom://';
const customFonts = new Map<string, any>();

export function registerCustomVectorFont(id: string, font: any) {
  customFonts.set(id, font);
}

export async function preloadAllPrintFonts(): Promise<void> {
  await Promise.all(PRINT_SAFE_FONTS.map((f) => loadVectorFont(f.url).catch(() => null)));
}

function resolveFont(fontIdOrUrl?: string): any | null {
  if (fontIdOrUrl && fontIdOrUrl.startsWith(CUSTOM_FONT_URL_PREFIX)) {
    return customFonts.get(fontIdOrUrl) ?? null;
  }
  const url = fontIdOrUrl?.startsWith('/') ? fontIdOrUrl : getPrintFontUrl(fontIdOrUrl);
  const loaded = getVectorFontSync(url);
  if (!loaded) {
    loadVectorFont(url);
  }
  return loaded;
}

function pointInPoly2D(pt: [number, number], poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if (
      yi > pt[1] !== yj > pt[1] &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-12) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function signedArea2D(poly: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/**
 * Builds a CAD-quality 3D vector text mesh from opentype.js Bézier outlines
 * (24 curve segments per Bézier, flat extrusion, 30-degree creased normals).
 * Output sits centered in X/Z with bottom at Y=0 and top at Y=depthMm.
 */
export function buildCadTextMesh(
  text: string,
  fontIdOrUrl: string | undefined,
  targetWidthMm: number,
  targetHeightMm: number,
  depthMm: number,
  material: THREE.Material
): THREE.Mesh {
  const safeText = text.trim() || 'NAME';
  const font = resolveFont(fontIdOrUrl) ?? getVectorFontSync(PRINT_SAFE_FONTS[0].url);

  if (!font) {
    // Font still loading asynchronously; return empty placeholder mesh
    const placeholder = new THREE.Mesh(new THREE.BufferGeometry(), material);
    placeholder.name = 'text';
    return placeholder;
  }

  // Extract true vector outlines for the full string with 24 segments per Bézier curve
  const polys = fontCharToPolygons(font, safeText, 24);
  if (polys.length === 0) {
    const placeholder = new THREE.Mesh(new THREE.BufferGeometry(), material);
    placeholder.name = 'text';
    return placeholder;
  }

  // Group into THREE.Shape[] (CCW outer contours + CW holes)
  const items = polys
    .map((pts) => ({ pts, area: signedArea2D(pts), absArea: Math.abs(signedArea2D(pts)) }))
    .sort((a, b) => b.absArea - a.absArea);

  const shapes: THREE.Shape[] = [];
  const outerEntries: { pts: [number, number][]; shape: THREE.Shape }[] = [];

  for (const item of items) {
    if (item.area >= 0) {
      const s = new THREE.Shape();
      item.pts.forEach(([x, y], idx) => {
        if (idx === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      });
      s.closePath();
      shapes.push(s);
      outerEntries.push({ pts: item.pts, shape: s });
    }
  }

  for (const item of items) {
    if (item.area < 0) {
      for (let j = outerEntries.length - 1; j >= 0; j--) {
        if (pointInPoly2D(item.pts[0], outerEntries[j].pts)) {
          const hole = new THREE.Path();
          item.pts.forEach(([x, y], idx) => {
            if (idx === 0) hole.moveTo(x, y);
            else hole.lineTo(x, y);
          });
          hole.closePath();
          outerEntries[j].shape.holes.push(hole);
          break;
        }
      }
    }
  }

  let geo: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shapes, {
    depth: depthMm,
    bevelEnabled: false,
    curveSegments: 24,
  });

  // Rotate from XY+Z extrusion to XZ+Y extrusion (resting at Y=0..depthMm, upright when viewed from +Z)
  geo.rotateX(-Math.PI / 2);

  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bb.getSize(size);
  bb.getCenter(center);

  // Uniformly scale X/Z to fit targetWidthMm x targetHeightMm while preserving aspect ratio
  const scale = Math.min(
    targetWidthMm / Math.max(size.x, 0.001),
    targetHeightMm / Math.max(size.z, 0.001)
  );

  geo.translate(-center.x, -bb.min.y, -center.z);
  geo.scale(scale, 1, scale);
  geo = toCreasedNormals(geo, Math.PI / 6);

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'text';
  return mesh;
}
