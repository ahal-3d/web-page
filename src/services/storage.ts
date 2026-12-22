import type { OrderRecipe, OrderStatus } from '../types/storefront';

const STORAGE_KEY = 'printcraft_orders_v1';

/**
 * Storage service using localStorage for zero-config MVP,
 * structured with async hooks so you can swap in Supabase/Firebase in minutes.
 */
export async function saveOrderRecipe(recipe: OrderRecipe): Promise<OrderRecipe> {
  const existing = await getOrderRecipes();
  const updated = [recipe, ...existing];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return recipe;
}

export async function getOrderRecipes(): Promise<OrderRecipe[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as OrderRecipe[];
  } catch {
    return [];
  }
}

export async function getOrderById(orderId: string): Promise<OrderRecipe | null> {
  const all = await getOrderRecipes();
  return all.find((o) => o.orderId.toLowerCase() === orderId.toLowerCase()) ?? null;
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  const all = await getOrderRecipes();
  const updated = all.map((o) => (o.orderId === orderId ? { ...o, status } : o));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function generateOrderId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${num}`;
}
