import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Cake,
  Headphones,
  Home,
  KeyRound,
  Lamp,
  Layers,
  Menu,
  Package,
  PackageSearch,
  PawPrint,
  QrCode,
  Search,
  Shapes,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Truck,
  Type,
  User as UserIcon,
  Waves,
  X,
  Bookmark,
  Car,
} from 'lucide-react';
import type { ProductModule } from '../types/storefront';
import { FESTIVE_PRESETS, type FestivePreset } from '../config/presets';
import { STORE_CONFIG } from '../config/catalog';
import { LegalModals, type LegalDocType } from './LegalModals';

interface CatalogHomeProps {
  modules: ProductModule[];
  dispatchBadge: string;
  queueBanner?: string;
  productThumbnails?: Record<string, string>;
  priceOverrides?: Record<string, Partial<Record<'S' | 'M' | 'L', number>>>;
  customerUser?: { displayName: string | null; email: string | null } | null;
  basketCount?: number;
  onOpenBasket?: () => void;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onSelectProduct: (moduleId: string) => void;
  onApplyPreset: (preset: FestivePreset) => void;
  onOpenInquiry: () => void;
  onOpenTrack: () => void;
}

const FILTER_PILLS = [
  'All',
  'Lighting',
  'Gifts & Keepsakes',
  'Desk & Office',
  'Business & Bulk',
  'Home & Decor',
  'Custom',
] as const;

function mapModuleToFilter(mod: ProductModule): string {
  const cat = (mod.category || '').toLowerCase();
  const id = mod.id.toLowerCase();
  if (id === 'shadow_lamp' || id === 'lithophane') return 'Lighting';
  if (id === 'desk_nameplate' || id === 'phone_stand' || id === 'headphone_stand') return 'Desk & Office';
  if (id === 'qr_stand' || cat.includes('business')) return 'Business & Bulk';
  if (id === 'custom_shape_builder' || cat.includes('custom')) return 'Custom';
  if (cat.includes('storage') || cat.includes('outdoor') || id === 'twisted_vase' || id === 'key_holder' || id === 'house_nameplate') {
    return 'Home & Decor';
  }
  return 'Gifts & Keepsakes';
}

function getStartingPrice(
  mod: ProductModule,
  overrides?: Partial<Record<'S' | 'M' | 'L', number>>
): number {
  return Math.min(
    overrides?.S ?? mod.sizeTiers.S.price,
    overrides?.M ?? mod.sizeTiers.M.price,
    overrides?.L ?? mod.sizeTiers.L.price
  );
}

