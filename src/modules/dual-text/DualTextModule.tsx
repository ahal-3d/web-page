import React, { useEffect } from 'react';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { ensureManifoldReady, getManifoldSync } from '../../utils/manifoldInit';
import { fontCharToPolygons, getVectorFontSync, loadVectorFont } from '../../utils/vectorFont';

type FillerSymbolId = 'heart' | 'butterfly' | 'star' | 'crown' | 'diamond' | 'flower';
type FillerPosition = 'end' | 'start' | 'both';

const FLIP_FONTS = [
  { id: 'HeavyBlock', label: 'Heavy Block', url: '/fonts/Anton-Regular.ttf' },
  { id: 'GeometricBold', label: 'Geometric Bold', url: '/fonts/Poppins-Black.ttf' },
  { id: 'RoundedBold', label: 'Rounded Bold', url: '/fonts/ArchivoBlack-Regular.ttf' },
  { id: 'SquareTech', label: 'Square Tech', url: '/fonts/ChakraPetch-Bold.ttf' },
];

const FILLER_SYMBOLS: { id: FillerSymbolId; label: string }[] = [
  { id: 'heart', label: 'Heart' },
  { id: 'butterfly', label: 'Butterfly' },
  { id: 'star', label: '5-Pt Star' },
  { id: 'crown', label: 'Crown' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'flower', label: 'Flower' },
];

const FILLER_POSITIONS: { id: FillerPosition; label: string }[] = [
  { id: 'both', label: 'Balanced' },
  { id: 'end', label: 'End' },
  { id: 'start', label: 'Start' },
];

const SIZE_SPECS: Record<SizeTier, { defaultHeight: number; cellSize: number }> = {
  S: { defaultHeight: 20, cellSize: 16 },
  M: { defaultHeight: 28, cellSize: 22 },
  L: { defaultHeight: 36, cellSize: 28 },
};

function signedArea(poly: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function ensureCCW(pts: [number, number][]): [number, number][][] {
  return [signedArea(pts) < 0 ? [...pts].reverse() : pts];
}

/**
 * Generates a single connected, bold, 3D-print-friendly 2D vector polygon
 * for each of the 6 gap-filler symbols (no Unicode emojis, no detached islands).
 */
function buildSymbolPolygons(symbol: FillerSymbolId): [number, number][][] {
  const pts: [number, number][] = [];

  if (symbol === 'heart') {
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y =
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t);
      pts.push([x, y]);
    }
    return ensureCCW(pts);
  }

  if (symbol === 'butterfly') {
    // Connected polar butterfly curve with sturdy central body
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const r = 10 + 7 * Math.cos(2 * t) - 3 * Math.cos(4 * t) + 2.5 * Math.sin(t);
      const x = r * Math.cos(t);
      const y = r * Math.sin(t);
      pts.push([x, y]);
    }
    return ensureCCW(pts);
  }

  if (symbol === 'star') {
    const rOuter = 20;
    const rInner = 9.5;
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 + Math.PI / 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
    return ensureCCW(pts);
  }

  if (symbol === 'crown') {
    return ensureCCW([
      [-18, -14],
      [18, -14],
      [20, 10],
      [10, -2],
      [0, 14],
      [-10, -2],
      [-20, 10],
    ]);
  }

  if (symbol === 'diamond') {
    return ensureCCW([
      [0, 22],
      [16, 0],
      [0, -22],
      [-16, 0],
    ]);
  }

  // flower: 6-petal connected rosette
  const steps = 60;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = 14 + 6 * Math.cos(6 * t);
    pts.push([Math.cos(t) * r, Math.sin(t) * r]);
  }
  return ensureCCW(pts);
}

interface Token {
  kind: 'char' | 'symbol';
  value: string;
}

function padWordTokens(
  word: string,
  targetLen: number,
  position: FillerPosition,
  symbol: FillerSymbolId
): Token[] {
  const chars: Token[] = word.split('').map((c) => ({ kind: 'char', value: c }));
  const diff = targetLen - chars.length;
  if (diff <= 0) return chars;

  const makeFiller = (n: number): Token[] =>
    Array.from({ length: n }, () => ({ kind: 'symbol', value: symbol }));

  if (position === 'start') {
    return [...makeFiller(diff), ...chars];
  }
  if (position === 'both') {
    const left = Math.floor(diff / 2);
    const right = diff - left;
    return [...makeFiller(left), ...chars, ...makeFiller(right)];
  }
  return [...chars, ...makeFiller(diff)];
}

