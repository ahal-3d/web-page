import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import type { OrderRecipe } from '../types/storefront';

/**
 * Recursively removes `undefined` fields so Firestore setDoc/updateDoc never throws
 * "Unsupported field value: undefined".
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        clean[k] = stripUndefinedDeep(v);
      }
    }
    return clean as T;
  }
  return value;
}

function sortOrdersNewestFirst(orders: OrderRecipe[]): OrderRecipe[] {
  return [...orders].sort((a, b) => {
    const tA = a.createdAt ? Date.parse(a.createdAt) || 0 : 0;
    const tB = b.createdAt ? Date.parse(b.createdAt) || 0 : 0;
    return tB - tA;
  });
}

export async function submitOrderToFirestore(
  order: OrderRecipe
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cleanOrder = stripUndefinedDeep(order);
    await setDoc(doc(db, 'orders', order.orderId), cleanOrder);
    return { ok: true };
  } catch (err: any) {
    console.error('[Firestore Orders] Failed to save order:', err);
    return { ok: false, error: err?.code || err?.message || 'Firestore write failed' };
  }
}

export async function fetchAllCloudOrders(): Promise<{
  orders: OrderRecipe[];
  permissionDenied?: boolean;
  error?: string;
}> {
  try {
    const snap = await getDocs(collection(db, 'orders'));
    const raw = snap.docs.map((d) => ({ ...(d.data() as OrderRecipe), orderId: d.id }));
    return { orders: sortOrdersNewestFirst(raw) };
  } catch (err: any) {
    console.warn('[Firestore Orders] Fetch error:', err);
    return {
      orders: [],
      permissionDenied: err?.code === 'permission-denied',
      error: err?.message,
    };
  }
}

export function subscribeCloudOrders(
  onOrders: (orders: OrderRecipe[]) => void,
  onError?: (err: { permissionDenied: boolean; message: string }) => void
): () => void {
  return onSnapshot(
    collection(db, 'orders'),
    (snap) => {
      const raw = snap.docs.map((d) => ({ ...(d.data() as OrderRecipe), orderId: d.id }));
      onOrders(sortOrdersNewestFirst(raw));
    },
    (err: any) => {
      console.error('[Firestore Orders] Realtime listener error:', err);
      onError?.({
        permissionDenied: err?.code === 'permission-denied',
        message: err?.message || 'Unable to read orders from Firestore.',
      });
    }
  );
}

export async function updateCloudOrderFields(
  orderId: string,
  updates: Partial<OrderRecipe>
): Promise<{ ok: boolean; error?: string }> {
  try {
    await updateDoc(doc(db, 'orders', orderId), stripUndefinedDeep(updates) as Record<string, any>);
    return { ok: true };
  } catch (err: any) {
    console.error('[Firestore Orders] Update failed:', err);
    return { ok: false, error: err?.message || 'Update failed' };
  }
}

export async function deleteCloudOrder(
  orderId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, 'orders', orderId));
    return { ok: true };
  } catch (err: any) {
    console.error('[Firestore Orders] Delete failed:', err);
    return { ok: false, error: err?.message || 'Delete failed' };
  }
}
