import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 150, height: 42 },
  M: { width: 195, height: 48 },
  L: { width: 240, height: 55 },
};

const KeyHolderControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Top Bar Text (e.g. HOME SWEET HOME)
        </label>
        <input
          type="text"
          maxLength={20}
          value={params.text ?? 'KEYS'}
          onChange={(e) => onChange({ ...params, text: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-slate-300">Number of Key Hooks</span>
          <span className="font-mono text-amber-400">{params.hookCount ?? 5} hooks</span>
        </div>
        <input
          type="range"
          min={3}
          max={7}
          step={1}
          value={params.hookCount ?? 5}
          onChange={(e) => onChange({ ...params, hookCount: parseInt(e.target.value, 10) })}
          className="w-full accent-amber-500"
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

export const KeyHolderModule: ProductModule = {
  id: 'key_holder',
  name: 'Wall Key Holder & Rack',
  tagline: 'Custom text wall bar with configurable 3–7 heavy-duty hooks',
  category: 'Functional & Storage',
  defaultParams: {
    text: 'KEYS',
    hookCount: 5,
    font: 'BoldRounded',
  },
  sizeTiers: {
    S: { label: 'Compact (150 mm)', price: 349, dimensionsMm: '150 × 42 × 24 mm' },
    M: { label: 'Standard (195 mm)', price: 449, dimensionsMm: '195 × 48 × 24 mm' },
    L: { label: 'Family (240 mm)', price: 599, dimensionsMm: '240 × 55 × 24 mm' },
  },
  addons: [
    { id: 'Tape3M', name: 'Heavy-Duty 3M VHB Strip', price: 49, description: 'No-drill wall mounting' },
  ],
  ControlsComponent: KeyHolderControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height } = SIZE_SPECS[sizeTier];
    const thick = 4.5;
    const hookCount = (params.hookCount as number) ?? 5;

    // Wall mounting plate
    const plate = new THREE.Mesh(new THREE.BoxGeometry(width, height, thick), baseMat);
    plate.position.set(0, height / 2, 0);
    plate.name = 'rack_plate';
    group.add(plate);

    // Raised custom text along top half
    const textMesh = buildCadTextMesh(
      params.text || 'KEYS',
      (params.font as string) ?? 'BoldRounded',
      width - 24,
      height * 0.44,
      2.2,
      accentMat
    );
    textMesh.rotation.x = Math.PI / 2;
    textMesh.position.set(0, height * 0.65, thick / 2 - 0.2);
    textMesh.name = 'rack_text';
    group.add(textMesh);

    // Configurable hooks along bottom edge
    const span = width - 30;
    for (let i = 0; i < hookCount; i++) {
      const hx = hookCount === 1 ? 0 : -span / 2 + (i / (hookCount - 1)) * span;
      const hookStem = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 16), baseMat);
      hookStem.position.set(hx, 8, thick / 2 + 8);
      hookStem.name = `hook_stem_${i}`;
      group.add(hookStem);

      const hookTip = new THREE.Mesh(new THREE.BoxGeometry(5, 11, 5), baseMat);
      hookTip.position.set(hx, 13.5, thick / 2 + 14.5);
      hookTip.name = `hook_tip_${i}`;
      group.add(hookTip);
    }

    return group;
  },
};
