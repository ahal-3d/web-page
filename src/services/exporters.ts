import * as THREE from 'three';
import JSZip from 'jszip';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { OrderRecipe } from '../types/storefront';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatSmartFilename(recipe: OrderRecipe, ext: '3mf' | 'stl'): string {
  const cleanId = recipe.orderId.replace(/[^a-zA-Z0-9]/g, '');
  const mod = recipe.module.split('_')[0];
  const modCap = mod.charAt(0).toUpperCase() + mod.slice(1);
  const base = recipe.baseColor.replace(/\s+/g, '');
  const accent = recipe.accentColor.replace(/\s+/g, '');
  const size = recipe.sizeTier === 'S' ? 'Small' : recipe.sizeTier === 'M' ? 'Medium' : 'Large';
  const cust = (recipe.params?.text || recipe.customer?.name || 'Custom')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 16);
  return `${cleanId}_${modCap}_${base}_${accent}_${size}_${cust}.${ext}`;
}

export function exportBinarySTL(group: THREE.Group, filename: string) {
  const exporter = new STLExporter();
  const result = exporter.parse(group, { binary: true }) as DataView;
  const blob = new Blob([result.buffer as ArrayBuffer], { type: 'application/octet-stream' });
  triggerDownload(blob, filename);
}

/**
 * Generates a valid multi-body .3mf archive where each mesh in the group
 * is written as a separate <object> in 3D/3dmodel.model for multi-color slicing.
 */
export async function exportMultiBody3MF(group: THREE.Group, filename: string) {
  group.updateMatrixWorld(true);
  const objectsXml: string[] = [];
  const buildItemsXml: string[] = [];
  let objId = 1;

  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;

    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const pos = geo.getAttribute('position');
    if (!pos) return;

    const vertices: string[] = [];
    for (let i = 0; i < pos.count; i++) {
      // 3MF uses Z-up; Three.js uses Y-up -> swap Y and Z
      const x = pos.getX(i).toFixed(4);
      const y = (-pos.getZ(i)).toFixed(4);
      const z = pos.getY(i).toFixed(4);
      vertices.push(`          <vertex x="${x}" y="${y}" z="${z}" />`);
    }

    const triangles: string[] = [];
    const index = geo.getIndex();
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        triangles.push(
          `          <triangle v1="${index.getX(i)}" v2="${index.getX(i + 1)}" v3="${index.getX(i + 2)}" />`
        );
      }
    } else {
      for (let i = 0; i < pos.count; i += 3) {
        triangles.push(`          <triangle v1="${i}" v2="${i + 1}" v3="${i + 2}" />`);
      }
    }

    const safeName = (mesh.name || `part_${objId}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    objectsXml.push(`    <object id="${objId}" name="${safeName}" type="model">
      <mesh>
        <vertices>
${vertices.join('\n')}
        </vertices>
        <triangles>
${triangles.join('\n')}
        </triangles>
      </mesh>
    </object>`);
    buildItemsXml.push(`    <item objectid="${objId}" />`);
    objId++;
    geo.dispose();
  });

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>
${objectsXml.join('\n')}
  </resources>
  <build>
${buildItemsXml.join('\n')}
  </build>
</model>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2015/02/3dmodel" />
</Relationships>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', relsXml);
  zip.folder('3D')?.file('3dmodel.model', modelXml);

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, filename);
}

/**
 * Estimates approximate PLA weight (grams), filament cost (INR), and profit margin.
 */
export function estimateMeshStats(group: THREE.Group, sellingPrice: number) {
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);
  // Bounding volume in cm^3 * 0.32 effective fill factor * 1.24 g/cm^3 PLA density
  const volCm3 = (size.x * size.y * size.z) / 1000;
  const grams = Math.max(4, Math.round(volCm3 * 0.32 * 1.24));
  const filamentCost = Math.round(grams * 1.2);
  const profit = sellingPrice - filamentCost;
  return { grams, filamentCost, profit };
}

/**
 * Arranges multiple reconstructed order groups onto a 256x256mm build plate
 * and exports a single batched .3mf file.
 */
export async function exportBatchedBuildPlate3MF(
  items: { group: THREE.Group; orderId: string }[],
  filename = 'Batched_BuildPlate_256x256.3mf'
) {
  const batchGroup = new THREE.Group();
  const cols = Math.ceil(Math.sqrt(items.length));
  const spacing = 85; // mm center-to-center on 256x256 plate
  const offset = ((cols - 1) * spacing) / 2;

  items.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const clone = item.group.clone();
    clone.position.set(col * spacing - offset, 0, row * spacing - offset);
    batchGroup.add(clone);
  });

  await exportMultiBody3MF(batchGroup, filename);
}

