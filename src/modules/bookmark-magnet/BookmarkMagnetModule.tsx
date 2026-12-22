import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

type VariantMode = 'bookmark' | 'magnet';

const SIZE_SPECS: Record<SizeTier, { bmW: number; bmH: number; magW: number; magH: number }> = {
  S: { bmW: 110, bmH: 26, magW: 60, magH: 28 },
  M: { bmW: 140, bmH: 32, magW: 80, magH: 34 },
  L: { bmW: 165, bmH: 38, magW: 100, magH: 42 },
};

const BookmarkMagnetControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Product Type
        </label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'bookmark', label: 'Custom Bookmark' },
            { id: 'magnet', label: 'Fridge Magnet' },
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onChange({ ...params, variant: v.id })}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition ${
                (params.variant ?? 'bookmark') === v.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Custom Name / Quote
        </label>
        <input
          type="text"
          maxLength={18}
          value={params.text ?? 'READ MORE'}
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
                (params.font ?? 'ModernDeco') === f.id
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

export const BookmarkMagnetModule: ProductModule = {
  id: 'bookmark_magnet',
  name: 'Bookmark & Fridge Magnet',
  tagline: 'Quick-print custom bookmark or recessed-magnet fridge plaque',
  category: 'Gifts & Keepsakes',
  defaultParams: {
    variant: 'bookmark',
    text: 'READ MORE',
    font: 'ModernDeco',
  },
  sizeTiers: {
    S: { label: 'Mini', price: 119, dimensionsMm: '110×26 / 60×28 mm' },
    M: { label: 'Standard', price: 149, dimensionsMm: '140×32 / 80×34 mm' },
    L: { label: 'Jumbo', price: 199, dimensionsMm: '165×38 / 100×42 mm' },
  },
  addons: [
    { id: 'Tassel', name: 'Silky Bookmark Tassel / N52 Magnet', price: 29, description: 'Pre-installed finishing accessory' },
  ],
  ControlsComponent: BookmarkMagnetControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const variant: VariantMode = (params.variant as VariantMode) ?? 'bookmark';
    const spec = SIZE_SPECS[sizeTier];
    const w = variant === 'bookmark' ? spec.bmW : spec.magW;
    const h = variant === 'bookmark' ? spec.bmH : spec.magH;
    const thick = variant === 'bookmark' ? 1.8 : 4.2;
    const r = h * 0.42;

    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.absarc(-w / 2 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);

    if (variant === 'bookmark') {
      const hole = new THREE.Path();
      hole.absarc(-w / 2 + r * 0.65, 0, 2.5, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }

    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 32,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.name = variant === 'bookmark' ? 'bookmark_blade' : 'magnet_body';
    group.add(baseMesh);

    const textMesh = buildCadTextMesh(
      params.text || 'READ MORE',
      (params.font as string) ?? 'ModernDeco',
      w - 20,
      h * 0.56,
      variant === 'bookmark' ? 1.0 : 1.8,
      accentMat
    );
    textMesh.position.set(variant === 'bookmark' ? 3 : 0, thick - 0.15, 0);
    textMesh.name = 'custom_text';
    group.add(textMesh);

    return group;
  },
};
