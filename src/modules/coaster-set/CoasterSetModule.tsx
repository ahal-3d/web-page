import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { diameter: number }> = {
  S: { diameter: 85 },
  M: { diameter: 96 },
  L: { diameter: 110 },
};

const CoasterSetControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Shape
        </label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'hex', label: 'Hexagon' },
            { id: 'round', label: 'Circle' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...params, shape: s.id })}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition ${
                (params.shape ?? 'hex') === s.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Monogram / Family Name
        </label>
        <input
          type="text"
          maxLength={14}
          value={params.text ?? 'M & S'}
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
                (params.font ?? 'HeavySlab') === f.id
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

export const CoasterSetModule: ProductModule = {
  id: 'coaster_set',
  name: 'Coaster Set & Holder',
  tagline: 'Set of 4 monogrammed hex/round coasters + matching stacker',
  category: 'Functional & Storage',
  defaultParams: {
    shape: 'hex',
    text: 'M & S',
    font: 'HeavySlab',
  },
  sizeTiers: {
    S: { label: 'Set of 4 (85 mm)', price: 399, dimensionsMm: 'Ø 85 mm (×4 + Holder)' },
    M: { label: 'Set of 4 (96 mm)', price: 499, dimensionsMm: 'Ø 96 mm (×4 + Holder)' },
    L: { label: 'Set of 6 (110 mm)', price: 699, dimensionsMm: 'Ø 110 mm (×6 + Holder)' },
  },
  addons: [
    { id: 'CorkBack', name: 'Cork Anti-Slip Backing', price: 79, description: 'Natural cork pads on bottom' },
  ],
  ControlsComponent: CoasterSetControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { diameter } = SIZE_SPECS[sizeTier];
    const r = diameter / 2;
    const thick = 4.2;
    const isHex = (params.shape ?? 'hex') === 'hex';
    const segs = isHex ? 6 : 48;

    // 1. Sample coaster on left
    const coasterX = -r * 1.1;
    const baseGeo = new THREE.CylinderGeometry(r, r, thick, segs);
    const coasterMesh = new THREE.Mesh(baseGeo, baseMat);
    coasterMesh.position.set(coasterX, thick / 2, 0);
    coasterMesh.name = 'coaster_base';
    group.add(coasterMesh);

    const rimGeo = new THREE.TorusGeometry(r * 0.88, 1.4, 16, segs);
    rimGeo.rotateX(Math.PI / 2);
    if (isHex) rimGeo.rotateY(Math.PI / 6);
    const rimMesh = new THREE.Mesh(rimGeo, accentMat);
    rimMesh.position.set(coasterX, thick, 0);
    rimMesh.name = 'coaster_rim';
    group.add(rimMesh);

    const textMesh = buildCadTextMesh(
      params.text || 'M & S',
      (params.font as string) ?? 'HeavySlab',
      diameter * 0.62,
      diameter * 0.34,
      1.6,
      accentMat
    );
    textMesh.position.set(coasterX, thick - 0.2, 0);
    textMesh.name = 'coaster_monogram';
    group.add(textMesh);

    // 2. Stacker holder tray on right
    const holderX = r * 1.15;
    const holderBase = new THREE.Mesh(
      new THREE.CylinderGeometry(r + 5, r + 5, 4, segs),
      baseMat
    );
    holderBase.position.set(holderX, 2, 0);
    holderBase.name = 'holder_base';
    group.add(holderBase);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const post = new THREE.Mesh(new THREE.BoxGeometry(6, 26, 5), baseMat);
      post.position.set(holderX + Math.cos(ang) * (r + 2), 15, Math.sin(ang) * (r + 2));
      post.rotation.y = -ang;
      post.name = `holder_post_${i}`;
      group.add(post);
    }

    return group;
  },
};
