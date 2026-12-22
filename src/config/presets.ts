import type { SizeTier } from '../types/storefront';

export interface FestivePreset {
  id: string;
  label: string;
  occasion: string;
  moduleId: string;
  sizeTier: SizeTier;
  baseColor: string;
  accentColor: string;
  params: Record<string, any>;
}

export const FESTIVE_PRESETS: FestivePreset[] = [
  {
    id: 'diwali-lamp',
    label: 'Diwali Lotus Lamp',
    occasion: 'Diwali',
    moduleId: 'shadow_lamp',
    sizeTier: 'M',
    baseColor: 'Terracotta',
    accentColor: 'Silk Gold',
    params: { motif: 'lotus', threshold: 128, invertMask: false, autoBridge: true },
  },
  {
    id: 'wedding-flip',
    label: 'Wedding Flip Name',
    occasion: 'Wedding',
    moduleId: 'dual_text_illusion',
    sizeTier: 'M',
    baseColor: 'Matte Black',
    accentColor: 'Silk Gold',
    params: {
      word1: 'ARJUN',
      word2: 'PRIYA',
      font: 'HeavyBlock',
      fillerSymbol: 'heart',
      fillerPosition: 'both',
      spacingFactor: 1.4,
      baseMargin: 12,
    },
  },
  {
    id: 'anniversary-flip',
    label: 'Anniversary LOVE/LIFE',
    occasion: 'Anniversary',
    moduleId: 'dual_text_illusion',
    sizeTier: 'M',
    baseColor: 'Crimson Red',
    accentColor: 'Arctic White',
    params: {
      word1: 'LOVE',
      word2: 'LIFE',
      font: 'RoundedBold',
      fillerSymbol: 'heart',
      fillerPosition: 'both',
      spacingFactor: 1.4,
      baseMargin: 12,
    },
  },
  {
    id: 'birthday-topper',
    label: 'Birthday Cake Topper',
    occasion: 'Birthday',
    moduleId: 'cake_topper',
    sizeTier: 'M',
    baseColor: 'Matte Black',
    accentColor: 'Silk Gold',
    params: { topLine: 'HAPPY 25TH', mainText: 'AARAV', font: 'BubbleDisplay' },
  },
  {
    id: 'housewarming-plaque',
    label: 'Housewarming Plaque',
    occasion: 'Housewarming',
    moduleId: 'house_nameplate',
    sizeTier: 'M',
    baseColor: 'Forest Green',
    accentColor: 'Silk Gold',
    params: { houseNo: '108', familyName: 'SHANTI VILLA', font: 'HeavySlab', screwHoles: true },
  },
  {
    id: 'pongal-keychain',
    label: 'Pongal Gift Keychain',
    occasion: 'Pongal',
    moduleId: 'keychain_flexi',
    sizeTier: 'M',
    baseColor: 'Terracotta',
    accentColor: 'Arctic White',
    params: { text: 'PONGAL', font: 'BoldRounded', textHeight: 2.2 },
  },
];
