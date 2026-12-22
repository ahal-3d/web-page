const MAX_ITEM_BYTES = 100 * 1024; // 100KB

/**
 * Purges any legacy >100KB localStorage blobs on app startup so QuotaExceededError never blocks orders.
 */
export function purgeOversizedLocalStorage(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) ?? '';
      if (val.length * 2 > MAX_ITEM_BYTES) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

export function safeSetItem(key: string, value: string): boolean {
  try {
    if (value.length * 2 > MAX_ITEM_BYTES) return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
