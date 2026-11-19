import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Product } from '@/types/product';

export type CartItem = {
  product: Product;
  quantity: number;
};

type CartState = {
  activeUserId: string | null;
  items: CartItem[];
  itemsByUser: Record<string, CartItem[]>;
  setActiveUser: (userId: string | null) => void;
  addItem: (product: Product) => { ok: boolean; reason?: string };
  removeItem: (productId: string) => void;
  increment: (productId: string) => { ok: boolean; reason?: string };
  decrement: (productId: string) => void;
  clearCart: () => void;
};

function updateActiveItems(
  state: Pick<CartState, 'activeUserId' | 'itemsByUser'>,
  nextItems: CartItem[]
) {
  if (!state.activeUserId) {
    return {
      items: nextItems,
      itemsByUser: state.itemsByUser,
    };
  }

  return {
    items: nextItems,
    itemsByUser: {
      ...state.itemsByUser,
      [state.activeUserId]: nextItems,
    },
  };
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      activeUserId: null,
      items: [],
      itemsByUser: {},
      setActiveUser: (userId) =>
        set((state) => ({
          activeUserId: userId,
          items: userId ? state.itemsByUser[userId] ?? [] : [],
        })),
      addItem: (product) => {
        const state = get();
        const existingItem = state.items.find((item) => item.product.$id === product.$id);
        const nextQuantity = existingItem ? existingItem.quantity + 1 : 1;

        if (nextQuantity > product.stock) {
          return { ok: false, reason: 'The product out of stock.' };
        }

        set((current) => {
          const item = current.items.find((entry) => entry.product.$id === product.$id);
          const nextItems = item
            ? current.items.map((entry) =>
                entry.product.$id === product.$id ? { ...entry, quantity: entry.quantity + 1 } : entry
              )
            : [...current.items, { product, quantity: 1 }];

          return updateActiveItems(current, nextItems);
        });

        return { ok: true };
      },
      removeItem: (productId) =>
        set((state) => updateActiveItems(state, state.items.filter((item) => item.product.$id !== productId))),
      increment: (productId) => {
        const state = get();
        const existingItem = state.items.find((item) => item.product.$id === productId);

        if (!existingItem) {
          return { ok: false, reason: 'Cart item not found.' };
        }

        if (existingItem.quantity + 1 > existingItem.product.stock) {
          return { ok: false, reason: 'The product out of stock.' };
        }

        set((current) =>
          updateActiveItems(
            current,
            current.items.map((item) =>
              item.product.$id === productId ? { ...item, quantity: item.quantity + 1 } : item
            )
          )
        );

        return { ok: true };
      },
      decrement: (productId) =>
        set((state) =>
          updateActiveItems(
            state,
            state.items
              .map((item) =>
                item.product.$id === productId ? { ...item, quantity: item.quantity - 1 } : item
              )
              .filter((item) => item.quantity > 0)
          )
        ),
      clearCart: () =>
        set((state) => updateActiveItems(state, [])),
    }),
    {
      name: 'umtshop-cart',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        activeUserId: state.activeUserId,
        items: state.items,
        itemsByUser: state.itemsByUser,
      }),
    }
  )
);
