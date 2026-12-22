import type { FilamentColor } from '../types/storefront';

export const FILAMENT_COLORS: FilamentColor[] = [
  { id: 'matte-black', name: 'Matte Black', hex: '#1e2024', finish: 'matte', inStock: true },
  { id: 'arctic-white', name: 'Arctic White', hex: '#f4f4f6', finish: 'matte', inStock: true },
  { id: 'matte-gray', name: 'Matte Gray', hex: '#6b7280', finish: 'matte', inStock: true },
  { id: 'silk-gold', name: 'Silk Gold', hex: '#d4af37', finish: 'silk', inStock: true },
  { id: 'crimson-red', name: 'Crimson Red', hex: '#c82333', finish: 'gloss', inStock: true },
  { id: 'cobalt-blue', name: 'Cobalt Blue', hex: '#1d4ed8', finish: 'gloss', inStock: true },
  { id: 'forest-green', name: 'Forest Green', hex: '#15803d', finish: 'matte', inStock: true },
  { id: 'terracotta', name: 'Terracotta', hex: '#c2593f', finish: 'matte', inStock: true },
  { id: 'silk-silver', name: 'Silk Silver', hex: '#a8b0b8', finish: 'silk', inStock: false },
];

export const STORE_CONFIG = {
  brandName: 'PrintCraft by Ahal 3D Printing',
  companyName: 'Ahal 3D Printing',
  dispatchBadge: 'Ships in 2–3 days',
  upiId: 'printcraft3d@upi',
  upiName: 'PrintCraft 3D Studio',
  whatsappNumber: '919876543210',
  adminPassword: 'admin', // Change before production deploy
  discordWebhookUrl: '',
  telegramBotToken: '',
  telegramChatId: '',
};
