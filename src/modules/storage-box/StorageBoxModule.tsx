import React, { useEffect } from 'react';
import * as THREE from 'three';
import type { CrossSection as ManifoldCS, Manifold, ManifoldToplevel } from 'manifold-3d';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';
import { ensureManifoldReady, getManifoldSync } from '../../utils/manifoldInit';

type BoxShape = 'rectangle' | 'square' | 'circle' | 'hexagon' | 'heart';

const BOX_SHAPES: { id: BoxShape; label: string }[] = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'heart', label: 'Heart' },
];

const COMPARTMENT_COUNTS = [1, 2, 3, 4, 6, 8];

const SIZE_SPECS: Record<SizeTier, { width: number; depth: number; height: number }> = {
  S: { width: 70, depth: 56, height: 28 },
  M: { width: 96, depth: 72, height: 38 },
  L: { width: 120, depth: 88, height: 48 },
};

function signedArea2D(poly: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function makeBoxPolygon(shape: BoxShape, w: number, d: number): [number, number][] {
  const pts: [number, number][] = [];
  const hw = w / 2;
  const hd = d / 2;

  if (shape === 'circle') {
    const r = Math.min(w, d) / 2;
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  } else if (shape === 'hexagon') {
    const r = Math.min(w, d) / 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  } else if (shape === 'heart') {
    const side = Math.min(w, d);
    const scale = side / 32;
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3) * scale;
      const hy =
        (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2) *
        scale;
      pts.push([hx, hy]);
    }
  } else {
    const effHW = shape === 'square' ? Math.min(hw, hd) : hw;
    const effHD = shape === 'square' ? Math.min(hw, hd) : hd;
    const r = Math.min(6, Math.min(effHW, effHD) * 0.2);
    const pushArc = (cx: number, cy: number, a0: number, a1: number) => {
      for (let s = 0; s <= 8; s++) {
        const a = a0 + (a1 - a0) * (s / 8);
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    };
    pushArc(effHW - r, -effHD + r, -Math.PI / 2, 0);
    pushArc(effHW - r, effHD - r, 0, Math.PI / 2);
    pushArc(-effHW + r, effHD - r, Math.PI / 2, Math.PI);
    pushArc(-effHW + r, -effHD + r, Math.PI, Math.PI * 1.5);
  }

  return signedArea2D(pts) < 0 ? [...pts].reverse() : pts;
}

function manifoldToGeo(manifold: Manifold): THREE.BufferGeometry {
  const mesh = manifold.getMesh();
  const numProp = mesh.numProp;
  const count = mesh.vertProperties.length / numProp;
  let pos: Float32Array;
  if (numProp === 3) {
    pos = new Float32Array(mesh.vertProperties);
  } else {
    pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = mesh.vertProperties[i * numProp];
      pos[i * 3 + 1] = mesh.vertProperties[i * numProp + 1];
      pos[i * 3 + 2] = mesh.vertProperties[i * numProp + 2];
    }
  }
  let geo: THREE.BufferGeometry = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  geo.rotateX(-Math.PI / 2);
  geo = toCreasedNormals(geo, Math.PI / 6);
  return geo;
}

