import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { height: number; baseW: number; baseD: number }> = {
  S: { height: 200, baseW: 90, baseD: 90 },
  M: { height: 230, baseW: 110, baseD: 110 },
  L: { height: 252, baseW: 130, baseD: 125 },
};

const HeadphoneStandControls: React.FC<ModuleControlsProps> = ({ params, onChange, sizeTier }) => {
  const defaultH = SIZE_SPECS[sizeTier].height;
  const standHeight = Number(params.standHeight ?? defaultH);
  const cradleWidth = Number(params.cradleWidth ?? 44);

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Base Gamer Tag / Name
        </label>
        <input
          type="text"
          maxLength={14}
          value={params.gamerTag ?? 'PLAYER 1'}
          onChange={(e) => onChange({ ...params, gamerTag: e.target.value.toUpperCase() })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Stand Height
          </label>
          <span className="text-xs font-mono text-amber-400">{standHeight} mm</span>
        </div>
        <input
          type="range"
          min={180}
          max={255}
          step={5}
          value={standHeight}
          onChange={(e) => onChange({ ...params, standHeight: Number(e.target.value) })}
          className="w-full accent-amber-500"
        />
      </div>

      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Headband Cradle Width
          </label>
          <span className="text-xs font-mono text-amber-400">{cradleWidth} mm</span>
        </div>
        <input
          type="range"
          min={32}
          max={64}
          step={2}
          value={cradleWidth}
          onChange={(e) => onChange({ ...params, cradleWidth: Number(e.target.value) })}
          className="w-full accent-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Font Style ({PRINT_SAFE_FONTS.length} options)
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

function createRoundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hd = d / 2;
  const cr = Math.min(r, hw * 0.45, hd * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hd);
  s.lineTo(hw - cr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  s.lineTo(hw, hd - cr);
  s.quadraticCurveTo(hw, hd, hw - cr, hd);
  s.lineTo(-hw + cr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  s.lineTo(-hw, -hd + cr);
  s.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  return s;
}

export const HeadphoneStandModule: ProductModule = {
  id: 'headphone_stand',
  name: 'Headphone Stand',
  tagline: 'Weighted desk stand with curved cradle & custom gamer tag',
  category: 'Tech & Accessories',
  supportsDarkRoom: false,
  sizeTiers: {
    S: { label: 'S', price: 399, dimensionsMm: '90 × 90 × 200 mm' },
    M: { label: 'M', price: 499, dimensionsMm: '110 × 110 × 230 mm' },
    L: { label: 'L', price: 599, dimensionsMm: '130 × 125 × 252 mm' },
  },
  addons: [
    { id: 'CableHook', name: 'Rear Cable Wrap Hook', price: 49, description: 'Coils headset/USB wire cleanly' },
  ],
  defaultParams: { gamerTag: 'PLAYER 1', font: 'SquareTech', standHeight: 230, cradleWidth: 44 },
  ControlsComponent: HeadphoneStandControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const spec = SIZE_SPECS[sizeTier];
    const standHeight = Math.max(180, Math.min(255, Number(params.standHeight ?? spec.height)));
    const cradleWidth = Math.max(32, Math.min(64, Number(params.cradleWidth ?? 44)));
    const { baseW, baseD } = spec;

    const baseThick = 7;
    const colZ = -baseD * 0.24;

    // 1. Rounded Base Tray sitting flush on Y = 0
    const baseShape = createRoundedRectShape(baseW, baseD, 12);
    const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: baseThick,
      bevelEnabled: false,
      curveSegments: 24,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, 0, 0);
    base.name = 'stand_base';
    group.add(base);

    // 2. Parametric Curved Headband Cradle (arc-band extruded along X, centered at X=0)
    const cradleOuterR = 38;
    const cradleThick = 7;
    const cradleInnerR = cradleOuterR - cradleThick;
    const halfSpan = Math.PI * 0.34; // ~61 deg each side
    const arcShape = new THREE.Shape();
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI / 2 - halfSpan + (2 * halfSpan * i) / steps;
      const x = Math.cos(a) * cradleOuterR;
      const y = Math.sin(a) * cradleOuterR;
      if (i === 0) arcShape.moveTo(x, y);
      else arcShape.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const a = Math.PI / 2 - halfSpan + (2 * halfSpan * i) / steps;
      const x = Math.cos(a) * cradleInnerR;
      const y = Math.sin(a) * cradleInnerR;
      arcShape.lineTo(x, y);
    }
    arcShape.closePath();

    const cradleGeo = new THREE.ExtrudeGeometry(arcShape, {
      depth: cradleWidth,
      bevelEnabled: false,
      curveSegments: 24,
    });
    // Rotate so arc lies in YZ plane and extrudes along X, centered at X = 0
    cradleGeo.rotateY(Math.PI / 2);
    cradleGeo.translate(-cradleWidth / 2, 0, 0);

    const cradleCenterY = standHeight - cradleOuterR;
    const cradle = new THREE.Mesh(cradleGeo, baseMat);
    cradle.position.set(0, cradleCenterY, colZ);
    cradle.name = 'headband_cradle';
    group.add(cradle);

    // 3. Vertical Column connecting Base (Y = baseThick - 0.5) directly into Cradle underside
    const cradleUndersideY = cradleCenterY + cradleInnerR + 1.5; // embed 1.5mm into cradle
    const colBottomY = baseThick - 0.5;
    const colH = Math.max(40, cradleUndersideY - colBottomY);
    const col = new THREE.Mesh(new THREE.BoxGeometry(24, colH, 14), baseMat);
    col.position.set(0, colBottomY + colH / 2, colZ);
    col.name = 'vertical_column';
    group.add(col);

    // 4. Base-to-Column Gusset for extra 3D-print strength
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), baseMat);
    gusset.position.set(0, baseThick + 5, colZ + 4);
    gusset.name = 'column_gusset';
    group.add(gusset);

    // 5. Raised Gamer Tag embedded 0.3mm into front half of base
    const textMesh = buildCadTextMesh(
      params.gamerTag || 'PLAYER 1',
      (params.font as string) ?? 'SquareTech',
      baseW - 18,
      baseD * 0.32,
      2.0,
      accentMat
    );
    textMesh.position.set(0, baseThick - 0.3, baseD * 0.24);
    textMesh.name = 'gamer_tag';
    group.add(textMesh);

    return group;
  },
};
