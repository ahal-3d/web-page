import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { Lock, Download, ArrowLeft, RefreshCw, Layers, MessageCircle, Sliders, Lightbulb, Image as ImageIcon, Upload, Trash2, Check, XCircle } from 'lucide-react';
import { FILAMENT_COLORS, STORE_CONFIG } from '../config/catalog';
import { getModuleById, PRODUCT_MODULES } from '../modules/registry';
import { getOrderRecipes, updateOrderStatus } from '../services/storage';
import {
  deleteCloudOrder,
  fetchAllCloudOrders,
  subscribeCloudOrders,
  updateCloudOrderFields,
} from '../services/ordersDb';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import {
  compressThumbnailFile,
  DEFAULT_MODULE_COLOR_RULES,
  getLiveConfig,
  getModuleColorRule,
  getProductRequests,
  saveLiveConfig,
  type LiveStoreConfig,
  type ProductIdeaRequest,
} from '../services/configStore';
import {
  estimateMeshStats,
  exportBatchedBuildPlate3MF,
  exportBinarySTL,
  exportMultiBody3MF,
  formatSmartFilename,
} from '../services/exporters';
import { downloadOrder3DFile } from '../services/orderModelExporter';
import { extractWallSilhouetteMask } from '../utils/shadowLampGeometry';
import type { OrderRecipe, OrderStatus } from '../types/storefront';
import { Viewport3D } from './Viewport3D';

interface AdminDashboardProps {
  onBackToStore: () => void;
}

