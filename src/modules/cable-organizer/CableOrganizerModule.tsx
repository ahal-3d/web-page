import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { slotPitch: number }> = {
  S: { slotPitch: 16 },
  M: { slotPitch: 20 },
  L: { slotPitch: 24 },
};

const CableOrganizerControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-slate-300">Exact Desk Thickness</span>
          <span className="font-mono text-amber-400">{params.deskThickness ?? 22} mm</span>
        </div>
        <input
          type="range"
          min={12}
          max={45}
          step={1}
          value={params.deskThickness ?? 22}
          onChange={(e) => onChange({ ...params, deskThickness: parseInt(e.target.value, 10) })}
          className="w-full accent-amber-500"
        />
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-slate-300">Cable Slots</span>
          <span className="font-mono text-amber-400">{params.slotCount ?? 4} cables</span>
        </div>
        <input
          type="range"
          min={2}
          max={6}
          step={1}
          value={params.slotCount ?? 4}
          onChange={(e) => onChange({ ...params, slotCount: parseInt(e.target.value, 10) })}
          className="w-full accent-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Top Label (optional)
        </label>
        <input
          type="text"
          maxLength={14}
          value={params.label ?? 'CHARGERS'}
          onChange={(e) => onChange({ ...params, label: e.target.value })}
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

export const CableOrganizerModule: ProductModule = {
  id: 'cable_organizer',
  name: 'Desk Cable Organizer',
  tagline: 'Custom-fit C-clamp sized to exact desk thickness & cable count',
  category: 'Tech & Accessories',
  defaultParams: {
    deskThickness: 22,
    slotCount: 4,
    label: 'CHARGERS',
    font: 'SquareTech',
  },
  sizeTiers: {
    S: { label: 'Slim USB (5 mm)', price: 179, dimensionsMm: 'Custom desk clamp' },
    M: { label: 'Standard (6.5 mm)', price: 229, dimensionsMm: 'Custom desk clamp' },
    L: { label: 'Braided / AC (8 mm)', price: 279, dimensionsMm: 'Custom desk clamp' },
  },
  addons: [
    { id: 'GripPad', name: 'Inner Clamp Grip Strip', price: 29, description: 'Prevents sliding on glossy desks' },
  ],
  ControlsComponent: CableOrganizerControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { slotPitch } = SIZE_SPECS[sizeTier];
    const deskT = (params.deskThickness as number) ?? 22;
    const slots = (params.slotCount as number) ?? 4;
    const width = slots * slotPitch + 12;
    const wall = 5;
    const clampD = 34;

    // C-clamp body: top arm, back spine, bottom arm
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(width, deskT + wall * 2, wall),
      baseMat
    );
    spine.position.set(0, (deskT + wall * 2) / 2, clampD / 2 - wall / 2);
    spine.name = 'clamp_spine';
    group.add(spine);

    const topArm = new THREE.Mesh(new THREE.BoxGeometry(width, wall, clampD), baseMat);
    topArm.position.set(0, deskT + wall * 1.5, 0);
    topArm.name = 'clamp_top';
    group.add(topArm);

    const botArm = new THREE.Mesh(new THREE.BoxGeometry(width, wall, clampD), baseMat);
    botArm.position.set(0, wall / 2, 0);
    botArm.name = 'clamp_bottom';
    group.add(botArm);

    // Cable divider fins along top arm
    const finCount = slots + 1;
    const span = width - 8;
    for (let i = 0; i < finCount; i++) {
      const fx = -span / 2 + (i / (finCount - 1)) * span;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(5, 11, 14), baseMat);
      fin.position.set(fx, deskT + wall * 2 + 5.5, 6);
      fin.name = `cable_fin_${i}`;
      group.add(fin);
    }

    if (params.label) {
      const textMesh = buildCadTextMesh(
        params.label,
        (params.font as string) ?? 'SquareTech',
        width - 12,
        12,
        1.6,
        accentMat
      );
      textMesh.position.set(0, deskT + wall * 2 - 0.2, -7);
      textMesh.name = 'organizer_label';
      group.add(textMesh);
    }

    return group;
  },
};
