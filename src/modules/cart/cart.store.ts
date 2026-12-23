import { create } from "zustand";
import { persist } from "zustand/middleware";
import { logEvent } from "firebase/analytics";
import { initAnalytics } from "@/lib/firebase/client";

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  price: number;
  imageUrl?: string | null;
  isDigital?: boolean;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: () => number;
  totalAmount: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (item, quantity = 1) => {
        const current = get().items;
        const existingIndex = current.findIndex((i) => i.productId === item.productId);

        if (existingIndex > -1) {
          const updated = [...current];
          updated[existingIndex].quantity += quantity;
          set({ items: updated });
        } else {
          set({ items: [...current, { ...item, quantity }] });
        }

        initAnalytics().then((analytics) => {
          if (analytics) {
            logEvent(analytics, "add_to_cart", {
              currency: "USD",
              value: item.price * quantity,
              items: [{ item_id: item.productId, item_name: item.name, price: item.price, quantity }],
            });
          }
        });
      },

      removeItem: (productId) =>
        set({ items: get().items.filter((i) => i.productId !== productId) }),

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId);
          return;
        }
        set({
          items: get().items.map((i) =>
            i.productId === productId ? { ...i, quantity } : i
          ),
        });
      },

      clearCart: () => set({ items: [] }),

      totalItems: () => get().items.reduce((acc, item) => acc + item.quantity, 0),

      totalAmount: () =>
        get().items.reduce((acc, item) => acc + item.price * item.quantity, 0),
    }),
    { name: "ecommerce-cart-storage" }
  )
);
