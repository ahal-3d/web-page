import React from 'react';
import { X } from 'lucide-react';

export type LegalDocType = 'privacy' | 'terms' | 'refund' | 'contact';

interface LegalModalsProps {
  docType: LegalDocType | null;
  onClose: () => void;
}

export const LegalModals: React.FC<LegalModalsProps> = ({ docType, onClose }) => {
  if (!docType) return null;

  const titles: Record<LegalDocType, string> = {
    privacy: 'Privacy Policy',
    terms: 'Terms & Conditions',
    refund: 'Refund & Cancellation Policy',
    contact: 'Contact Us',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white text-[#111827] rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl border border-[#E5E7EB]">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <h2 className="text-base font-extrabold">{titles[docType]}</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto text-xs text-[#374151] leading-relaxed space-y-3">
          {docType === 'privacy' && (
            <>
              <p>
                <strong>PrintCraft by Ahal 3D Printing</strong> respects your privacy. We collect only the details necessary to manufacture and deliver your custom 3D-printed orders: your name, WhatsApp number, email address, delivery address, and your custom 3D design parameters or uploaded reference images.
              </p>
              <p>
                We do not sell or rent your personal information to third parties. Payment processing is handled securely through authorized payment partners or UPI.
              </p>
            </>
          )}

          {docType === 'terms' && (
            <>
              <p>
                By placing an order on <strong>PrintCraft by Ahal 3D Printing</strong> (<code>ahalassociates.com</code>), you confirm that you have the rights to any logos, text, or images uploaded for 3D printing.
              </p>
              <p>
                All products are custom-manufactured using FDM 3D printing; minor layer lines are a normal characteristic of the 3D printing process.
              </p>
            </>
          )}

          {docType === 'refund' && (
            <>
              <p>
                <strong>Custom-Made Policy:</strong> Every item is 3D printed to order based on your exact customization. Cancellations or refunds are not possible once printing has started.
              </p>
              <p>
                If your order arrives damaged in transit or has a manufacturing defect, please share an unboxing photo/video on WhatsApp (<strong>+91 9566657768</strong>) within 48 hours of delivery for a free replacement.
              </p>
            </>
          )}

          {docType === 'contact' && (
            <>
              <p>
                <strong>Business Name:</strong> Ahal 3D Printing (PrintCraft by Ahal 3D Printing)
              </p>
              <p>
                <strong>Website:</strong> https://ahalassociates.com
              </p>
              <p>
                <strong>WhatsApp / Phone:</strong> +91 9566657768
              </p>
              <p>
                <strong>Office Hours:</strong> Monday – Saturday, 10:00 AM – 7:00 PM IST
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