function buildTokenManifold(
  m3d: ManifoldToplevel,
  token: Token,
  font: any,
  maxCellWidth: number,
  letterHeight: number,
  extrudeDepth: number
): Manifold {
  const { CrossSection, Manifold } = m3d;

  const rawPolys =
    token.kind === 'symbol'
      ? buildSymbolPolygons(token.value as FillerSymbolId)
      : fontCharToPolygons(font, token.value, 20);

  if (rawPolys.length === 0) {
    return Manifold.cube([maxCellWidth * 0.4, letterHeight, extrudeDepth], true);
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const ring of rawPolys) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const naturalW = Math.max(maxX - minX, 0.001);
  const naturalH = Math.max(maxY - minY, 0.001);

  const scaleY = letterHeight / naturalH;
  const minWidth = letterHeight * 0.22;
  const targetW = Math.max(minWidth, Math.min(maxCellWidth, naturalW * scaleY));
  const scaleX = targetW / naturalW;

  const scaledPolys = rawPolys.map((ring) =>
    ring.map(([x, y]) => [(x - cx) * scaleX, (y - cy) * scaleY] as [number, number])
  );

  const cs = new CrossSection(scaledPolys);
  const extruded = Manifold.extrude(cs, extrudeDepth, 0, 0, 1, true);
  cs.delete();
  return extruded;
}

function manifoldToThreeGeometry(manifold: Manifold): THREE.BufferGeometry {
  const mesh = manifold.getMesh();
  const numProp = mesh.numProp;
  const vertCount = mesh.vertProperties.length / numProp;

  let positions: Float32Array;
  if (numProp === 3) {
    positions = new Float32Array(mesh.vertProperties);
  } else {
    positions = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      positions[i * 3] = mesh.vertProperties[i * numProp];
      positions[i * 3 + 1] = mesh.vertProperties[i * numProp + 1];
      positions[i * 3 + 2] = mesh.vertProperties[i * numProp + 2];
    }
  }

  let geo: THREE.BufferGeometry = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  geo = toCreasedNormals(geo, Math.PI / 6);
  return geo;
}

