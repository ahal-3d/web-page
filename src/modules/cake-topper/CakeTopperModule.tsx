import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number; stakeLen: number }> = {
  S: { width: 100, height: 60, stakeLen: 60 },
  M: { width: 135, height: 78, stakeLen: 75 },
  L: { width: 170, height: 95, stakeLen: 90 },
};

const CakeTopperControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Top Line (e.g. HAPPY 25TH)
        </label>
        <input
          type="text"
          maxLength={18}
          value={params.topLine ?? 'HAPPY'}
          onChange={(e) => onChange({ ...params, topLine: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Main Name / Milestone
        </label>
        <input
          type="text"
          maxLength={16}
          value={params.mainText ?? 'BIRTHDAY'}
          onChange={(e) => onChange({ ...params, mainText: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          3D-Print-Safe Font ({PRINT_SAFE_FONTS.length} options)
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {PRINT_SAFE_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange({ ...params, font: f.id })}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition ${
                (params.font ?? 'BubbleDisplay') === f.id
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

export const CakeTopperModule: ProductModule = {
  id: 'cake_topper',
  name: 'Custom Cake Topper',
  tagline: 'Sturdy dual-stake cake topper with raised CAD lettering',
  category: 'Gifts & Keepsakes',
  defaultParams: {
    topLine: 'HAPPY',
    mainText: 'BIRTHDAY',
    font: 'BubbleDisplay',
  },
  sizeTiers: {
    S: { label: 'Bento Cake', price: 199, dimensionsMm: '100 × 120 × 4 mm' },
    M: { label: 'Standard 1kg', price: 279, dimensionsMm: '135 × 153 × 4 mm' },
    L: { label: 'Tiered Cake', price: 379, dimensionsMm: '170 × 185 × 4 mm' },
  },
  addons: [
    { id: 'FoodSafeWrap', name: 'Food-Safe Sleeve Pack', price: 29, description: 'Clear sleeves for cake stakes' },
  ],
  ControlsComponent: CakeTopperControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height, stakeLen } = SIZE_SPECS[sizeTier];
    const thick = 3.2;

    // Backing arch plate so all floating letters stay 100% connected
    const shape = new THREE.Shape();
    const r = 12;
    shape.moveTo(-width / 2 + r, 0);
    shape.lineTo(width / 2 - r, 0);
    shape.quadraticCurveTo(width / 2, 0, width / 2, r);
    shape.lineTo(width / 2, height - r);
    shape.quadraticCurveTo(width / 2, height, width / 2 - r, height);
    shape.lineTo(-width / 2 + r, height);
    shape.quadraticCurveTo(-width / 2, height, -width / 2, height - r);
    shape.lineTo(-width / 2, r);
    shape.quadraticCurveTo(-width / 2, 0, -width / 2 + r, 0);

    const backingGeo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 32,
    });
    // rotateX(-PI/2) maps y_shape [0..height] -> z [0..-height]
    // Center overall topper (backing + stakes) around Z = 0
    const zShift = (height - stakeLen) / 2;
    backingGeo.rotateX(-Math.PI / 2);
    backingGeo.translate(0, 0, zShift);
    const backingMesh = new THREE.Mesh(backingGeo, baseMat);
    backingMesh.name = 'topper_backing';
    group.add(backingMesh);

    // Twin stakes embedded 6mm into the bottom edge (z = zShift) extending toward +Z
    const stakeOffsets = [-width * 0.24, width * 0.24];
    stakeOffsets.forEach((sx, idx) => {
      const stake = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, thick, stakeLen + 6),
        baseMat
      );
      stake.position.set(sx, thick / 2, zShift + (stakeLen - 6) / 2);
      stake.name = `cake_stake_${idx}`;
      group.add(stake);
    });

    const fontId = (params.font as string) ?? 'BubbleDisplay';
    const plateCenterZ = zShift - height / 2;
    if (params.topLine) {
      const topMesh = buildCadTextMesh(
        params.topLine,
        fontId,
        width - 20,
        height * 0.28,
        1.8,
        accentMat
      );
      topMesh.position.set(0, thick - 0.2, plateCenterZ - height * 0.2);
      topMesh.name = 'top_text';
      group.add(topMesh);
    }

    const mainMesh = buildCadTextMesh(
      params.mainText || 'BIRTHDAY',
      fontId,
      width - 16,
      height * 0.36,
      2.0,
      accentMat
    );
    mainMesh.position.set(0, thick - 0.2, plateCenterZ + (params.topLine ? height * 0.16 : 0));
    mainMesh.name = 'main_text';
    group.add(mainMesh);

    return group;
  },
};
