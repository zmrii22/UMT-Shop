import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listSellerOrders } from '@/services/orders-service';
import type { Order } from '@/types/order';
import { formatCurrency } from '@/utils/currency';

export default function SellerOrdersHistoryScreen() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);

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

  const history = useMemo(
    () => orders.filter((order) => ['Delivered', 'Refund', 'Cancelled'].includes(order.status)),
    [orders]
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.card}>
        <Text style={styles.title}>Seller History</Text>
        <Text style={styles.desc}>Delivered, refunded, and cancelled sales records.</Text>
      </View>
      {history.length ? (
        history.map((order) => (
          <View key={order.$id} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.order}>Order #{order.order_id}</Text>
              <Text style={styles.status}>{order.status}</Text>
            </View>
            <Text style={styles.total}>{formatCurrency(order.totalAmount)}</Text>
            <Text style={styles.meta}>Courier: {order.courierName || 'Not assigned'}</Text>
            <Text style={styles.meta}>Tracking: {order.trackingNumber || '-'}</Text>
            {order.status === 'Cancelled' && order.cancelReason ? (
              <Text style={styles.cancelReason}>Cancel reason: {order.cancelReason}</Text>
            ) : null}
            <Text style={styles.meta}>
              {order.shippingMethod === 'meetup' ? `Meetup: ${order.meetupSpot || 'Campus pickup'}` : 'Delivery order'}
            </Text>
            {order.itemList
              .filter((item) => String(item.sellerId) === String(user?.user_id))
              .map((item) => (
                <View key={`${order.$id}-${item.productId}`} style={styles.itemRow}>
                  <Image source={{ uri: item.imageUrl || '' }} style={styles.itemImage} />
                  <Text style={styles.meta}>
                    {item.quantity}x {item.name}
                  </Text>
                </View>
              ))}
          </View>
        ))
      ) : (
        <EmptyState title="No history yet" description="Completed order history will appear here." />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 18, backgroundColor: colors.white, padding: 14, gap: 8, ...shadows.card },
  title: { fontSize: 20, fontWeight: '900', color: colors.ink },
  desc: { fontSize: 13, color: colors.slate600 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  order: { fontSize: 15, fontWeight: '900', color: colors.ink },
  status: { fontSize: 12, fontWeight: '800', color: colors.brand700, textTransform: 'uppercase' },
  total: { fontSize: 18, fontWeight: '900', color: colors.ink },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemImage: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.brand50 },
  meta: { fontSize: 13, color: colors.slate600 },
  cancelReason: { fontSize: 13, fontWeight: '700', color: '#b91c1c' },
});
