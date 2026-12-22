import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; backH: number; depth: number }> = {
  S: { width: 68, backH: 95, depth: 75 },
  M: { width: 82, backH: 115, depth: 90 },
  L: { width: 110, backH: 140, depth: 110 },
};

const PhoneStandControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Name / Gamer Tag on Stand
        </label>
        <input
          type="text"
          maxLength={14}
          value={params.text ?? 'AARAV'}
          onChange={(e) => onChange({ ...params, text: e.target.value })}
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

export const PhoneStandModule: ProductModule = {
  id: 'phone_stand',
  name: 'Personalized Phone Stand',
  tagline: 'Angled desk stand with charging cable slot & raised nameplate',
  category: 'Tech & Accessories',
  defaultParams: {
    text: 'AARAV',
    font: 'SquareTech',
  },
  sizeTiers: {
    S: { label: 'Compact Phone', price: 299, dimensionsMm: '68 × 75 × 95 mm' },
    M: { label: 'Pro Max / Ultra', price: 399, dimensionsMm: '82 × 90 × 115 mm' },
    L: { label: 'iPad / Tablet', price: 599, dimensionsMm: '110 × 110 × 140 mm' },
  },
  addons: [
    { id: 'RubberFeet', name: 'Anti-Slip Silicone Pads', price: 39, description: '4× stick-on desk grip pads' },
  ],
  ControlsComponent: PhoneStandControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, backH, depth } = SIZE_SPECS[sizeTier];
    const thick = 4.5;

    // Flat base foot
    const foot = new THREE.Mesh(new THREE.BoxGeometry(width, thick, depth), baseMat);
    foot.position.set(0, thick / 2, 0);
    foot.name = 'stand_base';
    group.add(foot);

    // Angled backrest with central cable cutout (left + right arms + top bridge)
    const tilt = (22 * Math.PI) / 180;
    const backGroup = new THREE.Group();
    backGroup.position.set(0, (backH / 2) * Math.cos(tilt) + thick * 0.5, -depth * 0.08);
    backGroup.rotation.x = -tilt;

    const slotW = 18;
    const armW = (width - slotW) / 2;

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(armW, backH, thick), baseMat);
    leftArm.position.set(-(slotW / 2 + armW / 2), 0, 0);
    leftArm.name = 'back_left_arm';
    backGroup.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(armW, backH, thick), baseMat);
    rightArm.position.set(slotW / 2 + armW / 2, 0, 0);
    rightArm.name = 'back_right_arm';
    backGroup.add(rightArm);

    const topBridge = new THREE.Mesh(new THREE.BoxGeometry(width, backH * 0.45, thick), baseMat);
    topBridge.position.set(0, backH * 0.275, 0);
    topBridge.name = 'back_top_bridge';
    backGroup.add(topBridge);

    // Bottom front lip cradle
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width, 14, thick), baseMat);
    lip.position.set(0, -backH / 2 + 7, 16);
    lip.name = 'phone_lip';
    backGroup.add(lip);

    // Custom text on upper backrest
    const textMesh = buildCadTextMesh(
      params.text || 'AARAV',
      (params.font as string) ?? 'SquareTech',
      width - 14,
      backH * 0.25,
      2.0,
      accentMat
    );
    textMesh.rotation.x = Math.PI / 2;
    textMesh.position.set(0, backH * 0.275, thick / 2 - 0.2);
    textMesh.name = 'stand_text';
    backGroup.add(textMesh);

    group.add(backGroup);
    return group;
  },
};
