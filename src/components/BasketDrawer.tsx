import React from 'react';
import { ShoppingBag, Trash2, X, ArrowRight } from 'lucide-react';
import type { SizeTier } from '../types/storefront';

export interface BasketItem {
  id: string;
  moduleId: string;
  moduleName: string;
  sizeTier: SizeTier;
  baseColor: string;
  accentColor: string;
  addons: string[];
  params: Record<string, any>;
  price: number;
  screenshotDataUrl: string;
}

interface BasketDrawerProps {
  open: boolean;
  items: BasketItem[];
  onClose: () => void;
  onRemoveItem: (id: string) => void;
  onCheckoutBasket: () => void;
}

export const BasketDrawer: React.FC<BasketDrawerProps> = ({
  open,
  items,
  onClose,
  onRemoveItem,
  onCheckoutBasket,
}) => {
  if (!open) return null;

  const total = items.reduce((sum, item) => sum + item.price, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#E5E7EB]">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-[#111827] text-base">
            <ShoppingBag className="w-5 h-5 text-[#D95D39]" />
            Your Print Basket ({items.length})
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {items.length === 0 ? (
            <div className="text-center py-16 space-y-2">
              <ShoppingBag className="w-10 h-10 text-[#D1D5DB] mx-auto" />
              <div className="text-sm font-bold text-[#111827]">Your basket is empty</div>
              <p className="text-xs text-[#6B7280]">
                Customize any 3D product and tap “Add to Basket” to bundle multiple prints.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] flex items-center gap-3"
              >
                {item.screenshotDataUrl ? (
                  <img
                    src={item.screenshotDataUrl}
                    alt={item.moduleName}
                    className="w-16 h-16 rounded-lg object-cover border border-[#E5E7EB] bg-white shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-[#E5E7EB] shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-[#111827] truncate">
                    {item.moduleName}
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    Size {item.sizeTier} · {item.baseColor}/{item.accentColor}
                  </div>
                  <div className="text-sm font-extrabold text-[#D95D39] mt-0.5">
                    ₹{item.price}
                  </div>
                </div>
                <button
                  onClick={() => onRemoveItem(item.id)}
                  title="Remove"
                  className="p-2 rounded-lg text-[#6B7280] hover:text-rose-600 hover:bg-rose-50 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-4 border-t border-[#E5E7EB] bg-white space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-[#6B7280]">Total ({items.length} items)</span>
              <span className="text-xl font-extrabold text-[#111827]">₹{total}</span>
            </div>
            <button
              onClick={onCheckoutBasket}
              className="w-full py-3 px-4 rounded-xl bg-[#D95D39] hover:bg-[#C24C2B] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
            >
              Schedule Your Print — ₹{total}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
