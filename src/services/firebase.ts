/// <reference types="vite/client" />
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCQLDumZb3mpI6Aw9wze5UsKF0r09O7UeQ',
  authDomain: 'ahalassociates-87c5f.firebaseapp.com',
  projectId: 'ahalassociates-87c5f',
  storageBucket: 'ahalassociates-87c5f.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '981723481647',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:981723481647:web:27eb30dff6fe750c9b28da',
  measurementId: 'G-XBNLSNHY93',
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);

/**
 * Compresses an uploaded silhouette, photo, or product thumbnail to <180 KB
 * so it stores directly inside a single Firestore document (1 MiB limit).
 */
export async function compressImageForFirestore(
  dataUrl: string,
  maxDim = 512,
  quality = 0.8
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return '';
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve('');
      ctx.drawImage(img, 0, 0, w, h);

      const png = canvas.toDataURL('image/png');
      if (png.length <= 220_000) return resolve(png);

      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}
