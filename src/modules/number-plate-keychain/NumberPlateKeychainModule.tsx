import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 58, height: 18 },
  M: { width: 74, height: 22 },
  L: { width: 90, height: 26 },
};

const NumberPlateKeychainControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Vehicle Registration Number
        </label>
        <input
          type="text"
          maxLength={14}
          value={params.regNo ?? 'KA 01 AB 1234'}
          onChange={(e) => onChange({ ...params, regNo: e.target.value.toUpperCase() })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm font-mono text-white uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Plate Style
        </label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'single', label: 'Car (1-Line)' },
            { id: 'two_line', label: 'Bike (2-Line)' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...params, layout: s.id })}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition ${
                (params.layout ?? 'single') === s.id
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
          Font ({PRINT_SAFE_FONTS.length} options)
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {PRINT_SAFE_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange({ ...params, font: f.id })}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition ${
                (params.font ?? 'TallCondensed') === f.id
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

export const NumberPlateKeychainModule: ProductModule = {
  id: 'number_plate_keychain',
  name: 'Number Plate Keychain',
  tagline: 'Mini car/bike license plate keychain with raised border & IND band',
  category: 'Tech & Accessories',
  defaultParams: {
    regNo: 'KA 01 AB 1234',
    layout: 'single',
    font: 'TallCondensed',
  },
  sizeTiers: {
    S: { label: 'Bike Mini', price: 149, dimensionsMm: '58 × 18 × 4 mm' },
    M: { label: 'Car Standard', price: 179, dimensionsMm: '74 × 22 × 4 mm' },
    L: { label: 'SUV Wide', price: 229, dimensionsMm: '90 × 26 × 4 mm' },
  },
  addons: [
    { id: 'MetalRing', name: 'Heavy-Duty Split Ring', price: 29, description: 'Pre-installed stainless keyring' },
    { id: 'GiftBox', name: 'Kraft Gift Box', price: 49, description: 'Padded gift packaging' },
  ],
  ControlsComponent: NumberPlateKeychainControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const spec = SIZE_SPECS[sizeTier];
    const isTwoLine = params.layout === 'two_line';
    const w = isTwoLine ? spec.width * 0.72 : spec.width;
    const h = isTwoLine ? spec.height * 1.45 : spec.height;
    const thick = 3.2;
    const r = 3.5;

    // Seamless plate base with integrated left keyring tab + hole
    const tabW = 7;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 - tabW + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
    shape.lineTo(w / 2, h / 2 - r);
    shape.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
    shape.lineTo(-w / 2 - tabW + r, h / 2);
    shape.absarc(-w / 2 - tabW + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
    shape.lineTo(-w / 2 - tabW, -h / 2 + r);
    shape.absarc(-w / 2 - tabW + r, -h / 2 + r, r, Math.PI, (Math.PI * 3) / 2, false);

    const hole = new THREE.Path();
    hole.absarc(-w / 2 - tabW / 2 + 1, 0, 2.4, 0, Math.PI * 2, true);
    shape.holes.push(hole);

    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 32,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.name = 'plate_base';
    group.add(baseMesh);

    // Raised outer border rim around the number plate area
    const bw = w - 2;
    const bh = h - 3;
    const rimOuter = new THREE.Shape();
    rimOuter.moveTo(-bw / 2, -bh / 2);
    rimOuter.lineTo(bw / 2, -bh / 2);
    rimOuter.lineTo(bw / 2, bh / 2);
    rimOuter.lineTo(-bw / 2, bh / 2);
    rimOuter.closePath();

    const rimInner = new THREE.Path();
    rimInner.moveTo(-bw / 2 + 1.4, -bh / 2 + 1.4);
    rimInner.lineTo(-bw / 2 + 1.4, bh / 2 - 1.4);
    rimInner.lineTo(bw / 2 - 1.4, bh / 2 - 1.4);
    rimInner.lineTo(bw / 2 - 1.4, -bh / 2 + 1.4);
    rimInner.closePath();
    rimOuter.holes.push(rimInner);

    const rimGeo = new THREE.ExtrudeGeometry(rimOuter, { depth: 1.4, bevelEnabled: false });
    rimGeo.rotateX(-Math.PI / 2);
    rimGeo.translate(0, thick - 0.2, 0);
    const rimMesh = new THREE.Mesh(rimGeo, accentMat);
    rimMesh.name = 'plate_border_rim';
    group.add(rimMesh);

    const fontId = (params.font as string) ?? 'TallCondensed';
    const reg = ((params.regNo as string) || 'KA 01 AB 1234').toUpperCase();

    if (isTwoLine) {
      const parts = reg.trim().split(/\s+/);
      const mid = Math.ceil(parts.length / 2);
      const line1 = parts.slice(0, mid).join(' ') || reg;
      const line2 = parts.slice(mid).join(' ');

      const m1 = buildCadTextMesh(line1, fontId, w - 10, h * 0.34, 1.6, accentMat);
      m1.position.set(0, thick - 0.2, line2 ? -h * 0.18 : 0);
      m1.name = 'reg_line_1';
      group.add(m1);

      if (line2) {
        const m2 = buildCadTextMesh(line2, fontId, w - 10, h * 0.34, 1.6, accentMat);
        m2.position.set(0, thick - 0.2, h * 0.2);
        m2.name = 'reg_line_2';
        group.add(m2);
      }
    } else {
      const textMesh = buildCadTextMesh(reg, fontId, w - 10, h * 0.56, 1.6, accentMat);
      textMesh.position.set(0, thick - 0.2, 0);
      textMesh.name = 'reg_text';
      group.add(textMesh);
    }

    return group;
  },
};
