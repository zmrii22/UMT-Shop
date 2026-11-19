import { Image } from 'expo-image';
import { Link, useFocusEffect } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCallback, useMemo, useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listProductsBySeller, removeProduct } from '@/services/products-service';
import type { Product } from '@/types/product';
import { formatCurrency } from '@/utils/currency';

export default function ListingsScreen() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        setProducts([]);
        return;
      }

      listProductsBySeller(user.user_id).then(setProducts).catch(() => setProducts([]));
    }, [user])
  );

  const handleDelete = async (productId: string) => {
    try {
      await removeProduct(productId);
      setProducts((current) => current.filter((product) => product.$id !== productId));
    } catch (error) {
      Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const confirmDelete = (product: Product) => {
    Alert.alert(
      'Delete listing?',
      `Are you sure you want to delete "${product.name}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void handleDelete(product.$id);
          },
        },
      ]
    );
  };

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return products;
    }
    return products.filter((product) =>
      `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(query)
    );
  }, [products, search]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search my listings"
        placeholderTextColor={colors.slate500}
        style={styles.searchInput}
      />
      {filteredProducts.length ? (
        filteredProducts.map((product) => (
          <View key={product.$id} style={styles.card}>
            <View style={styles.row}>
              <Image source={{ uri: product.imageUrls[0] ?? product.imageUrl }} style={styles.image} />
              <View style={styles.content}>
                <Text style={styles.title}>{product.name}</Text>
                <Text style={styles.subtitle}>
                  {formatCurrency(product.price)} - {product.condition}
                </Text>
                <Text style={styles.meta}>
                  {product.imageUrls.length || 1} photos - {product.stock} stock - {product.status}
                </Text>
              </View>
            </View>

            <View style={styles.actions}>
              <Link href={{ pathname: '/seller/edit-product/[id]', params: { id: product.$id } }} asChild>
                <Pressable style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Edit</Text>
                </Pressable>
              </Link>
              <Pressable style={styles.deleteButton} onPress={() => confirmDelete(product)}>
                <Text style={styles.deleteButtonText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))
      ) : (
        <EmptyState
          title="No listings yet"
          description="Use the center plus button to add your first product and it will appear here instantly."
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  searchInput: {
    borderRadius: 14,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.ink,
    ...shadows.card,
  },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 20, gap: 16, ...shadows.card },
  row: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  image: { width: 76, height: 76, borderRadius: 20, backgroundColor: colors.brand50 },
  content: { flex: 1, gap: 6 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 14, color: colors.slate600 },
  meta: { fontSize: 13, color: colors.brand700 },
  actions: { flexDirection: 'row', gap: 12 },
  secondaryButton: { flex: 1, borderRadius: 18, backgroundColor: colors.brand50, paddingVertical: 14 },
  secondaryButtonText: { textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.brand700 },
  deleteButton: { flex: 1, borderRadius: 18, backgroundColor: '#fff1f2', paddingVertical: 14 },
  deleteButtonText: { textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.coral },
});
