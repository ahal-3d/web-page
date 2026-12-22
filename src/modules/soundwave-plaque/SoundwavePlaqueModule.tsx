import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

const SIZE_SPECS: Record<SizeTier, { width: number; height: number }> = {
  S: { width: 120, height: 55 },
  M: { width: 160, height: 70 },
  L: { width: 200, height: 85 },
};

const DEFAULT_WAVE = [
  0.22, 0.35, 0.62, 0.48, 0.85, 0.95, 0.7, 0.4, 0.55, 0.88, 0.76, 0.42, 0.3, 0.65, 0.92, 0.8,
  0.5, 0.38, 0.72, 0.96, 0.68, 0.45, 0.6, 0.82, 0.54, 0.36, 0.64, 0.88, 0.52, 0.32, 0.45, 0.25,
];

const SoundwaveControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(buf);
      const data = decoded.getChannelData(0);
      const bars = 32;
      const step = Math.floor(data.length / bars);
      const peaks: number[] = [];
      let maxAmp = 0.01;
      for (let i = 0; i < bars; i++) {
        let sum = 0;
        const start = i * step;
        for (let j = 0; j < step; j++) {
          sum += Math.abs(data[start + j] || 0);
        }
        const avg = sum / Math.max(1, step);
        if (avg > maxAmp) maxAmp = avg;
        peaks.push(avg);
      }
      const norm = peaks.map((p) => Math.max(0.15, Math.min(1, p / maxAmp)));
      ctx.close();
      onChange({ ...params, waveform: norm, fileName: file.name });
    } catch {
      // Fallback if unsupported audio codec
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Upload Voice / Song Clip (MP3 / WAV)
        </label>
        <input
          type="file"
          accept="audio/*"
          onChange={handleAudioUpload}
          className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
        />
        {params.fileName && (
          <p className="text-[11px] text-emerald-400 mt-1">Waveform loaded: {params.fileName}</p>
        )}
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Caption Text (Song / Date / Message)
        </label>
        <input
          type="text"
          maxLength={24}
          value={params.caption ?? 'I LOVE YOU'}
          onChange={(e) => onChange({ ...params, caption: e.target.value })}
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

export const SoundwavePlaqueModule: ProductModule = {
  id: 'soundwave_plaque',
  name: 'Voice / Soundwave Plaque',
  tagline: 'Audio clip waveform converted into raised 3D bars with caption',
  category: 'Gifts & Keepsakes',
  defaultParams: {
    caption: 'I LOVE YOU',
    font: 'BoldRounded',
    waveform: DEFAULT_WAVE,
  },
  sizeTiers: {
    S: { label: 'Desk Mini', price: 349, dimensionsMm: '120 × 55 × 6 mm' },
    M: { label: 'Standard', price: 499, dimensionsMm: '160 × 70 × 6 mm' },
    L: { label: 'Wall Plaque', price: 699, dimensionsMm: '200 × 85 × 6 mm' },
  },
  addons: [
    { id: 'DeskStand', name: 'Matching Display Easel', price: 79, description: 'Angled tabletop stand' },
  ],
  ControlsComponent: SoundwaveControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height } = SIZE_SPECS[sizeTier];
    const thick = 3.6;

    const plaque = new THREE.Mesh(new THREE.BoxGeometry(width, thick, height), baseMat);
    plaque.position.y = thick / 2;
    plaque.name = 'soundwave_base';
    group.add(plaque);

    const wave: number[] = Array.isArray(params.waveform) ? params.waveform : DEFAULT_WAVE;
    const n = wave.length;
    const spanW = width - 20;
    const barPitch = spanW / n;
    const barW = barPitch * 0.62;
    const maxBarLen = height * 0.52;

    const barsGroup = new THREE.Group();
    barsGroup.name = 'waveform_bars';
    wave.forEach((amp, i) => {
      const len = Math.max(4, amp * maxBarLen);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(barW, 2.0, len), accentMat);
      bar.position.set(
        -spanW / 2 + (i + 0.5) * barPitch,
        thick + 0.8,
        -height * 0.14
      );
      barsGroup.add(bar);
    });
    group.add(barsGroup);

    if (params.caption) {
      const captionMesh = buildCadTextMesh(
        params.caption,
        (params.font as string) ?? 'BoldRounded',
        width - 24,
        height * 0.22,
        1.8,
        accentMat
      );
      captionMesh.position.set(0, thick - 0.2, height * 0.28);
      captionMesh.name = 'caption_text';
      group.add(captionMesh);
    }

    return group;
  },
};
