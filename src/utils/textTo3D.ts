import * as THREE from 'three';

/**
 * Converts a 2D canvas rendering of text into extruded-ready THREE.Shape[]
 * by scanning horizontal runs and building clean, watertight rectangular strips.
 * Works 100% offline for any system/preset font.
 */
export function buildTextMeshFromCanvas(
  text: string,
  fontFamily: string,
  targetWidthMm: number,
  targetHeightMm: number,
  depthMm: number,
  material: THREE.Material
): THREE.Mesh {
  const safeText = text.trim() || 'NAME';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const fontSizePx = 72;
  ctx.font = `900 ${fontSizePx}px ${fontFamily}`;
  const metrics = ctx.measureText(safeText);
  const textW = Math.max(Math.ceil(metrics.width) + 16, 32);
  const textH = Math.ceil(fontSizePx * 1.3);

  canvas.width = textW;
  canvas.height = textH;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, textW, textH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${fontSizePx}px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(safeText, textW / 2, textH / 2);

  const imgData = ctx.getImageData(0, 0, textW, textH).data;

  // Determine bounding box of lit pixels
  let minX = textW, maxX = 0, minY = textH, maxY = 0;
  for (let y = 0; y < textH; y++) {
    for (let x = 0; x < textW; x++) {
      if (imgData[(y * textW + x) * 4] > 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    const fallback = new THREE.Mesh(new THREE.BoxGeometry(10, depthMm, 4), material);
    fallback.name = 'text';
    return fallback;
  }

  const spanX = maxX - minX + 1;
  const spanY = maxY - minY + 1;
  const scale = Math.min(targetWidthMm / spanX, targetHeightMm / spanY);
  const pixelW = scale;
  const pixelH = scale;

  // Build merged horizontal run boxes for fast, watertight geometry
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  const pushBox = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const verts = [
      // +Z
      [cx - hx, cy - hy, cz + hz, 0, 0, 1],
      [cx + hx, cy - hy, cz + hz, 0, 0, 1],
      [cx + hx, cy + hy, cz + hz, 0, 0, 1],
      [cx - hx, cy + hy, cz + hz, 0, 0, 1],
      // -Z
      [cx + hx, cy - hy, cz - hz, 0, 0, -1],
      [cx - hx, cy - hy, cz - hz, 0, 0, -1],
      [cx - hx, cy + hy, cz - hz, 0, 0, -1],
      [cx + hx, cy + hy, cz - hz, 0, 0, -1],
      // +Y
      [cx - hx, cy + hy, cz + hz, 0, 1, 0],
      [cx + hx, cy + hy, cz + hz, 0, 1, 0],
      [cx + hx, cy + hy, cz - hz, 0, 1, 0],
      [cx - hx, cy + hy, cz - hz, 0, 1, 0],
      // -Y
      [cx - hx, cy - hy, cz - hz, 0, -1, 0],
      [cx + hx, cy - hy, cz - hz, 0, -1, 0],
      [cx + hx, cy - hy, cz + hz, 0, -1, 0],
      [cx - hx, cy - hy, cz + hz, 0, -1, 0],
      // +X
      [cx + hx, cy - hy, cz + hz, 1, 0, 0],
      [cx + hx, cy - hy, cz - hz, 1, 0, 0],
      [cx + hx, cy + hy, cz - hz, 1, 0, 0],
      [cx + hx, cy + hy, cz + hz, 1, 0, 0],
      // -X
      [cx - hx, cy - hy, cz - hz, -1, 0, 0],
      [cx - hx, cy - hy, cz + hz, -1, 0, 0],
      [cx - hx, cy + hy, cz + hz, -1, 0, 0],
      [cx - hx, cy + hy, cz - hz, -1, 0, 0],
    ];
    for (const v of verts) {
      positions.push(v[0], v[1], v[2]);
      normals.push(v[3], v[4], v[5]);
    }
    for (let f = 0; f < 6; f++) {
      const base = vertexOffset + f * 4;
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    vertexOffset += 24;
  };

  for (let y = minY; y <= maxY; y++) {
    let runStart = -1;
    for (let x = minX; x <= maxX + 1; x++) {
      const lit = x <= maxX && imgData[(y * textW + x) * 4] > 128;
      if (lit && runStart === -1) {
        runStart = x;
      } else if (!lit && runStart !== -1) {
        const runLen = x - runStart;
        const cx = ((runStart + runLen / 2) - (minX + spanX / 2)) * scale;
        const cz = ((y + 0.5) - (minY + spanY / 2)) * scale;
        pushBox(cx, depthMm / 2, cz, runLen * pixelW, depthMm, pixelH * 1.05);
        runStart = -1;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'text';
  return mesh;
}
