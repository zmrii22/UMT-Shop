import { useCallback, useEffect, useState } from 'react';

import { listProducts } from '@/services/products-service';
import type { Product } from '@/types/product';

export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const nextProducts = await listProducts();
      setProducts(nextProducts);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  return {
    products,
    isLoading,
    refresh: loadProducts,
  };
}