const StorageBoxControls: React.FC<ModuleControlsProps> = ({ params, onChange, sizeTier }) => {
  useEffect(() => {
    if (!getManifoldSync()) {
      ensureManifoldReady().then(() => {
        onChange({ ...params, _manifoldTick: (params._manifoldTick ?? 0) + 1 });
      });
    }
  }, []);

  const def = SIZE_SPECS[sizeTier];
  const width = (params.widthMm as number) ?? def.width;
  const depth = (params.depthMm as number) ?? def.depth;
  const height = (params.heightMm as number) ?? def.height;
  const compartments = (params.compartments as number) ?? 2;

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Container Shape (5 Styles)
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {BOX_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...params, shape: s.id })}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-center transition ${
                (params.shape ?? 'rectangle') === s.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Adjustable Box Size Sliders (max 180mm so box + lid fit side-by-side) */}
      <div className="space-y-2 pt-2 border-t border-slate-800">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Box Width</span>
            <span className="font-mono text-amber-400">{width} mm</span>
          </div>
          <input
            type="range"
            min={40}
            max={180}
            step={2}
            value={width}
            onChange={(e) => onChange({ ...params, widthMm: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Box Depth</span>
            <span className="font-mono text-amber-400">{depth} mm</span>
          </div>
          <input
            type="range"
            min={40}
            max={180}
            step={2}
            value={depth}
            onChange={(e) => onChange({ ...params, depthMm: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Box Height</span>
            <span className="font-mono text-amber-400">{height} mm</span>
          </div>
          <input
            type="range"
            min={18}
            max={120}
            step={2}
            value={height}
            onChange={(e) => onChange({ ...params, heightMm: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center mb-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Compartments (Separators)
          </label>
          <span className="text-[11px] font-mono text-amber-400">
            {compartments === 1 ? 'Open' : `${compartments} slots`}
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {COMPARTMENT_COUNTS.map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => onChange({ ...params, compartments: count })}
              className={`py-2 rounded-lg text-xs font-bold border transition ${
                compartments === count
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {count}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Lid Label / Monogram
        </label>
        <input
          type="text"
          maxLength={16}
          value={params.lidText ?? 'TREASURES'}
          onChange={(e) => onChange({ ...params, lidText: e.target.value })}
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
      <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 leading-relaxed">
        <strong>True Snap-Fit Engineered:</strong> Lid includes a <span className="font-mono">7 mm</span> telescoping inner skirt (<span className="font-mono">0.25 mm</span> clearance) + <span className="font-mono">0.35 mm</span> retention bead that clicks into the box&apos;s matching inner detent groove. Prints support-free.
      </div>
    </div>
  );
};

export const StorageBoxModule: ProductModule = {
  id: 'storage_box',
  name: 'Custom Snap-Fit Storage Box',
  tagline: '5 shapes with 1–8 compartments & matching monogram snap-fit lid',
  category: 'Functional & Storage',
  defaultParams: {
    shape: 'rectangle',
    compartments: 2,
    lidText: 'TREASURES',
    font: 'BoldRounded',
  },
  sizeTiers: {
    S: { label: 'Pocket / Ring Box', price: 299, dimensionsMm: '70 × 56 × 28 mm' },
    M: { label: 'Desk Organizer', price: 449, dimensionsMm: '96 × 72 × 38 mm' },
    L: { label: 'Card & Deck Box', price: 599, dimensionsMm: '120 × 88 × 48 mm' },
  },
  addons: [
    { id: 'FeltLiner', name: 'Velvet Base Liner', price: 59, description: 'Soft anti-scratch interior pad' },
  ],
  ControlsComponent: StorageBoxControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const m3d: ManifoldToplevel | null = getManifoldSync();
    if (!m3d) {
      ensureManifoldReady();
      return group;
    }

    const { CrossSection, Manifold } = m3d;
    const def = SIZE_SPECS[sizeTier];
    const width = Math.min(180, Math.max(40, (params.widthMm as number) ?? def.width));
    const depth = Math.min(180, Math.max(40, (params.depthMm as number) ?? def.depth));
    const height = Math.min(120, Math.max(18, (params.heightMm as number) ?? def.height));
    const shape: BoxShape = (params.shape as BoxShape) ?? 'rectangle';
    const compartments = (params.compartments as number) ?? 2;
    const wall = 2.8;
    const divThick = 1.8;
    const CLEARANCE = 0.25; // 0.25mm per side (0.5mm total) FDM snap-fit tolerance
    const BEAD_PROTRUSION = 0.35; // radial snap bead on lid skirt
    const SKIRT_HEIGHT = 7.0;
    const SKIRT_WALL = 2.0;

    const outerCs = new CrossSection([makeBoxPolygon(shape, width, depth)]);
    const innerCs = outerCs.offset(-wall, 'Round', 2, 16);
    const bounds = outerCs.bounds();
    const outerW = bounds.max[0] - bounds.min[0];
    const outerD = bounds.max[1] - bounds.min[1];
    const innerBounds = innerCs.bounds();
    const inW = innerBounds.max[0] - innerBounds.min[0];
    const inD = innerBounds.max[1] - innerBounds.min[1];

    // 1. Box Body + Bottom + Separators + Inner Snap-Fit Groove (placed on left side)
    const boxX = -(outerW * 0.5 + 8);
    const bottomManifold = Manifold.extrude(outerCs, wall, 0, 0, 1, false);
    const wallsCs = outerCs.subtract(innerCs);
    let wallsManifold = Manifold.extrude(wallsCs, height, 0, 0, 1, false);

    // Subtract matching inner detent groove near top rim (receives the lid's snap bead)
    const grooveOuterCs = innerCs.offset(0.45, 'Round', 2, 16);
    const grooveCs = grooveOuterCs.subtract(innerCs);
    grooveOuterCs.delete();
    const grooveManifold = Manifold.extrude(grooveCs, 2.2, 0, 0, 1, false).translate([
      0,
      0,
      height - 5.4,
    ]);
    grooveCs.delete();
    const groovedWalls = wallsManifold.subtract(grooveManifold);
    wallsManifold.delete();
    grooveManifold.delete();
    wallsManifold = groovedWalls;

    // Build separator bars clipped cleanly to innerCs (ZERO overhang on any shape!)
    let dividersCs: ManifoldCS | null = null;
    if (compartments > 1) {
      const bars: ManifoldCS[] = [];
      const addBar = (bar: ManifoldCS) => {
        bars.push(bar.intersect(innerCs));
        bar.delete();
      };

      if (shape === 'circle' || shape === 'hexagon') {
        // Radial pie-slice dividers
        const barLen = Math.max(inW, inD) * 0.65;
        for (let i = 0; i < compartments; i++) {
          const deg = (i / compartments) * 360;
          const spoke = CrossSection.square([barLen, divThick], false)
            .translate([0, -divThick / 2])
            .rotate(deg);
          addBar(spoke);
        }
      } else {
        // Grid dividers for rectangle, square, and heart
        const cols =
          compartments === 2
            ? 2
            : compartments === 3
            ? 3
            : compartments === 4
            ? 2
            : compartments === 6
            ? 3
            : 4;
        const rows = compartments >= 4 ? 2 : 1;

        for (let c = 1; c < cols; c++) {
          const x = innerBounds.min[0] + (inW * c) / cols;
          addBar(
            CrossSection.square([divThick, inD + 4], true).translate([
              x,
              (innerBounds.min[1] + innerBounds.max[1]) / 2,
            ])
          );
        }
        for (let r = 1; r < rows; r++) {
          const y = innerBounds.min[1] + (inD * r) / rows;
          addBar(
            CrossSection.square([inW + 4, divThick], true).translate([
              (innerBounds.min[0] + innerBounds.max[0]) / 2,
              y,
            ])
          );
        }
      }

      if (bars.length > 0) {
        let acc: ManifoldCS = bars[0];
        for (let i = 1; i < bars.length; i++) {
          const next: ManifoldCS = acc.add(bars[i]);
          acc.delete();
          bars[i].delete();
          acc = next;
        }
        dividersCs = acc;
      }
    }

    let boxSolid = bottomManifold.add(wallsManifold);
    bottomManifold.delete();
    wallsManifold.delete();
    wallsCs.delete();

    if (dividersCs) {
      const divH = Math.max(8, height * 0.84);
      const divManifold = Manifold.extrude(dividersCs, divH, 0, 0, 1, false);
      const next = boxSolid.add(divManifold);
      boxSolid.delete();
      divManifold.delete();
      dividersCs.delete();
      boxSolid = next;
    }

    const boxGeo = manifoldToGeo(boxSolid);
    boxSolid.delete();
    const boxMesh = new THREE.Mesh(boxGeo, baseMat);
    boxMesh.position.x = boxX;
    boxMesh.name = `storage_box_${shape}_${compartments}slot`;
    group.add(boxMesh);

    // 2. True Snap-Fit Lid (RIGHT-SIDE-UP: skirt + snap bead on UNDERSIDE, monogram on OUTER TOP!)
    const lidX = outerW * 0.5 + 8;
    const lidThick = 2.8;
    const lidCap = Manifold.extrude(outerCs, lidThick, 0, 0, 1, false).translate([
      0,
      0,
      SKIRT_HEIGHT,
    ]);

    // Telescoping inner skirt hanging BELOW the lid cap (z = 0..SKIRT_HEIGHT)
    const skirtOuterCs = innerCs.offset(-CLEARANCE, 'Round', 2, 16);
    const skirtInnerCs = skirtOuterCs.offset(-SKIRT_WALL, 'Round', 2, 16);
    const skirtRingCs = skirtOuterCs.subtract(skirtInnerCs);
    const skirtManifold = Manifold.extrude(skirtRingCs, SKIRT_HEIGHT, 0, 0, 1, false);

    // Outward snap-fit retention bead near bottom of skirt (clicks into box inner groove)
    const beadOuterCs = skirtOuterCs.offset(BEAD_PROTRUSION, 'Round', 2, 16);
    const beadRingCs = beadOuterCs.subtract(skirtInnerCs);
    const beadManifold = Manifold.extrude(beadRingCs, 1.8, 0, 0, 1, false).translate([
      0,
      0,
      1.8,
    ]);

    let lidSolid = lidCap.add(skirtManifold);
    lidCap.delete();
    skirtManifold.delete();
    const lidWithBead = lidSolid.add(beadManifold);
    lidSolid.delete();
    beadManifold.delete();
    lidSolid = lidWithBead;

    skirtOuterCs.delete();
    skirtInnerCs.delete();
    skirtRingCs.delete();
    beadOuterCs.delete();
    beadRingCs.delete();

    const lidGeo = manifoldToGeo(lidSolid);
    lidSolid.delete();

    const lidMesh = new THREE.Mesh(lidGeo, baseMat);
    lidMesh.position.x = lidX;
    lidMesh.name = `storage_lid_snapfit_${shape}`;
    group.add(lidMesh);

    // Raised monogram/label on the OUTER TOP face of the lid (pointing UP)
    const fontId = (params.font as string) ?? 'BoldRounded';
    const labelMaxW =
      shape === 'heart'
        ? Math.max(14, outerW * 0.56)
        : shape === 'circle' || shape === 'hexagon'
        ? Math.max(16, outerW * 0.68)
        : Math.max(16, outerW - 14);
    const lidLabel = buildCadTextMesh(
      params.lidText || 'BOX',
      fontId,
      labelMaxW,
      Math.max(10, outerD * 0.34),
      1.8,
      accentMat
    );
    lidLabel.position.set(lidX, SKIRT_HEIGHT + lidThick - 0.2, shape === 'heart' ? -outerD * 0.06 : 0);
    lidLabel.name = 'lid_monogram';
    group.add(lidLabel);

    innerCs.delete();
    outerCs.delete();

    return group;
  },
};
