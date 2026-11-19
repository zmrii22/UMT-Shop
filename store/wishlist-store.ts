import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Product } from '@/types/product';

type WishlistState = {
  activeUserId: string | null;
  items: Product[];
  itemsByUser: Record<string, Product[]>;
  setActiveUser: (userId: string | null) => void;
  toggleItem: (product: Product) => void;
  syncWithProducts: (products: Product[]) => void;
  isWishlisted: (productId: string) => boolean;
  clearWishlist: () => void;
};

function updateActiveItems(
  state: Pick<WishlistState, 'activeUserId' | 'itemsByUser'>,
  nextItems: Product[]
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

export const useWishlistStore = create<WishlistState>()(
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
      toggleItem: (product) =>
        set((state) => {
          const exists = state.items.some((item) => item.$id === product.$id);
          const nextItems = exists
            ? state.items.filter((item) => item.$id !== product.$id)
            : [product, ...state.items];

          return updateActiveItems(state, nextItems);
        }),
      syncWithProducts: (products) =>
        set((state) => {
          if (!state.items.length) {
            return state;
          }

          const byId = new Map(products.map((product) => [product.$id, product]));
          const syncedItems = state.items
            .map((item) => byId.get(item.$id))
            .filter((item): item is Product => Boolean(item));

          return updateActiveItems(state, syncedItems);
        }),
      isWishlisted: (productId) => get().items.some((item) => item.$id === productId),
      clearWishlist: () => set((state) => updateActiveItems(state, [])),
    }),
    {
      name: 'umtshop-wishlist',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        activeUserId: state.activeUserId,
        items: state.items,
        itemsByUser: state.itemsByUser,
      }),
    }
  )
);
