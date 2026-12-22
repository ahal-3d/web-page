import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number; depth: number }> = {
  S: { width: 110, height: 26, depth: 24 },
  M: { width: 135, height: 32, depth: 28 },
  L: { width: 160, height: 38, depth: 32 },
};

const ParkingPlateControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Header Label (e.g. CALL ME IF PARKED IN)
        </label>
        <input
          type="text"
          maxLength={22}
          value={params.header ?? 'TEMP PARKING'}
          onChange={(e) => onChange({ ...params, header: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Mobile Number
        </label>
        <input
          type="text"
          maxLength={15}
          value={params.phone ?? '+91 98765 43210'}
          onChange={(e) => onChange({ ...params, phone: e.target.value })}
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

export const ParkingPlateModule: ProductModule = {
  id: 'parking_plate',
  name: 'Car Parking Number Plate',
  tagline: 'Low-profile dashboard phone number plate (heat-resistant PETG)',
  category: 'Tech & Accessories',
  defaultParams: {
    header: 'TEMP PARKING',
    phone: '+91 98765 43210',
    font: 'BoldRounded',
  },
  sizeTiers: {
    S: { label: 'Compact Dash', price: 249, dimensionsMm: '110 × 26 × 24 mm' },
    M: { label: 'Standard SUV', price: 299, dimensionsMm: '135 × 32 × 28 mm' },
    L: { label: 'High-Vis Wide', price: 379, dimensionsMm: '160 × 38 × 32 mm' },
  },
  addons: [
    { id: 'GelPad', name: 'Reusable Dashboard Gel Pad', price: 49, description: 'Non-sticky heat-safe dash pad' },
  ],
  ControlsComponent: ParkingPlateControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height, depth } = SIZE_SPECS[sizeTier];

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(depth, 0);
    shape.lineTo(depth * 0.35, height);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2);
    geo.translate(width / 2, 0, -depth / 2);

    const wedge = new THREE.Mesh(geo, baseMat);
    wedge.name = 'dash_wedge';
    group.add(wedge);

    const faceCenter = new THREE.Vector3(0, height / 2, depth * 0.175);
    const normal = new THREE.Vector3(0, 0.65 * depth, height).normalize();

    const textGroup = new THREE.Group();
    const fontId = (params.font as string) ?? 'BoldRounded';

    if (params.header) {
      const hdr = buildCadTextMesh(
        params.header,
        fontId,
        width - 18,
        height * 0.24,
        1.5,
        accentMat
      );
      hdr.rotation.x = Math.PI / 2;
      hdr.position.set(0, height * 0.18, 0);
      hdr.name = 'header_text';
      textGroup.add(hdr);
    }

    const phoneMesh = buildCadTextMesh(
      params.phone || '9876543210',
      fontId,
      width - 14,
      height * 0.38,
      2.0,
      accentMat
    );
    phoneMesh.rotation.x = Math.PI / 2;
    phoneMesh.position.set(0, params.header ? -height * 0.16 : 0, 0);
    phoneMesh.name = 'phone_text';
    textGroup.add(phoneMesh);

    textGroup.position.copy(faceCenter).addScaledVector(normal, -0.3);
    textGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    group.add(textGroup);

    return group;
  },
};
