import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, CheckCircle2, MessageCircle, Sparkles } from 'lucide-react';
import { STORE_CONFIG } from '../config/catalog';
import type { OrderRecipe, SizeTier } from '../types/storefront';
import { generateOrderId } from '../services/storage';
import { whatsappCheckoutProvider } from '../services/checkoutAdapter';

interface CheckoutModalProps {
  mode: 'order' | 'inquiry';
  moduleId: string;
  moduleName: string;
  sizeTier: SizeTier;
  baseColor: string;
  accentColor: string;
  addons: string[];
  params: Record<string, any>;
  totalPrice: number;
  screenshotDataUrl: string;
  initialCustomerName?: string;
  customerEmail?: string;
  onClose: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  mode,
  moduleId,
  moduleName,
  sizeTier,
  baseColor,
  accentColor,
  addons,
  params,
  totalPrice,
  screenshotDataUrl,
  initialCustomerName = '',
  customerEmail,
  onClose,
}) => {
  const [name, setName] = useState(initialCustomerName);
  const [whatsapp, setWhatsapp] = useState('');
  const [notes, setNotes] = useState('');
  const [isBulk, setIsBulk] = useState(false);
  const [quantity, setQuantity] = useState(10);
  const [deadline, setDeadline] = useState('');
  const [addMiniKeychain, setAddMiniKeychain] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<OrderRecipe | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [razorpayPaidId, setRazorpayPaidId] = useState('');
  const [razorpayLoading, setRazorpayLoading] = useState(false);

  const handleRazorpayPay = async () => {
    if (!submittedOrder) return;
    setSubmitError('');
    setRazorpayLoading(true);
    try {
      const res = await fetch('/api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: submittedOrder.totalPrice * 100,
          currency: 'INR',
          receipt: submittedOrder.orderId,
        }),
      });
      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!res.ok || !data.order_id) {
        throw new Error(
          data.error || `Payment API (/api/create-order) returned HTTP ${res.status}. Ensure the backend Worker/API is deployed.`
        );
      }

      const RazorpayCtor = (window as any).Razorpay;
      if (!RazorpayCtor) {
        throw new Error('Razorpay checkout script not loaded.');
      }

      const rzp = new RazorpayCtor({
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: data.amount,
        currency: data.currency,
        name: STORE_CONFIG.brandName,
        description: `${moduleName} (${submittedOrder.orderId})`,
        order_id: data.order_id,
        prefill: {
          name: submittedOrder.customer.name,
          email: submittedOrder.customer.email || '',
          contact: submittedOrder.customer.whatsapp,
        },
        handler: async (resp: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          const vRes = await fetch('/api/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(resp),
          });
          const vData = await vRes.json();
          if (vRes.ok && vData.ok) {
            setRazorpayPaidId(resp.razorpay_payment_id);
          } else {
            setSubmitError(vData.error || 'Payment signature verification failed.');
          }
          setRazorpayLoading(false);
        },
        modal: {
          ondismiss: () => {
            setRazorpayLoading(false);
          },
        },
      });
      rzp.on('payment.failed', (err: any) => {
        setSubmitError(err?.error?.description || 'Payment failed. Please try again.');
        setRazorpayLoading(false);
      });
      rzp.open();
    } catch (err: any) {
      setSubmitError(err?.message || 'Razorpay checkout failed.');
      setRazorpayLoading(false);
    }
  };

  const effectiveTotal = totalPrice + (mode === 'order' && addMiniKeychain ? 99 : 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !whatsapp.trim()) return;
    setSubmitting(true);
    setSubmitError('');

    const finalAddons = addMiniKeychain ? [...addons, 'ComboMiniKeychain'] : addons;

    const recipe: OrderRecipe = {
      orderId: generateOrderId(),
      type: mode,
      module: moduleId,
      sizeTier,
      baseColor,
      accentColor,
      addons: finalAddons,
      params,
      totalPrice: isBulk ? effectiveTotal * quantity : effectiveTotal,
      customer: {
        name: name.trim(),
        whatsapp: whatsapp.trim(),
        email: customerEmail,
        notes: notes.trim() || undefined,
        quantity: isBulk ? quantity : 1,
        deadline: isBulk && deadline ? deadline : undefined,
      },
      screenshotDataUrl,
      status: 'Confirmed',
      createdAt: new Date().toISOString(),
    };

    try {
      await whatsappCheckoutProvider.submitOrder(recipe);
      setSubmittedOrder(recipe);
    } catch (err: any) {
      console.error('Order submission error:', err);
      setSubmitError(err?.message || 'Could not save order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const upiLink = submittedOrder
    ? `upi://pay?pa=${encodeURIComponent(STORE_CONFIG.upiId)}&pn=${encodeURIComponent(
        STORE_CONFIG.upiName
      )}&am=${submittedOrder.totalPrice}&cu=INR&tn=${encodeURIComponent(
        `Order ${submittedOrder.orderId}`
      )}`
    : '';

  const whatsappUrl = submittedOrder
    ? `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
        `Hi ${STORE_CONFIG.brandName}! I just placed ${
          submittedOrder.type === 'inquiry' ? 'a Custom Inquiry' : 'an Order'
        } (${submittedOrder.orderId}) for ${moduleName} (${sizeTier}, ${baseColor}/${accentColor}). Total: ₹${
          submittedOrder.totalPrice
        }.`
      )}`
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            {mode === 'inquiry' ? (
              <>
                <Sparkles className="w-4 h-4 text-amber-400" />
                Need More Customization?
              </>
            ) : (
              `Confirm Order — ₹${effectiveTotal}`
            )}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!submittedOrder ? (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {screenshotDataUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 flex items-center gap-3 p-2.5">
                <img
                  src={screenshotDataUrl}
                  alt="3D Preview"
                  className="w-20 h-20 object-cover rounded-lg border border-slate-800"
                />
                <div className="text-xs text-slate-300 space-y-0.5">
                  <div className="font-semibold text-white">{moduleName}</div>
                  <div>Size: {sizeTier} • {baseColor} / {accentColor}</div>
                  {addons.length > 0 && (
                    <div className="text-amber-300">Add-ons: {addons.join(', ')}</div>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Your Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                WhatsApp Number *
              </label>
              <input
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {mode === 'inquiry' && (
              <div className="flex items-center justify-between py-1">
                <span className="text-xs text-slate-300">Bulk / Corporate Order (10+ pcs)</span>
                <input
                  type="checkbox"
                  checked={isBulk}
                  onChange={(e) => setIsBulk(e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
              </div>
            )}

            {isBulk && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Quantity</label>
                  <input
                    type="number"
                    min={10}
                    value={quantity}
                    onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 10)}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Target Date</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {mode === 'inquiry' ? 'Describe your custom request' : 'Delivery / Gift Note (optional)'}
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  mode === 'inquiry'
                    ? 'Tell us what you want changed or added...'
                    : 'Any special instructions...'
                }
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {mode === 'order' && moduleId !== 'keychain_flexi' && (
              <label className="flex items-center justify-between p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={addMiniKeychain}
                    onChange={(e) => setAddMiniKeychain(e.target.checked)}
                    className="accent-amber-500 w-4 h-4"
                  />
                  <div>
                    <div className="text-xs font-semibold text-amber-300">
                      Add matching Mini Name Keychain
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Same filament colors • Combo savings
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-amber-400">+₹99</span>
              </label>
            )}

            {submitError && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
                {submitError}
              </div>
            )}

            <div className="p-2.5 rounded-lg bg-slate-800/70 border border-slate-700 text-[11px] text-slate-300 leading-relaxed">
              <strong className="text-amber-300">Custom-Made Policy:</strong> Every item is 3D printed to order. Cancellations or refunds are not possible once printing has started.
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition disabled:opacity-50"
            >
              {submitting
                ? 'Saving Recipe...'
                : mode === 'inquiry'
                ? 'Send Custom Inquiry'
                : `Place Order — ₹${effectiveTotal}`}
            </button>
          </form>
        ) : (
          <div className="p-5 space-y-4 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <div>
              <div className="text-lg font-bold text-white">
                {submittedOrder.type === 'inquiry' ? 'Inquiry Received!' : 'Order Saved!'}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Reference ID: <span className="font-mono text-amber-300">{submittedOrder.orderId}</span>
              </div>
            </div>

            {submittedOrder.type === 'order' && (
              <div className="space-y-2">
                {submitError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300 text-left">
                    {submitError}
                  </div>
                )}
                {razorpayPaidId ? (
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 font-semibold">
                    Razorpay Payment Verified ({razorpayPaidId})
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={razorpayLoading}
                    onClick={handleRazorpayPay}
                    className="w-full py-2.5 rounded-xl bg-[#D95D39] hover:bg-[#C24C2B] text-white font-bold text-xs disabled:opacity-50"
                  >
                    {razorpayLoading ? 'Opening Razorpay...' : `Pay Now (Razorpay) — ₹${submittedOrder.totalPrice}`}
                  </button>
                )}
              </div>
            )}

            {submittedOrder.type === 'inquiry' && (
              <div className="space-y-2 pt-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send Inquiry on WhatsApp
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
