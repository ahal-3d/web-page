import React, { useState } from 'react';
import * as THREE from 'three';
import opentype from 'opentype.js';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh, registerCustomVectorFont } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const PRESET_FONTS = PRINT_SAFE_FONTS;

type KeychainShape = 'capsule' | 'rectangle' | 'hexagon' | 'heart' | 'cloud' | 'bone';

const KEYCHAIN_SHAPES: { id: KeychainShape; label: string }[] = [
  { id: 'capsule', label: 'Capsule / Pill' },
  { id: 'rectangle', label: 'Modern Rect' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'heart', label: 'Heart' },
  { id: 'cloud', label: 'Cloud / Wave' },
  { id: 'bone', label: 'Bone Tag' },
];

const SIZE_SPECS: Record<SizeTier, { width: number; height: number; maxChars: number }> = {
  S: { width: 58, height: 22, maxChars: 8 },
  M: { width: 76, height: 26, maxChars: 12 },
  L: { width: 94, height: 30, maxChars: 16 },
};

const KeychainControls: React.FC<ModuleControlsProps> = ({ params, onChange, sizeTier }) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [fontError, setFontError] = useState('');
  const maxChars = SIZE_SPECS[sizeTier].maxChars;

  const handleTextChange = (val: string) => {
    onChange({ ...params, text: val.slice(0, maxChars) });
  };

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = opentype.parse(buffer);
      const fontName = parsed.names.fontFamily?.en || file.name;
      const customId = `custom://${fontName}_${Date.now()}`;
      registerCustomVectorFont(customId, parsed);
      setFontError('');
      onChange({ ...params, font: customId, customFontName: fontName });
    } catch {
      setFontError('Could not parse .ttf/.otf file. Try another font.');
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="flex justify-between items-center mb-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Name / Text
          </label>
          <span className="text-xs text-slate-400">
            {(params.text || '').length}/{maxChars} chars
          </span>
        </div>
        <input
          type="text"
          value={params.text ?? ''}
          onChange={(e) => handleTextChange(e.target.value)}
          maxLength={maxChars}
          placeholder="Enter name..."
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Keychain Base Shape (6 Styles)
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {KEYCHAIN_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...params, baseShape: s.id })}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-center transition ${
                (params.baseShape ?? 'capsule') === s.id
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
          3D-Print-Tested Font
        </label>
        <div className="grid grid-cols-2 gap-2">
          {PRESET_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange({ ...params, font: f.id, customFontName: undefined })}
              className={`px-3 py-2 rounded-lg text-xs font-medium border text-left transition ${
                params.font === f.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="text-xs text-slate-300">Raised Text Height</span>
        <span className="text-xs font-mono text-amber-400">{params.textHeight ?? 2.0} mm</span>
      </div>
      <input
        type="range"
        min={1.2}
        max={3.5}
        step={0.2}
        value={params.textHeight ?? 2.0}
        onChange={(e) => onChange({ ...params, textHeight: parseFloat(e.target.value) })}
        className="w-full accent-amber-500"
      />

      <div className="border-t border-slate-800 pt-3">
        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="text-xs text-slate-400 hover:text-amber-400 underline"
        >
          {showAdvanced ? 'Hide Advanced Font Upload' : 'Advanced: Upload Custom Font (.ttf / .otf)'}
        </button>

        {showAdvanced && (
          <div className="mt-2 p-3 rounded-lg bg-slate-900/90 border border-slate-800 space-y-2">
            <p className="text-[11px] text-amber-300/90 leading-relaxed">
              Printability note: Thin cursive or hairline fonts often fail on a 0.4 mm nozzle. Bold sans-serif fonts work best.
            </p>
            <input
              type="file"
              accept=".ttf,.otf"
              onChange={handleFontUpload}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
            />
            {params.customFontName && (
              <p className="text-xs text-emerald-400">Loaded: {params.customFontName}</p>
            )}
            {fontError && <p className="text-xs text-rose-400">{fontError}</p>}
          </div>
        )}
      </div>
    </div>
  );
};

export const KeychainModule: ProductModule = {
  id: 'keychain_flexi',
  name: 'Custom Name Keychain',
  tagline: 'Dual-color raised nameplate with reinforced keyring loop',
  category: 'Gifts & Keepsakes',
  defaultParams: {
    text: 'Aarav',
    font: 'BoldRounded',
    baseShape: 'capsule',
    textHeight: 2.0,
  },
  sizeTiers: {
    S: { label: 'Small (8 chars)', price: 149, maxChars: 8, dimensionsMm: '58 × 22 × 5 mm' },
    M: { label: 'Medium (12 chars)', price: 199, maxChars: 12, dimensionsMm: '76 × 26 × 5 mm' },
    L: { label: 'Large (16 chars)', price: 249, maxChars: 16, dimensionsMm: '94 × 30 × 5 mm' },
  },
  addons: [
    { id: 'GiftBox', name: 'Kraft Gift Box', price: 49, description: 'Ready-to-gift box with foam insert' },
    { id: 'MetalRing', name: 'Heavy-Duty Split Ring', price: 29, description: 'Pre-installed stainless keyring' },
  ],
  ControlsComponent: KeychainControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const spec = SIZE_SPECS[sizeTier];
    const baseThickness = 3.2;
    const textHeight = params.textHeight ?? 2.0;
    const baseShape: KeychainShape = (params.baseShape as KeychainShape) ?? 'capsule';

    const w = spec.width;
    const h = spec.height;
    const tabExtend = 6;
    const shape = new THREE.Shape();
    let holeX = -w / 2 + h / 2 - tabExtend - 1;
    let holeY = 0;
    let textShiftX = 2;
    let textShiftZ = 0;
    let textMaxW = w - 16;
    let textMaxH = h - 8;

    if (baseShape === 'rectangle') {
      const r = 4;
      const left = -w / 2 - tabExtend;
      const right = w / 2;
      shape.moveTo(left + r, -h / 2);
      shape.lineTo(right - r, -h / 2);
      shape.absarc(right - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
      shape.lineTo(right, h / 2 - r);
      shape.absarc(right - r, h / 2 - r, r, 0, Math.PI / 2, false);
      shape.lineTo(left + r, h / 2);
      shape.absarc(left + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
      shape.lineTo(left, -h / 2 + r);
      shape.absarc(left + r, -h / 2 + r, r, Math.PI, (Math.PI * 3) / 2, false);
      holeX = left + 6;
      textShiftX = 3;
    } else if (baseShape === 'hexagon') {
      const left = -w / 2 - tabExtend;
      const right = w / 2;
      const cut = h * 0.36;
      shape.moveTo(left + cut, -h / 2);
      shape.lineTo(right - cut, -h / 2);
      shape.lineTo(right, 0);
      shape.lineTo(right - cut, h / 2);
      shape.lineTo(left + cut, h / 2);
      shape.lineTo(left, 0);
      shape.closePath();
      holeX = left + cut * 0.9;
      textShiftX = 3;
      textMaxW = w - 20;
    } else if (baseShape === 'heart') {
      const scaleX = (w * 0.62) / 16;
      const scaleY = (h * 0.92) / 15;
      const steps = 64;
      for (let i = 0; i < steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3) * scaleX;
        const hy =
          (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) *
          scaleY;
        if (i === 0) shape.moveTo(hx, hy);
        else shape.lineTo(hx, hy);
      }
      shape.closePath();
      holeX = -w * 0.23;
      holeY = h * 0.56;
      textShiftX = 0;
      textShiftZ = h * 0.08;
      textMaxW = w * 0.72;
      textMaxH = h * 0.52;
    } else if (baseShape === 'cloud') {
      // True puffy cloud outline using smooth union envelope of rounded circles (zero sharp spikes)
      const cxOff = -tabExtend * 0.4;
      const circles = [
        { x: cxOff - w * 0.42, y: 0, r: h * 0.42 }, // left end lobe
        { x: cxOff + w * 0.42, y: 0, r: h * 0.42 }, // right end lobe
        { x: cxOff - w * 0.2, y: h * 0.14, r: h * 0.46 },
        { x: cxOff + w * 0.2, y: h * 0.14, r: h * 0.46 },
        { x: cxOff, y: h * 0.16, r: h * 0.48 },
        { x: cxOff - w * 0.2, y: -h * 0.14, r: h * 0.44 },
        { x: cxOff + w * 0.2, y: -h * 0.14, r: h * 0.44 },
        { x: cxOff, y: -h * 0.16, r: h * 0.46 },
      ];
      const steps = 160;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        let bestT = 0;
        for (const c of circles) {
          const b = 2 * (cxOff * dx - c.x * dx - c.y * dy);
          const cc = (cxOff - c.x) ** 2 + c.y ** 2 - c.r ** 2;
          const disc = b * b - 4 * cc;
          if (disc >= 0) {
            const tHit = (-b + Math.sqrt(disc)) / 2;
            if (tHit > bestT) bestT = tHit;
          }
        }
        const px = cxOff + dx * bestT;
        const py = dy * bestT;
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      shape.closePath();
      holeX = cxOff - w * 0.42 - h * 0.1;
      holeY = 0;
      textShiftX = 2.5;
      textMaxW = w - 20;
      textMaxH = h * 0.62;
    } else if (baseShape === 'bone') {
      // Exact outward-bulging CCW dog-bone built with explicit angle loops (zero inverted arcs)
      const midW = w * 0.40;
      const barH = h * 0.34;
      const lobeR = h * 0.30;
      const lobeX = midW + lobeR * 0.58;
      const lobeY = barH * 0.72;
      const pts: [number, number][] = [];
      const pushArc = (cx: number, cy: number, r: number, a0: number, a1: number, segs = 20) => {
        for (let s = 0; s <= segs; s++) {
          const a = a0 + (a1 - a0) * (s / segs);
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
      };
      // Right-bottom lobe (CCW around +lobeX, -lobeY)
      pushArc(lobeX, -lobeY, lobeR, -Math.PI * 0.85, Math.PI * 0.32);
      // Right-top lobe (CCW around +lobeX, +lobeY)
      pushArc(lobeX, lobeY, lobeR, -Math.PI * 0.32, Math.PI * 0.85);
      // Left-top lobe (CCW around -lobeX, +lobeY)
      pushArc(-lobeX, lobeY, lobeR, Math.PI * 0.15, Math.PI * 1.32);
      // Left-bottom lobe (CCW around -lobeX, -lobeY)
      pushArc(-lobeX, -lobeY, lobeR, Math.PI * 0.68, Math.PI * 1.85);

      pts.forEach(([px, py], idx) => {
        if (idx === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      });
      shape.closePath();

      holeX = -lobeX + 0.5;
      holeY = 0;
      textShiftX = 0;
      textMaxW = midW * 1.8;
      textMaxH = barH * 1.5;
    } else {
      // capsule (default)
      const r = h / 2;
      shape.moveTo(-w / 2 + r - tabExtend, -h / 2);
      shape.lineTo(w / 2 - r, -h / 2);
      shape.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
      shape.lineTo(-w / 2 + r - tabExtend, h / 2);
      shape.absarc(-w / 2 + r - tabExtend, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);
    }

    // Punched keyring hole cutout
    const holeRadius = 2.8;
    const holePath = new THREE.Path();
    holePath.absarc(holeX, holeY, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(holePath);

    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: baseThickness,
      bevelEnabled: false,
      curveSegments: 32,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.name = `keychain_base_${baseShape}`;
    group.add(baseMesh);

    // Raised CAD vector text embedded 0.2mm into the top face of the base
    const textMesh = buildCadTextMesh(
      (params.text || 'NAME').slice(0, spec.maxChars),
      params.font as string,
      textMaxW,
      textMaxH,
      textHeight + 0.2,
      accentMat
    );
    textMesh.position.set(textShiftX, baseThickness - 0.2, textShiftZ);
    group.add(textMesh);

    return group;
  },
};
