import React from 'react';
import { Printer, X } from 'lucide-react';
import type { OrderRecipe } from '../types/storefront';

interface InvoiceModalProps {
  order: OrderRecipe;
  moduleName: string;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order, moduleName, onClose }) => {
  const invoiceNo = `INV-${order.orderId.replace(/[^0-9]/g, '').slice(-6).padStart(6, '0')}`;
  const dateStr = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="bg-white text-[#111827] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl border border-[#E5E7EB]">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F9FAFB]">
          <span className="text-sm font-extrabold">Order Bill / Receipt</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937]"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827]">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 text-xs">
          <div className="flex justify-between items-start border-b border-[#E5E7EB] pb-4">
            <div>
              <div className="text-base font-extrabold text-[#111827]">Ahal 3D Printing</div>
              <div className="text-[11px] text-[#6B7280]">PrintCraft by Ahal 3D Printing</div>
              <div className="text-[11px] text-[#6B7280]">ahalassociates.com</div>
            </div>
            <div className="text-right">
              <div className="font-mono font-bold text-sm text-[#D95D39]">{invoiceNo}</div>
              <div className="text-[11px] text-[#6B7280]">Order: {order.orderId}</div>
              <div className="text-[11px] text-[#6B7280]">Date: {dateStr}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-[#F9FAFB] p-3 rounded-xl border border-[#E5E7EB]">
            <div>
              <div className="text-[10px] font-bold uppercase text-[#6B7280]">Billed To</div>
              <div className="font-bold text-[#111827] mt-0.5">{order.customer.name}</div>
              <div className="text-[#4B5563]">WhatsApp: {order.customer.whatsapp}</div>
              {order.customer.email && <div className="text-[#4B5563]">{order.customer.email}</div>}
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-[#6B7280]">Status</div>
              <div className="font-bold text-emerald-700 mt-0.5">{order.status}</div>
              <div className="text-[11px] text-[#6B7280]">Plain Bill (Non-GST)</div>
            </div>
          </div>

          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[11px] text-[#6B7280]">
                <th className="py-2 font-semibold">Item</th>
                <th className="py-2 font-semibold text-center">Qty</th>
                <th className="py-2 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[#F3F4F6]">
                <td className="py-2.5">
                  <div className="font-bold text-[#111827]">{moduleName}</div>
                  <div className="text-[11px] text-[#6B7280]">
                    Size {order.sizeTier} · {order.baseColor}/{order.accentColor}
                  </div>
                </td>
                <td className="py-2.5 text-center font-semibold">{order.customer.quantity ?? 1}</td>
                <td className="py-2.5 text-right font-bold">₹{order.totalPrice}</td>
              </tr>
            </tbody>
          </table>

          <div className="flex justify-between items-center pt-2 border-t border-[#E5E7EB]">
            <span className="font-bold text-sm">Total</span>
            <span className="text-lg font-extrabold text-[#111827]">₹{order.totalPrice}</span>
          </div>

          <div className="text-[10px] text-[#6B7280] bg-[#F9FAFB] p-3 rounded-xl border border-[#E5E7EB] space-y-1">
            <div>
              <strong>Office Hours:</strong> Support &amp; confirmations Mon–Sat, 10:00 AM – 7:00 PM IST.
            </div>
            <div>
              <strong>Custom-Made Policy:</strong> Every item is 3D printed to order. Cancellations or refunds are not possible once printing has started.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
