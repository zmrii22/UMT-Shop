import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCallback, useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { cancelPendingPayment, confirmBuyerDelivery, continuePendingPayment, listMyOrders } from '@/services/orders-service';
import { submitReview } from '@/services/reviews-service';
import type { Order, OrderStatus } from '@/types/order';
import { formatCurrency } from '@/utils/currency';

const CANCEL_REASON_OPTIONS = [
  'Changed my mind',
  'Found a better price',
  'Wrong product selected',
  'Need to update delivery details',
  'Other',
] as const;

const FILTERS: Array<'All' | OrderStatus | 'Needs Review'> = [
  'All',
  'Pending',
  'Paid',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Refund',
  'Needs Review',
];

export default function OrdersScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>('All');
  const [reviewOrderId, setReviewOrderId] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [cancelOrderId, setCancelOrderId] = useState<number | null>(null);
  const [cancelReasonOption, setCancelReasonOption] = useState<(typeof CANCEL_REASON_OPTIONS)[number]>(
    CANCEL_REASON_OPTIONS[0]
  );
  const [cancelReasonCustom, setCancelReasonCustom] = useState('');

  const loadOrders = useCallback(() => {
    if (!user) {
      setOrders([]);
      return;
    }

    listMyOrders(user.user_id).then(setOrders).catch(() => setOrders([]));
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  const filteredOrders = orders.filter((order) => {
    if (orderId && String(order.order_id) !== String(orderId)) {
      return false;
    }
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Needs Review') return order.status === 'Delivered' && !order.reviewSubmitted;
    return order.status === activeFilter;
  });

  const handleSubmitReview = async (order: Order) => {
    if (!user) return;

    try {
      await submitReview({
        orderId: order.order_id,
        productId: Number(order.itemList[0]?.productId ?? 0),
        reviewerId: user.user_id,
        reviewerName: user.full_name || user.name,
        reviewerProfilePicture: user.profile_picture,
        revieweeId: String(order.itemList[0]?.sellerId ?? 0),
        rating,
        comment,
      });
      Alert.alert('Review submitted', 'Thanks for sharing your feedback.');
      setReviewOrderId(null);
      setComment('');
      setRating(5);
      loadOrders();
    } catch (error) {
      Alert.alert('Review failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleConfirmDelivery = async (order: Order) => {
    if (!user) return;

    try {
      await confirmBuyerDelivery(order.order_id, user.user_id);
      Alert.alert('Delivery confirmed', 'Thanks. The seller has been notified and your review section is now available.');
      loadOrders();
    } catch (error) {
      Alert.alert('Unable to confirm delivery', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleContinuePayment = async (order: Order) => {
    if (!user) return;

    try {
      const result = await continuePendingPayment(order.order_id, user.user_id);
      if (result?.browserResultType === 'cancel' || result?.browserResultType === 'dismiss') {
        Alert.alert('Payment not completed', 'Payment was not completed yet. You can continue again anytime.');
      }
    } catch (error) {
      Alert.alert('Unable to continue payment', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleCancelPayment = async (order: Order) => {
    if (!user) return;

    const reason =
      cancelReasonOption === 'Other'
        ? cancelReasonCustom.trim()
        : cancelReasonOption;
    if (!reason) {
      Alert.alert('Reason required', 'Please provide a cancellation reason before submitting.');
      return;
    }

    try {
      await cancelPendingPayment({
        orderId: order.order_id,
        buyerId: user.user_id,
        reason,
      });
      setCancelOrderId(null);
      setCancelReasonOption(CANCEL_REASON_OPTIONS[0]);
      setCancelReasonCustom('');
      Alert.alert('Payment cancelled', 'Your pending payment has been cancelled.');
      loadOrders();
    } catch (error) {
      Alert.alert('Unable to cancel payment', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const openTrackingPage = async (order: Order) => {
    if (!order.trackingNumber) {
      Alert.alert('Tracking unavailable', 'Tracking number is not available yet.');
      return;
    }

    const courier = order.courierName || 'parcel';
    const url = `https://www.google.com/search?q=${encodeURIComponent(`${courier} tracking ${order.trackingNumber}`)}`;
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      Alert.alert('Unable to open', 'Cannot open tracking page on this device.');
      return;
    }
    await Linking.openURL(url);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.card}>
        <Text style={styles.title}>My Orders</Text>
        <Text style={styles.description}>Track payment, packing, shipping, delivery, and post-delivery reviews.</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {FILTERS.map((filter) => (
          <Pressable
            key={filter}
            style={[styles.filterChip, activeFilter === filter && styles.filterChipActive]}
            onPress={() => setActiveFilter(filter)}
          >
            <Text style={[styles.filterText, activeFilter === filter && styles.filterTextActive]}>{filter}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {filteredOrders.length ? (
        filteredOrders.map((order) => (
          <View key={order.$id} style={styles.orderCard}>
            <View style={styles.row}>
              <View style={styles.orderHeadLeft}>
                <Image source={{ uri: order.itemList[0]?.imageUrl || '' }} style={styles.orderThumb} />
                <Text style={styles.orderId}>Order #{order.order_id}</Text>
              </View>
              <Text style={styles.status}>{order.status}</Text>
            </View>
            <Text style={styles.total}>{formatCurrency(order.totalAmount)}</Text>
            <Text style={styles.meta}>
              {new Date(order.orderDate).toLocaleDateString('en-MY')} - {order.paymentMethod}
            </Text>
            {order.cancelReason ? <Text style={styles.cancelReason}>Cancel reason: {order.cancelReason}</Text> : null}
            <Text style={styles.meta}>
              {order.shippingMethod === 'meetup' ? `Meetup: ${order.meetupSpot}` : 'Delivery order'}
            </Text>
            {order.shippingMethod !== 'meetup' ? (
              <Text style={styles.meta}>
                Courier: {order.courierName || 'Not assigned'} | Tracking: {order.trackingNumber || '-'}
              </Text>
            ) : null}
            <View style={styles.timeline}>
              {order.timeline.map((step) => (
                <View key={`${order.$id}-${step.key}`} style={styles.timelineItem}>
                  <View style={[styles.timelineDot, step.done && styles.timelineDotDone]} />
                  <Text style={[styles.timelineText, step.done && styles.timelineTextDone]}>{step.label}</Text>
                </View>
              ))}
            </View>

            <View style={styles.items}>
              {order.itemList.map((item) => (
                <Text key={`${order.$id}-${item.productId}`} style={styles.itemText}>
                  {item.quantity}x {item.name}
                </Text>
              ))}
            </View>

            {order.status === 'Shipped' ? (
              <View style={styles.shippedButtons}>
                <Pressable style={styles.trackButton} onPress={() => void openTrackingPage(order)}>
                  <Ionicons name="navigate-outline" size={18} color={colors.white} />
                  <Text style={styles.confirmButtonText}>Track My Parcel</Text>
                </Pressable>
                <Pressable style={styles.confirmButton} onPress={() => void handleConfirmDelivery(order)}>
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />
                  <Text style={styles.confirmButtonText}>Confirm Item Delivered</Text>
                </Pressable>
              </View>
            ) : null}

            {order.status === 'Pending' ? (
              <View style={styles.pendingActionsWrap}>
                <View style={styles.pendingActions}>
                  <Pressable style={styles.pendingPayButton} onPress={() => void handleContinuePayment(order)}>
                    <Text style={styles.pendingPayText}>Make Payment</Text>
                  </Pressable>
                  <Pressable
                    style={styles.pendingCancelButton}
                    onPress={() => {
                      setCancelOrderId(order.order_id);
                      setCancelReasonOption(CANCEL_REASON_OPTIONS[0]);
                      setCancelReasonCustom('');
                    }}
                  >
                    <Text style={styles.pendingCancelText}>Cancel Payment</Text>
                  </Pressable>
                </View>
                {cancelOrderId === order.order_id ? (
                  <View style={styles.cancelBox}>
                    <Text style={styles.cancelLabel}>Select cancellation reason</Text>
                    <View style={styles.cancelReasonRow}>
                      {CANCEL_REASON_OPTIONS.map((option) => {
                        const active = cancelReasonOption === option;
                        return (
                          <Pressable
                            key={option}
                            style={[styles.cancelReasonChip, active && styles.cancelReasonChipActive]}
                            onPress={() => setCancelReasonOption(option)}
                          >
                            <Text style={[styles.cancelReasonChipText, active && styles.cancelReasonChipTextActive]}>
                              {option}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {cancelReasonOption === 'Other' ? (
                      <TextInput
                        value={cancelReasonCustom}
                        onChangeText={setCancelReasonCustom}
                        placeholder="Type your reason"
                        style={styles.cancelInput}
                      />
                    ) : null}
                    <Pressable style={styles.cancelSubmitButton} onPress={() => void handleCancelPayment(order)}>
                      <Text style={styles.cancelSubmitText}>Submit Cancellation</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}

            {order.status === 'Delivered' ? (
              <Pressable
                style={styles.receiptButton}
                onPress={() =>
                  router.push({
                    pathname: '/account/receipt/[id]' as never,
                    params: { id: String(order.order_id) } as never,
                  })
                }
              >
                <Ionicons name="document-attach-outline" size={18} color={colors.brand700} />
                <Text style={styles.receiptButtonText}>View Receipt</Text>
              </Pressable>
            ) : null}

            {order.status === 'Delivered' && !order.reviewSubmitted ? (
              <View style={styles.reviewCard}>
                <Text style={styles.reviewTitle}>Leave a review</Text>
                <View style={styles.ratingSelector}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Pressable key={value} onPress={() => setRating(value)}>
                      <Ionicons name={value <= rating ? 'star' : 'star-outline'} size={20} color="#f4b400" />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={reviewOrderId === order.order_id ? comment : ''}
                  onFocus={() => setReviewOrderId(order.order_id)}
                  onChangeText={setComment}
                  placeholder="Write your review"
                  style={styles.reviewInput}
                />
                <Pressable style={styles.reviewButton} onPress={() => void handleSubmitReview(order)}>
                  <Text style={styles.reviewButtonText}>Submit Review</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ))
      ) : (
        <EmptyState
          title="No matching orders"
          description="Try another filter or complete a new checkout to see order tracking here."
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 20, ...shadows.card },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink },
  description: { marginTop: 8, fontSize: 15, lineHeight: 22, color: colors.slate600 },
  filterRow: { gap: 10, paddingRight: 12 },
  filterChip: { borderRadius: 999, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 10 },
  filterChipActive: { backgroundColor: colors.brand600 },
  filterText: { fontSize: 13, fontWeight: '700', color: colors.brand700 },
  filterTextActive: { color: colors.white },
  orderCard: { borderRadius: 24, backgroundColor: colors.white, padding: 20, gap: 12, ...shadows.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  orderHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  orderThumb: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.brand50 },
  orderId: { fontSize: 16, fontWeight: '700', color: colors.ink },
  status: { fontSize: 13, fontWeight: '700', color: colors.brand700, textTransform: 'uppercase' },
  total: { fontSize: 20, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 13, color: colors.slate500 },
  cancelReason: { marginTop: 2, fontSize: 12, color: '#b91c1c', fontWeight: '700' },
  timeline: { gap: 10, marginTop: 4 },
  timelineItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.slate200 },
  timelineDotDone: { backgroundColor: colors.brand600 },
  timelineText: { fontSize: 13, color: colors.slate500 },
  timelineTextDone: { color: colors.ink, fontWeight: '600' },
  items: { gap: 6 },
  itemText: { fontSize: 14, lineHeight: 20, color: colors.slate600 },
  reviewCard: { marginTop: 6, borderRadius: 20, backgroundColor: '#fffaf0', padding: 14, gap: 12 },
  reviewTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  ratingSelector: { flexDirection: 'row', gap: 6 },
  reviewInput: { borderRadius: 16, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.ink },
  reviewButton: { borderRadius: 16, backgroundColor: colors.brand600, paddingVertical: 12 },
  reviewButtonText: { textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.white },
  shippedButtons: { gap: 10 },
  trackButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, backgroundColor: colors.ink, paddingVertical: 13 },
  confirmButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, backgroundColor: colors.brand600, paddingVertical: 13 },
  confirmButtonText: { fontSize: 14, fontWeight: '800', color: colors.white },
  pendingActionsWrap: { gap: 10 },
  pendingActions: { flexDirection: 'row', gap: 10 },
  pendingPayButton: { flex: 1, borderRadius: 14, backgroundColor: colors.brand600, paddingVertical: 12 },
  pendingPayText: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: colors.white },
  pendingCancelButton: { flex: 1, borderRadius: 14, backgroundColor: '#fff1f2', paddingVertical: 12 },
  pendingCancelText: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: '#b91c1c' },
  cancelBox: { gap: 8, borderRadius: 14, backgroundColor: '#f8fafc', padding: 10 },
  cancelInput: { borderRadius: 12, backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.ink },
  cancelSubmitButton: { borderRadius: 12, backgroundColor: colors.ink, paddingVertical: 10 },
  cancelSubmitText: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: colors.white },
  cancelLabel: { fontSize: 12, fontWeight: '700', color: colors.slate600 },
  cancelReasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cancelReasonChip: { borderRadius: 999, backgroundColor: '#e2e8f0', paddingHorizontal: 10, paddingVertical: 7 },
  cancelReasonChipActive: { backgroundColor: '#fee2e2' },
  cancelReasonChipText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  cancelReasonChipTextActive: { color: '#b91c1c' },
  receiptButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: colors.brand50, paddingVertical: 12 },
  receiptButtonText: { fontSize: 13, fontWeight: '800', color: colors.brand700 },
});
