import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './services/firebase';
import * as THREE from 'three';
import {
  ArrowLeft,
  Box,
  ChevronDown,
  CreditCard,
  Eye,
  Lightbulb,
  Moon,
  PackageSearch,
  RotateCcw,
  Share2,
  ShoppingBag,
  Sparkles,
  Sun,
} from 'lucide-react';
import { PRODUCT_MODULES } from './modules/registry';
import type { FestivePreset } from './config/presets';
import {
  getAllowedModuleColors,
  getEffectiveFilamentColors,
  getLiveConfig,
  saveLiveConfig,
  saveProductRequest,
} from './services/configStore';
import { generateAndShareDesignCard } from './utils/shareCard';
import { exportGroupToGlbUrl } from './utils/arPreview';
import type { SizeTier } from './types/storefront';
import { Viewport3D, type Viewport3DHandle } from './components/Viewport3D';
import { CatalogHome } from './components/CatalogHome';
import { CheckoutModal } from './components/CheckoutModal';
import { BasketDrawer, type BasketItem } from './components/BasketDrawer';
import { AdminGoogleGate } from './components/AdminGoogleGate';
import { UnifiedAdminDashboard } from './components/UnifiedAdminDashboard';
import { OrderTracker } from './components/OrderTracker';
import { SHADOW_LAMP_SPECS } from './modules/shadow-lamp/ShadowLampModule';
import { preloadAllPrintFonts } from './utils/cadText';
import { purgeOversizedLocalStorage } from './utils/safeStorage';
import { computeQueueEstimate, getStoreConfig, type StoreConfigState } from './services/storeConfig';
import { fetchCloudStoreConfig, fetchPublicQueue } from './services/cloudSync';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './services/firebase';

type StudioTab = 'design' | 'size' | 'colors';

