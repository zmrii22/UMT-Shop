import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthRequiredCard } from '@/components/auth-required-card';
import { ProductCard } from '@/components/product-card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/hooks/use-auth';
import { useWishlist } from '@/hooks/use-wishlist';
import { colors } from '@/lib/theme';
import { listProducts } from '@/services/products-service';

export default function WishlistScreen() {
  const insets = useSafeAreaInsets();
  const { isLoggedIn } = useAuth();
  const { items, syncWithProducts } = useWishlist();

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }

    const sync = async () => {
      const products = await listProducts();
      syncWithProducts(products);
    };

    void sync();
    const interval = setInterval(() => void sync(), 3000);
    return () => clearInterval(interval);
  }, [isLoggedIn, syncWithProducts]);

  if (!isLoggedIn) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'Wishlist' }} />
        <View style={styles.authWrap}>
          <AuthRequiredCard
            title="Login to use wishlist"
            description="Guests can browse first. Sign in when you want to save favourite items from the homepage."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Wishlist' }} />
      <FlatList
        style={styles.list}
        contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 168, gap: 10, flexGrow: 1 }}
        data={items}
        keyExtractor={(item) => item.$id}
        numColumns={2}
        columnWrapperStyle={{ gap: 10 }}
        renderItem={({ item }) => <ProductCard product={item} />}
        ListEmptyComponent={
          <EmptyState
            title="No wishlist items yet"
            description="Tap the heart icon on any product card to keep it here."
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  authWrap: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  list: {
    flex: 1,
  },
});
