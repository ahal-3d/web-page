import { FILAMENT_COLORS, STORE_CONFIG } from '../config/catalog';
import type { FilamentColor } from '../types/storefront';

const CONFIG_KEY = 'printcraft_live_config_v1';
const REQUESTS_KEY = 'printcraft_product_requests_v1';

export interface ModuleColorRule {
  baseColorIds: string[];
  accentColorIds: string[];
}

export interface LiveStoreConfig {
  dispatchBadge: string;
  embossMakersMark: boolean;
  outOfStockColorIds: string[];
  moduleColorRules?: Record<string, ModuleColorRule>;
  productThumbnails?: Record<string, string>;
  productPriceOverrides?: Record<string, Partial<Record<'S' | 'M' | 'L', number>>>;
}

export interface ProductIdeaRequest {
  id: string;
  idea: string;
  contact?: string;
  createdAt: string;
}

const ALL_COLOR_IDS = FILAMENT_COLORS.map((c) => c.id);

export const DEFAULT_MODULE_COLOR_RULES: Record<string, ModuleColorRule> = {
  lithophane: {
    baseColorIds: ['matte-black', 'arctic-white', 'matte-gray'],
    accentColorIds: ['arctic-white'],
  },
};

export function getLiveConfig(): LiveStoreConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LiveStoreConfig;
      return {
        ...parsed,
        moduleColorRules: {
          ...DEFAULT_MODULE_COLOR_RULES,
          ...(parsed.moduleColorRules ?? {}),
        },
      };
    }
  } catch {
    // ignore
  }
  return {
    dispatchBadge: STORE_CONFIG.dispatchBadge,
    embossMakersMark: true,
    outOfStockColorIds: FILAMENT_COLORS.filter((c) => !c.inStock).map((c) => c.id),
    moduleColorRules: { ...DEFAULT_MODULE_COLOR_RULES },
  };
}

export function saveLiveConfig(cfg: LiveStoreConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

export function getEffectiveFilamentColors(): FilamentColor[] {
  const cfg = getLiveConfig();
  return FILAMENT_COLORS.map((c) => ({
    ...c,
    inStock: !cfg.outOfStockColorIds.includes(c.id),
  }));
}

export function getModuleColorRule(moduleId: string, cfg?: LiveStoreConfig): ModuleColorRule {
  const config = cfg ?? getLiveConfig();
  const rule = config.moduleColorRules?.[moduleId];
  if (rule) {
    return {
      baseColorIds: rule.baseColorIds?.length ? rule.baseColorIds : ALL_COLOR_IDS,
      accentColorIds: rule.accentColorIds?.length ? rule.accentColorIds : ALL_COLOR_IDS,
    };
  }
  return {
    baseColorIds: ALL_COLOR_IDS,
    accentColorIds: ALL_COLOR_IDS,
  };
}

export function getAllowedModuleColors(
  moduleId: string,
  slot: 'base' | 'accent',
  effectiveColors?: FilamentColor[],
  cfg?: LiveStoreConfig
): FilamentColor[] {
  const colors = effectiveColors ?? getEffectiveFilamentColors();
  const rule = getModuleColorRule(moduleId, cfg);
  const allowedIds = slot === 'base' ? rule.baseColorIds : rule.accentColorIds;
  const filtered = colors.filter((c) => allowedIds.includes(c.id));
  return filtered.length > 0 ? filtered : colors;
}

export function getProductRequests(): ProductIdeaRequest[] {
  try {
    const raw = localStorage.getItem(REQUESTS_KEY);
    return raw ? (JSON.parse(raw) as ProductIdeaRequest[]) : [];
  } catch {
    return [];
  }
}

export function saveProductRequest(idea: string, contact?: string): ProductIdeaRequest {
  const entry: ProductIdeaRequest = {
    id: `REQ-${Math.floor(100 + Math.random() * 900)}`,
    idea: idea.trim(),
    contact: contact?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  const updated = [entry, ...getProductRequests()];
  localStorage.setItem(REQUESTS_KEY, JSON.stringify(updated));
  return entry;
}

/**
 * Resize and compress an uploaded product thumbnail client-side
 * (max 800px wide, WEBP/JPEG quality 0.82) for fast static storefront loading.
 */
export function compressThumbnailFile(file: File, maxWidth = 800, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const webp = canvas.toDataURL('image/webp', quality);
        if (webp.startsWith('data:image/webp')) {
          resolve(webp);
        } else {
          resolve(canvas.toDataURL('image/jpeg', quality));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