function getCardVisual(mod: ProductModule): {
  icon: React.ReactNode;
  bg: string;
  iconColor: string;
  isDark?: boolean;
  subtitle: string;
} {
  switch (mod.id) {
    case 'shadow_lamp':
      return {
        icon: <Lamp className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#111827] via-[#1F2937] to-[#374151]',
        iconColor: 'text-amber-300',
        isDark: true,
        subtitle: 'Auto Dark Room Preview',
      };
    case 'lithophane':
      return {
        icon: <Sun className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#111827] via-[#1E293B] to-[#334155]',
        iconColor: 'text-amber-200',
        isDark: true,
        subtitle: 'Backlit 3D Photo Relief',
      };
    case 'dual_text_illusion':
      return {
        icon: <Type className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#FFF4F0] to-[#FDE8E1]',
        iconColor: 'text-[#D95D39]',
        subtitle: '2 Names, 1 Sculpture',
      };
    case 'keychain_flexi':
      return {
        icon: <KeyRound className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F1F5F9] to-[#E2E8F0]',
        iconColor: 'text-[#111827]',
        subtitle: '6 Base Shapes · 8 Fonts',
      };
    case 'desk_nameplate':
      return {
        icon: <Tag className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#FEF9C3]/60 to-[#FEF3C7]/80',
        iconColor: 'text-[#92400E]',
        subtitle: '4 Stand Styles · Dual Font',
      };
    case 'custom_shape_builder':
      return {
        icon: <Shapes className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#EFF6FF] to-[#DBEAFE]',
        iconColor: 'text-[#1D4ED8]',
        subtitle: 'Mix Shapes · Custom Fonts',
      };
    case 'qr_stand':
      return {
        icon: <QrCode className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#ECFDF5] to-[#D1FAE5]',
        iconColor: 'text-[#047857]',
        subtitle: 'UPI & Menu Counter Stand',
      };
    case 'pet_tag':
      return {
        icon: <PawPrint className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#FFF7ED] to-[#FFEDD5]',
        iconColor: 'text-[#C2410C]',
        subtitle: 'Pet Name + Phone Number',
      };
    case 'cake_topper':
      return {
        icon: <Cake className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#FDF2F8] to-[#FCE7F3]',
        iconColor: 'text-[#BE185D]',
        subtitle: 'Birthday & Wedding Ready',
      };
    case 'house_nameplate':
      return {
        icon: <Home className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F0FDF4] to-[#DCFCE7]',
        iconColor: 'text-[#15803D]',
        subtitle: 'Weather-Ready Door Plaque',
      };
    case 'storage_box':
      return {
        icon: <Package className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F3F4F6] to-[#E5E7EB]',
        iconColor: 'text-[#374151]',
        subtitle: 'Snap-Fit Lid + Dividers',
      };
    case 'twisted_vase':
      return {
        icon: <Layers className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#FFF4F0] to-[#F5EFEA]',
        iconColor: 'text-[#B45309]',
        subtitle: '6 Shapes · SVG Patterns',
      };
    case 'soundwave_plaque':
      return {
        icon: <Waves className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F5F3FF] to-[#EDE9FE]',
        iconColor: 'text-[#6D28D9]',
        subtitle: '3D Audio Memory Plaque',
      };
    case 'phone_stand':
      return {
        icon: <Smartphone className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F1F5F9] to-[#E2E8F0]',
        iconColor: 'text-[#334155]',
        subtitle: 'Cable Slot + Custom Text',
      };
    case 'key_holder':
      return {
        icon: <KeyRound className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F8FAFC] to-[#E2E8F0]',
        iconColor: 'text-[#475569]',
        subtitle: '3 to 7 Wall Hooks',
      };
    case 'bookmark_magnet':
      return {
        icon: <Bookmark className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#FFFBEB] to-[#FEF3C7]',
        iconColor: 'text-[#B45309]',
        subtitle: 'Bookmark or Fridge Magnet',
      };
    case 'number_plate_keychain':
      return {
        icon: <Car className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F3F4F6] to-[#E5E7EB]',
        iconColor: 'text-[#111827]',
        subtitle: 'Car & Bike Mini Plate',
      };
    case 'headphone_stand':
      return {
        icon: <Headphones className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#EEF2FF] to-[#E0E7FF]',
        iconColor: 'text-[#3730A3]',
        subtitle: 'Weighted Desk Stand',
      };
    default:
      return {
        icon: <Box className="w-10 h-10 sm:w-12 sm:h-12" />,
        bg: 'from-[#F3F4F6] to-[#E5E7EB]',
        iconColor: 'text-[#111827]',
        subtitle: mod.category,
      };
  }
}

