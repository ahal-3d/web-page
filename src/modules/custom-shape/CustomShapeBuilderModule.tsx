import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import opentype from 'opentype.js';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh, registerCustomVectorFont } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';
import { ensureManifoldReady, getManifoldSync } from '../../utils/manifoldInit';
import {
  calculateCustomShapeQuote,
  checkFontPrintability,
} from '../../utils/fontPrintability';

type CustomShapeType =
  | 'rectangle'
  | 'square'
  | 'circle'
  | 'oval'
  | 'hexagon'
  | 'octagon'
  | 'triangle'
  | 'star'
  | 'heart'
  | 'diamond';

type HoleMode = 'none' | 'left' | 'top' | 'corners';

interface ExtraShapeConfig {
  enabled: boolean;
  shapeType: CustomShapeType;
  widthMm: number;
  heightMm: number;
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
}

const SHAPES: { id: CustomShapeType; label: string }[] = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' },
  { id: 'oval', label: 'Oval' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'star', label: '5-Pt Star' },
  { id: 'heart', label: 'Heart' },
  { id: 'diamond', label: 'Diamond' },
];

const HOLE_MODES: { id: HoleMode; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'left', label: 'Left' },
  { id: 'top', label: 'Top' },
  { id: 'corners', label: '4 Corners' },
];

const SIZE_DEFAULTS: Record<SizeTier, { width: number; height: number; thick: number }> = {
  S: { width: 70, height: 45, thick: 3.2 },
  M: { width: 110, height: 65, thick: 4.0 },
  L: { width: 160, height: 95, thick: 5.0 },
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

/**
 * Generates a CCW 2D polygon ring for any of the 10 basic shapes,
 * optionally translated and rotated in the XY plane.
 */
function makePolygonPoints(
  shapeType: CustomShapeType,
  w: number,
  h: number,
  offsetX = 0,
  offsetY = 0,
  rotationDeg = 0
): [number, number][] {
  const hw = w / 2;
  const hh = h / 2;
  const raw: [number, number][] = [];

  if (shapeType === 'circle') {
    const r = Math.min(w, h) / 2;
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      raw.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  } else if (shapeType === 'square') {
    const hs = Math.min(w, h) / 2;
    const r = Math.min(6, hs * 0.16);
    const pushArc = (cx: number, cy: number, a0: number, a1: number) => {
      for (let s = 0; s <= 8; s++) {
        const a = a0 + (a1 - a0) * (s / 8);
        raw.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    };
    pushArc(hs - r, -hs + r, -Math.PI / 2, 0);
    pushArc(hs - r, hs - r, 0, Math.PI / 2);
    pushArc(-hs + r, hs - r, Math.PI / 2, Math.PI);
    pushArc(-hs + r, -hs + r, Math.PI, Math.PI * 1.5);
  } else if (shapeType === 'oval') {
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      raw.push([Math.cos(a) * hw, Math.sin(a) * hh]);
    }
  } else if (shapeType === 'hexagon' || shapeType === 'octagon') {
    const sides = shapeType === 'hexagon' ? 6 : 8;
    const rot = shapeType === 'octagon' ? Math.PI / 8 : 0;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + rot;
      raw.push([Math.cos(a) * hw, Math.sin(a) * hh]);
    }
  } else if (shapeType === 'triangle') {
    raw.push([0, hh], [-hw, -hh], [hw, -hh]);
  } else if (shapeType === 'diamond') {
    raw.push([0, hh], [hw, 0], [0, -hh], [-hw, 0]);
  } else if (shapeType === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      const k = i % 2 === 0 ? 1 : 0.48;
      raw.push([Math.cos(a) * hw * k, Math.sin(a) * hh * k]);
    }
  } else if (shapeType === 'heart') {
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const x = (16 * Math.pow(Math.sin(t), 3) / 16) * hw;
      const y =
        ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2) /
          16) *
        hh;
      raw.push([x, y]);
    }
  } else {
    // rounded rectangle
    const r = Math.min(8, Math.min(w, h) * 0.18);
    const pushArc = (cx: number, cy: number, a0: number, a1: number) => {
      for (let s = 0; s <= 8; s++) {
        const a = a0 + (a1 - a0) * (s / 8);
        raw.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    };
    pushArc(hw - r, -hh + r, -Math.PI / 2, 0);
    pushArc(hw - r, hh - r, 0, Math.PI / 2);
    pushArc(-hw + r, hh - r, Math.PI / 2, Math.PI);
    pushArc(-hw + r, -hh + r, Math.PI, Math.PI * 1.5);
  }

  const oriented = signedArea2D(raw) < 0 ? [...raw].reverse() : raw;
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return oriented.map(([x, y]) => [
    x * cos - y * sin + offsetX,
    x * sin + y * cos + offsetY,
  ]);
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
  geo.rotateX(-Math.PI / 2);
  geo = toCreasedNormals(geo, Math.PI / 6);
  return geo;
}

