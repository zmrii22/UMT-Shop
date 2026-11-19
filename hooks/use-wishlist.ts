import { useWishlistStore } from '@/store/wishlist-store';

export function useWishlist() {
  const items = useWishlistStore((state) => state.items);
  const toggleItem = useWishlistStore((state) => state.toggleItem);
  const syncWithProducts = useWishlistStore((state) => state.syncWithProducts);
  const isWishlisted = useWishlistStore((state) => state.isWishlisted);
  const clearWishlist = useWishlistStore((state) => state.clearWishlist);

  return {
    items,
    toggleItem,
    syncWithProducts,
    isWishlisted,
    clearWishlist,
    totalItems: items.length,
  };
}
