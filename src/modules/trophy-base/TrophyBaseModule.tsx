import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildTextMeshFromCanvas } from '../../utils/textTo3D';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number; depth: number }> = {
  S: { width: 70, height: 32, depth: 70 },
  M: { width: 95, height: 42, depth: 95 },
  L: { width: 120, height: 52, depth: 120 },
};

const TrophyBaseControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Award / Recipient Name
        </label>
        <input
          type="text"
          maxLength={20}
          value={params.text ?? 'CHAMPION 2026'}
          onChange={(e) => onChange({ ...params, text: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-300">Top Mounting Peg (10 mm)</span>
        <input
          type="checkbox"
          checked={params.topPeg ?? true}
          onChange={(e) => onChange({ ...params, topPeg: e.target.checked })}
          className="accent-amber-500 w-4 h-4"
        />
      </div>
    </div>
  );
};

export const TrophyBaseModule: ProductModule = {
  id: 'trophy_base',
  name: 'Custom Trophy & Memento Base',
  tagline: 'Stepped pedestal base with raised front nameplate & mounting peg',
  category: 'Gifts & Keepsakes',
  defaultParams: {
    text: 'CHAMPION 2026',
    topPeg: true,
  },
  sizeTiers: {
    S: { label: 'Small', price: 299, dimensionsMm: '70 × 70 × 32 mm' },
    M: { label: 'Medium', price: 449, dimensionsMm: '95 × 95 × 42 mm' },
    L: { label: 'Grand', price: 649, dimensionsMm: '120 × 120 × 52 mm' },
  },
  addons: [
    { id: 'WeightCavity', name: 'Weighted Sand/Metal Cavity', price: 79, description: 'Bottom-filled heavy feel' },
  ],
  ControlsComponent: TrophyBaseControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height, depth } = SIZE_SPECS[sizeTier];

    // Bottom step
    const step1 = new THREE.Mesh(
      new THREE.BoxGeometry(width, height * 0.45, depth),
      baseMat
    );
    step1.position.y = height * 0.225;
    step1.name = 'base_step_1';
    group.add(step1);

    // Top step
    const step2 = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.82, height * 0.55, depth * 0.82),
      baseMat
    );
    step2.position.y = height * 0.45 + height * 0.275;
    step2.name = 'base_step_2';
    group.add(step2);

    // Optional mounting peg
    if (params.topPeg ?? true) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 10, 24), baseMat);
      peg.position.y = height + 5;
      peg.name = 'mounting_peg';
      group.add(peg);
    }

    // Front nameplate
    const plateText = buildTextMeshFromCanvas(
      params.text || 'AWARD',
      '"Arial Black", sans-serif',
      width * 0.72,
      height * 0.3,
      2.0,
      accentMat
    );
    plateText.rotation.x = Math.PI / 2;
    plateText.position.set(0, height * 0.24, depth / 2 + 0.5);
    plateText.name = 'nameplate_text';
    group.add(plateText);

    return group;
  },
};
