import opentype from 'opentype.js';

type Point2D = [number, number];

const fontCache = new Map<string, any>();
const loadingCache = new Map<string, Promise<any>>();

export function getVectorFontSync(url: string): any | null {
  return fontCache.get(url) ?? null;
}

export function loadVectorFont(url: string): Promise<any> {
  const existing = fontCache.get(url);
  if (existing) return Promise.resolve(existing);

  const pending = loadingCache.get(url);
  if (pending) return pending;

  const p = new Promise((resolve, reject) => {
    opentype.load(url, (err: any, font: any) => {
      if (err || !font) {
        loadingCache.delete(url);
        reject(err || new Error(`Failed to load font: ${url}`));
        return;
      }
      fontCache.set(url, font);
      resolve(font);
    });
  });
  loadingCache.set(url, p);
  return p;
}

function signedArea(poly: Point2D[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function pointInPoly(pt: Point2D, poly: Point2D[]): boolean {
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

/**
 * Extracts true smooth 2D vector polygons (outer contours CCW, inner holes CW)
 * directly from an opentype.js font glyph with zero pixel rasterization.
 */
export function fontCharToPolygons(
  font: any,
  char: string,
  curveSegments = 20
): Point2D[][] {
  const path = font.getPath(char, 0, 0, 100);
  const rawContours: Point2D[][] = [];
  let current: Point2D[] = [];
  let cx = 0;
  let cy = 0;

  const pushPt = (x: number, y: number) => {
    // Flip Y from font screen coords to 3D Y-up
    const pt: Point2D = [x, -y];
    if (
      current.length === 0 ||
      Math.hypot(pt[0] - current[current.length - 1][0], pt[1] - current[current.length - 1][1]) > 1e-4
    ) {
      current.push(pt);
    }
  };

  for (const cmd of path.commands) {
    if (cmd.type === 'M') {
      if (current.length >= 3) rawContours.push(current);
      current = [];
      cx = cmd.x;
      cy = cmd.y;
      pushPt(cx, cy);
    } else if (cmd.type === 'L') {
      cx = cmd.x;
      cy = cmd.y;
      pushPt(cx, cy);
    } else if (cmd.type === 'Q') {
      const x0 = cx, y0 = cy;
      const x1 = cmd.x1, y1 = cmd.y1;
      const x2 = cmd.x, y2 = cmd.y;
      for (let s = 1; s <= curveSegments; s++) {
        const t = s / curveSegments;
        const mt = 1 - t;
        const px = mt * mt * x0 + 2 * mt * t * x1 + t * t * x2;
        const py = mt * mt * y0 + 2 * mt * t * y1 + t * t * y2;
        pushPt(px, py);
      }
      cx = x2;
      cy = y2;
    } else if (cmd.type === 'C') {
      const x0 = cx, y0 = cy;
      const x1 = cmd.x1, y1 = cmd.y1;
      const x2 = cmd.x2, y2 = cmd.y2;
      const x3 = cmd.x, y3 = cmd.y;
      for (let s = 1; s <= curveSegments; s++) {
        const t = s / curveSegments;
        const mt = 1 - t;
        const px =
          mt * mt * mt * x0 +
          3 * mt * mt * t * x1 +
          3 * mt * t * t * x2 +
          t * t * t * x3;
        const py =
          mt * mt * mt * y0 +
          3 * mt * mt * t * y1 +
          3 * mt * t * t * y2 +
          t * t * t * y3;
        pushPt(px, py);
      }
      cx = x3;
      cy = y3;
    } else if (cmd.type === 'Z') {
      if (current.length >= 3) {
        // Remove duplicate closing point if it matches start
        const first = current[0];
        const last = current[current.length - 1];
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) {
          current.pop();
        }
        if (current.length >= 3) rawContours.push(current);
      }
      current = [];
    }
  }
  if (current.length >= 3) rawContours.push(current);

  if (rawContours.length === 0) return [];

  // Determine nesting depth so outer shells are CCW (area > 0) and holes are CW (area < 0)
  const withArea = rawContours
    .map((pts) => ({ pts, absArea: Math.abs(signedArea(pts)) }))
    .filter((c) => c.absArea > 1e-3)
    .sort((a, b) => b.absArea - a.absArea);

  const depth = new Array<number>(withArea.length).fill(0);
  for (let i = 0; i < withArea.length; i++) {
    for (let j = 0; j < withArea.length; j++) {
      if (i !== j && withArea[j].absArea > withArea[i].absArea) {
        if (pointInPoly(withArea[i].pts[0], withArea[j].pts)) {
          depth[i]++;
        }
      }
    }
  }

  return withArea.map(({ pts }, idx) => {
    const area = signedArea(pts);
    const shouldBeCCW = depth[idx] % 2 === 0;
    if (shouldBeCCW && area < 0) return [...pts].reverse();
    if (!shouldBeCCW && area > 0) return [...pts].reverse();
    return pts;
  });
}
