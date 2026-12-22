import * as THREE from 'three';

export type LithophaneShape =
  | 'rectangle'
  | 'square'
  | 'circle'
  | 'heart'
  | 'diamond'
  | 'globe'
  | 'lamp_cover';

export interface LithophaneOptions {
  shape: LithophaneShape;
  widthMm: number;
  heightMm: number;
  minThick: number;
  maxThick: number;
  field: number[];
  gridRes: number;
}

export function buildDefaultBrightnessField(res: number): number[] {
  const field = new Array<number>(res * res);
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const nx = (x / (res - 1)) * 2 - 1;
      const ny = (y / (res - 1)) * 2 - 1;
      const r = Math.hypot(nx, ny);
      // Clean photographic moon-crater / radial portrait test pattern
      const moon = Math.max(0, 1 - Math.pow(r / 0.85, 2.2));
      const c1 = Math.exp(-(Math.hypot(nx + 0.25, ny - 0.15) ** 2) * 18) * 0.35;
      const c2 = Math.exp(-(Math.hypot(nx - 0.3, ny + 0.22) ** 2) * 26) * 0.3;
      const c3 = Math.exp(-(Math.hypot(nx + 0.1, ny + 0.35) ** 2) * 35) * 0.25;
      const detail = 0.08 * Math.sin(nx * 14) * Math.cos(ny * 14) + 0.05 * Math.sin(nx * 29 + ny * 19);
      const val = r < 0.82 ? Math.max(0.08, Math.min(1, moon * 0.92 - c1 - c2 - c3 + detail)) : 0.06;
      field[y * res + x] = val;
    }
  }
  return field;
}

/**
 * Decodes an uploaded image into a high-resolution grayscale brightness field (0..1)
 * with contrast adjustment, optional unsharp-mask detail boost, and inversion.
 */
export function processPhotoToBrightnessField(
  dataUrl: string,
  res: number,
  contrast = 1.15,
  invert = false,
  sharpness = 0.45
): Promise<{ field: number[]; previewUrl: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = res;
      canvas.height = res;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, res, res);

      const scale = Math.max(res / img.width, res / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (res - dw) / 2, (res - dh) / 2, dw, dh);

      const imgData = ctx.getImageData(0, 0, res, res);
      const data = imgData.data;
      const rawLum = new Float32Array(res * res);

      for (let i = 0; i < res * res; i++) {
        rawLum[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
      }

      const field = new Array<number>(res * res);
      for (let y = 0; y < res; y++) {
        for (let x = 0; x < res; x++) {
          const idx = y * res + x;
          let lum = rawLum[idx];

          // Subtle unsharp mask for crisp eyes, hair, and fine edges
          if (sharpness > 0 && x > 0 && x < res - 1 && y > 0 && y < res - 1) {
            const avg =
              (rawLum[idx - 1] + rawLum[idx + 1] + rawLum[idx - res] + rawLum[idx + res]) * 0.25;
            lum = lum + (lum - avg) * sharpness;
          }

          // Contrast curve
          lum = Math.min(1, Math.max(0, (lum - 0.5) * contrast + 0.5));
          if (invert) lum = 1 - lum;
          field[idx] = lum;

          const g = Math.round(lum * 255);
          data[idx * 4] = g;
          data[idx * 4 + 1] = g;
          data[idx * 4 + 2] = g;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      resolve({ field, previewUrl: canvas.toDataURL('image/png') });
    };
    img.src = dataUrl;
  });
}

/**
 * Generates a physically-inspired Beer-Lambert backlit optical transmission texture.
 * Thin areas (minThick) glow bright warm ivory/cool white; thick areas (maxThick) block light.
 */
