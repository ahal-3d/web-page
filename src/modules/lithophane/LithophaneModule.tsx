import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import {
  buildBacklitTexture,
  buildDefaultBrightnessField,
  buildLithophaneMesh,
  buildLithophaneSlideBox,
  processPhotoToBrightnessField,
  type LithophaneShape,
} from '../../utils/lithophaneEngine';

const SHAPES: { id: LithophaneShape; label: string }[] = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' },
  { id: 'heart', label: 'Heart' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'globe', label: 'Globe' },
  { id: 'lamp_cover', label: 'Lamp Cover' },
];

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 80, height: 60 },
  M: { width: 110, height: 84 },
  L: { width: 140, height: 108 },
};

const GRID_RES = 160;

function getEffectiveDimensions(shape: LithophaneShape, baseW: number, baseH: number) {
  if (shape === 'rectangle') return { w: baseW, h: baseH };
  const side = Math.round((baseW + baseH) / 2);
  if (shape === 'lamp_cover') return { w: side, h: Math.round(side * 1.15) };
  return { w: side, h: side };
}

const LithophaneControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!params.photoDataUrl) {
      setPreviewUrl('');
      return;
    }
    let cancelled = false;
    processPhotoToBrightnessField(
      params.photoDataUrl,
      GRID_RES,
      params.contrast ?? 1.2,
      Boolean(params.invert),
      params.sharpness ?? 0.5
    ).then(({ field, previewUrl: url }) => {
      if (cancelled) return;
      setPreviewUrl(url);
      onChange({ ...params, brightnessField: field });
    });
    return () => {
      cancelled = true;
    };
  }, [params.photoDataUrl, params.contrast, params.invert, params.sharpness]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onChange({ ...params, photoDataUrl: reader.result as string });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Lithophane Shape (7 Styles)
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...params, shape: s.id })}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition ${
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

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Upload Photo (PNG / JPG)
        </label>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handlePhotoUpload}
          className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
        />
      </div>

      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-3">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Lithophane grayscale preview"
              className="w-14 h-14 rounded-lg object-cover border border-slate-700 shrink-0"
            />
          )}
          <div className="flex-1 space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300">Contrast</span>
              <span className="font-mono text-amber-400">{(params.contrast ?? 1.2).toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.7}
              max={2.2}
              step={0.05}
              value={params.contrast ?? 1.2}
              onChange={(e) => onChange({ ...params, contrast: parseFloat(e.target.value) })}
              className="w-full accent-amber-500"
            />
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300">Sharpness</span>
              <span className="font-mono text-amber-400">{Math.round((params.sharpness ?? 0.5) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={params.sharpness ?? 0.5}
              onChange={(e) => onChange({ ...params, sharpness: parseFloat(e.target.value) })}
              className="w-full accent-amber-500"
            />
          </div>
        </div>
        <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
          <span>Invert Photo (Negative/Positive)</span>
          <input
            type="checkbox"
            checked={Boolean(params.invert)}
            onChange={(e) => onChange({ ...params, invert: e.target.checked })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
      </div>

      {/* Lighting Simulation */}
      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
          Backlight Simulation
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { id: 'warm', label: 'Warm White LED' },
            { id: 'cool', label: 'Cool White LED' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange({ ...params, ledTint: t.id })}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition ${
                (params.ledTint ?? 'warm') === t.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-400">
          Use <strong className="text-amber-300">Dark Room / LED On</strong> in the viewport to turn room lights off and see the glowing Beer-Lambert lithophane preview.
        </p>
      </div>

      <div className="space-y-2.5 pt-1 border-t border-slate-800">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Size Fine-Tune</span>
            <span className="font-mono text-amber-400">{Math.round((params.scale ?? 1.0) * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.8}
            max={1.35}
            step={0.05}
            value={params.scale ?? 1.0}
            onChange={(e) => onChange({ ...params, scale: parseFloat(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Relief Depth (Max Thick)</span>
            <span className="font-mono text-amber-400">{(params.maxThick ?? 3.2).toFixed(1)} mm</span>
          </div>
          <input
            type="range"
            min={2.4}
            max={4.2}
            step={0.2}
            value={params.maxThick ?? 3.2}
            onChange={(e) => onChange({ ...params, maxThick: parseFloat(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Light Box Depth</span>
            <span className="font-mono text-amber-400">{params.boxDepth ?? 38} mm</span>
          </div>
          <input
            type="range"
            min={26}
            max={60}
            step={2}
            value={params.boxDepth ?? 38}
            onChange={(e) => onChange({ ...params, boxDepth: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>
      </div>

      <div className="space-y-2 pt-1 border-t border-slate-800">
        <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
          <span>Include Slide-In Light Box / Base</span>
          <input
            type="checkbox"
            checked={params.includeBox ?? true}
            onChange={(e) => onChange({ ...params, includeBox: e.target.checked })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>

        {(params.includeBox ?? true) && (
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Preview Layout</label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'separate', label: 'Separate (Print)' },
                { id: 'assembled', label: 'Slid Into Box' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ ...params, layoutMode: m.id })}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition ${
                    (params.layoutMode ?? 'separate') === m.id
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const LithophaneModule: ProductModule = {
  id: 'lithophane',
  name: 'Photo Lithophane & Box',
  tagline: 'HD 160×160 relief, 7 shapes, separate slide-in box & backlit preview',
  category: 'Optical Illusions & Lighting',
  supportsDarkRoom: true,
  defaultParams: {
    shape: 'rectangle',
    scale: 1.0,
    minThick: 0.8,
    maxThick: 3.2,
    boxDepth: 38,
    contrast: 1.2,
    sharpness: 0.5,
    invert: false,
    ledTint: 'warm',
    includeBox: true,
    layoutMode: 'separate',
  },
  sizeTiers: {
    S: { label: 'Desk Mini', price: 449, dimensionsMm: '80 × 60 mm + Box' },
    M: { label: 'Standard', price: 649, dimensionsMm: '110 × 84 mm + Box' },
    L: { label: 'Portrait', price: 899, dimensionsMm: '140 × 108 mm + Box' },
  },
  addons: [
    { id: 'WarmStrip', name: 'USB Warm-White LED Strip', price: 149, description: 'Pre-cut USB 5V LED strip' },
  ],
  ControlsComponent: LithophaneControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat, darkRoom) => {
    const group = new THREE.Group();
    const spec = SIZE_SPECS[sizeTier];
    const shape: LithophaneShape = (params.shape as LithophaneShape) ?? 'rectangle';
    const scale = (params.scale as number) ?? 1.0;
    const minThick = (params.minThick as number) ?? 0.8;
    const maxThick = (params.maxThick as number) ?? 3.2;
    const boxDepth = (params.boxDepth as number) ?? 38;
    const includeBox = params.includeBox ?? true;
    const assembled = (params.layoutMode ?? 'separate') === 'assembled';
    const warmLed = (params.ledTint ?? 'warm') === 'warm';

    const dims = getEffectiveDimensions(shape, spec.width * scale, spec.height * scale);
    const lithoW = Math.min(220, dims.w);
    const lithoH = Math.min(220, dims.h);

    const field: number[] =
      Array.isArray(params.brightnessField) && params.brightnessField.length === GRID_RES * GRID_RES
        ? params.brightnessField
        : buildDefaultBrightnessField(GRID_RES);

    // Optical Beer-Lambert backlit material when Dark Room / LED On is active
    let lithoMat: THREE.Material;
    if (darkRoom) {
      const backlitTex = buildBacklitTexture(field, GRID_RES, minThick, maxThick, warmLed);
      lithoMat = new THREE.MeshBasicMaterial({
        map: backlitTex,
        side: THREE.DoubleSide,
      });
    } else {
      lithoMat = new THREE.MeshStandardMaterial({
        color: (accentMat as THREE.MeshStandardMaterial).color?.clone() ?? new THREE.Color('#f4f4f6'),
        roughness: 0.55,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
    }

    const lithoMesh = buildLithophaneMesh(
      {
        shape,
        widthMm: lithoW,
        heightMm: lithoH,
        minThick,
        maxThick,
        field,
        gridRes: GRID_RES,
      },
      lithoMat
    );

    const is360 = shape === 'globe' || shape === 'lamp_cover';

    if (!includeBox) {
      if (!is360) lithoMesh.position.y = lithoH / 2;
      group.add(lithoMesh);
      return group;
    }

    const boxGroup = buildLithophaneSlideBox(shape, lithoW, lithoH, maxThick, boxDepth, baseMat);

    if (assembled) {
      if (is360) {
        lithoMesh.position.set(0, 10, 0);
      } else if (shape === 'circle' || shape === 'heart' || shape === 'diamond') {
        const cy = boxGroup.userData.centerY ?? lithoH / 2 + 4;
        lithoMesh.position.set(0, cy, boxDepth / 2 - maxThick - 0.2);
      } else {
        const wall = 3.0;
        const slotCenterZ = boxDepth / 2 - wall - (maxThick + 0.6) / 2;
        lithoMesh.position.set(0, wall + lithoH / 2 + 0.3, slotCenterZ - maxThick / 2);
      }
      group.add(boxGroup, lithoMesh);
    } else {
      const gap = 16;
      const shiftX = (lithoW + gap) / 2;
      if (is360) {
        lithoMesh.position.set(-shiftX, 0, 0);
        boxGroup.position.set(shiftX, 0, 0);
      } else {
        lithoMesh.position.set(-shiftX, lithoH / 2, 0);
        boxGroup.position.set(shiftX, 0, 0);
      }
      group.add(lithoMesh, boxGroup);
    }

    return group;
  },
};
