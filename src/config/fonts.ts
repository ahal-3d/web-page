export interface PrintFontOption {
  id: string;
  label: string;
  url: string;
}

/**
 * 8 curated 3D-print-tested bold vector TTF fonts (zero thin/cursive fonts
 * that fail on 0.4 mm nozzles).
 */
export const PRINT_SAFE_FONTS: PrintFontOption[] = [
  { id: 'BoldRounded', label: 'Geometric Bold', url: '/fonts/Poppins-Black.ttf' },
  { id: 'ImpactBlock', label: 'Heavy Block', url: '/fonts/Anton-Regular.ttf' },
  { id: 'RoundedBold', label: 'Rounded Bold', url: '/fonts/ArchivoBlack-Regular.ttf' },
  { id: 'TallCondensed', label: 'Tall Condensed', url: '/fonts/BebasNeue-Regular.ttf' },
  { id: 'SquareTech', label: 'Square Tech', url: '/fonts/ChakraPetch-Bold.ttf' },
  { id: 'BubbleDisplay', label: 'Bubble Display', url: '/fonts/TitanOne-Regular.ttf' },
  { id: 'HeavySlab', label: 'Heavy Slab', url: '/fonts/AlfaSlabOne-Regular.ttf' },
  { id: 'ModernDeco', label: 'Modern Deco', url: '/fonts/Righteous-Regular.ttf' },
];

export function getPrintFontUrl(fontId?: string): string {
  return PRINT_SAFE_FONTS.find((f) => f.id === fontId)?.url ?? PRINT_SAFE_FONTS[0].url;
}
