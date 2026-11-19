import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useCart } from '@/hooks/use-cart';
import { colors, shadows } from '@/lib/theme';
import type { CartItem } from '@/store/cart-store';
import { formatCurrency } from '@/utils/currency';

type CartItemRowProps = {
  item: CartItem;
  selected?: boolean;
  onToggleSelect?: (productId: string) => void;
};

export function CartItemRow({ item, selected = false, onToggleSelect }: CartItemRowProps) {
  const { increment, decrement, removeItem } = useCart();

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Pressable style={[styles.checkWrap, selected && styles.checkWrapActive]} onPress={() => onToggleSelect?.(item.product.$id)}>
          <Ionicons name={selected ? 'checkmark' : 'ellipse-outline'} size={16} color={selected ? colors.white : colors.slate500} />
        </Pressable>
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/product/[id]' as never,
              params: { id: item.product.$id } as never,
            })
          }
        >
          <Image source={{ uri: item.product.imageUrl }} style={{ width: 92, height: 92, borderRadius: 24 }} />
        </Pressable>
        <View style={styles.details}>
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/product/[id]' as never,
                params: { id: item.product.$id } as never,
              })
            }
          >
            <Text style={styles.name}>{item.product.name}</Text>
          </Pressable>
          <Text style={styles.price}>{formatCurrency(item.product.price)}</Text>
          <View style={styles.controls}>
            <Pressable style={styles.controlButton} onPress={() => decrement(item.product.$id)}>
              <Text style={styles.controlText}>-</Text>
            </Pressable>
            <Text style={styles.quantity}>{item.quantity}</Text>
            <Pressable
              style={styles.controlButton}
              onPress={() => {
                const result = increment(item.product.$id);
                if (!result.ok) {
                  Alert.alert('Stock limit', result.reason ?? 'Unable to add more of this item.');
                }
              }}
            >
              <Text style={styles.controlText}>+</Text>
            </Pressable>
            <Pressable style={styles.removeButton} onPress={() => removeItem(item.product.$id)}>
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 16,
    ...shadows.card,
  },
  row: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'center',
  },
  checkWrap: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  checkWrapActive: { backgroundColor: colors.brand600 },
  details: {
    flex: 1,
    gap: 8,
  },
  name: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  price: {
    fontSize: 14,
    color: colors.slate500,
  },
  controls: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  controlButton: {
    borderRadius: 999,
    backgroundColor: colors.sand,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  controlText: {
    fontWeight: '600',
    color: colors.ink,
  },
  quantity: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  removeButton: {
    marginLeft: 'auto',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  removeText: {
    fontWeight: '600',
    color: colors.coral,
  },
});
