import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 82, height: 52 },
  M: { width: 92, height: 60 },
  L: { width: 105, height: 70 },
};

const EventBadgeControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Attendee Name
        </label>
        <input
          type="text"
          maxLength={18}
          value={params.name ?? 'AARAV SHARMA'}
          onChange={(e) => onChange({ ...params, name: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Company / Event / Role
        </label>
        <input
          type="text"
          maxLength={24}
          value={params.org ?? 'MAKER SUMMIT • SPEAKER'}
          onChange={(e) => onChange({ ...params, org: e.target.value })}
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

export const EventBadgeModule: ProductModule = {
  id: 'event_badge',
  name: 'Event Badge & Lanyard Tag',
  tagline: 'Reusable conference & corporate ID badge with lanyard slot',
  category: 'Business & Bulk',
  defaultParams: {
    name: 'AARAV SHARMA',
    org: 'MAKER SUMMIT • SPEAKER',
    font: 'BoldRounded',
  },
  sizeTiers: {
    S: { label: 'Compact ID', price: 149, dimensionsMm: '82 × 52 × 3 mm' },
    M: { label: 'Standard Badge', price: 179, dimensionsMm: '92 × 60 × 3 mm' },
    L: { label: 'VIP Conference', price: 229, dimensionsMm: '105 × 70 × 3 mm' },
  },
  addons: [
    { id: 'Lanyard', name: 'Woven Neck Lanyard + Clip', price: 39, description: 'Black lanyard with swivel hook' },
  ],
  ControlsComponent: EventBadgeControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height } = SIZE_SPECS[sizeTier];
    const thick = 3.0;
    const r = 5;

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

    // Top lanyard slot cutout (20 x 4 mm pill)
    const slotW = 20, slotH = 4, sr = slotH / 2;
    const slotY = height / 2 - 7;
    const slot = new THREE.Path();
    slot.moveTo(-slotW / 2 + sr, slotY - sr);
    slot.lineTo(slotW / 2 - sr, slotY - sr);
    slot.absarc(slotW / 2 - sr, slotY, sr, -Math.PI / 2, Math.PI / 2, false);
    slot.lineTo(-slotW / 2 + sr, slotY + sr);
    slot.absarc(-slotW / 2 + sr, slotY, sr, Math.PI / 2, (Math.PI * 3) / 2, false);
    shape.holes.push(slot);

    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 32,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const badge = new THREE.Mesh(baseGeo, baseMat);
    badge.name = 'badge_plate';
    group.add(badge);

    const fontId = (params.font as string) ?? 'BoldRounded';
    const nameMesh = buildCadTextMesh(
      params.name || 'NAME',
      fontId,
      width - 14,
      height * 0.28,
      1.6,
      accentMat
    );
    nameMesh.position.set(0, thick - 0.2, -height * 0.04);
    nameMesh.name = 'attendee_name';
    group.add(nameMesh);

    if (params.org) {
      const orgMesh = buildCadTextMesh(
        params.org,
        fontId,
        width - 16,
        height * 0.16,
        1.4,
        accentMat
      );
      orgMesh.position.set(0, thick - 0.2, height * 0.24);
      orgMesh.name = 'attendee_org';
      group.add(orgMesh);
    }

    return group;
  },
};
