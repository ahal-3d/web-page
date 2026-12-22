import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 38, height: 22 },
  M: { width: 48, height: 28 },
  L: { width: 58, height: 34 },
};

const PetTagControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Pet Name
        </label>
        <input
          type="text"
          maxLength={10}
          value={params.petName ?? 'MILO'}
          onChange={(e) => onChange({ ...params, petName: e.target.value.toUpperCase() })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Phone Number
        </label>
        <input
          type="text"
          maxLength={14}
          value={params.phone ?? '9876543210'}
          onChange={(e) => onChange({ ...params, phone: e.target.value })}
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

export const PetTagModule: ProductModule = {
  id: 'pet_id_tag',
  name: 'Custom Pet ID Tag',
  tagline: 'Durable collar tag with raised pet name & owner phone number',
  category: 'Gifts & Keepsakes',
  defaultParams: {
    petName: 'MILO',
    phone: '9876543210',
  },
  sizeTiers: {
    S: { label: 'Cat / Toy', price: 129, dimensionsMm: '38 × 22 × 4 mm' },
    M: { label: 'Medium Dog', price: 169, dimensionsMm: '48 × 28 × 4 mm' },
    L: { label: 'Large Dog', price: 199, dimensionsMm: '58 × 34 × 4 mm' },
  },
  addons: [
    { id: 'SteelRing', name: 'Stainless Collar Ring', price: 29, description: 'Rust-proof split ring' },
  ],
  ControlsComponent: PetTagControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height } = SIZE_SPECS[sizeTier];
    const thick = 3.2;

    // Smooth rounded pill tag base (curveSegments: 32)
    const r = height * 0.45;
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2 + r, -height / 2);
    shape.lineTo(width / 2 - r, -height / 2);
    shape.absarc(width / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-width / 2 + r, height / 2);
    shape.absarc(-width / 2 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);

    const tagGeo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 32,
    });
    tagGeo.rotateX(-Math.PI / 2);
    const tagMesh = new THREE.Mesh(tagGeo, baseMat);
    tagMesh.name = 'tag_base';
    group.add(tagMesh);

    const loop = new THREE.Mesh(new THREE.TorusGeometry(3.8, 1.3, 24, 48), baseMat);
    loop.rotation.x = Math.PI / 2;
    loop.position.set(-width / 2 - 2.2, thick / 2, 0);
    loop.name = 'collar_loop';
    group.add(loop);

    const fontId = (params.font as string) ?? 'BoldRounded';
    const nameMesh = buildCadTextMesh(
      params.petName || 'MILO',
      fontId,
      width - 12,
      height * 0.42,
      1.6,
      accentMat
    );
    nameMesh.position.set(0, thick - 0.1, -height * 0.18);
    nameMesh.name = 'pet_name';
    group.add(nameMesh);

    if (params.phone) {
      const phoneMesh = buildCadTextMesh(
        params.phone,
        fontId,
        width - 14,
        height * 0.24,
        1.4,
        accentMat
      );
      phoneMesh.position.set(0, thick - 0.1, height * 0.24);
      phoneMesh.name = 'pet_phone';
      group.add(phoneMesh);
    }

    return group;
  },
};