const DEFAULT_SHAPE2: ExtraShapeConfig = {
  enabled: false,
  shapeType: 'circle',
  widthMm: 52,
  heightMm: 52,
  offsetX: 48,
  offsetY: 0,
  rotationDeg: 0,
};

const DEFAULT_SHAPE3: ExtraShapeConfig = {
  enabled: false,
  shapeType: 'heart',
  widthMm: 46,
  heightMm: 46,
  offsetX: -48,
  offsetY: 0,
  rotationDeg: 0,
};

const ExtraShapePanel: React.FC<{
  title: string;
  cfg: ExtraShapeConfig;
  onChange: (next: ExtraShapeConfig) => void;
}> = ({ title, cfg, onChange }) => (
  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
    <label className="flex items-center justify-between text-xs font-semibold text-slate-200 cursor-pointer">
      <span>{title}</span>
      <input
        type="checkbox"
        checked={cfg.enabled}
        onChange={(e) => onChange({ ...cfg, enabled: e.target.checked })}
        className="accent-amber-500 w-4 h-4"
      />
    </label>

    {cfg.enabled && (
      <div className="space-y-2 pt-1 border-t border-slate-800">
        <select
          value={cfg.shapeType}
          onChange={(e) => onChange({ ...cfg, shapeType: e.target.value as CustomShapeType })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
        >
          {SHAPES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div>
            <div className="flex justify-between text-slate-400">
              <span>W</span>
              <span className="font-mono text-amber-400">{cfg.widthMm}mm</span>
            </div>
            <input
              type="range"
              min={20}
              max={160}
              step={2}
              value={cfg.widthMm}
              onChange={(e) => onChange({ ...cfg, widthMm: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-slate-400">
              <span>H</span>
              <span className="font-mono text-amber-400">{cfg.heightMm}mm</span>
            </div>
            <input
              type="range"
              min={20}
              max={160}
              step={2}
              value={cfg.heightMm}
              onChange={(e) => onChange({ ...cfg, heightMm: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-slate-400">
              <span>Move X</span>
              <span className="font-mono text-amber-400">{cfg.offsetX}mm</span>
            </div>
            <input
              type="range"
              min={-95}
              max={95}
              step={2}
              value={cfg.offsetX}
              onChange={(e) => onChange({ ...cfg, offsetX: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-slate-400">
              <span>Move Y</span>
              <span className="font-mono text-amber-400">{cfg.offsetY}mm</span>
            </div>
            <input
              type="range"
              min={-95}
              max={95}
              step={2}
              value={cfg.offsetY}
              onChange={(e) => onChange({ ...cfg, offsetY: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500"
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Rotate</span>
            <span className="font-mono text-amber-400">{cfg.rotationDeg}°</span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            step={5}
            value={cfg.rotationDeg}
            onChange={(e) => onChange({ ...cfg, rotationDeg: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
      </div>
    )}
  </div>
);

const CustomShapeBuilderControls: React.FC<ModuleControlsProps> = ({ params, onChange, sizeTier }) => {
  const [fontStatus, setFontStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [svgName, setSvgName] = useState('');

  useEffect(() => {
    if (!getManifoldSync()) {
      ensureManifoldReady().then(() => {
        onChange({ ...params, _manifoldTick: (params._manifoldTick ?? 0) + 1 });
      });
    }
  }, []);

  const def = SIZE_DEFAULTS[sizeTier];
  const widthMm = (params.widthMm as number) ?? def.width;
  const heightMm = (params.heightMm as number) ?? def.height;
  const thicknessMm = (params.thicknessMm as number) ?? def.thick;
  const qty = (params.quantity as number) ?? 1;
  const hasBorder = Boolean(params.borderRim);
  const hasSvg = Boolean(params.svgContent);
  const shape2: ExtraShapeConfig = params.shape2 ?? DEFAULT_SHAPE2;
  const shape3: ExtraShapeConfig = params.shape3 ?? DEFAULT_SHAPE3;

  const extraArea =
    (shape2.enabled ? shape2.widthMm * shape2.heightMm : 0) +
    (shape3.enabled ? shape3.widthMm * shape3.heightMm : 0);
  const estW = Math.min(240, Math.round(Math.sqrt(widthMm * heightMm + extraArea * 0.6)));
  const quote = calculateCustomShapeQuote(estW, heightMm, thicknessMm, qty, hasBorder, hasSvg);

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = opentype.parse(buffer);
      const targetTextH = Math.min(heightMm * 0.45, 22);
      const check = checkFontPrintability(parsed, targetTextH, 0.8);

      if (!check.printable) {
        setFontStatus({ ok: false, msg: check.reason });
        return;
      }

      const fontName = parsed.names.fontFamily?.en || file.name;
      const customId = `custom://${fontName}_${Date.now()}`;
      registerCustomVectorFont(customId, parsed);
      setFontStatus({ ok: true, msg: `${fontName}: ${check.reason}` });
      onChange({ ...params, font: customId, customFontName: fontName });
    } catch {
      setFontStatus({ ok: false, msg: 'Invalid .ttf / .otf font file.' });
    }
  };

  const handleSvgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSvgName(file.name);
      onChange({ ...params, svgContent: reader.result as string });
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      {/* 1. Primary Shape */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Shape 1 (Primary Base)
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...params, shapeType: s.id })}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition ${
                (params.shapeType ?? 'rectangle') === s.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Exact Size Sliders */}
      <div className="space-y-2 pt-2 border-t border-slate-800">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Shape 1 Width</span>
            <span className="font-mono text-amber-400">{widthMm} mm</span>
          </div>
          <input
            type="range"
            min={30}
            max={240}
            step={2}
            value={widthMm}
            onChange={(e) => onChange({ ...params, widthMm: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Shape 1 Height</span>
            <span className="font-mono text-amber-400">{heightMm} mm</span>
          </div>
          <input
            type="range"
            min={20}
            max={240}
            step={2}
            value={heightMm}
            onChange={(e) => onChange({ ...params, heightMm: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Shared Height (Thickness)</span>
            <span className="font-mono text-amber-400">{thicknessMm.toFixed(1)} mm</span>
          </div>
          <input
            type="range"
            min={2.0}
            max={10.0}
            step={0.5}
            value={thicknessMm}
            onChange={(e) => onChange({ ...params, thicknessMm: parseFloat(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>
      </div>

      {/* 2. Mix 2 or 3 Shapes Together (Merged into ONE Single Solid Geometry!) */}
      <div className="space-y-2 pt-2 border-t border-slate-800">
        <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
          Mix Shapes (Fused into 1 Solid Mesh)
        </div>
        <ExtraShapePanel
          title="Add Shape 2 (Union)"
          cfg={shape2}
          onChange={(next) => onChange({ ...params, shape2: next })}
        />
        <ExtraShapePanel
          title="Add Shape 3 (Union)"
          cfg={shape3}
          onChange={(next) => onChange({ ...params, shape3: next })}
        />
      </div>

      {/* 3. Custom Text + Move / Scale / Rotate within bounds */}
      <div className="space-y-3 pt-2 border-t border-slate-800">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
            Custom Text
          </label>
          <input
            type="text"
            maxLength={22}
            value={params.text ?? 'CUSTOM'}
            onChange={(e) => onChange({ ...params, text: e.target.value })}
            placeholder="Leave blank for shape/logo only"
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {/* Movable Text Controls */}
        <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-300">
              Move, Resize &amp; Rotate Text
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...params,
                  textOffsetX: 0,
                  textOffsetZ: 0,
                  textScale: 0.72,
                  textRotationDeg: 0,
                })
              }
              className="text-[10px] text-slate-400 hover:text-white underline"
            >
              Center Text
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <div className="flex justify-between text-slate-400">
                <span>Text X</span>
                <span className="font-mono text-amber-400">{params.textOffsetX ?? 0} mm</span>
              </div>
              <input
                type="range"
                min={-60}
                max={60}
                step={1}
                value={params.textOffsetX ?? 0}
                onChange={(e) => onChange({ ...params, textOffsetX: parseInt(e.target.value, 10) })}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-400">
                <span>Text Y</span>
                <span className="font-mono text-amber-400">{params.textOffsetZ ?? 0} mm</span>
              </div>
              <input
                type="range"
                min={-60}
                max={60}
                step={1}
                value={params.textOffsetZ ?? 0}
                onChange={(e) => onChange({ ...params, textOffsetZ: parseInt(e.target.value, 10) })}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-400">
                <span>Text Size</span>
                <span className="font-mono text-amber-400">
                  {Math.round(((params.textScale as number) ?? 0.72) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={1.0}
                step={0.05}
                value={(params.textScale as number) ?? 0.72}
                onChange={(e) => onChange({ ...params, textScale: parseFloat(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-400">
                <span>Rotate</span>
                <span className="font-mono text-amber-400">{params.textRotationDeg ?? 0}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={params.textRotationDeg ?? 0}
                onChange={(e) =>
                  onChange({ ...params, textRotationDeg: parseInt(e.target.value, 10) })
                }
                className="w-full accent-amber-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {PRINT_SAFE_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange({ ...params, font: f.id, customFontName: undefined })}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-left transition ${
                (params.font ?? 'BoldRounded') === f.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-300">
            Upload Custom Font (.ttf / .otf — Auto Printability Check)
          </label>
          <input
            type="file"
            accept=".ttf,.otf"
            onChange={handleFontUpload}
            className="block w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
          />
          {fontStatus && (
            <p
              className={`text-[11px] leading-snug ${
                fontStatus.ok ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {fontStatus.msg}
            </p>
          )}
        </div>
      </div>

      {/* 4. Extras: Hole, Border Rim, SVG Logo */}
      <div className="space-y-3 pt-2 border-t border-slate-800">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Keyring / Mounting Hole
          </label>
          <div className="grid grid-cols-4 gap-1">
            {HOLE_MODES.map((hm) => (
              <button
                key={hm.id}
                type="button"
                onClick={() => onChange({ ...params, holeMode: hm.id })}
                className={`px-1.5 py-1.5 rounded-lg text-[10px] font-medium border transition ${
                  (params.holeMode ?? 'none') === hm.id
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {hm.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
          <span>Raised Outer Border Rim (Follows Merged Silhouette)</span>
          <input
            type="checkbox"
            checked={hasBorder}
            onChange={(e) => onChange({ ...params, borderRim: e.target.checked })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>

        <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-slate-300">
              Upload SVG Logo / Silhouette (Optional)
            </label>
            {hasSvg && (
              <button
                type="button"
                onClick={() => {
                  setSvgName('');
                  onChange({ ...params, svgContent: undefined });
                }}
                className="text-[10px] text-rose-400 hover:underline"
              >
                Remove
              </button>
            )}
          </div>
          <input
            type="file"
            accept=".svg"
            onChange={handleSvgUpload}
            className="block w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
          />
          {svgName && <p className="text-[11px] text-emerald-400">Loaded SVG: {svgName}</p>}
        </div>
      </div>

      {/* 5. Live Single-Piece & Bulk Quotation Estimator */}
      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-amber-300">Instant Quote Estimator</span>
          <span className="text-[10px] text-slate-300">{quote.tierLabel}</span>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-300 shrink-0">Quantity:</label>
          <input
            type="number"
            min={1}
            max={500}
            value={qty}
            onChange={(e) =>
              onChange({ ...params, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })
            }
            className="w-20 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-white font-mono"
          />
          <span className="text-[11px] text-slate-400">~{quote.estGramsEach}g PLA / pc</span>
        </div>

        <div className="flex items-center justify-between text-xs pt-1 border-t border-amber-500/20">
          <span className="text-slate-300">
            ₹{quote.unitPrice}/pc{' '}
            {quote.discountPct > 0 && (
              <span className="text-emerald-400 font-semibold">(-{quote.discountPct}% bulk)</span>
            )}
          </span>
          <span className="text-sm font-black text-white">Est. ₹{quote.totalPrice}</span>
        </div>
        <p className="text-[10px] text-slate-400 leading-snug">
          Merged shapes export from Admin as <strong className="text-slate-200">one single watertight geometry</strong>.
        </p>
      </div>
    </div>
  );
};

export const CustomShapeBuilderModule: ProductModule = {
  id: 'custom_shape_builder',
  name: 'Custom Shape Builder',
  tagline: 'Mix up to 3 fused shapes, movable text, print-safe fonts & quotes',
  category: 'Custom & Bulk',
  defaultParams: {
    shapeType: 'rectangle',
    widthMm: 110,
    heightMm: 65,
    thicknessMm: 4.0,
    text: 'CUSTOM',
    font: 'BoldRounded',
    textOffsetX: 0,
    textOffsetZ: 0,
    textScale: 0.72,
    textRotationDeg: 0,
    holeMode: 'none',
    borderRim: true,
    quantity: 1,
    shape2: DEFAULT_SHAPE2,
    shape3: DEFAULT_SHAPE3,
  },
  sizeTiers: {
    S: { label: 'Small Base', price: 149, dimensionsMm: 'Custom up to 240 mm' },
    M: { label: 'Medium Base', price: 249, dimensionsMm: 'Custom up to 240 mm' },
    L: { label: 'Large Base', price: 399, dimensionsMm: 'Custom up to 240 mm' },
  },
  addons: [
    { id: 'PETGUpgrade', name: 'Outdoor PETG Material', price: 59, description: 'UV & heat-resistant filament' },
    { id: 'GiftPack', name: 'Individual Gift Pouches', price: 29, description: 'Clean presentation packaging' },
  ],
  ControlsComponent: CustomShapeBuilderControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const def = SIZE_DEFAULTS[sizeTier];
    const shapeType: CustomShapeType = (params.shapeType as CustomShapeType) ?? 'rectangle';
    const w = Math.min(240, Math.max(30, (params.widthMm as number) ?? def.width));
    const h = Math.min(240, Math.max(20, (params.heightMm as number) ?? def.height));
    const thick = Math.min(10, Math.max(2, (params.thicknessMm as number) ?? def.thick));
    const holeMode: HoleMode = (params.holeMode as HoleMode) ?? 'none';
    const shape2: ExtraShapeConfig = params.shape2 ?? DEFAULT_SHAPE2;
    const shape3: ExtraShapeConfig = params.shape3 ?? DEFAULT_SHAPE3;

    const m3d: ManifoldToplevel | null = getManifoldSync();
    if (!m3d) {
      ensureManifoldReady();
      return group;
    }

    const { CrossSection, Manifold } = m3d;

    // 1. Build Shape 1 + optional Shape 2 + optional Shape 3 and Boolean UNION in 2D
    let mergedCs = new CrossSection([makePolygonPoints(shapeType, w, h, 0, 0, 0)]);

    if (shape2.enabled) {
      const cs2 = new CrossSection([
        makePolygonPoints(
          shape2.shapeType,
          shape2.widthMm,
          shape2.heightMm,
          shape2.offsetX,
          shape2.offsetY,
          shape2.rotationDeg
        ),
      ]);
      const next = mergedCs.add(cs2);
      mergedCs.delete();
      cs2.delete();
      mergedCs = next;
    }

    if (shape3.enabled) {
      const cs3 = new CrossSection([
        makePolygonPoints(
          shape3.shapeType,
          shape3.widthMm,
          shape3.heightMm,
          shape3.offsetX,
          shape3.offsetY,
          shape3.rotationDeg
        ),
      ]);
      const next = mergedCs.add(cs3);
      mergedCs.delete();
      cs3.delete();
      mergedCs = next;
    }

    // Compute exact merged bounding box for clamping text & placing holes
    const bounds = mergedCs.bounds();
    const minX = bounds.min[0];
    const maxX = bounds.max[0];
    const minY = bounds.min[1];
    const maxY = bounds.max[1];
    const totalW = Math.max(10, maxX - minX);
    const totalH = Math.max(10, maxY - minY);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    // 2. Subtract keyring / mounting holes directly inside the unified CrossSection
    const holeR = 2.6;
    const subtractHole = (hx: number, hy: number) => {
      const holeCs = CrossSection.circle(holeR, 32).translate([hx, hy]);
      const next = mergedCs.subtract(holeCs);
      mergedCs.delete();
      holeCs.delete();
      mergedCs = next;
    };

    if (holeMode === 'left') {
      subtractHole(minX + 7, centerY);
    } else if (holeMode === 'top') {
      subtractHole(centerX, maxY - 7);
    } else if (holeMode === 'corners') {
      const ix = w * 0.36;
      const iy = h * 0.34;
      subtractHole(-ix, -iy);
      subtractHole(ix, -iy);
      subtractHole(ix, iy);
      subtractHole(-ix, iy);
    }

    // 3. Extrude the unified CrossSection into ONE single watertight solid geometry!
    const baseManifold = Manifold.extrude(mergedCs, thick, 0, 0, 1, false);
    const baseGeo = manifoldToThreeGeometry(baseManifold);
    baseManifold.delete();

    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.name = 'custom_merged_solid_base';
    group.add(baseMesh);

    // Compute exact safe interior region (inside border rim & margin) for guaranteed text fit
    let safeCs = mergedCs;
    let ownsSafeCs = false;
    try {
      const inset = params.borderRim ? -5.0 : -2.5;
      const offsetCs = mergedCs.offset(inset, 'Round', 2, 16);
      if (offsetCs.area() > 20) {
        safeCs = offsetCs;
        ownsSafeCs = true;
      } else {
        offsetCs.delete();
      }
    } catch {
      // fall back to mergedCs
    }

    // 4. Optional Raised Outer Border Rim following the exact MERGED silhouette!
    if (params.borderRim) {
      try {
        const innerCs = mergedCs.offset(-3.0, 'Round', 2, 16);
        const rimCs = mergedCs.subtract(innerCs);
        innerCs.delete();
        if (rimCs.area() > 1) {
          const rimManifold = Manifold.extrude(rimCs, 1.6, 0, 0, 1, false);
          const rimGeo = manifoldToThreeGeometry(rimManifold);
          rimManifold.delete();
          const rimMesh = new THREE.Mesh(rimGeo, accentMat);
          rimMesh.position.y = thick - 0.2;
          rimMesh.name = 'custom_merged_border_rim';
          group.add(rimMesh);
        }
        rimCs.delete();
      } catch {
        // skip rim if offset collapses thin feature
      }
    }

    // 5. Optional SVG Logo / Silhouette on top
    if (params.svgContent) {
      try {
        const loader = new SVGLoader();
        const svgData = loader.parse(params.svgContent as string);
        const svgShapes: THREE.Shape[] = [];
        for (const p of svgData.paths) {
          svgShapes.push(...SVGLoader.createShapes(p));
        }
        if (svgShapes.length > 0) {
          const svgGeo = new THREE.ExtrudeGeometry(svgShapes, {
            depth: 1.8,
            bevelEnabled: false,
            curveSegments: 16,
          });
          svgGeo.computeBoundingBox();
          const sbb = svgGeo.boundingBox!;
          const sSize = new THREE.Vector3();
          const sCenter = new THREE.Vector3();
          sbb.getSize(sSize);
          sbb.getCenter(sCenter);

          const hasText = Boolean((params.text as string)?.trim());
          const sScale = Math.min(
            (totalW * (hasText ? 0.28 : 0.6)) / Math.max(sSize.x, 0.001),
            (totalH * (hasText ? 0.36 : 0.6)) / Math.max(sSize.y, 0.001)
          );
          svgGeo.translate(-sCenter.x, -sCenter.y, 0);
          svgGeo.scale(sScale, -sScale, 1);
          svgGeo.rotateX(-Math.PI / 2);
          svgGeo.translate(centerX, thick - 0.2, -(centerY + (hasText ? totalH * 0.16 : 0)));

          const svgMesh = new THREE.Mesh(svgGeo, accentMat);
          svgMesh.name = 'custom_svg_logo';
          group.add(svgMesh);
        }
      } catch {
        // ignore invalid SVG
      }
    }

    // 6. Movable, Resizable & Rotatable CAD Text — GUARANTEED to fit inside ANY shape!
    const textVal = (params.text as string) ?? '';
    if (textVal.trim().length > 0) {
      const textScale = Math.min(1.0, Math.max(0.25, (params.textScale as number) ?? 0.72));
      const textRotDeg = (params.textRotationDeg as number) ?? 0;
      const textRotRad = (textRotDeg * Math.PI) / 180;
      const textMesh = buildCadTextMesh(
        textVal,
        params.font as string,
        totalW * textScale,
        totalH * textScale * 0.65,
        2.0,
        accentMat
      );

      // Measure actual unscaled text footprint in XZ
      textMesh.geometry.computeBoundingBox();
      const tbb = textMesh.geometry.boundingBox!;
      const textW = Math.max(1, tbb.max.x - tbb.min.x);
      const textH = Math.max(1, tbb.max.z - tbb.min.z);

      // Clamp X and Z offset strictly within merged shape bounds
      const pad = 6;
      const rawOffX = (params.textOffsetX as number) ?? 0;
      const rawOffZ = (params.textOffsetZ as number) ?? 0;
      const clampedX = Math.max(minX + pad, Math.min(maxX - pad, centerX + rawOffX));
      const clampedZ = Math.max(-maxY + pad, Math.min(-minY - pad, -centerY + rawOffZ));
      // Corresponding 2D CrossSection Y coordinate (rotateX(-PI/2) maps 2D Y -> -3D Z)
      const csY = -clampedZ;

      // Exact containment test against safeCs using CrossSection.subtract:
      // shrinks text proportionally ONLY if any corner overhangs the shape or border rim!
      const rectFits = (s: number) => {
        const rect = CrossSection.square([textW * s, textH * s], true)
          .rotate(textRotDeg)
          .translate([clampedX, csY]);
        const outside = rect.subtract(safeCs);
        const outsideArea = outside.area();
        rect.delete();
        outside.delete();
        return outsideArea < 0.5;
      };

      let fitScale = 1.0;
      if (!rectFits(1.0)) {
        let lo = 0.15;
        let hi = 1.0;
        for (let iter = 0; iter < 10; iter++) {
          const mid = (lo + hi) * 0.5;
          if (rectFits(mid)) lo = mid;
          else hi = mid;
        }
        fitScale = Math.max(0.15, lo * 0.96); // 4% extra breathing room
      }

      if (fitScale < 0.999) {
        textMesh.geometry.scale(fitScale, 1, fitScale);
      }

      textMesh.position.set(clampedX, thick - 0.2, clampedZ);
      textMesh.rotation.y = textRotRad;
      textMesh.name = 'custom_text';
      group.add(textMesh);
    }

    if (ownsSafeCs) safeCs.delete();
    mergedCs.delete();

    return group;
  },
};
