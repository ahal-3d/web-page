import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { plateW: number; plateH: number; stakeL: number }> = {
  S: { plateW: 65, plateH: 24, stakeL: 75 },
  M: { plateW: 85, plateH: 30, stakeL: 95 },
  L: { plateW: 110, plateH: 36, stakeL: 120 },
};

const PlantStakeControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Plant / Herb Name
        </label>
        <input
          type="text"
          maxLength={14}
          value={params.plantName ?? 'BASIL'}
          onChange={(e) => onChange({ ...params, plantName: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                (params.font ?? 'BoldRounded') === f.id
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

export const PlantStakeModule: ProductModule = {
  id: 'plant_stake',
  name: 'Plant Stake & Garden Marker',
  tagline: 'Weatherproof soil marker with tapered tip & raised herb label',
  category: 'Decorative & Outdoor',
  defaultParams: {
    plantName: 'BASIL',
    font: 'BoldRounded',
  },
  sizeTiers: {
    S: { label: 'Herb Pot (Set of 3)', price: 199, dimensionsMm: '65 × 100 mm' },
    M: { label: 'Indoor Planter (×3)', price: 279, dimensionsMm: '85 × 125 mm' },
    L: { label: 'Garden Bed (×3)', price: 379, dimensionsMm: '110 × 156 mm' },
  },
  addons: [
    { id: 'PETGOutdoor', name: 'UV-Resistant PETG', price: 49, description: 'Sun & water resistant' },
  ],
  ControlsComponent: PlantStakeControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { plateW, plateH, stakeL } = SIZE_SPECS[sizeTier];
    const thick = 3.0;

    // Single continuous shape: top nameplate + tapered pointed soil stake
    const shape = new THREE.Shape();
    const r = 6;
    const zOffset = (plateH - stakeL) / 2;
    shape.moveTo(-plateW / 2 + r, plateH);
    shape.lineTo(plateW / 2 - r, plateH);
    shape.quadraticCurveTo(plateW / 2, plateH, plateW / 2, plateH - r);
    shape.lineTo(plateW / 2, r);
    shape.quadraticCurveTo(plateW / 2, 0, plateW / 2 - r, 0);
    shape.lineTo(6, 0);
    shape.lineTo(4.5, -stakeL + 12);
    shape.lineTo(0, -stakeL);
    shape.lineTo(-4.5, -stakeL + 12);
    shape.lineTo(-6, 0);
    shape.lineTo(-plateW / 2 + r, 0);
    shape.quadraticCurveTo(-plateW / 2, 0, -plateW / 2, r);
    shape.lineTo(-plateW / 2, plateH - r);
    shape.quadraticCurveTo(-plateW / 2, plateH, -plateW / 2 + r, plateH);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 24,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, zOffset);
    const marker = new THREE.Mesh(geo, baseMat);
    marker.name = 'plant_stake_body';
    group.add(marker);

    const textMesh = buildCadTextMesh(
      params.plantName || 'BASIL',
      (params.font as string) ?? 'BoldRounded',
      plateW - 12,
      plateH * 0.56,
      1.8,
      accentMat
    );
    textMesh.position.set(0, thick - 0.2, zOffset - plateH / 2);
    textMesh.name = 'plant_label';
    group.add(textMesh);

    return group;
  },
};
