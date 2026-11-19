import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthRequiredCard } from '@/components/auth-required-card';
import { CartItemRow } from '@/components/cart-item-row';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useAuth } from '@/hooks/use-auth';
import { useCart } from '@/hooks/use-cart';
import { colors, shadows } from '@/lib/theme';
import { formatCurrency } from '@/utils/currency';

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const { isLoggedIn, user } = useAuth();
  const { items, totalAmount, totalItems, clearCart } = useCart();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedIds(items.map((item) => item.product.$id));
  }, [items]);

  const selectedItems = useMemo(() => items.filter((item) => selectedIds.includes(item.product.$id)), [items, selectedIds]);
  const selectedTotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity * item.product.price, 0),
    [selectedItems]
  );
  const selectedCount = useMemo(() => selectedItems.reduce((sum, item) => sum + item.quantity, 0), [selectedItems]);
  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleSelect = (productId: string) => {
    setSelectedIds((current) =>
      current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(items.map((item) => item.product.$id));
  };

  if (!isLoggedIn || !user) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'Cart' }} />
        <View style={styles.authWrap}>
          <AuthRequiredCard
            title="Login to open your cart"
            description="You can browse products from the homepage first. Sign in when you want to add items and checkout."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Cart' }} />
      <FlatList
        style={styles.list}
        contentContainerStyle={{ flexGrow: 1, padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 168, gap: 14 }}
        data={items}
        keyExtractor={(item) => item.product.$id}
        ListEmptyComponent={
          <EmptyState
            description="Add your first item from the home screen and it will appear here."
            title="Your cart is empty"
          />
        }
        ListFooterComponent={
          items.length ? (
            <View style={styles.summaryCard}>
              <Pressable style={styles.selectAllRow} onPress={toggleSelectAll}>
                <View style={[styles.selectAllCheck, allSelected && styles.selectAllCheckActive]}>
                  <Ionicons name={allSelected ? 'checkmark' : 'ellipse-outline'} size={16} color={allSelected ? colors.white : colors.slate500} />
                </View>
                <Text style={styles.selectAllText}>Select all</Text>
              </Pressable>
              <View style={styles.row}>
                <Text style={styles.label}>Items</Text>
                <Text style={styles.value}>{selectedCount}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Total</Text>
                <Text style={styles.total}>{formatCurrency(selectedTotal)}</Text>
              </View>
              <PrimaryButton
                title="Review Checkout"
                disabled={!selectedIds.length}
                onPress={() => {
                  if (!selectedIds.length) {
                    return;
                  }
                  router.push({
                    pathname: '/checkout' as never,
                    params: { selected: selectedIds.join(',') } as never,
                  });
                }}
              />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <CartItemRow item={item} selected={selectedIds.includes(item.product.$id)} onToggleSelect={toggleSelect} />
        )}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  list: {
    flex: 1,
  },
  selectAllRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  selectAllCheck: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  selectAllCheckActive: { backgroundColor: colors.brand600 },
  selectAllText: { fontSize: 13, fontWeight: '800', color: colors.ink },
  summaryCard: {
    marginTop: 16,
    gap: 16,
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 20,
    ...shadows.card,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 16,
    color: colors.slate500,
  },
  value: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  total: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
  },
  authWrap: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
});
