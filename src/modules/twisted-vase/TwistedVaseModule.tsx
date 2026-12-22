import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';

type VaseShape = 'classic' | 'cylinder' | 'hourglass' | 'hexagon' | 'square' | 'amphora';

const VASE_SHAPES: { id: VaseShape; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'cylinder', label: 'Cylinder' },
  { id: 'hourglass', label: 'Hourglass' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'square', label: 'Rounded Sq' },
  { id: 'amphora', label: 'Amphora' },
];

type VasePattern =
  | 'spiral_ribs'
  | 'diamond_knit'
  | 'honeycomb'
  | 'wave_stack'
  | 'organic_ripples'
  | 'custom_svg';

const VASE_PATTERNS: { id: VasePattern; label: string }[] = [
  { id: 'spiral_ribs', label: 'Spiral Ribs' },
  { id: 'diamond_knit', label: 'Diamond Knit' },
  { id: 'honeycomb', label: 'Honeycomb' },
  { id: 'wave_stack', label: 'Wave Stack' },
  { id: 'organic_ripples', label: 'Organic' },
  { id: 'custom_svg', label: 'Custom SVG' },
];

const SIZE_SPECS: Record<SizeTier, { radius: number; defaultHeight: number }> = {
  S: { radius: 34, defaultHeight: 90 },
  M: { radius: 44, defaultHeight: 130 },
  L: { radius: 56, defaultHeight: 175 },
};

const SVG_RES = 96;

function rasterizeSvgPattern(svgText: string): Promise<{ field: number[]; previewUrl: string }> {
  return new Promise((resolve) => {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = SVG_RES;
      canvas.height = SVG_RES;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, SVG_RES, SVG_RES);
      const scale = Math.min((SVG_RES * 0.88) / Math.max(1, img.width), (SVG_RES * 0.88) / Math.max(1, img.height));
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (SVG_RES - dw) / 2, (SVG_RES - dh) / 2, dw, dh);
      URL.revokeObjectURL(url);

      const data = ctx.getImageData(0, 0, SVG_RES, SVG_RES).data;
      const field = new Array<number>(SVG_RES * SVG_RES);
      for (let i = 0; i < SVG_RES * SVG_RES; i++) {
        // Dark SVG shapes on transparent/black or light shapes: use luminance + alpha
        const lum = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
        field[i] = lum * 2 - 1; // [-1, 1] relief displacement
      }
      resolve({ field, previewUrl: canvas.toDataURL('image/png') });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ field: new Array(SVG_RES * SVG_RES).fill(0), previewUrl: '' });
    };
    img.src = url;
  });
}

function sampleTiledField(field: number[], u: number, v: number): number {
  const wu = ((u % 1) + 1) % 1;
  const wv = ((v % 1) + 1) % 1;
  const x = Math.min(SVG_RES - 1, Math.floor(wu * SVG_RES));
  const y = Math.min(SVG_RES - 1, Math.floor((1 - wv) * SVG_RES));
  return field[y * SVG_RES + x] ?? 0;
}

