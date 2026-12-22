import React, { useEffect, useState } from 'react';
import { ArrowLeft, Search, CheckCircle2, Package } from 'lucide-react';
import { getOrderById } from '../services/storage';
import type { OrderRecipe, OrderStatus } from '../types/storefront';

interface OrderTrackerProps {
  initialOrderId?: string;
  onBackToStore: () => void;
}

const STEPS: OrderStatus[] = ['Confirmed', 'Printing', 'Finishing', 'Ready/Shipped'];

export const OrderTracker: React.FC<OrderTrackerProps> = ({ initialOrderId = '', onBackToStore }) => {
  const [query, setQuery] = useState(initialOrderId);
  const [order, setOrder] = useState<OrderRecipe | null>(null);
  const [searched, setSearched] = useState(false);

  const lookup = async (id: string) => {
    if (!id.trim()) return;
    const found = await getOrderById(id.trim());
    setOrder(found);
    setSearched(true);
  };

  useEffect(() => {
    if (initialOrderId) lookup(initialOrderId);
  }, [initialOrderId]);

  const currentIdx = order ? STEPS.indexOf(order.status) : -1;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="h-14 border-b border-slate-800 px-4 flex items-center justify-between bg-slate-900/80">
        <button
          onClick={onBackToStore}
          className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 px-3 py-1.5 rounded-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Storefront
        </button>
        <span className="font-bold text-sm text-white">Order Tracker</span>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto p-5 space-y-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(query);
          }}
          className="flex gap-2"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter Order ID (e.g. ORD-1042)"
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            Track
          </button>
        </form>

        {order ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
            <div className="flex items-center gap-4">
              {order.screenshotDataUrl && (
                <img
                  src={order.screenshotDataUrl}
                  alt={order.orderId}
                  className="w-20 h-20 rounded-xl object-cover border border-slate-700"
                />
              )}
              <div>
                <div className="text-xs font-mono text-amber-400">{order.orderId}</div>
                <div className="text-base font-bold text-white">{order.module}</div>
                <div className="text-xs text-slate-400">
                  Size {order.sizeTier} • {order.baseColor} / {order.accentColor}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {STEPS.map((step, idx) => {
                const done = idx <= currentIdx;
                return (
                  <div key={step} className="flex items-center gap-3">
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 ${
                        done ? 'text-emerald-400' : 'text-slate-700'
                      }`}
                    />
                    <span
                      className={`text-sm font-medium ${
                        done ? 'text-white' : 'text-slate-500'
                      }`}
                    >
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : searched ? (
          <div className="text-center py-10 text-slate-400 text-sm space-y-2">
            <Package className="w-10 h-10 mx-auto text-slate-600" />
            <p>No order found with ID "{query}".</p>
          </div>
        ) : null}
      </main>
    </div>
  );
};
