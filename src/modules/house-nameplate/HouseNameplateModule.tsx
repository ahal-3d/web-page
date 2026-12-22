import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 150, height: 80 },
  M: { width: 195, height: 105 },
  L: { width: 240, height: 130 },
};

const HouseNameplateControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
            House #
          </label>
          <input
            type="text"
            maxLength={8}
            value={params.houseNo ?? '42-B'}
            onChange={(e) => onChange({ ...params, houseNo: e.target.value })}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
            Family / Villa Name
          </label>
          <input
            type="text"
            maxLength={22}
            value={params.familyName ?? 'THE SHARMAS'}
            onChange={(e) => onChange({ ...params, familyName: e.target.value })}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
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

      <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
        <span>Corner Screw Holes (4 mm)</span>
        <input
          type="checkbox"
          checked={params.screwHoles ?? true}
          onChange={(e) => onChange({ ...params, screwHoles: e.target.checked })}
          className="accent-amber-500 w-4 h-4"
        />
      </label>
    </div>
  );
};

export const HouseNameplateModule: ProductModule = {
  id: 'house_nameplate',
  name: 'House / Door Nameplate',
  tagline: 'Weather-resistant outdoor plaque with raised border & screw holes',
  category: 'Decorative & Outdoor',
  defaultParams: {
    houseNo: '42-B',
    familyName: 'THE SHARMAS',
    font: 'HeavySlab',
    screwHoles: true,
  },
  sizeTiers: {
    S: { label: 'Apartment Door', price: 449, dimensionsMm: '150 × 80 × 6 mm' },
    M: { label: 'Main Gate', price: 649, dimensionsMm: '195 × 105 × 6 mm' },
    L: { label: 'Villa Plaque', price: 899, dimensionsMm: '240 × 130 × 6 mm' },
  },
  addons: [
    { id: 'BrassScrews', name: '4× Brass Wall Screws + Plugs', price: 59, description: 'Rust-free mounting kit' },
    { id: 'PETGOutdoor', name: 'Weatherproof PETG Upgrade', price: 99, description: 'UV & rain-resistant filament' },
  ],
  ControlsComponent: HouseNameplateControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height } = SIZE_SPECS[sizeTier];
    const thick = 4.2;
    const r = 8;

    const shape = new THREE.Shape();
    shape.moveTo(-width / 2 + r, -height / 2);
    shape.lineTo(width / 2 - r, -height / 2);
    shape.absarc(width / 2 - r, -height / 2 + r, r, -Math.PI / 2, 0, false);
    shape.lineTo(width / 2, height / 2 - r);
    shape.absarc(width / 2 - r, height / 2 - r, r, 0, Math.PI / 2, false);
    shape.lineTo(-width / 2 + r, height / 2);
    shape.absarc(-width / 2 + r, height / 2 - r, r, Math.PI / 2, Math.PI, false);
    shape.lineTo(-width / 2, -height / 2 + r);
    shape.absarc(-width / 2 + r, -height / 2 + r, r, Math.PI, (Math.PI * 3) / 2, false);

    if (params.screwHoles ?? true) {
      const inset = 10;
      const corners = [
        [-width / 2 + inset, -height / 2 + inset],
        [width / 2 - inset, -height / 2 + inset],
        [width / 2 - inset, height / 2 - inset],
        [-width / 2 + inset, height / 2 - inset],
      ];
      for (const [hx, hy] of corners) {
        const hole = new THREE.Path();
        hole.absarc(hx, hy, 2.2, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
    }

    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 32,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.name = 'plaque_base';
    group.add(baseMesh);

    // Raised border frame
    const frameOuter = new THREE.Shape();
    const fw = width - 8;
    const fh = height - 8;
    frameOuter.moveTo(-fw / 2, -fh / 2);
    frameOuter.lineTo(fw / 2, -fh / 2);
    frameOuter.lineTo(fw / 2, fh / 2);
    frameOuter.lineTo(-fw / 2, fh / 2);
    frameOuter.closePath();

    const frameInner = new THREE.Path();
    const iw = fw - 4;
    const ih = fh - 4;
    frameInner.moveTo(-iw / 2, -ih / 2);
    frameInner.lineTo(-iw / 2, ih / 2);
    frameInner.lineTo(iw / 2, ih / 2);
    frameInner.lineTo(iw / 2, -ih / 2);
    frameInner.closePath();
    frameOuter.holes.push(frameInner);

    const frameGeo = new THREE.ExtrudeGeometry(frameOuter, { depth: 1.8, bevelEnabled: false });
    frameGeo.rotateX(-Math.PI / 2);
    frameGeo.translate(0, thick - 0.2, 0);
    const frameMesh = new THREE.Mesh(frameGeo, accentMat);
    frameMesh.name = 'plaque_border';
    group.add(frameMesh);

    const fontId = (params.font as string) ?? 'HeavySlab';
    const noMesh = buildCadTextMesh(
      params.houseNo || '42-B',
      fontId,
      width * 0.55,
      height * 0.34,
      2.2,
      accentMat
    );
    noMesh.position.set(0, thick - 0.2, -height * 0.16);
    noMesh.name = 'house_no_text';
    group.add(noMesh);

    const famMesh = buildCadTextMesh(
      params.familyName || 'THE SHARMAS',
      fontId,
      width - 28,
      height * 0.26,
      2.0,
      accentMat
    );
    famMesh.position.set(0, thick - 0.2, height * 0.2);
    famMesh.name = 'family_name_text';
    group.add(famMesh);

    return group;
  },
};
