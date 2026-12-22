import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  setDoc,
  updateDoc,
  addDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { DEFAULT_STORE_CONFIG, saveStoreConfig, type StoreConfigState } from './storeConfig';
import type { OrderRecipe } from '../types/storefront';

export interface PublicQueueState {
  activeCount: number;
  estimatedDays: number;
  updatedAt: string;
}

export interface BulkCallbackRequest {
  name: string;
  phone: string;
  productOrIdea: string;
  quantity: number;
  sampleRequested: boolean;
  notes?: string;
}

export async function fetchCloudStoreConfig(): Promise<StoreConfigState> {
  try {
    const snap = await getDoc(doc(db, 'config', 'store'));
    if (snap.exists()) {
      const data = snap.data() as Partial<StoreConfigState>;
      const merged: StoreConfigState = {
        ...DEFAULT_STORE_CONFIG,
        ...data,
        lithophaneTiers: {
          ...DEFAULT_STORE_CONFIG.lithophaneTiers,
          ...(data.lithophaneTiers ?? {}),
        },
        features: {
          ...DEFAULT_STORE_CONFIG.features,
          ...(data.features ?? {}),
        },
      };
      saveStoreConfig(merged);
      return merged;
    }
  } catch {
    // Fallback to local cache
  }
  return DEFAULT_STORE_CONFIG;
}

export async function saveCloudStoreConfig(cfg: StoreConfigState): Promise<void> {
  saveStoreConfig(cfg);
  await setDoc(doc(db, 'config', 'store'), cfg, { merge: true });
}

export async function fetchPublicQueue(): Promise<PublicQueueState> {
  try {
    const snap = await getDoc(doc(db, 'public', 'queue'));
    if (snap.exists()) {
      return snap.data() as PublicQueueState;
    }
  } catch {
    // Fallback
  }
  return { activeCount: 0, estimatedDays: 2, updatedAt: new Date().toISOString() };
}

export async function incrementPublicQueue(): Promise<void> {
  try {
    await setDoc(
      doc(db, 'public', 'queue'),
      { activeCount: increment(1), updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch {
    // Ignore if offline
  }
}

export async function fetchCloudOrders(): Promise<OrderRecipe[]> {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as OrderRecipe);
}

export async function updateCloudOrderStatus(orderId: string, status: string): Promise<void> {
  await updateDoc(doc(db, 'orders', orderId), { status });
}

export async function submitBulkCallback(req: BulkCallbackRequest): Promise<void> {
  await addDoc(collection(db, 'bulk_callbacks'), {
    ...req,
    createdAt: new Date().toISOString(),
  });
}

export async function estimateCustomVasePrice(
  heightMm: number,
  calculatorUrl?: string
): Promise<{ estimatedPrice: number; isEstimate: true }> {
  try {
    const res = await fetch('/api/calculate-price', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ heightMm, calculatorUrl }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.estimatedPrice) {
        return { estimatedPrice: Number(data.estimatedPrice), isEstimate: true };
      }
    }
  } catch {
    // Fallback heuristic
  }
  const grams = Math.round(heightMm * 0.65);
  return {
    estimatedPrice: Math.max(299, Math.round((grams * 4.5 + 149) / 10) * 10),
    isEstimate: true,
  };
}