const STATUS_OPTIONS: OrderStatus[] = ['Confirmed', 'Printing', 'Finishing', 'Ready/Shipped', 'Cancelled'];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToStore }) => {
  const [authed] = useState(true);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [orders, setOrders] = useState<OrderRecipe[]>([]);
  const [selected, setSelected] = useState<OrderRecipe | null>(null);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [reconstructedGroup, setReconstructedGroup] = useState<THREE.Group | null>(null);
  const [adminTab, setAdminTab] = useState<'orders' | 'config' | 'thumbnails' | 'requests'>('orders');
  const [liveConfig, setLiveConfig] = useState<LiveStoreConfig>(() => getLiveConfig());
  const [configModuleId, setConfigModuleId] = useState<string>(PRODUCT_MODULES[0].id);
  const [requests, setRequests] = useState<ProductIdeaRequest[]>([]);
  const [thumbToast, setThumbToast] = useState<string>('');
  const [ordersError, setOrdersError] = useState<string>('');
  const [priceSaveMsg, setPriceSaveMsg] = useState<string>('');

  const toggleModuleColor = (moduleId: string, slot: 'base' | 'accent', colorId: string) => {
    const current = getModuleColorRule(moduleId, liveConfig);
    const list = slot === 'base' ? current.baseColorIds : current.accentColorIds;
    let nextList: string[];
    if (list.includes(colorId)) {
      // Keep at least 1 color allowed per slot
      if (list.length <= 1) return;
      nextList = list.filter((id) => id !== colorId);
    } else {
      nextList = [...list, colorId];
    }
    const nextRule = {
      baseColorIds: slot === 'base' ? nextList : current.baseColorIds,
      accentColorIds: slot === 'accent' ? nextList : current.accentColorIds,
    };
    const nextCfg: LiveStoreConfig = {
      ...liveConfig,
      moduleColorRules: {
        ...(liveConfig.moduleColorRules ?? {}),
        [moduleId]: nextRule,
      },
    };
    setLiveConfig(nextCfg);
    saveLiveConfig(nextCfg);
  };

  const resetModuleColors = (moduleId: string) => {
    const rules = { ...(liveConfig.moduleColorRules ?? {}) };
    if (DEFAULT_MODULE_COLOR_RULES[moduleId]) {
      rules[moduleId] = DEFAULT_MODULE_COLOR_RULES[moduleId];
    } else {
      delete rules[moduleId];
    }
    const nextCfg: LiveStoreConfig = { ...liveConfig, moduleColorRules: rules };
    setLiveConfig(nextCfg);
    saveLiveConfig(nextCfg);
  };

  const loadOrders = async () => {
    const res = await fetchAllCloudOrders();
    if (res.permissionDenied || res.error) {
      setOrdersError(
        res.permissionDenied
          ? 'Firestore permission denied: check your Firestore security rules for the orders collection.'
          : `Firestore error: ${res.error}`
      );
    } else {
      setOrdersError('');
    }
    let list = res.orders;
    if (list.length === 0) {
      list = await getOrderRecipes();
    }
    setOrders(list);
    setRequests(getProductRequests());
    setLiveConfig(getLiveConfig());
    if (list.length > 0 && !selected) {
      setSelected(list[0]);
    }
  };

  const toggleColorStock = (colorId: string) => {
    const nextOut = liveConfig.outOfStockColorIds.includes(colorId)
      ? liveConfig.outOfStockColorIds.filter((id) => id !== colorId)
      : [...liveConfig.outOfStockColorIds, colorId];
    const next = { ...liveConfig, outOfStockColorIds: nextOut };
    setLiveConfig(next);
    saveLiveConfig(next);
  };

  const updateDispatchBadge = (badge: string) => {
    const next = { ...liveConfig, dispatchBadge: badge };
    setLiveConfig(next);
    saveLiveConfig(next);
  };

  const toggleMakersMark = () => {
    const next = { ...liveConfig, embossMakersMark: !liveConfig.embossMakersMark };
    setLiveConfig(next);
    saveLiveConfig(next);
  };

  useEffect(() => {
    if (!authed) return;
    loadOrders();
    const unsub = subscribeCloudOrders(
      (cloudOrders) => {
        setOrdersError('');
        if (cloudOrders.length > 0) {
          setOrders(cloudOrders);
          setSelected((prev) => prev ?? cloudOrders[0]);
        }
      },
      (err) => {
        setOrdersError(
          err.permissionDenied
            ? 'Firestore permission denied: check your Firestore security rules for the orders collection.'
            : `Firestore listener error: ${err.message}`
        );
      }
    );
    return () => unsub();
  }, [authed]);

  useEffect(() => {
    if (!selected) {
      setReconstructedGroup(null);
      return;
    }
    let cancelled = false;
    const build = async () => {
      const mod = getModuleById(selected.module);
      const baseHex =
        FILAMENT_COLORS.find((c) => c.name === selected.baseColor)?.hex ?? '#1e2024';
      const accentHex =
        FILAMENT_COLORS.find((c) => c.name === selected.accentColor)?.hex ?? '#d4af37';

      const baseMat = new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.45 });
      const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.3 });
      const params = { ...(selected.params || {}) };

      if (
        selected.module === 'shadow_lamp' &&
        params.customImageDataUrl &&
        (!Array.isArray(params.maskGrid) || params.maskGrid.length !== 512 * 512)
      ) {
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = params.customImageDataUrl;
          });
          const mask = extractWallSilhouetteMask(img, {
            mode: params.silhouetteMode ?? 'solid',
            tolerance: params.bgTolerance ?? 30,
            threshold: params.threshold ?? 128,
            scale: (params.scalePct ?? 100) / 100,
            verticalOffset: (params.verticalOffsetPct ?? 0) / 100,
            invert: Boolean(params.invertMask),
          });
          params.maskGrid = Array.from(mask.grid);
          params.maskSize = mask.size;
        } catch {
          // ignore
        }
      }

      if (cancelled) return;
      const exportParams =
        selected.module === 'shadow_lamp'
          ? { ...params, exportIncludeBackCover: true, inspectInside: false }
          : params;
      const group = mod.buildMeshGroup(exportParams, selected.sizeTier, baseMat, accentMat);
      setReconstructedGroup(group);
    };
    build();
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    await updateOrderStatus(orderId, status);
    await updateCloudOrderFields(orderId, { status });
    setOrders((prev) => prev.map((o) => (o.orderId === orderId ? { ...o, status } : o)));
    if (selected?.orderId === orderId) {
      setSelected({ ...selected, status });
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!window.confirm(`Permanently delete order ${orderId} from Firestore?`)) return;
    const res = await deleteCloudOrder(orderId);
    if (!res.ok) {
      setOrdersError(`Failed to delete ${orderId}: ${res.error}`);
      return;
    }
    setOrders((prev) => {
      const next = prev.filter((o) => o.orderId !== orderId);
      if (selected?.orderId === orderId) {
        setSelected(next[0] ?? null);
      }
      return next;
    });
    setBatchIds((prev) => prev.filter((id) => id !== orderId));
  };

  const handleBatchExport = async () => {
    const targets = orders.filter((o) => batchIds.includes(o.orderId));
    if (targets.length === 0) return;
    const built = targets.map((o) => {
      const mod = getModuleById(o.module);
      const baseHex = FILAMENT_COLORS.find((c) => c.name === o.baseColor)?.hex ?? '#1e2024';
      const accentHex = FILAMENT_COLORS.find((c) => c.name === o.accentColor)?.hex ?? '#d4af37';
      const exportParams =
        o.module === 'shadow_lamp'
          ? { ...o.params, exportIncludeBackCover: true, inspectInside: false }
          : o.params;
      const group = mod.buildMeshGroup(
        exportParams,
        o.sizeTier,
        new THREE.MeshStandardMaterial({ color: baseHex }),
        new THREE.MeshStandardMaterial({ color: accentHex })
      );
      return { group, orderId: o.orderId };
    });
    await exportBatchedBuildPlate3MF(built);
  };

  const openWhatsAppTemplate = (order: OrderRecipe, template: 'upi' | 'ready' | 'image') => {
    const phone = order.customer.whatsapp.replace(/[^0-9]/g, '');
    const msgs = {
      upi: `Hi ${order.customer.name}, here is the UPI payment link for your order ${order.orderId} (₹${order.totalPrice}): upi://pay?pa=${STORE_CONFIG.upiId}&am=${order.totalPrice}&cu=INR`,
      ready: `Hi ${order.customer.name}, your custom 3D print (${order.orderId}) is finished and ready for dispatch!`,
      image: `Hi ${order.customer.name}, could you please share a clearer black-and-white silhouette image for order ${order.orderId}?`,
    };
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msgs[template])}`, '_blank');
  };

  const stats =
    reconstructedGroup && selected
      ? estimateMeshStats(reconstructedGroup, selected.totalPrice)
      : null;

  if (!authed) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-amber-400" />
              Admin Dashboard
            </h1>
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs text-slate-400 hover:text-white"
            >
              Back to Store
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Enter admin password to reconstruct JSON recipes and export print-ready .3mf / .stl files. (Default: <code className="text-amber-300">admin</code>)
          </p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          {authError && <p className="text-xs text-rose-400">{authError}</p>}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
          >
            Unlock Admin
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="h-14 border-b border-slate-800 px-4 flex items-center justify-between bg-slate-900/80">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToStore}
            className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 px-3 py-1.5 rounded-lg"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Storefront
          </button>
          <span className="font-bold text-sm text-white">Admin — Recipe Reconstruction & Export</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-800 rounded-lg p-0.5 mr-2">
            <button
              onClick={() => setAdminTab('orders')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                adminTab === 'orders' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-300'
              }`}
            >
              Orders ({orders.length})
            </button>
            <button
              onClick={() => setAdminTab('config')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                adminTab === 'config' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-300'
              }`}
            >
              <Sliders className="w-3 h-3" /> Config
            </button>
            <button
              onClick={() => setAdminTab('thumbnails')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                adminTab === 'thumbnails' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-300'
              }`}
            >
              <ImageIcon className="w-3 h-3" /> Catalogue
            </button>
            <button
              onClick={() => setAdminTab('requests')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                adminTab === 'requests' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-300'
              }`}
            >
              <Lightbulb className="w-3 h-3" /> Ideas ({requests.length})
            </button>
          </div>
          {batchIds.length > 0 && adminTab === 'orders' && (
            <button
              onClick={handleBatchExport}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 px-3 py-1.5 rounded-lg"
            >
              <Layers className="w-3.5 h-3.5" />
              Auto-Batch ({batchIds.length}) 256×256 .3mf
            </button>
          )}
          <button
            onClick={loadOrders}
            className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 px-3 py-1.5 rounded-lg"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </header>

      {adminTab === 'thumbnails' ? (
        <div className="p-6 max-w-6xl mx-auto w-full space-y-5 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <div>
              <h2 className="text-sm font-bold text-white">Catalogue: Thumbnails &amp; Size Prices</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Upload JPG/PNG/WEBP (auto-compressed to max 800px WEBP) or paste an image URL.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {thumbToast && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                  <Check className="w-3.5 h-3.5" /> {thumbToast}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(liveConfig, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'storefront-config.json';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700"
              >
                <Download className="w-3.5 h-3.5" /> Export Config JSON
              </button>
              <button
                type="button"
                onClick={async () => {
                  saveLiveConfig(liveConfig);
                  try {
                    await setDoc(doc(db, 'config', 'store'), liveConfig, { merge: true });
                    setThumbToast('Saved to Firestore!');
                  } catch {
                    setThumbToast('Saved locally (Firestore offline)');
                  }
                  setTimeout(() => setThumbToast(''), 2500);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950"
              >
                Save Changes
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRODUCT_MODULES.map((mod) => {
              const thumbUrl = liveConfig.productThumbnails?.[mod.id] ?? '';
              const updateThumb = (nextUrl: string) => {
                const nextThumbs = { ...(liveConfig.productThumbnails ?? {}) };
                if (nextUrl.trim()) {
                  nextThumbs[mod.id] = nextUrl.trim();
                } else {
                  delete nextThumbs[mod.id];
                }
                const nextCfg: LiveStoreConfig = { ...liveConfig, productThumbnails: nextThumbs };
                setLiveConfig(nextCfg);
                saveLiveConfig(nextCfg);
              };

              return (
                <div
                  key={mod.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[16/10] w-full bg-slate-950 relative overflow-hidden flex items-center justify-center border-b border-slate-800">
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={mod.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center p-4 space-y-1">
                        <ImageIcon className="w-7 h-7 text-slate-600 mx-auto" />
                        <div className="text-[11px] text-slate-500 font-medium">
                          Default Placeholder
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-bold text-white truncate">{mod.name}</div>
                      <div className="text-[11px] text-slate-400">{mod.category}</div>
                    </div>

                    <input
                      type="url"
                      value={thumbUrl.startsWith('data:') ? '' : thumbUrl}
                      onChange={(e) => updateThumb(e.target.value)}
                      placeholder={
                        thumbUrl.startsWith('data:')
                          ? 'Uploaded image (compressed)'
                          : 'Paste image URL (optional)...'
                      }
                      className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />

                    <div className="flex items-center gap-2">
                      <label className="flex-1 cursor-pointer inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 border border-slate-700">
                        <Upload className="w-3.5 h-3.5" />
                        Upload Image
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const compressed = await compressThumbnailFile(file, 800, 0.82);
                              updateThumb(compressed);
                              setThumbToast(`Updated ${mod.name}`);
                              setTimeout(() => setThumbToast(''), 2500);
                            } catch {
                              setThumbToast('Image upload failed');
                              setTimeout(() => setThumbToast(''), 2500);
                            } finally {
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      {thumbUrl && (
                        <button
                          type="button"
                          onClick={() => updateThumb('')}
                          title="Remove / Reset"
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-xs font-semibold text-rose-400 border border-slate-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Reset
                        </button>
                      )}
                    </div>

                    {/* Per-Size (S / M / L) Price Overrides */}
                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-300">
                          Size Prices (₹)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextOverrides = { ...(liveConfig.productPriceOverrides ?? {}) };
                            delete nextOverrides[mod.id];
                            const nextCfg: LiveStoreConfig = {
                              ...liveConfig,
                              productPriceOverrides: nextOverrides,
                            };
                            setLiveConfig(nextCfg);
                            saveLiveConfig(nextCfg);
                          }}
                          className="text-[10px] text-amber-400 hover:text-amber-300 underline"
                        >
                          Reset Prices
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['S', 'M', 'L'] as const).map((sz) => {
                          const defPrice = mod.sizeTiers[sz].price;
                          const val = liveConfig.productPriceOverrides?.[mod.id]?.[sz];
                          return (
                            <label key={sz} className="block space-y-0.5">
                              <span className="text-[10px] text-slate-400">
                                {sz} (₹{defPrice})
                              </span>
                              <input
                                type="number"
                                min={0}
                                placeholder={String(defPrice)}
                                value={val ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const parsed = raw === '' ? undefined : Math.max(0, Math.round(Number(raw)));
                                  const curMod = { ...(liveConfig.productPriceOverrides?.[mod.id] ?? {}) };
                                  if (parsed === undefined || Number.isNaN(parsed)) {
                                    delete curMod[sz];
                                  } else {
                                    curMod[sz] = parsed;
                                  }
                                  const nextCfg: LiveStoreConfig = {
                                    ...liveConfig,
                                    productPriceOverrides: {
                                      ...(liveConfig.productPriceOverrides ?? {}),
                                      [mod.id]: curMod,
                                    },
                                  };
                                  setLiveConfig(nextCfg);
                                  saveLiveConfig(nextCfg);
                                }}
                                className="w-full px-2 py-1 rounded-md bg-slate-950 border border-slate-700 text-xs text-white focus:border-amber-500 outline-none"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : adminTab === 'config' ? (
        <div className="p-6 max-w-2xl mx-auto w-full space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Live Storefront Config Manager</h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Estimated Dispatch Badge</label>
              <input
                value={liveConfig.dispatchBadge}
                onChange={(e) => updateDispatchBadge(e.target.value)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1">
              <span>Subtle Maker&apos;s Mark on Underside (disable for corporate orders)</span>
              <input
                type="checkbox"
                checked={liveConfig.embossMakersMark}
                onChange={toggleMakersMark}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
            <div className="pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-300 mb-2">
                Filament Inventory (Click to toggle In-Stock / Out-of-Stock)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FILAMENT_COLORS.map((c) => {
                  const inStock = !liveConfig.outOfStockColorIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      onClick={() => toggleColorStock(c.id)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs transition ${
                        inStock
                          ? 'bg-slate-800/80 border-emerald-500/40 text-white'
                          : 'bg-slate-950 border-rose-500/40 text-slate-500 line-through'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-slate-600 shrink-0"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span className="truncate">{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Per-Product Allowed Colors */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">
                  Per-Product Allowed Colors
                </div>
                <button
                  type="button"
                  onClick={() => resetModuleColors(configModuleId)}
                  className="text-[11px] text-amber-400 hover:text-amber-300 underline"
                >
                  Reset Product
                </button>
              </div>
              <select
                value={configModuleId}
                onChange={(e) => setConfigModuleId(e.target.value)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {PRODUCT_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              {(() => {
                const rule = getModuleColorRule(configModuleId, liveConfig);
                return (
                  <div className="space-y-3 pt-1">
                    <div>
                      <div className="text-[11px] text-slate-400 mb-1.5">
                        Allowed Base Filament Colors ({rule.baseColorIds.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {FILAMENT_COLORS.map((c) => {
                          const enabled = rule.baseColorIds.includes(c.id);
                          return (
                            <button
                              key={`base-${c.id}`}
                              type="button"
                              onClick={() => toggleModuleColor(configModuleId, 'base', c.id)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] transition ${
                                enabled
                                  ? 'bg-amber-500/15 border-amber-500/70 text-white'
                                  : 'bg-slate-950 border-slate-800 text-slate-500'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-slate-600"
                                style={{ backgroundColor: c.hex }}
                              />
                              {c.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-400 mb-1.5">
                        Allowed Accent Filament Colors ({rule.accentColorIds.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {FILAMENT_COLORS.map((c) => {
                          const enabled = rule.accentColorIds.includes(c.id);
                          return (
                            <button
                              key={`accent-${c.id}`}
                              type="button"
                              onClick={() => toggleModuleColor(configModuleId, 'accent', c.id)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] transition ${
                                enabled
                                  ? 'bg-amber-500/15 border-amber-500/70 text-white'
                                  : 'bg-slate-950 border-slate-800 text-slate-500'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-slate-600"
                                style={{ backgroundColor: c.hex }}
                              />
                              {c.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-emerald-400">
                        {priceSaveMsg}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          saveLiveConfig(liveConfig);
                          try {
                            await setDoc(doc(db, 'config', 'store'), liveConfig, { merge: true });
                            setPriceSaveMsg('Saved to cloud!');
                          } catch (err) {
                            console.warn('[Admin Config] Firestore sync failed:', err);
                            setPriceSaveMsg('Saved locally (cloud sync failed)');
                          }
                          setTimeout(() => setPriceSaveMsg(''), 3000);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
                      >
                        Save Catalog Prices
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Per-Product, Per-Size (S / M / L) Catalog Prices */}
              {(() => {
                const mod = getModuleById(configModuleId);
                if (!mod) return null;
                const currentOverrides = liveConfig.productPriceOverrides?.[configModuleId] ?? {};
                const updateSizePrice = (size: 'S' | 'M' | 'L', raw: string) => {
                  const parsed = raw === '' ? undefined : Math.max(0, Math.round(Number(raw)));
                  const nextMap = { ...currentOverrides };
                  if (parsed === undefined || Number.isNaN(parsed)) {
                    delete nextMap[size];
                  } else {
                    nextMap[size] = parsed;
                  }
                  const nextOverrides = {
                    ...(liveConfig.productPriceOverrides ?? {}),
                    [configModuleId]: nextMap,
                  };
                  const nextCfg: LiveStoreConfig = {
                    ...liveConfig,
                    productPriceOverrides: nextOverrides,
                  };
                  setLiveConfig(nextCfg);
                  saveLiveConfig(nextCfg);
                  setDoc(doc(db, 'config', 'store'), nextCfg, { merge: true }).catch((err) =>
                    console.warn('[Admin Config] Firestore sync failed:', err)
                  );
                };
                const resetSizePrices = () => {
                  const nextOverrides = { ...(liveConfig.productPriceOverrides ?? {}) };
                  delete nextOverrides[configModuleId];
                  const nextCfg: LiveStoreConfig = {
                    ...liveConfig,
                    productPriceOverrides: nextOverrides,
                  };
                  setLiveConfig(nextCfg);
                  saveLiveConfig(nextCfg);
                  setDoc(doc(db, 'config', 'store'), nextCfg, { merge: true }).catch((err) =>
                    console.warn('[Admin Config] Firestore sync failed:', err)
                  );
                };
                return (
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-300">
                        Catalog Size Prices (₹)
                      </span>
                      <button
                        type="button"
                        onClick={resetSizePrices}
                        className="text-[11px] text-amber-400 hover:text-amber-300 underline"
                      >
                        Reset to Default
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['S', 'M', 'L'] as const).map((sz) => {
                        const defaultPrice = mod.sizeTiers[sz].price;
                        const val = currentOverrides[sz];
                        return (
                          <label key={sz} className="block space-y-1">
                            <span className="text-[11px] text-slate-400">
                              {sz} ({mod.sizeTiers[sz].label}) · Def ₹{defaultPrice}
                            </span>
                            <input
                              type="number"
                              min={0}
                              placeholder={String(defaultPrice)}
                              value={val ?? ''}
                              onChange={(e) => updateSizePrice(sz, e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:border-amber-500 outline-none"
                            />
                          </label>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-emerald-400">
                        {priceSaveMsg}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          saveLiveConfig(liveConfig);
                          try {
                            await setDoc(doc(db, 'config', 'store'), liveConfig, { merge: true });
                            setPriceSaveMsg('Saved to cloud!');
                          } catch (err) {
                            console.warn('[Admin Config] Firestore sync failed:', err);
                            setPriceSaveMsg('Saved locally (cloud sync failed)');
                          }
                          setTimeout(() => setPriceSaveMsg(''), 3000);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
                      >
                        Save Catalog Prices
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      ) : adminTab === 'requests' ? (
        <div className="p-6 max-w-2xl mx-auto w-full space-y-3">
          <h2 className="text-sm font-bold text-white">Customer &ldquo;Request a New Product&rdquo; Ideas</h2>
          {requests.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 text-center">No product requests yet.</div>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-mono text-amber-400">{r.id}</span>
                  <span className="text-slate-500">{new Date(r.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="text-sm text-white">{r.idea}</p>
                {r.contact && <p className="text-xs text-slate-400">Contact: {r.contact}</p>}
              </div>
            ))
          )}
        </div>
      ) : (
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Orders list */}
        <div className="lg:col-span-5 border-r border-slate-800 overflow-y-auto p-4 space-y-3 max-h-[calc(100vh-3.5rem)]">
          {ordersError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
              {ordersError}
            </div>
          )}
          {orders.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-sm">
              No orders or inquiries yet. Place a test order in the storefront!
            </div>
          ) : (
            orders.map((o) => (
              <div
                key={o.orderId}
                onClick={() => setSelected(o)}
                className={`p-3 rounded-xl border cursor-pointer transition flex gap-3 ${
                  selected?.orderId === o.orderId
                    ? 'bg-slate-800/90 border-amber-500'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={batchIds.includes(o.orderId)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() =>
                    setBatchIds((prev) =>
                      prev.includes(o.orderId)
                        ? prev.filter((id) => id !== o.orderId)
                        : [...prev, o.orderId]
                    )
                  }
                  className="accent-amber-500 w-4 h-4 mt-1 shrink-0"
                />
                {o.screenshotDataUrl && (
                  <img
                    src={o.screenshotDataUrl}
                    alt={o.orderId}
                    className="w-16 h-16 rounded-lg object-cover border border-slate-700 shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-amber-400">{o.orderId}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        o.type === 'inquiry'
                          ? 'bg-purple-500/20 text-purple-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {o.type === 'inquiry' ? 'Inquiry' : `₹${o.totalPrice}`}
                    </span>
                  </div>
                  <div className="text-white font-medium truncate">
                    {o.customer.name} • {o.customer.whatsapp}
                  </div>
                  <div className="text-slate-400 truncate">
                    {o.module} ({o.sizeTier}) • {o.baseColor}/{o.accentColor}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Reconstruction & Export */}
        <div className="lg:col-span-7 flex flex-col h-[calc(100vh-3.5rem)]">
          {selected ? (
            <>
              <div className="flex-1 min-h-[260px] relative">
                <Viewport3D meshGroup={reconstructedGroup} />
                <div className="absolute top-3 left-3 bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-1.5 text-xs">
                  Reconstructed from JSON Recipe: <span className="font-mono text-amber-400">{selected.orderId}</span>
                </div>
              </div>
              <div className="p-4 border-t border-slate-800 bg-slate-900/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Status:</span>
                    <select
                      value={selected.status}
                      onChange={(e) =>
                        handleStatusChange(selected.orderId, e.target.value as OrderStatus)
                      }
                      className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {selected.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(selected.orderId, 'Cancelled')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[11px] font-semibold text-amber-300"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel Order
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(selected.orderId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-[11px] font-semibold text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                    <div className="flex items-center gap-1.5 ml-2">
                      <span className="text-xs text-slate-400">Price ₹:</span>
                      <input
                        type="number"
                        min={0}
                        value={selected.totalPrice}
                        onChange={async (e) => {
                          const nextPrice = Math.max(0, Number(e.target.value) || 0);
                          setSelected({ ...selected, totalPrice: nextPrice });
                          setOrders((prev) =>
                            prev.map((o) =>
                              o.orderId === selected.orderId ? { ...o, totalPrice: nextPrice } : o
                            )
                          );
                          await updateCloudOrderFields(selected.orderId, { totalPrice: nextPrice });
                        }}
                        className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-amber-300 font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        if (selected.module === 'shadow_lamp') {
                          downloadOrder3DFile(selected);
                        } else if (reconstructedGroup) {
                          exportMultiBody3MF(
                            reconstructedGroup,
                            formatSmartFilename(selected, '3mf')
                          );
                        }
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
                    >
                      <Download className="w-4 h-4" />
                      Download Multi-Body .3mf
                    </button>
                    <button
                      onClick={() =>
                        reconstructedGroup &&
                        exportBinarySTL(
                          reconstructedGroup,
                          formatSmartFilename(selected, 'stl')
                        )
                      }
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 transition"
                    >
                      <Download className="w-4 h-4" />
                      .stl
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {stats && (
                    <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-300">
                      Est. PLA: <strong className="text-white">{stats.grams}g</strong> • Cost:{' '}
                      <strong className="text-rose-400">₹{stats.filamentCost}</strong> • Profit:{' '}
                      <strong className="text-emerald-400">₹{stats.profit}</strong>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => openWhatsAppTemplate(selected, 'upi')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-600/40 text-emerald-300 hover:bg-emerald-600/30"
                    >
                      <MessageCircle className="w-3 h-3" /> Send UPI
                    </button>
                    <button
                      onClick={() => openWhatsAppTemplate(selected, 'ready')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600/20 border border-sky-600/40 text-sky-300 hover:bg-sky-600/30"
                    >
                      <MessageCircle className="w-3 h-3" /> Print Ready
                    </button>
                    <button
                      onClick={() => openWhatsAppTemplate(selected, 'image')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600/20 border border-amber-600/40 text-amber-300 hover:bg-amber-600/30"
                    >
                      <MessageCircle className="w-3 h-3" /> Better Image
                    </button>
                  </div>
                </div>

                <pre className="text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-lg p-2.5 overflow-x-auto text-slate-300 max-h-28">
                  {JSON.stringify(
                    {
                      orderId: selected.orderId,
                      module: selected.module,
                      sizeTier: selected.sizeTier,
                      baseColor: selected.baseColor,
                      accentColor: selected.accentColor,
                      addons: selected.addons,
                      params: selected.params,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
              Select an order to reconstruct its 3D model
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
