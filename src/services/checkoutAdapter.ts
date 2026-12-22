import type { OrderRecipe } from '../types/storefront';
import { compressImageForFirestore } from './firebase';
import { submitOrderToFirestore } from './ordersDb';
import { incrementPublicQueue } from './cloudSync';
import { saveOrderRecipe } from './storage';
import { sendOrderNotification } from './notifications';

export interface CheckoutProvider {
  id: 'whatsapp' | 'razorpay' | 'shopify';
  submitOrder: (recipe: OrderRecipe) => Promise<{ ok: boolean; error?: string }>;
}

export const whatsappCheckoutProvider: CheckoutProvider = {
  id: 'whatsapp',
  submitOrder: async (recipe: OrderRecipe) => {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Order save timed out after 15s.')), 15000)
    );

    await Promise.race([
      (async () => {
        const compressedShot = recipe.screenshotDataUrl
          ? await compressImageForFirestore(recipe.screenshotDataUrl, 512, 0.8)
          : '';
        const compressedCustomImg = recipe.params?.customImageDataUrl
          ? await compressImageForFirestore(recipe.params.customImageDataUrl, 512, 0.8)
          : undefined;

        const cleanParams = { ...recipe.params };
        if (compressedCustomImg) cleanParams.customImageDataUrl = compressedCustomImg;
        delete cleanParams.maskGrid; // Heavy 512x512 array; regenerated from image on export

        const cloudRecipe: OrderRecipe = {
          ...recipe,
          params: cleanParams,
          screenshotDataUrl: compressedShot,
        };

        const res = await submitOrderToFirestore(cloudRecipe);
        if (!res.ok) {
          throw new Error(res.error || 'Firestore write failed');
        }
        console.log('[Firestore] Order saved:', recipe.orderId);
        await incrementPublicQueue();

        // Cache stripped receipt locally (no heavy image blobs)
        await saveOrderRecipe({ ...recipe, screenshotDataUrl: '' });
        await sendOrderNotification(recipe);
      })(),
      timeout,
    ]);

    return { ok: true };
  },
};
