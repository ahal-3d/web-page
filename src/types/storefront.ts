import type * as THREE from 'three';
import type React from 'react';

export type SizeTier = 'S' | 'M' | 'L';

export interface FilamentColor {
  id: string;
  name: string;
  hex: string;
  finish: 'matte' | 'silk' | 'gloss' | 'translucent';
  inStock: boolean;
}

export interface AddonOption {
  id: string;
  name: string;
  price: number;
  description: string;
}

export interface SizeTierConfig {
  label: string;
  price: number;
  maxChars?: number;
  dimensionsMm: string;
}

export interface ModuleControlsProps {
  params: Record<string, any>;
  onChange: (next: Record<string, any>) => void;
  sizeTier: SizeTier;
}

export interface ProductModule {
  id: string;
  name: string;
  tagline: string;
  category: string;
  defaultParams: Record<string, any>;
  sizeTiers: Record<SizeTier, SizeTierConfig>;
  addons: AddonOption[];
  supportsDarkRoom?: boolean;
  ControlsComponent: React.FC<ModuleControlsProps>;
  buildMeshGroup: (
    params: Record<string, any>,
    sizeTier: SizeTier,
    baseMat: THREE.Material,
    accentMat: THREE.Material,
    darkRoom?: boolean
  ) => THREE.Group;
}

export type OrderStatus = 'Confirmed' | 'Printing' | 'Finishing' | 'Ready/Shipped' | 'Cancelled';

export interface CustomerDetails {
  name: string;
  whatsapp: string;
  email?: string;
  notes?: string;
  quantity?: number;
  deadline?: string;
}

export interface OrderRecipe {
  orderId: string;
  type: 'order' | 'inquiry';
  module: string;
  sizeTier: SizeTier;
  baseColor: string;
  accentColor: string;
  addons: string[];
  params: Record<string, any>;
  totalPrice: number;
  customer: CustomerDetails;
  screenshotDataUrl?: string;
  status: OrderStatus;
  createdAt: string;
}