const TwistedVaseControls: React.FC<ModuleControlsProps> = ({ params, onChange, sizeTier }) => {
  const [svgPreview, setSvgPreview] = useState('');
  const defaultH = SIZE_SPECS[sizeTier].defaultHeight;
  const pattern: VasePattern = (params.pattern as VasePattern) ?? 'spiral_ribs';
  const vaseShape: VaseShape = (params.vaseShape as VaseShape) ?? 'classic';

  useEffect(() => {
    if (!params.svgText) {
      setSvgPreview('');
      return;
    }
    let cancelled = false;
    rasterizeSvgPattern(params.svgText as string).then(({ field, previewUrl }) => {
      if (cancelled) return;
      setSvgPreview(previewUrl);
      onChange({ ...params, svgField: field, pattern: 'custom_svg' });
    });
    return () => {
      cancelled = true;
    };
  }, [params.svgText]);

  const handleSvgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onChange({ ...params, svgText: reader.result as string, pattern: 'custom_svg' });
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Vase Shape (6 Styles)
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {VASE_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...params, vaseShape: s.id })}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-center transition ${
                vaseShape === s.id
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
          Surface Pattern (6 Styles)
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {VASE_PATTERNS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ ...params, pattern: p.id })}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-center transition ${
                pattern === p.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom SVG Upload Section */}
      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
        <label className="block text-[11px] font-semibold text-slate-300">
          Upload SVG Pattern (Embossed Around Vase)
        </label>
        <input
          type="file"
          accept=".svg"
          onChange={handleSvgUpload}
          className="block w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
        />
        {svgPreview && (
          <div className="flex items-center gap-3 pt-1">
            <img
              src={svgPreview}
              alt="SVG Pattern tile"
              className="w-12 h-12 rounded-lg border border-slate-700 bg-black object-contain shrink-0"
            />
            <div className="flex-1 grid grid-cols-2 gap-2 text-[10px]">
              <div>
                <div className="flex justify-between text-slate-400">
                  <span>Repeat X</span>
                  <span className="font-mono text-amber-400">{params.repeatX ?? 6}×</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={14}
                  step={1}
                  value={params.repeatX ?? 6}
                  onChange={(e) => onChange({ ...params, repeatX: parseInt(e.target.value, 10) })}
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-400">
                  <span>Repeat Y</span>
                  <span className="font-mono text-amber-400">{params.repeatY ?? 3}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={params.repeatY ?? 3}
                  onChange={(e) => onChange({ ...params, repeatY: parseInt(e.target.value, 10) })}
                  className="w-full accent-amber-500"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2.5 pt-1 border-t border-slate-800">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Height</span>
            <span className="font-mono text-amber-400">{params.height ?? defaultH} mm</span>
          </div>
          <input
            type="range"
            min={60}
            max={210}
            step={5}
            value={params.height ?? defaultH}
            onChange={(e) => onChange({ ...params, height: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Spiral Twist</span>
            <span className="font-mono text-amber-400">{params.twistDeg ?? 120}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={15}
            value={params.twistDeg ?? 120}
            onChange={(e) => onChange({ ...params, twistDeg: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Pattern Density (Ripples)</span>
            <span className="font-mono text-amber-400">{params.ripples ?? 12}</span>
          </div>
          <input
            type="range"
            min={4}
            max={24}
            step={1}
            value={params.ripples ?? 12}
            onChange={(e) => onChange({ ...params, ripples: parseInt(e.target.value, 10) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Pattern Relief Depth</span>
            <span className="font-mono text-amber-400">{(params.patternDepth ?? 3.2).toFixed(1)} mm</span>
          </div>
          <input
            type="range"
            min={1.0}
            max={6.0}
            step={0.2}
            value={params.patternDepth ?? 3.2}
            onChange={(e) => onChange({ ...params, patternDepth: parseFloat(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>
      </div>

      <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
        <span>Include Accent Drip Tray</span>
        <input
          type="checkbox"
          checked={params.dripTray ?? true}
          onChange={(e) => onChange({ ...params, dripTray: e.target.checked })}
          className="accent-amber-500 w-4 h-4"
        />
      </label>
    </div>
  );
};

export const TwistedVaseModule: ProductModule = {
  id: 'twisted_vase',
  name: 'Parametric Twisted Vase',
  tagline: '6 geometric patterns or custom SVG embossed vase + drip tray',
  category: 'Decorative & Outdoor',
  defaultParams: {
    vaseShape: 'classic',
    pattern: 'spiral_ribs',
    twistDeg: 120,
    ripples: 12,
    patternDepth: 3.2,
    repeatX: 6,
    repeatY: 3,
    dripTray: true,
  },
  sizeTiers: {
    S: { label: 'Succulent Pot', price: 299, dimensionsMm: 'Ø 68 × 90 mm' },
    M: { label: 'Table Vase', price: 499, dimensionsMm: 'Ø 88 × 130 mm' },
    L: { label: 'Centerpiece', price: 749, dimensionsMm: 'Ø 112 × 175 mm' },
  },
  addons: [
    { id: 'DrainHoles', name: 'Planter Drainage Holes', price: 0, description: 'Bottom holes for live plants' },
  ],
  ControlsComponent: TwistedVaseControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const spec = SIZE_SPECS[sizeTier];
    const height = (params.height as number) ?? spec.defaultHeight;
    const twistRad = (((params.twistDeg as number) ?? 120) * Math.PI) / 180;
    const ripples = (params.ripples as number) ?? 12;
    const depth = (params.patternDepth as number) ?? 3.2;
    const pattern: VasePattern = (params.pattern as VasePattern) ?? 'spiral_ribs';
  const vaseShape: VaseShape = (params.vaseShape as VaseShape) ?? 'classic';
    const baseR = spec.radius;
    const wall = 2.4;

    const svgField: number[] | null = Array.isArray(params.svgField) ? params.svgField : null;
    const repeatX = (params.repeatX as number) ?? 6;
    const repeatY = (params.repeatY as number) ?? 3;

    const layers = 64;
    const segs = 96;
    const positions: number[] = [];
    const indices: number[] = [];

    const radiusAt = (t: number, theta: number, isInner: boolean) => {
      // Vertical silhouette profile
      let profile = 0.78 + 0.28 * Math.sin(t * Math.PI * 0.9 + 0.3);
      if (vaseShape === 'cylinder') {
        profile = 0.92;
      } else if (vaseShape === 'hourglass') {
        profile = 0.95 - 0.32 * Math.sin(t * Math.PI);
      } else if (vaseShape === 'amphora') {
        profile = 0.68 + 0.42 * Math.sin(t * Math.PI * 0.85) - 0.16 * Math.pow(t, 2.2);
      } else if (vaseShape === 'hexagon' || vaseShape === 'square') {
        profile = 0.86 + 0.12 * t;
      }

      // Cross-section shape multiplier (for hexagon & rounded square)
      let shapeMult = 1.0;
      if (vaseShape === 'hexagon') {
        const sector = (Math.PI * 2) / 6;
        const a = ((((theta + t * twistRad * 0.4) % sector) + sector) % sector) - sector / 2;
        shapeMult = Math.cos(sector / 2) / Math.max(0.5, Math.cos(a));
      } else if (vaseShape === 'square') {
        const a = theta + t * twistRad * 0.3;
        const p = 4.5;
        shapeMult =
          0.92 / Math.pow(Math.pow(Math.abs(Math.cos(a)), p) + Math.pow(Math.abs(Math.sin(a)), p), 1 / p);
      }

      const u = theta / (Math.PI * 2);
      const twisted = theta + t * twistRad;

      let mod = 0;
      if (pattern === 'diamond_knit') {
        const d1 = Math.sin(ripples * twisted + t * Math.PI * ripples * 0.6);
        const d2 = Math.sin(ripples * twisted - t * Math.PI * ripples * 0.6);
        mod = (Math.abs(d1) + Math.abs(d2) - 1.0) * 0.9;
      } else if (pattern === 'honeycomb') {
        const hx = Math.sin(ripples * twisted);
        const hy = Math.sin(t * Math.PI * ripples * 0.9 + (Math.round(u * ripples) % 2) * Math.PI);
        mod = Math.tanh((hx * hy) * 2.2);
      } else if (pattern === 'wave_stack') {
        const layerWave = Math.sin(t * Math.PI * ripples * 1.1);
        const soft = 0.25 * Math.sin(6 * twisted);
        mod = layerWave * 0.85 + soft;
      } else if (pattern === 'organic_ripples') {
        mod =
          0.55 * Math.sin(ripples * twisted) * Math.cos(t * Math.PI * 7) +
          0.45 * Math.sin((ripples * 0.5) * (theta - t * twistRad * 0.6) + t * Math.PI * 10);
      } else if (pattern === 'custom_svg' && svgField) {
        mod = sampleTiledField(svgField, (u + t * (twistRad / (Math.PI * 2))) * repeatX, t * repeatY);
      } else {
        // spiral_ribs
        mod = Math.sin(ripples * twisted);
      }

      const r = baseR * profile * shapeMult + depth * mod;
      return isInner ? Math.max(6, r - wall) : r;
    };

    for (let iy = 0; iy <= layers; iy++) {
      const t = iy / layers;
      const y = t * height;
      for (let is = 0; is < segs; is++) {
        const theta = (is / segs) * Math.PI * 2;
        const r = radiusAt(t, theta, false);
        positions.push(r * Math.cos(theta), y, r * Math.sin(theta));
      }
    }

    const innerOff = (layers + 1) * segs;
    for (let iy = 0; iy <= layers; iy++) {
      const t = iy / layers;
      const y = Math.max(wall, t * height);
      for (let is = 0; is < segs; is++) {
        const theta = (is / segs) * Math.PI * 2;
        const r = radiusAt(t, theta, true);
        positions.push(r * Math.cos(theta), y, r * Math.sin(theta));
      }
    }

    for (let iy = 0; iy < layers; iy++) {
      for (let is = 0; is < segs; is++) {
        const nextS = (is + 1) % segs;
        const a = iy * segs + is;
        const b = iy * segs + nextS;
        const c = (iy + 1) * segs + is;
        const d = (iy + 1) * segs + nextS;
        indices.push(a, c, b, b, c, d);

        const ia = innerOff + a;
        const ib = innerOff + b;
        const ic = innerOff + c;
        const id = innerOff + d;
        indices.push(ia, ib, ic, ib, id, ic);
      }
    }

    const topOut = layers * segs;
    const topIn = innerOff + layers * segs;
    for (let is = 0; is < segs; is++) {
      const nextS = (is + 1) % segs;
      indices.push(topOut + is, topIn + is, topOut + nextS);
      indices.push(topOut + nextS, topIn + is, topIn + nextS);
    }

    const botCenterIdx = positions.length / 3;
    positions.push(0, 0, 0);
    const innerBotCenterIdx = positions.length / 3;
    positions.push(0, wall, 0);
    for (let is = 0; is < segs; is++) {
      const nextS = (is + 1) % segs;
      indices.push(botCenterIdx, is, nextS);
      indices.push(innerBotCenterIdx, innerOff + nextS, innerOff + is);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const vaseMesh = new THREE.Mesh(geo, baseMat);
    vaseMesh.name = `vase_${pattern}`;
    if (params.dripTray ?? true) vaseMesh.position.y = 3.0;
    group.add(vaseMesh);

    if (params.dripTray ?? true) {
      const trayGeo = new THREE.CylinderGeometry(baseR * 0.98, baseR * 0.92, 6, 48);
      const trayMesh = new THREE.Mesh(trayGeo, accentMat);
      trayMesh.position.y = 3;
      trayMesh.name = 'drip_tray';
      group.add(trayMesh);
    }

    return group;
  },
};
