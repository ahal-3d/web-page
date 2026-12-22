import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import {
  buildShadowLampSceneGroup,
  extractWallSilhouetteMask,
  type BatteryType,
  type MaskResult,
} from '../../utils/shadowLampGeometry';

const MOTIFS = [
  { id: 'star', label: '5-Point Star' },
  { id: 'crescent', label: 'Crescent Ring' },
  { id: 'lotus', label: 'Lotus Halo' },
  { id: 'heart', label: 'Heart Frame' },
];

export const SHADOW_LAMP_SPECS: Record<
  SizeTier,
  { W: number; H: number; D: number; projSize: number }
> = {
  S: { W: 90, H: 110, D: 62, projSize: 440 },
  M: { W: 110, H: 135, D: 62, projSize: 520 },
  L: { W: 120, H: 150, D: 62, projSize: 600 },
};

function drawMotifMask(motif: string): MaskResult {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#000000';
  const c = size / 2;
  const rOuter = size * 0.44;
  const rInner = size * 0.22;

  ctx.beginPath();
  if (motif === 'star') {
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? rOuter : rInner;
      const x = c + Math.cos(ang) * rad;
      const y = c + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (motif === 'crescent') {
    ctx.arc(c, c, rOuter * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(c + rOuter * 0.28, c - rOuter * 0.14, rOuter * 0.68, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'heart') {
    const r = rOuter * 0.9;
    ctx.moveTo(c, c + r * 0.78);
    ctx.bezierCurveTo(c - r * 1.2, c + r * 0.1, c - r * 0.8, c - r * 0.9, c, c - r * 0.3);
    ctx.bezierCurveTo(c + r * 0.8, c - r * 0.9, c + r * 1.2, c + r * 0.1, c, c + r * 0.78);
    ctx.fill();
  } else {
    for (let a = 0; a < 8; a++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((a * Math.PI) / 4);
      ctx.beginPath();
      ctx.ellipse(0, -rOuter * 0.62, rOuter * 0.16, rOuter * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return extractWallSilhouetteMask(canvas, {
    mode: 'threshold',
    tolerance: 30,
    threshold: 128,
    scale: 1.0,
    verticalOffset: 0,
    invert: false,
  });
}

const ShadowLampControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    if (!params.customImageDataUrl) {
      setPreviewUrl('');
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const mask = extractWallSilhouetteMask(img, {
        mode: params.silhouetteMode ?? 'solid',
        tolerance: params.bgTolerance ?? 30,
        threshold: params.threshold ?? 128,
        scale: (params.scalePct ?? 100) / 100,
        verticalOffset: (params.verticalOffsetPct ?? 0) / 100,
        invert: Boolean(params.invertMask),
      });
      setPreviewUrl(mask.previewDataUrl);
      onChange({ ...params, maskGrid: Array.from(mask.grid), maskSize: mask.size });
    };
    img.src = params.customImageDataUrl;
    return () => {
      cancelled = true;
    };
  }, [
    params.customImageDataUrl,
    params.silhouetteMode,
    params.bgTolerance,
    params.threshold,
    params.invertMask,
    params.scalePct,
    params.verticalOffsetPct,
  ]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onChange({
        ...params,
        customImageDataUrl: reader.result as string,
        motif: 'custom',
        silhouetteMode: params.silhouetteMode ?? 'solid',
        bgTolerance: params.bgTolerance ?? 30,
        threshold: params.threshold ?? 128,
        scalePct: params.scalePct ?? 100,
        verticalOffsetPct: params.verticalOffsetPct ?? 0,
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Wall Shadow Silhouette
        </label>
        <div className="grid grid-cols-2 gap-2">
          {MOTIFS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                onChange({
                  ...params,
                  motif: m.id,
                  customImageDataUrl: undefined,
                  maskGrid: undefined,
                })
              }
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition ${
                params.motif === m.id && !params.customImageDataUrl
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Upload SVG / PNG / JPG Silhouette
        </label>
        <input
          type="file"
          accept=".svg,image/png,image/jpeg"
          onChange={handleImageUpload}
          className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
        />
      </div>

      {params.customImageDataUrl && (
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChange({ ...params, silhouetteMode: 'solid' })}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                (params.silhouetteMode ?? 'solid') === 'solid'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300'
              }`}
            >
              Solid Outer Silhouette
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...params, silhouetteMode: 'threshold' })}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                params.silhouetteMode === 'threshold'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300'
              }`}
            >
              Detailed B&amp;W
            </button>
          </div>

          <div className="flex items-center gap-3">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Traced silhouette"
                className="w-16 h-16 rounded-lg border border-slate-700 bg-white object-contain shrink-0"
              />
            )}
            <div className="flex-1 space-y-2">
              {(params.silhouetteMode ?? 'solid') === 'solid' ? (
                <>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Background Tolerance</span>
                    <span className="font-mono text-amber-400">{params.bgTolerance ?? 30}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={80}
                    value={params.bgTolerance ?? 30}
                    onChange={(e) =>
                      onChange({ ...params, bgTolerance: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-amber-500"
                  />
                </>
              ) : (
                <>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">B&amp;W Threshold</span>
                    <span className="font-mono text-amber-400">{params.threshold ?? 128}</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={235}
                    value={params.threshold ?? 128}
                    onChange={(e) =>
                      onChange({ ...params, threshold: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-amber-500"
                  />
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Silhouette Scale</span>
              <span className="font-mono text-amber-400">{params.scalePct ?? 100}%</span>
            </div>
            <input
              type="range"
              min={60}
              max={120}
              step={2}
              value={params.scalePct ?? 100}
              onChange={(e) => onChange({ ...params, scalePct: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Vertical Offset</span>
              <span className="font-mono text-amber-400">{params.verticalOffsetPct ?? 0}%</span>
            </div>
            <input
              type="range"
              min={-25}
              max={25}
              step={1}
              value={params.verticalOffsetPct ?? 0}
              onChange={(e) =>
                onChange({ ...params, verticalOffsetPct: parseInt(e.target.value, 10) })
              }
              className="w-full accent-amber-500"
            />
          </div>

          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
            <span>Invert Black / White</span>
            <input
              type="checkbox"
              checked={Boolean(params.invertMask)}
              onChange={(e) => onChange({ ...params, invertMask: e.target.checked })}
              className="accent-amber-500 w-4 h-4"
            />
          </label>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Battery Bay Size
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(['2xAA', '3xAA'] as BatteryType[]).map((bt) => (
            <button
              key={bt}
              type="button"
              onClick={() => onChange({ ...params, batteryType: bt })}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition ${
                (params.batteryType ?? '2xAA') === bt
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {bt} Holder
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-300">0.2mm Translucent Backing Layer</span>
        <input
          type="checkbox"
          checked={Boolean(params.autoBridge)}
          onChange={(e) => onChange({ ...params, autoBridge: e.target.checked })}
          className="accent-amber-500 w-4 h-4"
        />
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed">
        512×512 silhouette extraction + Chaikin-smoothed wall contours projected onto the 4 box walls.
      </p>
    </div>
  );
};

export const ShadowLampModule: ProductModule = {
  id: 'shadow_lamp',
  name: 'Wall-Mounted Shadow Lamp',
  tagline: 'Smooth vector-cutout radial LED projection lamp',
  category: 'Optical Illusions & Lighting',
  supportsDarkRoom: true,
  defaultParams: {
    motif: 'star',
    batteryType: '2xAA',
    inspectInside: false,
    silhouetteMode: 'solid',
    bgTolerance: 30,
    threshold: 128,
    scalePct: 100,
    verticalOffsetPct: 0,
    invertMask: false,
    autoBridge: false,
  },
  sizeTiers: {
    S: { label: 'Compact (90×110 mm)', price: 499, dimensionsMm: '90 × 110 × 62 mm' },
    M: { label: 'Standard (110×135 mm)', price: 699, dimensionsMm: '110 × 135 × 62 mm' },
    L: { label: 'Statement (120×150 mm)', price: 899, dimensionsMm: '120 × 150 × 62 mm' },
  },
  addons: [],
  ControlsComponent: ShadowLampControls,
  buildMeshGroup: (params, sizeTier, baseMat) => {
    const { W, H, D, projSize } = SHADOW_LAMP_SPECS[sizeTier];
    const zLed = D - 7;
    baseMat.side = THREE.DoubleSide;

    const maskResult: MaskResult =
      Array.isArray(params.maskGrid) && params.maskGrid.length === 512 * 512
        ? {
            grid: Uint8Array.from(params.maskGrid),
            size: 512,
            previewDataUrl: '',
          }
        : drawMotifMask(params.motif || 'star');

    const dims = {
      boxWidth: W,
      boxHeight: H,
      boxDepth: D,
      wallThickness: 2.0,
      zLed,
      wallSpan: projSize,
      backingLayer: params.autoBridge ? 0.2 : 0,
    };

    const batteryType: BatteryType = params.batteryType === '3xAA' ? '3xAA' : '2xAA';
    return buildShadowLampSceneGroup(maskResult, dims, batteryType, {
      mode: params.exportIncludeBackCover ? 'export' : 'preview',
      material: baseMat,
    });
  },
};
