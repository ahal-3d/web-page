import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 75, height: 105 },
  M: { width: 95, height: 130 },
  L: { width: 115, height: 155 },
};

const QrStandControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Stand Header (e.g. SCAN TO PAY)
        </label>
        <input
          type="text"
          maxLength={18}
          value={params.title ?? 'SCAN TO PAY'}
          onChange={(e) => onChange({ ...params, title: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          UPI ID / Instagram / Google Review URL
        </label>
        <input
          type="text"
          value={params.qrPayload ?? 'upi://pay?pa=shop@upi'}
          onChange={(e) => onChange({ ...params, qrPayload: e.target.value })}
          placeholder="upi://pay?pa=your@upi or https://..."
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Footer Handle / Business Name
        </label>
        <input
          type="text"
          maxLength={22}
          value={params.footer ?? '@printcraft3d'}
          onChange={(e) => onChange({ ...params, footer: e.target.value })}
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

export const QrStandModule: ProductModule = {
  id: 'qr_counter_stand',
  name: 'QR / UPI Counter Stand',
  tagline: 'Tabletop stand with raised scannable QR code & brand header',
  category: 'Business & Bulk',
  defaultParams: {
    title: 'SCAN TO PAY',
    qrPayload: 'upi://pay?pa=printcraft3d@upi',
    footer: '@printcraft3d',
  },
  sizeTiers: {
    S: { label: 'Compact', price: 299, dimensionsMm: '75 × 105 × 35 mm' },
    M: { label: 'Standard', price: 399, dimensionsMm: '95 × 130 × 40 mm' },
    L: { label: 'Counter Pro', price: 549, dimensionsMm: '115 × 155 × 45 mm' },
  },
  addons: [
    { id: 'NFCSlot', name: 'Hidden NFC Sticker Pocket', price: 49, description: 'Internal pause-pocket for NFC tag' },
  ],
  ControlsComponent: QrStandControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height } = SIZE_SPECS[sizeTier];
    const thick = 4;

    // Angled stand base
    const footGeo = new THREE.BoxGeometry(width, 4, 38);
    const footMesh = new THREE.Mesh(footGeo, baseMat);
    footMesh.position.set(0, 2, 0);
    footMesh.name = 'stand_foot';
    group.add(footMesh);

    // Tilted upright plate
    const plateGroup = new THREE.Group();
    plateGroup.position.set(0, height / 2 + 2, -2);
    plateGroup.rotation.x = -0.18;

    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, thick), baseMat);
    plateMesh.name = 'stand_plate';
    plateGroup.add(plateMesh);

    // Header text
    const fontId = (params.font as string) ?? 'BoldRounded';
    const titleMesh = buildCadTextMesh(
      params.title || 'SCAN TO PAY',
      fontId,
      width - 14,
      14,
      1.8,
      accentMat
    );
    titleMesh.rotation.x = Math.PI / 2;
    titleMesh.position.set(0, height / 2 - 14, thick / 2 + 0.5);
    titleMesh.name = 'header_text';
    plateGroup.add(titleMesh);

    // Raised QR matrix (21x21)
    const qrSize = width * 0.62;
    const n = 21;
    const cell = qrSize / n;
    const seedStr = params.qrPayload || 'upi://pay';
    const qrGroup = new THREE.Group();
    qrGroup.name = 'qr_code';

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const inTL = r < 7 && c < 7;
        const inTR = r < 7 && c >= n - 7;
        const inBL = r >= n - 7 && c < 7;
        let on = false;
        if (inTL || inTR || inBL) {
          const lr = r < 7 ? r : r - (n - 7);
          const lc = c < 7 ? c : c - (n - 7);
          on =
            lr === 0 ||
            lr === 6 ||
            lc === 0 ||
            lc === 6 ||
            (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
        } else {
          const code = seedStr.charCodeAt((r * n + c) % seedStr.length);
          on = ((code + r * 7 + c * 13) % 3) !== 0;
        }
        if (on) {
          const dot = new THREE.Mesh(
            new THREE.BoxGeometry(cell * 0.95, cell * 0.95, 1.6),
            accentMat
          );
          dot.position.set(
            (c - n / 2 + 0.5) * cell,
            (n / 2 - r - 0.5) * cell - 2,
            thick / 2 + 0.8
          );
          qrGroup.add(dot);
        }
      }
    }
    plateGroup.add(qrGroup);

    // Footer text
    if (params.footer) {
      const footerMesh = buildCadTextMesh(
        params.footer,
        fontId,
        width - 16,
        10,
        1.6,
        accentMat
      );
      footerMesh.rotation.x = Math.PI / 2;
      footerMesh.position.set(0, -height / 2 + 12, thick / 2 + 0.5);
      footerMesh.name = 'footer_text';
      plateGroup.add(footerMesh);
    }

    group.add(plateGroup);
    return group;
  },
};
