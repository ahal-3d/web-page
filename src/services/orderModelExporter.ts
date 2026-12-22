import * as THREE from 'three';
import JSZip from 'jszip';
import type { OrderRecipe } from '../types/storefront';
import { getModuleById } from '../modules/registry';
import {
  collectExportableGeometries,
  extractWallSilhouetteMask,
} from '../utils/shadowLampGeometry';
import { ensureManifoldReady } from '../utils/manifoldInit';

export interface NamedExportMesh {
  name: string;
  geometry: THREE.BufferGeometry;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportMeshesTo3MFBlob(meshes: NamedExportMesh[]): Promise<Blob> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`
  );

  const objectXmls: string[] = [];
  const buildItemXmls: string[] = [];

  meshes.forEach((item, idx) => {
    const objId = idx + 1;
    const geo = item.geometry;
    const pos = geo.attributes.position;
    const index = geo.index;

    const verts: string[] = [];
    for (let i = 0; i < pos.count; i++) {
      verts.push(
        `          <vertex x="${pos.getX(i).toFixed(4)}" y="${pos.getY(i).toFixed(4)}" z="${pos.getZ(i).toFixed(4)}" />`
      );
    }

    const tris: string[] = [];
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        tris.push(
          `          <triangle v1="${index.getX(i)}" v2="${index.getX(i + 1)}" v3="${index.getX(i + 2)}" />`
        );
      }
    } else {
      for (let i = 0; i < pos.count; i += 3) {
        tris.push(`          <triangle v1="${i}" v2="${i + 1}" v3="${i + 2}" />`);
      }
    }

    const safeName = item.name.replace(/[<>&"']/g, '_');
    objectXmls.push(`    <object id="${objId}" name="${safeName}" type="model">
      <mesh>
        <vertices>
${verts.join('\n')}
        </vertices>
        <triangles>
${tris.join('\n')}
        </triangles>
      </mesh>
    </object>`);
    buildItemXmls.push(`    <item objectid="${objId}" />`);
  });

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>
${objectXmls.join('\n')}
  </resources>
  <build>
${buildItemXmls.join('\n')}
  </build>
</model>`;

  zip.file('3D/3dmodel.model', modelXml);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode order image.'));
    img.src = dataUrl;
  });
}

export async function downloadOrder3DFile(order: OrderRecipe): Promise<void> {
  await ensureManifoldReady();
  const params = { ...(order.params || {}) };
  if (params.hasExternalCadFile) {
    alert(
      'This is a custom CAD upload order — check your WhatsApp chat with the customer for their attached .STL / .3MF / .STEP file.'
    );
    return;
  }

  // Regenerate 512x512 maskGrid from saved customImageDataUrl if stripped for Firestore
  if (
    order.module === 'shadow_lamp' &&
    params.customImageDataUrl &&
    (!Array.isArray(params.maskGrid) || params.maskGrid.length !== 512 * 512)
  ) {
    const img = await loadImageElement(params.customImageDataUrl);
    const mask = extractWallSilhouetteMask(img, {
      mode: params.silhouetteMode ?? 'solid',
      tolerance: params.bgTolerance ?? 30,
      threshold: params.threshold ?? 128,
      scale: (params.scalePct ?? 100) / 100,
      verticalOffset: (params.verticalOffsetPct ?? 0) / 100,
      invert: Boolean(params.invertMask),
    });
    params.maskGrid = Array.from(mask.grid);
    params.maskSize = mask.size;
  }

  const mod = getModuleById(order.module);
  const exportParams =
    order.module === 'shadow_lamp'
      ? { ...params, exportIncludeBackCover: true }
      : params;

  const group = mod.buildMeshGroup(
    exportParams,
    order.sizeTier,
    new THREE.MeshStandardMaterial({ color: '#111827' }),
    new THREE.MeshStandardMaterial({ color: '#eab308' })
  );

  const meshes = collectExportableGeometries(group);
  const blob = await exportMeshesTo3MFBlob(meshes);
  triggerBlobDownload(blob, `${order.orderId}_${order.module}.3mf`);
}
