import React from 'react';
import * as THREE from 'three';
import type { ModuleControlsProps, ProductModule, SizeTier } from '../../types/storefront';
import { buildCadTextMesh } from '../../utils/cadText';
import { PRINT_SAFE_FONTS } from '../../config/fonts';

type BaseStyle = 'l_stand' | 'wedge' | 'stepped' | 'flat_plaque';

const BASE_STYLES: { id: BaseStyle; label: string }[] = [
  { id: 'l_stand', label: 'Slanted L-Stand' },
  { id: 'wedge', label: 'Triangular Wedge' },
  { id: 'stepped', label: 'Stepped Block' },
  { id: 'flat_plaque', label: 'Flat Wall Plaque' },
];

const SIZE_SPECS: Record<SizeTier, { width: number; height: number; depth: number }> = {
  S: { width: 120, height: 36, depth: 30 },
  M: { width: 160, height: 44, depth: 36 },
  L: { width: 200, height: 52, depth: 42 },
};

const DeskNameplateControls: React.FC<ModuleControlsProps> = ({ params, onChange }) => {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Base Style
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {BASE_STYLES.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onChange({ ...params, baseStyle: b.id })}
              className={`px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition ${
                (params.baseStyle ?? 'l_stand') === b.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Full Name
        </label>
        <input
          type="text"
          maxLength={22}
          value={params.name ?? 'DR. AARAV MEHTA'}
          onChange={(e) => onChange({ ...params, name: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Title / Designation
        </label>
        <input
          type="text"
          maxLength={26}
          value={params.title ?? 'CHIEF ARCHITECT'}
          onChange={(e) => onChange({ ...params, title: e.target.value })}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Name Font ({PRINT_SAFE_FONTS.length} options)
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

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
          Title / Designation Font
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {PRINT_SAFE_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange({ ...params, titleFont: f.id })}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition ${
                (params.titleFont ?? 'CleanSans') === f.id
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

function buildCenteredTextGroup(
  name: string,
  title: string,
  nameFontId: string,
  titleFontId: string,
  maxWidth: number,
  maxHeight: number,
  accentMat: THREE.Material
): THREE.Group {
  const textGroup = new THREE.Group();
  textGroup.name = 'nameplate_text_group';

  const hasTitle = Boolean(title && title.trim().length > 0);
  const nameH = hasTitle ? maxHeight * 0.42 : maxHeight * 0.56;
  const titleH = maxHeight * 0.24;

  const nameMesh = buildCadTextMesh(
    name || 'NAME',
    nameFontId,
    maxWidth,
    nameH,
    2.4,
    accentMat
  );
  nameMesh.rotation.x = Math.PI / 2;
  nameMesh.position.set(0, hasTitle ? maxHeight * 0.16 : 0, 0);
  nameMesh.name = 'name_text';
  textGroup.add(nameMesh);

  if (hasTitle) {
    const titleMesh = buildCadTextMesh(
      title,
      titleFontId,
      maxWidth * 0.9,
      titleH,
      1.8,
      accentMat
    );
    titleMesh.rotation.x = Math.PI / 2;
    titleMesh.position.set(0, -maxHeight * 0.22, 0);
    titleMesh.name = 'title_text';
    textGroup.add(titleMesh);
  }

  return textGroup;
}

export const DeskNameplateModule: ProductModule = {
  id: 'desk_nameplate',
  name: 'Name Plate',
  tagline: 'Custom 3D-printable desk & door nameplate with 4 base styles',
  category: 'Business & Bulk',
  defaultParams: {
    baseStyle: 'l_stand',
    font: 'BoldRounded',
    titleFont: 'CleanSans',
    name: 'DR. AARAV MEHTA',
    title: 'CHIEF ARCHITECT',
  },
  sizeTiers: {
    S: { label: 'Compact', price: 349, dimensionsMm: '120 × 36 × 30 mm' },
    M: { label: 'Executive', price: 499, dimensionsMm: '160 × 44 × 36 mm' },
    L: { label: 'Boardroom', price: 649, dimensionsMm: '200 × 52 × 42 mm' },
  },
  addons: [
    { id: 'PenSlot', name: 'Top Pen Groove', price: 49, description: 'Machined slot for a desk pen' },
  ],
  ControlsComponent: DeskNameplateControls,
  buildMeshGroup: (params, sizeTier, baseMat, accentMat) => {
    const group = new THREE.Group();
    const { width, height, depth } = SIZE_SPECS[sizeTier];
    const baseStyle: BaseStyle = (params.baseStyle as BaseStyle) ?? 'l_stand';
    const nameFontId = (params.font as string) ?? 'BoldRounded';
    const titleFontId = (params.titleFont as string) ?? 'RoundedBold';
    const textGroup = buildCenteredTextGroup(
      params.name || 'NAME',
      params.title || '',
      nameFontId,
      titleFontId,
      width - 18,
      height * 0.78,
      accentMat
    );

    const EMBED_MM = 0.35;

    if (baseStyle === 'l_stand') {
      // 1. Slanted L-Stand: flat bottom foot + 18-deg tilted-back front plate
      const footThick = 4;
      const footMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, footThick, depth),
        baseMat
      );
      footMesh.position.set(0, footThick / 2, 0);
      footMesh.name = 'l_stand_foot';
      group.add(footMesh);

      const plateThick = 5;
      const tilt = (18 * Math.PI) / 180;
      const plateGroup = new THREE.Group();
      // Hinge bottom of tilted plate cleanly inside the foot
      plateGroup.position.set(0, (height / 2) * Math.cos(tilt) + footThick * 0.5, 0);
      plateGroup.rotation.x = -tilt;

      const plateMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, plateThick),
        baseMat
      );
      plateMesh.name = 'l_stand_plate';
      plateGroup.add(plateMesh);

      // Embed text 0.35mm into the front face (+plateThick / 2)
      textGroup.position.set(0, 0, plateThick / 2 - EMBED_MM);
      plateGroup.add(textGroup);
      group.add(plateGroup);
    } else if (baseStyle === 'wedge') {
      // 2. Triangular Wedge: cross-section extruded along X with -90° Y rotation so +x_shape -> +Z
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(depth, 0);
      shape.lineTo(depth * 0.25, height);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
      geo.rotateY(-Math.PI / 2);
      geo.translate(width / 2, 0, -depth / 2);

      const wedgeMesh = new THREE.Mesh(geo, baseMat);
      wedgeMesh.name = 'wedge_base';
      group.add(wedgeMesh);

      // Exact front face center and outward normal:
      // Bottom-front edge: (0, 0, +depth/2); Top edge: (0, height, -depth*0.25)
      const faceCenter = new THREE.Vector3(0, height / 2, depth * 0.125);
      const normal = new THREE.Vector3(0, 0.75 * depth, height).normalize();

      textGroup.position.copy(faceCenter).addScaledVector(normal, -EMBED_MM);
      textGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      group.add(textGroup);
    } else if (baseStyle === 'stepped') {
      // 3. Stepped Block: sturdy bottom plinth + upright upper face block
      const plinthH = 8;
      const plinthMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, plinthH, depth),
        baseMat
      );
      plinthMesh.position.set(0, plinthH / 2, 0);
      plinthMesh.name = 'stepped_plinth';
      group.add(plinthMesh);

      const upperH = height - 4;
      const upperD = depth * 0.55;
      const upperMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width - 4, upperH, upperD),
        baseMat
      );
      upperMesh.position.set(0, plinthH + upperH / 2 - 1, -depth * 0.1);
      upperMesh.name = 'stepped_upper';
      group.add(upperMesh);

      const frontZ = -depth * 0.1 + upperD / 2;
      const frontY = plinthH + upperH / 2 - 1;
      textGroup.position.set(0, frontY, frontZ - EMBED_MM);
      group.add(textGroup);
    } else {
      // 4. Flat Wall / Door Plaque: sleek flat rectangular plate with subtle raised rim
      const plaqueThick = 6;
      const plaqueMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, plaqueThick),
        baseMat
      );
      plaqueMesh.position.set(0, height / 2, 0);
      plaqueMesh.name = 'flat_plaque_plate';
      group.add(plaqueMesh);

      textGroup.position.set(0, height / 2, plaqueThick / 2 - EMBED_MM);
      group.add(textGroup);
    }

    return group;
  },
};