export function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => window.location.pathname === '/admin' || window.location.hash === '#/admin'
  );
  const [isTrackRoute, setIsTrackRoute] = useState(() =>
    window.location.pathname.startsWith('/track')
  );
  const initialTrackId = window.location.pathname.startsWith('/track/')
    ? window.location.pathname.replace('/track/', '')
    : '';

  // View 1: Catalog Home (default) vs View 2: Dedicated 3D Studio
  const [viewMode, setViewMode] = useState<'catalog' | 'studio'>('catalog');
  const [studioTab, setStudioTab] = useState<StudioTab>('design');
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const [activeModuleId, setActiveModuleId] = useState(PRODUCT_MODULES[1]?.id ?? PRODUCT_MODULES[0].id);
  const activeModule = useMemo(
    () => PRODUCT_MODULES.find((m) => m.id === activeModuleId) ?? PRODUCT_MODULES[0],
    [activeModuleId]
  );

  const [liveColors, setLiveColors] = useState(() => getEffectiveFilamentColors());
  const [liveDispatchBadge, setLiveDispatchBadge] = useState(() => getLiveConfig().dispatchBadge);
  const [liveThumbnails, setLiveThumbnails] = useState<Record<string, string>>(
    () => getLiveConfig().productThumbnails ?? {}
  );
  const [livePriceOverrides, setLivePriceOverrides] = useState<
    Record<string, Partial<Record<SizeTier, number>>>
  >(() => getLiveConfig().productPriceOverrides ?? {});
  const [sizeTier, setSizeTier] = useState<SizeTier>('M');
  const [baseColor, setBaseColor] = useState(liveColors[0].name);
  const [accentColor, setAccentColor] = useState(liveColors[2]?.name ?? liveColors[0].name);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [moduleParams, setModuleParams] = useState<Record<string, any>>(
    (PRODUCT_MODULES[1] ?? PRODUCT_MODULES[0]).defaultParams
  );
  const [darkRoom, setDarkRoom] = useState(false);
  const [showSizeRef, setShowSizeRef] = useState(false);

  const [modalMode, setModalMode] = useState<'order' | 'inquiry' | null>(null);
  const [capturedScreenshot, setCapturedScreenshot] = useState('');
  const [fontsReady, setFontsReady] = useState(false);
  const [arGlbUrl, setArGlbUrl] = useState<string | null>(null);
  const [ideaInput, setIdeaInput] = useState('');
  const [ideaSaved, setIdeaSaved] = useState(false);
  const viewportRef = useRef<Viewport3DHandle>(null);
  const switcherRef = useRef<HTMLDivElement>(null);

  const refreshLiveConfig = () => {
    const cfg = getLiveConfig();
    setLiveColors(getEffectiveFilamentColors());
    setLiveDispatchBadge(cfg.dispatchBadge);
    setLiveThumbnails(cfg.productThumbnails ?? {});
    setLivePriceOverrides(cfg.productPriceOverrides ?? {});
  };

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'config', 'store'),
      (snap) => {
        if (!snap.exists()) return;
        const cloud = snap.data() as Partial<ReturnType<typeof getLiveConfig>>;
        const merged = { ...getLiveConfig(), ...cloud };
        saveLiveConfig(merged);
        refreshLiveConfig();
      },
      (err) => {
        console.warn('[Storefront] config/store sync error:', err);
      }
    );
    return () => unsub();
  }, []);

  const [storeCfg, setStoreCfg] = useState<StoreConfigState>(() => getStoreConfig());
  const [cloudQueueLabel, setCloudQueueLabel] = useState<string | undefined>(undefined);
  const [customerUser, setCustomerUser] = useState<User | null>(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const [basket, setBasket] = useState<BasketItem[]>(() => {
    try {
      const raw = localStorage.getItem('ahal_basket_v1');
      return raw ? (JSON.parse(raw) as BasketItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('ahal_basket_v1', JSON.stringify(basket));
    } catch {
      // ignore
    }
  }, [basket]);

  const handleAddToBasket = () => {
    const shot = viewMode === 'studio' ? viewportRef.current?.captureScreenshot() ?? '' : '';
    const item: BasketItem = {
      id: `BSK-${Date.now()}`,
      moduleId: activeModule.id,
      moduleName: activeModule.name,
      sizeTier,
      baseColor,
      accentColor,
      addons: selectedAddons,
      params: moduleParams,
      price: totalPrice,
      screenshotDataUrl: shot,
    };
    setBasket((prev) => [item, ...prev]);
    setBasketOpen(true);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setCustomerUser(u));
    return () => unsub();
  }, []);

  const handleCustomerSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.warn('Optional sign-in cancelled/failed:', err);
    }
  };

  const handleCustomerSignOut = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    purgeOversizedLocalStorage();
    preloadAllPrintFonts().then(() => setFontsReady(true));
    fetchCloudStoreConfig().then((cfg) => setStoreCfg(cfg));
    fetchPublicQueue().then((q) => {
      if (q.activeCount > 0) {
        setCloudQueueLabel(
          `${q.activeCount} active prints in queue · Est. dispatch in ${q.estimatedDays} days`
        );
      }
    });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setIsAdminRoute(
        window.location.pathname === '/admin' || window.location.hash === '#/admin'
      );
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!isAdminRoute) return;
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, [isAdminRoute]);

  // Close product switcher dropdown on outside click
  useEffect(() => {
    if (!switcherOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [switcherOpen]);

  const openProductInStudio = (id: string) => {
    const nextMod = PRODUCT_MODULES.find((m) => m.id === id) ?? PRODUCT_MODULES[0];
    setActiveModuleId(nextMod.id);
    setModuleParams(nextMod.defaultParams);
    setSelectedAddons([]);
    setStudioTab('design');
    setSwitcherOpen(false);
    // Auto-dark room mode for lighting/projection products; bright studio for standard products
    setDarkRoom(Boolean(nextMod.supportsDarkRoom));
    setViewMode('studio');
  };

  const applyFestivePreset = (preset: FestivePreset) => {
    const nextMod = PRODUCT_MODULES.find((m) => m.id === preset.moduleId);
    setActiveModuleId(preset.moduleId);
    setSizeTier(preset.sizeTier);
    setBaseColor(preset.baseColor);
    setAccentColor(preset.accentColor);
    setModuleParams(preset.params);
    setSelectedAddons([]);
    setStudioTab('design');
    setDarkRoom(Boolean(nextMod?.supportsDarkRoom));
    setViewMode('studio');
  };

  const handleShareDesign = async () => {
    const shot = viewportRef.current?.captureScreenshot() ?? '';
    await generateAndShareDesignCard({
      screenshotDataUrl: shot,
      productName: activeModule.name,
      sizeTier,
      baseColor,
      accentColor,
      price: totalPrice,
    });
  };

  const handleOpenArPreview = async () => {
    try {
      const url = await exportGroupToGlbUrl(meshGroup);
      setArGlbUrl(url);
    } catch (err) {
      console.error('AR export error:', err);
    }
  };

  const handleIdeaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaInput.trim()) return;
    saveProductRequest(ideaInput);
    setIdeaInput('');
    setIdeaSaved(true);
    setTimeout(() => setIdeaSaved(false), 3000);
  };

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]
    );
  };

  const totalPrice = useMemo(() => {
    const base =
      livePriceOverrides[activeModule.id]?.[sizeTier] ?? activeModule.sizeTiers[sizeTier].price;
    const addonsSum = activeModule.addons
      .filter((a) => selectedAddons.includes(a.id))
      .reduce((sum, a) => sum + a.price, 0);
    return base + addonsSum;
  }, [activeModule, sizeTier, selectedAddons, livePriceOverrides]);

  const allowedBaseColors = useMemo(
    () => getAllowedModuleColors(activeModule.id, 'base', liveColors),
    [activeModule.id, liveColors]
  );
  const allowedAccentColors = useMemo(
    () => getAllowedModuleColors(activeModule.id, 'accent', liveColors),
    [activeModule.id, liveColors]
  );

  // Snap selected colors to valid allowed colors whenever module or config changes
  useEffect(() => {
    if (!allowedBaseColors.some((c) => c.name === baseColor && c.inStock)) {
      const firstInStock = allowedBaseColors.find((c) => c.inStock) ?? allowedBaseColors[0];
      if (firstInStock) setBaseColor(firstInStock.name);
    }
    if (!allowedAccentColors.some((c) => c.name === accentColor && c.inStock)) {
      const firstInStock = allowedAccentColors.find((c) => c.inStock) ?? allowedAccentColors[0];
      if (firstInStock) setAccentColor(firstInStock.name);
    }
  }, [allowedBaseColors, allowedAccentColors, baseColor, accentColor]);

  const meshGroup = useMemo(() => {
    const baseCol =
      allowedBaseColors.find((c) => c.name === baseColor) ?? allowedBaseColors[0] ?? liveColors[0];
    const accentCol =
      allowedAccentColors.find((c) => c.name === accentColor) ??
      allowedAccentColors[0] ??
      liveColors[0];

    const baseMat = new THREE.MeshStandardMaterial({
      color: baseCol.hex,
      roughness: baseCol.finish === 'matte' ? 0.75 : baseCol.finish === 'silk' ? 0.28 : 0.4,
      metalness: baseCol.finish === 'silk' ? 0.35 : 0.05,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentCol.hex,
      roughness: accentCol.finish === 'matte' ? 0.75 : accentCol.finish === 'silk' ? 0.28 : 0.4,
      metalness: accentCol.finish === 'silk' ? 0.35 : 0.05,
    });

    try {
      return activeModule.buildMeshGroup(moduleParams, sizeTier, baseMat, accentMat, darkRoom);
    } catch (err) {
      console.error('Failed to build 3D mesh group:', err);
      return new THREE.Group();
    }
  }, [activeModule, moduleParams, sizeTier, baseColor, accentColor, darkRoom, fontsReady, allowedBaseColors, allowedAccentColors, liveColors]);

  const openModal = (mode: 'order' | 'inquiry') => {
    const shot = viewMode === 'studio' ? viewportRef.current?.captureScreenshot() ?? '' : '';
    setCapturedScreenshot(shot);
    setModalMode(mode);
  };

  if (isAdminRoute) {
    return (
      <AdminGoogleGate
        onBackToStore={() => {
          refreshLiveConfig();
          setIsAdminRoute(false);
        }}
      >
        <UnifiedAdminDashboard
          onBackToStore={() => {
            refreshLiveConfig();
            setIsAdminRoute(false);
          }}
        />
      </AdminGoogleGate>
    );
  }

  if (isTrackRoute) {
    return (
      <OrderTracker
        initialOrderId={initialTrackId}
        onBackToStore={() => setIsTrackRoute(false)}
      />
    );
  }

  const queueBanner = useMemo(
    () =>
      storeCfg.features.printQueueEnabled
        ? cloudQueueLabel ?? computeQueueEstimate([]).label
        : undefined,
    [storeCfg.features.printQueueEnabled, cloudQueueLabel]
  );

  // VIEW 1: Storefront Catalog Home
  if (viewMode === 'catalog') {
    return (
      <>
        <CatalogHome
          modules={PRODUCT_MODULES.filter((m) => !storeCfg.hiddenModuleIds.includes(m.id))}
          dispatchBadge={liveDispatchBadge}
          queueBanner={queueBanner}
          productThumbnails={liveThumbnails}
          priceOverrides={livePriceOverrides}
          customerUser={customerUser}
          basketCount={basket.length}
          onOpenBasket={() => setBasketOpen(true)}
          onSignIn={handleCustomerSignIn}
          onSignOut={handleCustomerSignOut}
          onSelectProduct={openProductInStudio}
          onApplyPreset={applyFestivePreset}
          onOpenInquiry={() => openModal('inquiry')}
          onOpenTrack={() => setIsTrackRoute(true)}
        />
        <BasketDrawer
        open={basketOpen}
        items={basket}
        onClose={() => setBasketOpen(false)}
        onRemoveItem={(id) => setBasket((prev) => prev.filter((i) => i.id !== id))}
        onCheckoutBasket={() => {
          setBasketOpen(false);
          openModal('order');
        }}
      />

      {modalMode && (
          <CheckoutModal
            mode={modalMode}
            moduleId={activeModule.id}
            moduleName={modalMode === 'inquiry' ? 'Custom Order / Bulk Quote' : activeModule.name}
            sizeTier={sizeTier}
            baseColor={baseColor}
            accentColor={accentColor}
            addons={selectedAddons}
            params={moduleParams}
            totalPrice={totalPrice}
            screenshotDataUrl={capturedScreenshot}
            initialCustomerName={customerUser?.displayName || ''}
            customerEmail={customerUser?.email || undefined}
            onClose={() => setModalMode(null)}
          />
        )}
      </>
    );
  }

  // VIEW 2: Dedicated 3D Studio
  const Controls = activeModule.ControlsComponent;

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F6F7F9] text-[#111827] overflow-hidden">
      {/* Studio Top Bar */}
      <header className="h-14 shrink-0 bg-white border-b border-[#E5E7EB] px-3 sm:px-4 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => setViewMode('catalog')}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">All Products</span>
            <span className="sm:hidden">Catalog</span>
          </button>

          <span className="h-5 w-px bg-[#E5E7EB] shrink-0" />

          <div className="font-bold text-sm sm:text-[15px] text-[#111827] truncate max-w-[140px] sm:max-w-[260px]">
            {activeModule.name}
          </div>

          {/* Compact Switch Product Dropdown */}
          <div className="relative" ref={switcherRef}>
            <button
              onClick={() => setSwitcherOpen((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] text-xs font-semibold text-[#374151] transition"
            >
              Switch Product
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setSwitcherOpen((v) => !v)}
              aria-label="Switch Product"
              className="sm:hidden inline-flex items-center justify-center p-1.5 rounded-lg bg-[#F3F4F6] text-[#374151]"
            >
              <ChevronDown className="w-4 h-4" />
            </button>

            {switcherOpen && (
              <div className="absolute left-0 top-full mt-2 w-72 max-h-80 overflow-y-auto bg-white rounded-2xl border border-[#E5E7EB] shadow-xl p-1.5 z-50">
                {PRODUCT_MODULES.map((mod) => (
                  <button
                    key={mod.id}
                    onClick={() => openProductInStudio(mod.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition flex items-center justify-between gap-2 ${
                      mod.id === activeModule.id
                        ? 'bg-[#FFF4F0] text-[#D95D39] font-bold'
                        : 'text-[#374151] hover:bg-[#F3F4F6] font-medium'
                    }`}
                  >
                    <span className="truncate">{mod.name}</span>
                    <span className="text-[11px] text-[#6B7280] shrink-0">
                      ₹{mod.sizeTiers.S.price}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setBasketOpen(true)}
            className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] transition"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Basket</span>
            {basket.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#D95D39] text-white text-[10px] font-bold">
                {basket.length}
              </span>
            )}
          </button>
          <button
            onClick={handleShareDesign}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] transition"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Share Preview</span>
          </button>
          <button
            onClick={() => setIsTrackRoute(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] transition"
          >
            <PackageSearch className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Track Order</span>
          </button>
        </div>
      </header>

      {/* Main Studio Body: Mobile 45/55 stacked, Desktop 65/35 split */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* 3D Viewport Area */}
        <section className="h-[45%] lg:h-full lg:flex-1 relative shrink-0 border-b lg:border-b-0 lg:border-r border-[#E5E7EB] overflow-hidden">
          <Viewport3D
            ref={viewportRef}
            meshGroup={meshGroup}
            darkRoom={darkRoom}
            showSizeRef={showSizeRef}
            wallMode={activeModule.id === 'shadow_lamp'}
            ledZ={SHADOW_LAMP_SPECS[sizeTier].D - 7}
            frameKey={activeModule.id}
          />

          {/* Subtle mode indicator badge */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 pointer-events-none">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur border ${
                darkRoom
                  ? 'bg-[#111827]/80 text-amber-300 border-white/15'
                  : 'bg-white/85 text-[#374151] border-[#E5E7EB]'
              }`}
            >
              {darkRoom ? 'Dark Room Mode' : 'Light Studio'}
            </span>
          </div>

          {/* Mobile compact floating controls (top-right) */}
          <div className="lg:hidden absolute top-3 right-3 flex items-center gap-1.5">
            <button
              onClick={() => viewportRef.current?.resetView()}
              title="Reset View"
              aria-label="Reset View"
              className={`p-2 rounded-full border backdrop-blur shadow-sm transition ${
                darkRoom
                  ? 'bg-[#111827]/80 border-white/15 text-white'
                  : 'bg-white/90 border-[#E5E7EB] text-[#111827]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setShowSizeRef(!showSizeRef)}
              title="Credit Card Scale"
              aria-label="Credit Card Scale"
              className={`p-2 rounded-full border backdrop-blur shadow-sm transition ${
                showSizeRef
                  ? 'bg-[#D95D39] border-[#D95D39] text-white'
                  : darkRoom
                  ? 'bg-[#111827]/80 border-white/15 text-white'
                  : 'bg-white/90 border-[#E5E7EB] text-[#111827]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setDarkRoom(!darkRoom)}
              title="Toggle Dark / Light Studio"
              aria-label="Toggle Dark / Light Studio"
              className={`p-2 rounded-full border backdrop-blur shadow-sm transition ${
                darkRoom
                  ? 'bg-amber-400 border-amber-400 text-[#111827]'
                  : 'bg-white/90 border-[#E5E7EB] text-[#111827]'
              }`}
            >
              {darkRoom ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Desktop sleek floating bottom-center toolbar */}
          <div className="hidden lg:flex items-center gap-1 whitespace-nowrap absolute bottom-4 left-1/2 -translate-x-1/2 bg-white/92 backdrop-blur-md border border-[#E5E7EB] rounded-full shadow-lg px-2 py-1.5 z-20">
            <button
              onClick={() => viewportRef.current?.resetView()}
              className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] transition inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              Reset View
            </button>
            <span className="h-4 w-px bg-[#E5E7EB] shrink-0" />
            <button
              onClick={() => viewportRef.current?.setFrontView()}
              className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] transition"
            >
              Front
            </button>
            <button
              onClick={() => viewportRef.current?.setSideView()}
              className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] transition"
            >
              Side
            </button>
            <span className="h-4 w-px bg-[#E5E7EB] shrink-0" />
            <button
              onClick={() => setShowSizeRef(!showSizeRef)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                showSizeRef
                  ? 'bg-[#111827] text-white'
                  : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0" />
              Credit Card Scale
            </button>
            <button
              onClick={() => setDarkRoom(!darkRoom)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                darkRoom
                  ? 'bg-[#D95D39] text-white'
                  : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              {darkRoom ? <Sun className="w-3.5 h-3.5 shrink-0" /> : <Moon className="w-3.5 h-3.5 shrink-0" />}
              {darkRoom ? 'Light Studio' : 'Dark Studio'}
            </button>
          </div>
        </section>

        {/* Right / Bottom Customization Panel */}
        <aside className="h-[55%] lg:h-full lg:w-[400px] xl:w-[420px] shrink-0 bg-white flex flex-col min-h-0">
          {/* Stepped Tabs */}
          <div
            className={`shrink-0 grid border-b border-[#E5E7EB] bg-white px-2 pt-2 gap-1 ${
              activeModule.id === 'shadow_lamp' ? 'grid-cols-2' : 'grid-cols-3'
            }`}
          >
            {(
              [
                { id: 'design', label: '1. Design', short: 'Design' },
                { id: 'size', label: '2. Size', short: 'Size' },
                ...(activeModule.id === 'shadow_lamp'
                  ? []
                  : [{ id: 'colors', label: '3. Colors', short: 'Colors' } as const]),
              ] as const
            ).map((tab) => {
              const active = studioTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setStudioTab(tab.id)}
                  className={`py-2.5 px-2 text-xs sm:text-[13px] font-bold rounded-t-xl border-b-2 transition ${
                    active
                      ? 'border-[#D95D39] text-[#D95D39] bg-[#FFF4F0]/60'
                      : 'border-transparent text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  <span className="lg:hidden">{tab.label}</span>
                  <span className="hidden lg:inline">
                    {tab.id === 'colors' ? 'Colors & Add-ons' : tab.short}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Tab Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
            {studioTab === 'design' && (
              <div className="space-y-4">
                <div className="studio-light-panel">
                  <Controls
                    params={moduleParams}
                    onChange={setModuleParams}
                    sizeTier={sizeTier}
                  />
                </div>

                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleOpenArPreview}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-xs font-semibold text-[#374151] transition"
                  >
                    <Box className="w-3.5 h-3.5" />
                    AR Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioTab('size')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-xs font-semibold text-white transition"
                  >
                    Next: Choose Size →
                  </button>
                </div>
              </div>
            )}

            {studioTab === 'size' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-3">
                    Select Fixed Size
                  </h3>
                  <div className="space-y-2.5">
                    {(['S', 'M', 'L'] as SizeTier[]).map((tier) => {
                      const cfg = activeModule.sizeTiers[tier];
                      const tierPrice = livePriceOverrides[activeModule.id]?.[tier] ?? cfg.price;
                      const active = sizeTier === tier;
                      return (
                        <button
                          key={tier}
                          onClick={() => setSizeTier(tier)}
                          className={`w-full p-4 rounded-2xl border-2 text-left transition flex items-center justify-between ${
                            active
                              ? 'border-[#D95D39] bg-[#FFF4F0]'
                              : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-extrabold text-[#111827]">
                                Size {tier}
                              </span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563]">
                                {tier === 'S' ? 'Compact' : tier === 'M' ? 'Most Popular' : 'Large'}
                              </span>
                            </div>
                            <div className="text-xs text-[#6B7280] mt-1 font-medium">
                              {cfg.dimensionsMm}
                            </div>
                          </div>
                          <div className="text-lg font-extrabold text-[#111827]">
                            ₹{tierPrice}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeModule.id !== 'shadow_lamp' && (
                  <button
                    type="button"
                    onClick={() => setStudioTab('colors')}
                    className="w-full py-2.5 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-xs font-semibold text-white transition"
                  >
                    Next: Colors & Add-ons →
                  </button>
                )}
              </div>
            )}

            {studioTab === 'colors' && (
              <div className="space-y-5">
                {/* Base Filament */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                      Base Filament
                    </label>
                    <span className="text-xs font-bold text-[#111827]">{baseColor}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {allowedBaseColors.map((c) => {
                      const active = baseColor === c.name;
                      return (
                        <button
                          key={c.id}
                          disabled={!c.inStock}
                          onClick={() => setBaseColor(c.name)}
                          className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition ${
                            active
                              ? 'border-[#D95D39] bg-[#FFF4F0]'
                              : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                          } ${!c.inStock ? 'opacity-40 cursor-not-allowed' : ''}`}
                        >
                          <span
                            className="w-6 h-6 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span className="text-xs font-semibold text-[#111827] truncate">
                            {c.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Accent Filament */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                      Accent / Text Filament
                    </label>
                    <span className="text-xs font-bold text-[#111827]">{accentColor}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {allowedAccentColors.map((c) => {
                      const active = accentColor === c.name;
                      return (
                        <button
                          key={c.id}
                          disabled={!c.inStock}
                          onClick={() => setAccentColor(c.name)}
                          className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition ${
                            active
                              ? 'border-[#D95D39] bg-[#FFF4F0]'
                              : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                          } ${!c.inStock ? 'opacity-40 cursor-not-allowed' : ''}`}
                        >
                          <span
                            className="w-6 h-6 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span className="text-xs font-semibold text-[#111827] truncate">
                            {c.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Add-ons */}
                {activeModule.addons.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] mb-2.5">
                      Optional Add-ons
                    </label>
                    <div className="space-y-2">
                      {activeModule.addons.map((addon) => {
                        const checked = selectedAddons.includes(addon.id);
                        return (
                          <label
                            key={addon.id}
                            className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                              checked
                                ? 'bg-[#FFF4F0] border-[#D95D39]'
                                : 'bg-white border-[#E5E7EB] hover:border-[#D1D5DB]'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAddon(addon.id)}
                                className="accent-[#D95D39] w-4 h-4"
                              />
                              <div>
                                <div className="text-xs font-bold text-[#111827]">
                                  {addon.name}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">
                                  {addon.description}
                                </div>
                              </div>
                            </div>
                            <span className="text-xs font-extrabold text-[#D95D39] shrink-0 ml-2">
                              +₹{addon.price}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Request a New Product */}
                <form
                  onSubmit={handleIdeaSubmit}
                  className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
                    <Lightbulb className="w-3.5 h-3.5 text-[#D95D39]" />
                    Request a New 3D Product
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ideaInput}
                      onChange={(e) => setIdeaInput(e.target.value)}
                      placeholder="e.g. Spotify Keychain..."
                      className="flex-1 rounded-lg bg-white border border-[#D1D5DB] px-2.5 py-1.5 text-xs text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#D95D39]/25 focus:border-[#D95D39]"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937]"
                    >
                      Send
                    </button>
                  </div>
                  {ideaSaved && (
                    <div className="text-[11px] text-emerald-700 font-medium">
                      Thanks! Your idea was saved.
                    </div>
                  )}
                </form>
              </div>
            )}
          </div>

          {/* Sticky Bottom Price & CTA Footer */}
          <div className="shrink-0 border-t border-[#E5E7EB] bg-white px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="shrink-0">
                <div className="text-[11px] font-medium text-[#6B7280] leading-tight">
                  Fixed Price ({sizeTier})
                </div>
                <div className="text-lg font-extrabold text-[#111827] leading-tight">
                  ₹{totalPrice}
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddToBasket}
                className="px-3 py-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-[#111827] font-bold text-xs transition inline-flex items-center gap-1.5 shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Add to Basket
              </button>
              <button
                onClick={() => openModal('order')}
                className="flex-1 py-3 px-3 rounded-xl bg-[#D95D39] hover:bg-[#C24C2B] text-white font-bold text-xs sm:text-sm shadow-sm transition truncate"
              >
                Schedule Your Print — ₹{totalPrice}
              </button>
            </div>
            <button
              onClick={() => openModal('inquiry')}
              className="hidden lg:flex w-full items-center justify-center gap-1.5 text-[11px] font-medium text-[#6B7280] hover:text-[#111827] transition"
            >
              <Sparkles className="w-3 h-3 text-[#D95D39]" />
              Need more customization? Contact us
            </button>
          </div>
        </aside>
      </div>

      {arGlbUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white border border-[#E5E7EB] rounded-2xl w-full max-w-sm p-5 space-y-4 text-center shadow-xl">
            <Box className="w-10 h-10 text-[#D95D39] mx-auto" />
            <div className="text-base font-bold text-[#111827]">1:1 Scale Mobile AR Preview</div>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              Your custom {activeModule.name} ({activeModule.sizeTiers[sizeTier].dimensionsMm}) has been scaled to real-world meters (1:1). On Android, open in AR Scene Viewer.
            </p>
            <div className="space-y-2">
              <a
                href={`intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(
                  arGlbUrl
                )}&mode=ar_preferred#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;end;`}
                className="block w-full py-2.5 rounded-xl bg-[#D95D39] hover:bg-[#C24C2B] text-white font-bold text-xs"
              >
                Launch Android AR View
              </a>
              <button
                onClick={() => {
                  URL.revokeObjectURL(arGlbUrl);
                  setArGlbUrl(null);
                }}
                className="block w-full py-2 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#374151] text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <BasketDrawer
        open={basketOpen}
        items={basket}
        onClose={() => setBasketOpen(false)}
        onRemoveItem={(id) => setBasket((prev) => prev.filter((i) => i.id !== id))}
        onCheckoutBasket={() => {
          setBasketOpen(false);
          openModal('order');
        }}
      />

      {modalMode && (
        <CheckoutModal
          mode={modalMode}
          moduleId={activeModule.id}
          moduleName={activeModule.name}
          sizeTier={sizeTier}
          baseColor={baseColor}
          accentColor={accentColor}
          addons={selectedAddons}
          params={moduleParams}
          totalPrice={totalPrice}
          screenshotDataUrl={capturedScreenshot}
          initialCustomerName={customerUser?.displayName || ''}
          customerEmail={customerUser?.email || undefined}
          onClose={() => setModalMode(null)}
        />
      )}
    </div>
  );
}

export default App;