const DualTextControls: React.FC<ModuleControlsProps> = ({ params, onChange, sizeTier }) => {
  const selectedFont = FLIP_FONTS.find((f) => f.id === (params.font ?? 'HeavyBlock')) ?? FLIP_FONTS[0];

  useEffect(() => {
    const tasks: Promise<any>[] = [];
    if (!getManifoldSync()) tasks.push(ensureManifoldReady());
    if (!getVectorFontSync(selectedFont.url)) tasks.push(loadVectorFont(selectedFont.url));
    if (tasks.length > 0) {
      Promise.all(tasks).then(() => {
        onChange({ ...params, _readyTick: (params._readyTick ?? 0) + 1 });
      });
    }
  }, [selectedFont.url]);

  const defaultH = SIZE_SPECS[sizeTier].defaultHeight;
  const w1 = ((params.word1 as string) ?? 'LOVE').trim();
  const w2 = ((params.word2 as string) ?? 'LIFE').trim();
  const hasLengthMismatch = w1.length !== w2.length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
            Word 1 (45° L)
          </label>
          <input
            type="text"
            maxLength={8}
            value={params.word1 ?? 'LOVE'}
            onChange={(e) => onChange({ ...params, word1: e.target.value.toUpperCase() })}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
            Word 2 (45° R)
          </label>
          <input
            type="text"
            maxLength={8}
            value={params.word2 ?? 'LIFE'}
            onChange={(e) => onChange({ ...params, word2: e.target.value.toUpperCase() })}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Gap-Filler Symbols for Uneven Word Lengths */}
      <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Gap-Filler Symbol
          </span>
          <span className="text-[10px] text-amber-400">
            {hasLengthMismatch
              ? `Padding +${Math.abs(w1.length - w2.length)} slot`
              : 'Active when lengths differ'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {FILLER_SYMBOLS.map((sym) => (
            <button
              key={sym.id}
              type="button"
              onClick={() => onChange({ ...params, fillerSymbol: sym.id })}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition ${
                (params.fillerSymbol ?? 'heart') === sym.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {sym.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Filler Position</label>
          <div className="grid grid-cols-3 gap-1.5">
            {FILLER_POSITIONS.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => onChange({ ...params, fillerPosition: pos.id })}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition ${
                  (params.fillerPosition ?? 'both') === pos.id
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Flip-Name Heavy Font
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {FLIP_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange({ ...params, font: f.id })}
              className={`px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition ${
                (params.font ?? 'HeavyBlock') === f.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5 pt-1 border-t border-slate-800">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Letter Height</span>
            <span className="font-mono text-amber-400">{params.letterHeight ?? defaultH} mm</span>
          </div>
          <input
            type="range"
            min={16}
            max={40}
            step={1}
            value={params.letterHeight ?? defaultH}
            onChange={(e) => onChange({ ...params, letterHeight: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Letter Spacing</span>
            <span className="font-mono text-amber-400">{(params.spacingFactor ?? 1.4).toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={1.1}
            max={1.8}
            step={0.05}
            value={params.spacingFactor ?? 1.4}
            onChange={(e) => onChange({ ...params, spacingFactor: parseFloat(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Base Margin</span>
            <span className="font-mono text-amber-400">{params.baseMargin ?? 12} mm</span>
          </div>
          <input
            type="range"
            min={6}
            max={20}
            step={1}
            value={params.baseMargin ?? 12}
            onChange={(e) => onChange({ ...params, baseMargin: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
      </div>
    </div>
  );
};

export const DualTextModule: ProductModule = {
  id: 'dual_text_illusion',
  name: 'Flip Name (Dual-Text)',
  tagline: 'True vector manifold-3d CSG intersection ambigram',
  category: 'Optical Illusions & Lighting',
  defaultParams: {
    word1: 'LOVE',
    word2: 'LIFE',
    font: 'HeavyBlock',
    fillerSymbol: 'heart',
    fillerPosition: 'both',
    spacingFactor: 1.4,
    baseMargin: 12,
  },
  sizeTiers: {
    S: { label: 'Desk Mini', price: 399, dimensionsMm: 'Auto-sized (~85 × 40 mm)' },
    M: { label: 'Standard', price: 549, dimensionsMm: 'Auto-sized (~125 × 52 mm)' },
    L: { label: 'Showpiece', price: 749, dimensionsMm: 'Auto-sized (~165 × 64 mm)' },
  },
  addons: [
    { id: 'GiftBox', name: 'Kraft Gift Box', price: 49, description: 'Padded presentation box' },
  ],
  ControlsComponent: DualTextControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const m3d = getManifoldSync();
    const fontObj = FLIP_FONTS.find((f) => f.id === (params.font ?? 'HeavyBlock')) ?? FLIP_FONTS[0];
    const font = getVectorFontSync(fontObj.url);

    if (!m3d || !font) {
      if (!m3d) ensureManifoldReady();
      if (!font) loadVectorFont(fontObj.url);
      return group;
    }

    const { Manifold } = m3d;
    const spec = SIZE_SPECS[sizeTier];
    const letterHeight = (params.letterHeight as number) ?? spec.defaultHeight;
    const maxCellWidth = spec.cellSize;
    const extrudeDepth = maxCellWidth * 2.5;
    const spacingFactor = (params.spacingFactor as number) ?? 1.4;
    const baseMargin = (params.baseMargin as number) ?? 12;
    const fillerSymbol = ((params.fillerSymbol as FillerSymbolId) ?? 'heart');
    const fillerPosition = ((params.fillerPosition as FillerPosition) ?? 'both');

    const w1 = ((params.word1 as string) || 'LOVE').toUpperCase().trim() || 'LOVE';
    const w2 = ((params.word2 as string) || 'LIFE').toUpperCase().trim() || 'LIFE';
    const maxLen = Math.max(w1.length, w2.length);

    const tokens1 = padWordTokens(w1, maxLen, fillerPosition, fillerSymbol);
    const tokens2 = padWordTokens(w2, maxLen, fillerPosition, fillerSymbol);

    const lettersGroup = new THREE.Group();
    lettersGroup.name = 'flip_letters';
    // Keep letter sizes untouched; clamp spacing only if total span would exceed the 256mm bed
    const MAX_BED_MM = 256;
    const rawSpacing = maxCellWidth * spacingFactor;
    const maxAllowedSpan = MAX_BED_MM - 8;
    const spacing =
      maxLen > 1 && (maxLen - 1) * rawSpacing + maxCellWidth > maxAllowedSpan
        ? Math.max(maxCellWidth * 0.9, (maxAllowedSpan - maxCellWidth) / (maxLen - 1))
        : rawSpacing;

    for (let i = 0; i < maxLen; i++) {
      const mA = buildTokenManifold(m3d, tokens1[i], font, maxCellWidth, letterHeight, extrudeDepth);
      const mBRaw = buildTokenManifold(m3d, tokens2[i], font, maxCellWidth, letterHeight * 1.02, extrudeDepth);
      const mB = mBRaw.rotate([0, 90, 0]);
      mBRaw.delete();

      const intersected = Manifold.intersection([mA, mB]);
      mA.delete();
      mB.delete();

      const geo = manifoldToThreeGeometry(intersected);
      intersected.delete();

      const mesh = new THREE.Mesh(geo, accentMat);
      mesh.rotation.y = -Math.PI / 4;
      mesh.position.set(i * spacing, 0, 0);
      mesh.name = `letter_${i}_${tokens1[i].value}_${tokens2[i].value}`;
      lettersGroup.add(mesh);
    }

    const box = new THREE.Box3().setFromObject(lettersGroup);
    const boxSize = new THREE.Vector3();
    const boxCenter = new THREE.Vector3();
    box.getSize(boxSize);
    box.getCenter(boxCenter);

    lettersGroup.position.set(
      -boxCenter.x,
      4.8 - box.min.y,
      -boxCenter.z
    );
    group.add(lettersGroup);

    const baseWidth = Math.min(MAX_BED_MM, Math.max(boxSize.x + baseMargin * 2, 40));
    const baseDepth = Math.min(MAX_BED_MM, Math.max(boxSize.z + baseMargin * 2, 30));
    const baseThickness = 5;

    const baseGeo = new THREE.BoxGeometry(baseWidth, baseThickness, baseDepth);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(0, baseThickness / 2, 0);
    baseMesh.name = 'standing_base';
    group.add(baseMesh);

    return group;
  },
};
