import { Link, useFocusEffect } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCallback, useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listSellerOrders, updateSellerOrder } from '@/services/orders-service';
import type { Order, OrderStatus } from '@/types/order';
import { formatCurrency } from '@/utils/currency';

const MALAYSIA_COURIERS = ['PosLaju', 'J&T Express', 'DHL eCommerce', 'Ninja Van', 'City-Link Express', 'Flash Express'];

const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  Pending: 'Paid',
  Paid: 'Packed',
  Packed: 'Shipped',
  Shipped: null,
  Delivered: null,
  Cancelled: null,
  Refund: null,
};

export default function SellerOrdersScreen() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [trackingByOrder, setTrackingByOrder] = useState<Record<string, string>>({});
  const [courierByOrder, setCourierByOrder] = useState<Record<string, string>>({});

  const loadOrders = useCallback(() => {
    if (!user) {
      setOrders([]);
      return;
    }

    listSellerOrders(user.user_id).then(setOrders).catch(() => setOrders([]));
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  const handleAdvance = async (order: Order) => {
    const nextStatus = NEXT_STATUS[order.status];
    if (!nextStatus) {
      return;
    }

    if (nextStatus === 'Shipped' && !trackingByOrder[order.$id]?.trim()) {
      Alert.alert('Tracking required', 'Please enter a tracking number before marking this order as shipped.');
      return;
    }
    if (nextStatus === 'Shipped' && !courierByOrder[order.$id]?.trim()) {
      Alert.alert('Courier required', 'Please choose a courier before marking this order as shipped.');
      return;
    }

    try {
      await updateSellerOrder({
        orderId: order.order_id,
        nextStatus,
        trackingNumber: trackingByOrder[order.$id] ?? order.trackingNumber,
        courierName: courierByOrder[order.$id] ?? order.courierName,
        buyerId: String(order.buyer_id),
      });
      loadOrders();
    } catch (error) {
      Alert.alert('Update failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.heroCard}>
        <Text style={styles.title}>Seller order management</Text>
        <Text style={styles.description}>Move orders up to shipped with tracking updates. Buyer confirms delivered status.</Text>
        <Link href="/seller/orders-history" asChild>
          <Pressable style={styles.historyButton}>
            <Text style={styles.historyButtonText}>Open Seller History</Text>
          </Pressable>
        </Link>
      </View>

      {orders.filter((order) => ['Pending', 'Paid', 'Packed', 'Shipped'].includes(order.status)).length ? (
        orders
          .filter((order) => ['Pending', 'Paid', 'Packed', 'Shipped'].includes(order.status))
          .map((order) => {
          const nextStatus = NEXT_STATUS[order.status];
          const isLocked = ['Shipped', 'Delivered', 'Refund'].includes(order.status);
          const activeCourier = courierByOrder[order.$id] ?? order.courierName ?? '';
          return (
            <View key={order.$id} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.orderId}>Order #{order.order_id}</Text>
                <Text style={styles.status}>{order.status}</Text>
              </View>
              <Text style={styles.total}>{formatCurrency(order.totalAmount)}</Text>
              <View style={styles.items}>
                {order.itemList
                  .filter((item) => String(item.sellerId) === String(user?.user_id))
                  .map((item) => (
                    <Text key={`${order.$id}-${item.productId}`} style={styles.itemText}>
                      {item.quantity}x {item.name}
                    </Text>
                  ))}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.courierRow}>
                {MALAYSIA_COURIERS.map((courier) => {
                  const selected = activeCourier === courier;
                  return (
                    <Pressable
                      key={`${order.$id}-${courier}`}
                      style={[styles.courierChip, selected && styles.courierChipActive, isLocked && styles.courierChipDisabled]}
                      disabled={isLocked}
                      onPress={() => setCourierByOrder((current) => ({ ...current, [order.$id]: courier }))}
                    >
                      <Text style={[styles.courierChipText, selected && styles.courierChipTextActive]}>{courier}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <TextInput
                value={trackingByOrder[order.$id] ?? order.trackingNumber ?? ''}
                onChangeText={(value) => setTrackingByOrder((current) => ({ ...current, [order.$id]: value }))}
                placeholder="Tracking number"
                style={styles.input}
                editable={!isLocked}
              />
              <Text style={styles.courierMeta}>Courier: {activeCourier || 'Not selected yet'}</Text>
              <Pressable style={[styles.actionButton, !nextStatus && styles.actionButtonDisabled]} disabled={!nextStatus} onPress={() => void handleAdvance(order)}>
                <Text style={styles.actionText}>{nextStatus ? `Mark as ${nextStatus}` : 'Completed'}</Text>
              </Pressable>
            </View>
          );
        })
      ) : (
        <EmptyState title="No active seller orders" description="Completed/cancelled/refunded orders are in Seller History." />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  heroCard: { borderRadius: 24, backgroundColor: colors.white, padding: 20, gap: 8, ...shadows.card },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  description: { fontSize: 15, lineHeight: 22, color: colors.slate600 },
  historyButton: { alignSelf: 'flex-start', borderRadius: 14, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 8 },
  historyButtonText: { fontSize: 12, fontWeight: '900', color: colors.brand700 },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 18, gap: 12, ...shadows.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  orderId: { fontSize: 16, fontWeight: '700', color: colors.ink },
  status: { fontSize: 13, fontWeight: '700', color: colors.brand700, textTransform: 'uppercase' },
  total: { fontSize: 18, fontWeight: '800', color: colors.ink },
  items: { gap: 6 },
  itemText: { fontSize: 14, color: colors.slate600 },
  courierRow: { gap: 8 },
  courierChip: { borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 7 },
  courierChipActive: { backgroundColor: colors.brand700 },
  courierChipDisabled: { opacity: 0.5 },
  courierChipText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  courierChipTextActive: { color: colors.white },
  courierMeta: { fontSize: 12, color: colors.slate600 },
  input: { borderRadius: 16, backgroundColor: '#f8fafc', paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.ink },
  actionButton: { borderRadius: 16, backgroundColor: colors.brand600, paddingVertical: 14 },
  actionButtonDisabled: { opacity: 0.5 },
  actionText: { textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.white },
});