export function buildBacklitTexture(
  field: number[],
  res: number,
  minThick: number,
  maxThick: number,
  warmLed = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = res;
  canvas.height = res;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(res, res);
  const data = imgData.data;

  // Absorption coefficient tuned so minThick -> bright ~95% and maxThick -> dark ~6%
  const range = Math.max(0.4, maxThick - minThick);
  const alpha = 2.75 / range;

  const rTint = warmLed ? 255 : 242;
  const gTint = warmLed ? 236 : 247;
  const bTint = warmLed ? 196 : 255;

  for (let i = 0; i < res * res; i++) {
    const lum = field[i] ?? 0.5;
    const thick = minThick + (1 - lum) * range;
    const transmission = Math.exp(-alpha * (thick - minThick));
    // Slight warm shift in darker/thicker regions for realism
    const tGamma = Math.pow(transmission, 0.92);
    data[i * 4] = Math.round(rTint * tGamma);
    data[i * 4 + 1] = Math.round(gTint * Math.pow(tGamma, warmLed ? 1.12 : 1.02));
    data[i * 4 + 2] = Math.round(bTint * Math.pow(tGamma, warmLed ? 1.32 : 1.0));
    data[i * 4 + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function sampleFieldBilinear(field: number[], N: number, nx: number, ny: number): number {
  const u = Math.min(N - 1, Math.max(0, ((nx + 1) / 2) * (N - 1)));
  const v = Math.min(N - 1, Math.max(0, ((1 - ny) / 2) * (N - 1)));
  const x0 = Math.floor(u), y0 = Math.floor(v);
  const x1 = Math.min(N - 1, x0 + 1), y1 = Math.min(N - 1, y0 + 1);
  const fx = u - x0, fy = v - y0;
  const v00 = field[y0 * N + x0] ?? 0.5;
  const v10 = field[y0 * N + x1] ?? 0.5;
  const v01 = field[y1 * N + x0] ?? 0.5;
  const v11 = field[y1 * N + x1] ?? 0.5;
  return v00 * (1 - fx) * (1 - fy) + v10 * fx * (1 - fy) + v01 * (1 - fx) * fy + v11 * fx * fy;
}

function getSmoothPerimeterPoint(
  shape: 'circle' | 'heart' | 'diamond',
  theta: number
): [number, number] {
  if (shape === 'circle') {
    return [Math.cos(theta) * 0.96, Math.sin(theta) * 0.96];
  }
  if (shape === 'diamond') {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const norm = Math.abs(c) + Math.abs(s);
    return [(c / norm) * 0.96, (s / norm) * 0.96];
  }
  const t = Math.PI / 2 - theta;
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [(x / 17) * 0.96, ((y + 2.2) / 16) * 0.96];
}

export function buildLithophaneMesh(
  opts: LithophaneOptions,
  material: THREE.Material
): THREE.Mesh {
  const { shape, widthMm, heightMm, minThick, maxThick, field, gridRes } = opts;
  const N = gridRes;

  if (shape === 'lamp_cover') {
    return buildCylindricalLithophane(widthMm, heightMm, minThick, maxThick, field, N, material);
  }
  if (shape === 'globe') {
    return buildGlobeLithophane(widthMm, minThick, maxThick, field, N, material);
  }
  if (shape === 'circle' || shape === 'heart' || shape === 'diamond') {
    return buildPolarShapedLithophane(shape, widthMm, heightMm, minThick, maxThick, field, N, material);
  }

  // Rectangle & Square (high-res grid with UV coordinates)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy < N; iy++) {
    const v = iy / (N - 1);
    const y = (v - 0.5) * heightMm;
    for (let ix = 0; ix < N; ix++) {
      const u = ix / (N - 1);
      const x = (u - 0.5) * widthMm;
      const isBorder = ix <= 2 || ix >= N - 3 || iy <= 2 || iy >= N - 3;
      const lum = field[(N - 1 - iy) * N + ix] ?? 0.5;
      const thick = isBorder ? maxThick : minThick + (1 - lum) * (maxThick - minThick);
      positions.push(x, y, thick);
      uvs.push(u, v);
    }
  }

  const backOff = N * N;
  for (let iy = 0; iy < N; iy++) {
    const v = iy / (N - 1);
    const y = (v - 0.5) * heightMm;
    for (let ix = 0; ix < N; ix++) {
      const u = ix / (N - 1);
      const x = (u - 0.5) * widthMm;
      positions.push(x, y, 0);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < N - 1; iy++) {
    for (let ix = 0; ix < N - 1; ix++) {
      const a = iy * N + ix;
      const b = a + 1;
      const c = a + N;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
      const ba = backOff + a, bb = backOff + b, bc = backOff + c, bd = backOff + d;
      indices.push(ba, bd, bb, ba, bc, bd);
    }
  }

  for (let i = 0; i < N - 1; i++) {
    const f0 = i, f1 = i + 1, b0 = backOff + i, b1 = backOff + i + 1;
    indices.push(f0, b1, f1, f0, b0, b1);
    const tf0 = (N - 1) * N + i, tf1 = tf0 + 1, tb0 = backOff + tf0, tb1 = backOff + tf1;
    indices.push(tf0, tf1, tb1, tf0, tb1, tb0);
    const lf0 = i * N, lf1 = (i + 1) * N, lb0 = backOff + lf0, lb1 = backOff + lf1;
    indices.push(lf0, lf1, lb1, lf0, lb1, lb0);
    const rf0 = i * N + (N - 1), rf1 = (i + 1) * N + (N - 1), rb0 = backOff + rf0, rb1 = backOff + rf1;
    indices.push(rf0, rb1, rf1, rf0, rb0, rb1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'lithophane_panel';
  return mesh;
}

function buildPolarShapedLithophane(
  shape: 'circle' | 'heart' | 'diamond',
  widthMm: number,
  heightMm: number,
  minThick: number,
  maxThick: number,
  field: number[],
  N: number,
  material: THREE.Material
): THREE.Mesh {
  const rings = 72;
  const segs = shape === 'diamond' ? 4 * 32 : 160;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringCount = rings + 1;

  const centerLum = sampleFieldBilinear(field, N, 0, 0);
  const centerThick = minThick + (1 - centerLum) * (maxThick - minThick);
  positions.push(0, 0, centerThick);
  uvs.push(0.5, 0.5);

  for (let ir = 1; ir <= rings; ir++) {
    const rFrac = ir / rings;
    const isRim = ir >= rings - 2;
    for (let is = 0; is < segs; is++) {
      const theta = (is / segs) * Math.PI * 2;
      const [px, py] = getSmoothPerimeterPoint(shape, theta);
      const nx = px * rFrac;
      const ny = py * rFrac;
      const lum = sampleFieldBilinear(field, N, nx, ny);
      const thick = isRim ? maxThick : minThick + (1 - lum) * (maxThick - minThick);
      positions.push(nx * (widthMm / 2), ny * (heightMm / 2), thick);
      uvs.push((nx + 1) / 2, (ny + 1) / 2);
    }
  }

  const backCenterIdx = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0.5);
  for (let ir = 1; ir <= rings; ir++) {
    const rFrac = ir / rings;
    for (let is = 0; is < segs; is++) {
      const theta = (is / segs) * Math.PI * 2;
      const [px, py] = getSmoothPerimeterPoint(shape, theta);
      const nx = px * rFrac;
      const ny = py * rFrac;
      positions.push(nx * (widthMm / 2), ny * (heightMm / 2), 0);
      uvs.push((nx + 1) / 2, (ny + 1) / 2);
    }
  }

  for (let is = 0; is < segs; is++) {
    const next = (is + 1) % segs;
    indices.push(0, 1 + is, 1 + next);
    indices.push(backCenterIdx, backCenterIdx + 1 + next, backCenterIdx + 1 + is);
  }

  for (let ir = 1; ir < rings; ir++) {
    const rowA = 1 + (ir - 1) * segs;
    const rowB = 1 + ir * segs;
    const bRowA = backCenterIdx + 1 + (ir - 1) * segs;
    const bRowB = backCenterIdx + 1 + ir * segs;
    for (let is = 0; is < segs; is++) {
      const next = (is + 1) % segs;
      const a = rowA + is, b = rowA + next, c = rowB + is, d = rowB + next;
      indices.push(a, c, d, a, d, b);
      const ba = bRowA + is, bb = bRowA + next, bc = bRowB + is, bd = bRowB + next;
      indices.push(ba, bd, bc, ba, bb, bd);
    }
  }

  const outerF = 1 + (ringCount - 2) * segs;
  const outerB = backCenterIdx + 1 + (ringCount - 2) * segs;
  for (let is = 0; is < segs; is++) {
    const next = (is + 1) % segs;
    const f0 = outerF + is, f1 = outerF + next;
    const b0 = outerB + is, b1 = outerB + next;
    indices.push(f0, b0, b1, f0, b1, f1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `lithophane_${shape}`;
  return mesh;
}

function buildCylindricalLithophane(
  diameterMm: number,
  heightMm: number,
  minThick: number,
  maxThick: number,
  field: number[],
  N: number,
  material: THREE.Material
): THREE.Mesh {
  const innerR = diameterMm / 2 - maxThick;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy < N; iy++) {
    const v = iy / (N - 1);
    const y = v * heightMm;
    const isRing = iy <= 3 || iy >= N - 4;
    for (let ix = 0; ix < N; ix++) {
      const u = ix / (N - 1);
      const theta = u * Math.PI * 2;
      const lum = field[(N - 1 - iy) * N + ix] ?? 0.5;
      const thick = isRing ? maxThick : minThick + (1 - lum) * (maxThick - minThick);
      const r = innerR + thick;
      positions.push(r * Math.cos(theta), y, r * Math.sin(theta));
      uvs.push(u, v);
    }
  }

  const backOff = N * N;
  for (let iy = 0; iy < N; iy++) {
    const v = iy / (N - 1);
    const y = v * heightMm;
    for (let ix = 0; ix < N; ix++) {
      const u = ix / (N - 1);
      const theta = u * Math.PI * 2;
      positions.push(innerR * Math.cos(theta), y, innerR * Math.sin(theta));
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < N - 1; iy++) {
    for (let ix = 0; ix < N - 1; ix++) {
      const a = iy * N + ix;
      const b = a + 1;
      const c = a + N;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
      const ba = backOff + a, bb = backOff + b, bc = backOff + c, bd = backOff + d;
      indices.push(ba, bb, bd, ba, bd, bc);
    }
  }

  for (let ix = 0; ix < N - 1; ix++) {
    const b0 = ix, b1 = ix + 1, bi0 = backOff + ix, bi1 = backOff + ix + 1;
    indices.push(b0, b1, bi1, b0, bi1, bi0);
    const t0 = (N - 1) * N + ix, t1 = t0 + 1, ti0 = backOff + t0, ti1 = backOff + t1;
    indices.push(t0, ti1, t1, t0, ti0, ti1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'lithophane_lamp_cover';
  return mesh;
}

function buildGlobeLithophane(
  diameterMm: number,
  minThick: number,
  maxThick: number,
  field: number[],
  N: number,
  material: THREE.Material
): THREE.Mesh {
  const innerR = diameterMm / 2 - maxThick;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const phiMin = Math.PI * 0.1;
  const phiMax = Math.PI * 0.82;

  for (let iy = 0; iy < N; iy++) {
    const v = iy / (N - 1);
    const phi = phiMax - v * (phiMax - phiMin);
    const isRim = iy <= 3;
    for (let ix = 0; ix < N; ix++) {
      const u = ix / (N - 1);
      const theta = u * Math.PI * 2;
      const lum = field[(N - 1 - iy) * N + ix] ?? 0.5;
      const thick = isRim ? maxThick : minThick + (1 - lum) * (maxThick - minThick);
      const r = innerR + thick;
      positions.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) - innerR * Math.cos(phiMax),
        r * Math.sin(phi) * Math.sin(theta)
      );
      uvs.push(u, v);
    }
  }

  const backOff = N * N;
  for (let iy = 0; iy < N; iy++) {
    const v = iy / (N - 1);
    const phi = phiMax - v * (phiMax - phiMin);
    for (let ix = 0; ix < N; ix++) {
      const u = ix / (N - 1);
      const theta = u * Math.PI * 2;
      positions.push(
        innerR * Math.sin(phi) * Math.cos(theta),
        innerR * Math.cos(phi) - innerR * Math.cos(phiMax),
        innerR * Math.sin(phi) * Math.sin(theta)
      );
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < N - 1; iy++) {
    for (let ix = 0; ix < N - 1; ix++) {
      const a = iy * N + ix;
      const b = a + 1;
      const c = a + N;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
      const ba = backOff + a, bb = backOff + b, bc = backOff + c, bd = backOff + d;
      indices.push(ba, bb, bd, ba, bd, bc);
    }
  }

  for (let ix = 0; ix < N - 1; ix++) {
    const b0 = ix, b1 = ix + 1, bi0 = backOff + ix, bi1 = backOff + ix + 1;
    indices.push(b0, b1, bi1, b0, bi1, bi0);
    const t0 = (N - 1) * N + ix, t1 = t0 + 1, ti0 = backOff + t0, ti1 = backOff + t1;
    indices.push(t0, ti1, t1, t0, ti0, ti1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'lithophane_globe';
  return mesh;
}

export function buildLithophaneSlideBox(
  shape: LithophaneShape,
  lithoW: number,
  lithoH: number,
  maxThick: number,
  boxDepth: number,
  boxMat: THREE.Material
): THREE.Group {
  const boxGroup = new THREE.Group();
  boxGroup.name = 'lithophane_lightbox';

  if (shape === 'globe' || shape === 'lamp_cover') {
    const outerR = lithoW / 2 + 6;
    const innerLipR = lithoW / 2 - maxThick - 0.35;
    const baseThick = 10;

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR, outerR + 2, baseThick, 48),
      boxMat
    );
    ring.position.y = baseThick / 2;
    ring.name = 'led_base_plate';
    boxGroup.add(ring);

    const collarShape = new THREE.Shape();
    collarShape.absarc(0, 0, innerLipR, 0, Math.PI * 2, false);
    const ledHole = new THREE.Path();
    ledHole.absarc(0, 0, Math.max(8, innerLipR - 6), 0, Math.PI * 2, true);
    collarShape.holes.push(ledHole);

    const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
      depth: 6,
      bevelEnabled: false,
      curveSegments: 48,
    });
    collarGeo.rotateX(-Math.PI / 2);
    collarGeo.translate(0, baseThick - 0.2, 0);
    const collarMesh = new THREE.Mesh(collarGeo, boxMat);
    collarMesh.name = 'slide_alignment_collar';
    boxGroup.add(collarMesh);
    return boxGroup;
  }

  if (shape === 'circle' || shape === 'heart' || shape === 'diamond') {
    const wall = 3.5;
    const clearance = 0.6;
    const segs = shape === 'diamond' ? 4 * 24 : 96;
    const outerScale = 1 + (wall + clearance) / (lithoW / 2);
    const innerScale = 0.88;

    const makeContour = (scaleX: number, scaleY: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let i = 0; i < segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        const [px, py] = getSmoothPerimeterPoint(shape, theta);
        pts.push([px * (lithoW / 2) * scaleX, py * (lithoH / 2) * scaleY]);
      }
      return pts;
    };

    const outerPts = makeContour(outerScale, outerScale);
    const innerPts = makeContour(innerScale, innerScale);
    const seatPts = makeContour(1 + clearance / (lithoW / 2), 1 + clearance / (lithoH / 2));

    const backShape = new THREE.Shape();
    outerPts.forEach(([x, y], i) => (i === 0 ? backShape.moveTo(x, y) : backShape.lineTo(x, y)));
    backShape.closePath();
    const backGeo = new THREE.ExtrudeGeometry(backShape, { depth: 3.0, bevelEnabled: false });
    backGeo.translate(0, 0, -boxDepth / 2);
    const backMesh = new THREE.Mesh(backGeo, boxMat);
    backMesh.name = `${shape}_box_back`;
    boxGroup.add(backMesh);

    const chamberShape = new THREE.Shape();
    outerPts.forEach(([x, y], i) => (i === 0 ? chamberShape.moveTo(x, y) : chamberShape.lineTo(x, y)));
    chamberShape.closePath();
    const chamberHole = new THREE.Path();
    innerPts.forEach(([x, y], i) => (i === 0 ? chamberHole.moveTo(x, y) : chamberHole.lineTo(x, y)));
    chamberHole.closePath();
    chamberShape.holes.push(chamberHole);

    const chamberDepth = boxDepth - 3.0 - (maxThick + clearance);
    const chamberGeo = new THREE.ExtrudeGeometry(chamberShape, { depth: chamberDepth, bevelEnabled: false });
    chamberGeo.translate(0, 0, -boxDepth / 2 + 2.8);
    const chamberMesh = new THREE.Mesh(chamberGeo, boxMat);
    chamberMesh.name = `${shape}_box_chamber`;
    boxGroup.add(chamberMesh);

    const seatShape = new THREE.Shape();
    outerPts.forEach(([x, y], i) => (i === 0 ? seatShape.moveTo(x, y) : seatShape.lineTo(x, y)));
    seatShape.closePath();
    const seatHole = new THREE.Path();
    seatPts.forEach(([x, y], i) => (i === 0 ? seatHole.moveTo(x, y) : seatHole.lineTo(x, y)));
    seatHole.closePath();
    seatShape.holes.push(seatHole);

    const seatGeo = new THREE.ExtrudeGeometry(seatShape, { depth: maxThick + clearance, bevelEnabled: false });
    seatGeo.translate(0, 0, boxDepth / 2 - (maxThick + clearance));
    const seatMesh = new THREE.Mesh(seatGeo, boxMat);
    seatMesh.name = `${shape}_box_front_seat`;
    boxGroup.add(seatMesh);

    const preFootBox = new THREE.Box3().setFromObject(boxGroup);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(lithoW * 0.55, 4, boxDepth), boxMat);
    foot.position.set(0, preFootBox.min.y + 1, 0);
    foot.name = `${shape}_box_foot`;
    boxGroup.add(foot);

    const b = new THREE.Box3().setFromObject(boxGroup);
    const liftY = -b.min.y;
    boxGroup.children.forEach((c) => {
      c.position.y += liftY;
    });
    boxGroup.userData.centerY = liftY;
    return boxGroup;
  }

  const wall = 3.0;
  const clearance = 0.6;
  const slotDepth = maxThick + clearance;
  const outerW = lithoW + wall * 2 + clearance;
  const outerH = lithoH + wall + clearance;

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, outerH, wall), boxMat);
  backWall.position.set(0, outerH / 2, -boxDepth / 2 + wall / 2);
  backWall.name = 'lightbox_back_wall';
  boxGroup.add(backWall);

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(outerW, wall, boxDepth), boxMat);
  bottom.position.set(0, wall / 2, 0);
  bottom.name = 'lightbox_bottom';
  boxGroup.add(bottom);

  const sideL = new THREE.Mesh(new THREE.BoxGeometry(wall, outerH, boxDepth), boxMat);
  sideL.position.set(-outerW / 2 + wall / 2, outerH / 2, 0);
  sideL.name = 'lightbox_side_left';
  boxGroup.add(sideL);

  const sideR = new THREE.Mesh(new THREE.BoxGeometry(wall, outerH, boxDepth), boxMat);
  sideR.position.set(outerW / 2 - wall / 2, outerH / 2, 0);
  sideR.name = 'lightbox_side_right';
  boxGroup.add(sideR);

  const railW = 4.5;
  const frontZ = boxDepth / 2 - wall / 2;
  const railL = new THREE.Mesh(new THREE.BoxGeometry(railW, outerH, wall), boxMat);
  railL.position.set(-outerW / 2 + wall + railW / 2, outerH / 2, frontZ);
  railL.name = 'slide_rail_left';
  boxGroup.add(railL);

  const railR = new THREE.Mesh(new THREE.BoxGeometry(railW, outerH, wall), boxMat);
  railR.position.set(outerW / 2 - wall - railW / 2, outerH / 2, frontZ);
  railR.name = 'slide_rail_right';
  boxGroup.add(railR);

  const stopZ = boxDepth / 2 - wall - slotDepth - wall / 2;
  const stopL = new THREE.Mesh(new THREE.BoxGeometry(railW, outerH, wall), boxMat);
  stopL.position.set(-outerW / 2 + wall + railW / 2, outerH / 2, stopZ);
  stopL.name = 'channel_stop_left';
  boxGroup.add(stopL);

  const stopR = new THREE.Mesh(new THREE.BoxGeometry(railW, outerH, wall), boxMat);
  stopR.position.set(outerW / 2 - wall - railW / 2, outerH / 2, stopZ);
  stopR.name = 'channel_stop_right';
  boxGroup.add(stopR);

  return boxGroup;
}
