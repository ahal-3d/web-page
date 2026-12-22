import type { OrderRecipe } from '../types/storefront';
import { safeGetItem, safeSetItem } from '../utils/safeStorage';

const STORE_CFG_KEY = 'ahal_store_config_v1';

export interface StoreConfigState {
  hiddenModuleIds: string[];
  priceOverrides: Record<string, Partial<Record<'S' | 'M' | 'L', number>>>;
  globalSalePercent: number;
  productSalePercent: Record<string, number>;
  lithophaneTiers: {
    assembled: number;
    diyKit: number;
    printOnly: number;
  };
  features: {
    giftPackingEnabled: boolean;
    printQueueEnabled: boolean;
    customCalculatorEnabled: boolean;
    supportRemovalDiscount: number;
    calculatorUrl: string;
  };
}

export const DEFAULT_STORE_CONFIG: StoreConfigState = {
  hiddenModuleIds: [],
  priceOverrides: {},
  globalSalePercent: 0,
  productSalePercent: {},
  lithophaneTiers: {
    assembled: 1299,
    diyKit: 999,
    printOnly: 699,
  },
  features: {
    giftPackingEnabled: false,
    printQueueEnabled: true,
    customCalculatorEnabled: true,
    supportRemovalDiscount: 50,
    calculatorUrl: 'https://ahalassociates-3d-calc.hf.space',
  },
};

export function getStoreConfig(): StoreConfigState {
  const raw = safeGetItem(STORE_CFG_KEY);
  if (!raw) return DEFAULT_STORE_CONFIG;
  try {
    const parsed = JSON.parse(raw) as Partial<StoreConfigState>;
    return {
      ...DEFAULT_STORE_CONFIG,
      ...parsed,
      lithophaneTiers: {
        ...DEFAULT_STORE_CONFIG.lithophaneTiers,
        ...(parsed.lithophaneTiers ?? {}),
      },
      features: {
        ...DEFAULT_STORE_CONFIG.features,
        ...(parsed.features ?? {}),
      },
    };
  } catch {
    return DEFAULT_STORE_CONFIG;
  }
}

export function saveStoreConfig(cfg: StoreConfigState): void {
  safeSetItem(STORE_CFG_KEY, JSON.stringify(cfg));
}

export function computeQueueEstimate(orders: OrderRecipe[]): {
  activeCount: number;
  estimatedDays: number;
  label: string;
} {
  const active = orders.filter(
    (o) => o.status !== 'Ready/Shipped' && (o as any).status !== 'Delivered' && (o as any).status !== 'Cancelled'
  );
  const totalHours = active.reduce((sum, o) => sum + ((o as any).estPrintHours ?? 3.5), 0);
  const estimatedDays = Math.max(2, Math.ceil(totalHours / 10) + 1);
  return {
    activeCount: active.length,
    estimatedDays,
    label:
      active.length === 0
        ? 'Printer Queue Clear — Ships in 2 Days'
        : `${active.length} active prints in queue · Est. dispatch in ${estimatedDays} days`,
  };
}
