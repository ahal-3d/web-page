import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { widthMm: number; label: string }> = {
  S: { widthMm: 18.1, label: '1u Standard Key' },
  M: { widthMm: 27.2, label: '1.5u Tab / Mod' },
  L: { widthMm: 40.8, label: '2.25u Enter / Shift' },
};

const KeycapControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Key Legend / Symbol
        </label>
        <input
          type="text"
          maxLength={6}
          value={params.legend ?? 'ESC'}
          onChange={(e) => onChange({ ...params, legend: e.target.value.toUpperCase() })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Font ({PRINT_SAFE_FONTS.length} options)
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {PRINT_SAFE_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange({ ...params, font: f.id })}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition ${
                (params.font ?? 'SquareTech') === f.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const KeycapModule: ProductModule = {
  id: 'mechanical_keycap',
  name: 'Mechanical Keyboard Keycap',
  tagline: 'Cherry MX cross-stem artisan keycap with raised legend',
  category: 'Tech & Accessories',
  defaultParams: {
    legend: 'ESC',
    font: 'SquareTech',
  },
  sizeTiers: {
    S: { label: '1u Standard', price: 149, dimensionsMm: '18.1 × 18.1 × 9.5 mm' },
    M: { label: '1.5u Modifier', price: 199, dimensionsMm: '27.2 × 18.1 × 9.5 mm' },
    L: { label: '2.25u Enter', price: 249, dimensionsMm: '40.8 × 18.1 × 9.5 mm' },
  },
  addons: [
    { id: 'ResinClear', name: 'Gloss Clear-Coat Finish', price: 49, description: 'Smooth UV protective topcoat' },
  ],
  ControlsComponent: KeycapControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { widthMm } = SIZE_SPECS[sizeTier];
    const depthMm = 18.1;
    const heightMm = 9.5;
    const topW = widthMm - 4.2;
    const topD = depthMm - 4.2;

    // Tapered frustum keycap shell (8-point lofted box)
    const hw = widthMm / 2, hd = depthMm / 2;
    const thw = topW / 2, thd = topD / 2;
    const positions = new Float32Array([
      // Bottom 0..3
      -hw, 0, hd,
      hw, 0, hd,
      hw, 0, -hd,
      -hw, 0, -hd,
      // Top 4..7
      -thw, heightMm, thd,
      thw, heightMm, thd,
      thw, heightMm, -thd,
      -thw, heightMm, -thd,
    ]);
    const indices = [
      // Bottom
      0, 2, 1, 0, 3, 2,
      // Top
      4, 5, 6, 4, 6, 7,
      // Front
      0, 1, 5, 0, 5, 4,
      // Back
      2, 3, 7, 2, 7, 6,
      // Left
      3, 0, 4, 3, 4, 7,
      // Right
      1, 2, 6, 1, 6, 5,
    ];
    const shellGeo = new THREE.BufferGeometry();
    shellGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    shellGeo.setIndex(indices);
    shellGeo.computeVertexNormals();

    const shell = new THREE.Mesh(shellGeo, baseMat);
    shell.name = 'keycap_body';
    group.add(shell);

    // MX Cross Stem indicator underneath (5.5 mm cylinder)
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 4, 24), baseMat);
    stem.position.y = 2;
    stem.name = 'mx_stem';
    group.add(stem);

    // Raised legend on top face
    const legendMesh = buildCadTextMesh(
      params.legend || 'ESC',
      (params.font as string) ?? 'SquareTech',
      topW - 2.5,
      topD - 3.5,
      1.2,
      accentMat
    );
    legendMesh.position.set(0, heightMm - 0.15, 0);
    legendMesh.name = 'key_legend';
    group.add(legendMesh);

    return group;
  },
};