export const CatalogHome: React.FC<CatalogHomeProps> = ({
  modules,
  dispatchBadge,
  queueBanner,
  productThumbnails = {},
  priceOverrides = {},
  customerUser,
  basketCount = 0,
  onOpenBasket,
  onSignIn,
  onSignOut,
  onSelectProduct,
  onApplyPreset,
  onOpenInquiry,
  onOpenTrack,
}) => {
  const [activeFilter, setActiveFilter] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modules.filter((mod) => {
      const matchesFilter = activeFilter === 'All' || mapModuleToFilter(mod) === activeFilter;
      const matchesQuery =
        !q ||
        mod.name.toLowerCase().includes(q) ||
        mod.category.toLowerCase().includes(q) ||
        mod.id.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [modules, activeFilter, query]);

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111827] flex flex-col">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#111827] text-white font-extrabold flex items-center justify-center text-sm shadow-sm shrink-0">
              3D
            </div>
            <div className="min-w-0">
              <div className="font-extrabold text-[15px] text-[#111827] leading-tight truncate">
                {STORE_CONFIG.brandName}
              </div>
              <div className="text-[11px] text-[#6B7280] leading-tight truncate">
                Custom 3D Gift Studio
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            <a
              href="#catalog"
              className="px-3 py-2 rounded-lg text-sm font-semibold text-[#111827] bg-[#F3F4F6] transition"
            >
              Catalog
            </a>
            <button
              onClick={onOpenInquiry}
              className="px-3 py-2 rounded-lg text-sm font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] transition"
            >
              Custom Inquiry
            </button>
            <button
              onClick={onOpenTrack}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] transition"
            >
              <PackageSearch className="w-4 h-4" />
              Track Order
            </button>
            {onOpenBasket && (
              <button
                onClick={onOpenBasket}
                className="relative flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] transition"
              >
                <ShoppingBag className="w-4 h-4" />
                Basket
                {basketCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#D95D39] text-white text-[10px] font-bold">
                    {basketCount}
                  </span>
                )}
              </button>
            )}
            {customerUser ? (
              <div className="ml-1 flex items-center gap-2 pl-2 pr-1 py-1 rounded-full bg-[#F3F4F6] border border-[#E5E7EB]">
                <span className="text-xs font-semibold text-[#111827] max-w-[110px] truncate">
                  {customerUser.displayName || customerUser.email}
                </span>
                {onSignOut && (
                  <button
                    onClick={onSignOut}
                    className="px-2 py-0.5 rounded-full bg-white text-[11px] font-semibold text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB]"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            ) : (
              onSignIn && (
                <button
                  onClick={onSignIn}
                  className="ml-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] transition"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  Sign In
                </button>
              )
            )}
          </nav>

          <div className="flex md:hidden items-center gap-1.5">
            <button
              onClick={onOpenTrack}
              aria-label="Track Order"
              className="p-2 rounded-lg text-[#4B5563] hover:bg-[#F3F4F6]"
            >
              <PackageSearch className="w-5 h-5" />
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="p-2 rounded-lg text-[#111827] hover:bg-[#F3F4F6]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E5E7EB] bg-white px-4 py-3 space-y-1.5">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenInquiry();
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#111827] hover:bg-[#F3F4F6]"
            >
              Custom Inquiry / Bulk Quote
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenTrack();
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#111827] hover:bg-[#F3F4F6]"
            >
              Track Order
            </button>
            {customerUser ? (
              <div className="px-3 py-2 flex items-center justify-between text-xs text-[#374151]">
                <span className="truncate font-semibold">{customerUser.displayName || customerUser.email}</span>
                {onSignOut && (
                  <button onClick={onSignOut} className="text-[#D95D39] font-semibold">
                    Sign Out
                  </button>
                )}
              </div>
            ) : (
              onSignIn && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignIn();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-[#D95D39] hover:bg-[#F3F4F6]"
                >
                  Sign In (Optional)
                </button>
              )
            )}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Compact Hero Strip */}
        <section className="rounded-2xl bg-white border border-[#E5E7EB] shadow-sm px-5 py-5 sm:px-7 sm:py-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-[#111827] leading-tight">
              Custom 3D Printed Gifts & Decor — Preview Live in 3D
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-[13px] font-medium text-[#6B7280]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D95D39]" />
                Fixed Prices
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                Live 3D Preview
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#111827]" />
                {dispatchBadge || 'Ships in 2–3 Days'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onSelectProduct('dual_text_illusion')}
              className="px-4 py-2.5 rounded-xl bg-[#D95D39] hover:bg-[#C24C2B] text-white text-sm font-semibold shadow-sm transition"
            >
              Try Flip Name
            </button>
            <button
              onClick={onOpenInquiry}
              className="px-4 py-2.5 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111827] text-sm font-semibold transition"
            >
              Bulk Quote
            </button>
          </div>
        </section>

        {/* Quick Occasion Presets */}
        <section className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] shrink-0 mr-1 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-[#D95D39]" />
            Quick Start
          </span>
          {FESTIVE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => onApplyPreset(preset)}
              className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#E5E7EB] hover:border-[#D95D39] hover:text-[#D95D39] text-xs font-medium text-[#374151] shadow-xs transition"
            >
              {preset.occasion}: {preset.label}
            </button>
          ))}
        </section>

        {/* Category Filter Pills + Search */}
        <section id="catalog" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {FILTER_PILLS.map((pill) => {
              const active = activeFilter === pill;
              return (
                <button
                  key={pill}
                  onClick={() => setActiveFilter(pill)}
                  className={`shrink-0 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition border ${
                    active
                      ? 'bg-[#111827] text-white border-[#111827] shadow-xs'
                      : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#9CA3AF] hover:text-[#111827]'
                  }`}
                >
                  {pill}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${modules.length} custom products...`}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#D95D39]/25 focus:border-[#D95D39] transition"
            />
          </div>
        </section>

        {/* Responsive Product Grid: 2 cols mobile, 2-3 cols tablet, 3-4 cols desktop */}
        {filteredModules.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center space-y-2">
            <div className="text-base font-bold text-[#111827]">No products match your search</div>
            <p className="text-sm text-[#6B7280]">Try clearing the search term or selecting “All”.</p>
            <button
              onClick={() => {
                setActiveFilter('All');
                setQuery('');
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-[#111827] text-white text-sm font-semibold"
            >
              Show All Products
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {filteredModules.map((mod) => {
              const visual = getCardVisual(mod);
              const filterGroup = mapModuleToFilter(mod);
              const startingPrice = getStartingPrice(mod, priceOverrides[mod.id]);
              return (
                <article
                  key={mod.id}
                  onClick={() => onSelectProduct(mod.id)}
                  className="group cursor-pointer bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden shadow-xs hover:shadow-md hover:border-[#D1D5DB] transition flex flex-col"
                >
                  {/* Visual Thumbnail (16:10 full-bleed custom image or clean fallback) */}
                  <div
                    className={`relative aspect-[16/10] w-full bg-gradient-to-br ${visual.bg} flex flex-col items-center justify-center overflow-hidden`}
                  >
                    {productThumbnails[mod.id] ? (
                      <img
                        src={productThumbnails[mod.id]}
                        alt={mod.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center p-4">
                        <div
                          className={`${visual.iconColor} transform group-hover:scale-110 transition duration-300`}
                        >
                          {visual.icon}
                        </div>
                        <span
                          className={`mt-2 text-[10px] sm:text-[11px] font-medium ${
                            visual.isDark ? 'text-slate-300' : 'text-[#6B7280]'
                          } text-center`}
                        >
                          {visual.subtitle}
                        </span>
                      </div>
                    )}
                    <span
                      className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur ${
                        productThumbnails[mod.id]
                          ? 'bg-white/90 text-[#111827] border border-black/10 shadow-xs'
                          : visual.isDark
                          ? 'bg-white/15 text-white border border-white/15'
                          : 'bg-white/90 text-[#374151] border border-black/5'
                      }`}
                    >
                      {filterGroup}
                    </span>
                  </div>

                  {/* Card Body */}
                  <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-[15px] font-bold text-[#111827] leading-snug line-clamp-2 group-hover:text-[#D95D39] transition">
                        {mod.name}
                      </h2>
                      <p className="mt-1 text-xs sm:text-[13px] font-semibold text-[#6B7280]">
                        From <span className="text-[#111827] font-extrabold">₹{startingPrice}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProduct(mod.id);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#111827] group-hover:bg-[#D95D39] text-white text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      Customize in 3D
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Live Print Queue Banner */}
        {queueBanner && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>{queueBanner}</span>
            <span className="text-[11px] text-emerald-700">Est. 1995 Engineering</span>
          </div>
        )}

        {/* Custom Request & Bulk Orders Bottom Banner */}
        <section className="rounded-2xl bg-[#111827] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" /> Bulk & Corporate Orders
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold leading-snug">
              Looking for a custom size, logo, or bulk order?
            </h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Physical sample available for a small fee (varies by product) before bulk production.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="tel:+919566657768"
              className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold transition"
            >
              Call +91 9566657768
            </a>
            <button
              onClick={onOpenInquiry}
              className="px-5 py-3 rounded-xl bg-[#D95D39] hover:bg-[#C24C2B] text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2"
            >
              Request Callback
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5E7EB] bg-white py-5 px-4 text-center text-xs text-[#6B7280] space-y-2">
        <div>{STORE_CONFIG.brandName} · Precision 3D Printed in India · Live Client-Side 3D Preview</div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-semibold text-[#4B5563]">
          <button type="button" onClick={() => setLegalDoc('privacy')} className="hover:text-[#111827] underline">
            Privacy Policy
          </button>
          <button type="button" onClick={() => setLegalDoc('terms')} className="hover:text-[#111827] underline">
            Terms &amp; Conditions
          </button>
          <button type="button" onClick={() => setLegalDoc('refund')} className="hover:text-[#111827] underline">
            Refund Policy
          </button>
          <button type="button" onClick={() => setLegalDoc('contact')} className="hover:text-[#111827] underline">
            Contact Us
          </button>
        </div>
        <div className="text-[11px] text-[#9CA3AF]">
          Custom-Made Policy: Every item is 3D printed to order. Cancellations or refunds are not possible once printing has started.
        </div>
      </footer>

      <LegalModals docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
};
