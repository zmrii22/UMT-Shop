import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProductCard } from '@/components/product-card';
import { getCollection } from '@/lib/firebase';
import { colors, shadows } from '@/lib/theme';
import { getSellerResponseAnalytics } from '@/services/chat-service';
import { countSellerSuccessfulOrders, listSellerOrders } from '@/services/orders-service';
import { listProductsBySeller } from '@/services/products-service';
import { listReviewsForSeller } from '@/services/reviews-service';
import type { Product } from '@/types/product';
import type { Order } from '@/types/order';
import type { Review } from '@/types/review';
import type { UserProfile } from '@/types/user';

export default function SellerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [seller, setSeller] = useState<UserProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [successfulOrders, setSuccessfulOrders] = useState(0);
  const [responseTrend, setResponseTrend] = useState<Array<{ label: string; minutes: number }>>([]);
  const [responseBadge, setResponseBadge] = useState('Usually replies in around 1 hour');

  useEffect(() => {
    if (!id) return;

    const load = async () => {
      const users = await getCollection<UserProfile>('users');
      setSeller(users.find((user) => String(user.user_id) === String(id)) ?? null);
      setProducts(await listProductsBySeller(id));
      setReviews(await listReviewsForSeller(id));
      setSellerOrders(await listSellerOrders(id));
      setSuccessfulOrders(await countSellerSuccessfulOrders(id));
      const analytics = await getSellerResponseAnalytics(id);
      setResponseTrend(analytics.trend);
      setResponseBadge(analytics.badge);
    };

    void load();
  }, [id]);

  const averageRating = useMemo(() => {
    if (!reviews.length) return 0;
    return reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
  }, [reviews]);
  const isTrustedSeller = successfulOrders > 10;

  const trustMetrics = useMemo(() => {
    const totalOrders = sellerOrders.length;
    const refundedOrders = sellerOrders.filter((order) => order.status === 'Refund').length;
    const completionRate = totalOrders ? (successfulOrders / totalOrders) * 100 : 0;
    const refundRate = totalOrders ? (refundedOrders / totalOrders) * 100 : 0;

    const shippedDurationsHours = sellerOrders
      .filter((order) => order.shippedAt)
      .map((order) => {
        const paidAt = new Date(order.orderDate).getTime();
        const shippedAt = new Date(String(order.shippedAt)).getTime();
        return Number.isFinite(paidAt) && Number.isFinite(shippedAt) && shippedAt >= paidAt
          ? (shippedAt - paidAt) / 3_600_000
          : null;
      })
      .filter((value): value is number => value !== null);

    const avgShipHours = shippedDurationsHours.length
      ? shippedDurationsHours.reduce((sum, value) => sum + value, 0) / shippedDurationsHours.length
      : 0;

    return {
      completionRate,
      refundRate,
      avgShipHours,
    };
  }, [sellerOrders, successfulOrders]);

  const maxTrendMinutes = useMemo(
    () => Math.max(1, ...responseTrend.map((entry) => entry.minutes)),
    [responseTrend]
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: seller?.full_name ?? 'Seller Profile' }} />
      <View style={styles.heroCard}>
        {seller?.profile_picture ? (
          <Image source={{ uri: seller.profile_picture }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarFallback}>
            <Text style={styles.avatarText}>{seller?.full_name?.[0] ?? 'S'}</Text>
          </View>
        )}
        <View style={styles.sellerInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>{seller?.full_name ?? 'Seller'}</Text>
            {isTrustedSeller ? (
              <View style={styles.trustedPill}>
                <Ionicons name="shield-checkmark" size={13} color={colors.brand700} />
                <Text style={styles.trustedText}>Trusted</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.meta}>{seller?.faculty_department || 'UMT Student Seller'}</Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={16} color="#f4b400" />
            <Text style={styles.ratingText}>{averageRating ? averageRating.toFixed(1) : 'No rating yet'}</Text>
            <Text style={styles.reviewCount}>({reviews.length} reviews)</Text>
          </View>
        </View>
      </View>

      <View style={styles.overviewGrid}>
        <View style={styles.overviewCard}>
          <Text style={styles.statNumber}>{products.length}</Text>
          <Text style={styles.statLabel}>Listings</Text>
        </View>
        <View style={styles.overviewCard}>
          <Text style={styles.statNumber}>{reviews.length}</Text>
          <Text style={styles.statLabel}>Reviews</Text>
        </View>
        <View style={styles.overviewCard}>
          <Text style={styles.statNumber}>{successfulOrders}</Text>
          <Text style={styles.statLabel}>Successful</Text>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Seller Trust Profile</Text>
        <Text style={styles.trustHint}>{responseBadge}</Text>
        {isTrustedSeller ? (
          <View style={styles.trustedBanner}>
            <Ionicons name="ribbon" size={16} color={colors.brand700} />
            <Text style={styles.trustedBannerText}>Trusted seller earned from {successfulOrders} released escrow orders.</Text>
          </View>
        ) : null}
        <View style={styles.trustGrid}>
          <View style={styles.trustMetricCard}>
            <Text style={styles.trustMetricNumber}>{trustMetrics.completionRate.toFixed(0)}%</Text>
            <Text style={styles.trustMetricLabel}>Completion</Text>
          </View>
          <View style={styles.trustMetricCard}>
            <Text style={styles.trustMetricNumber}>{trustMetrics.avgShipHours ? trustMetrics.avgShipHours.toFixed(1) : '0.0'}h</Text>
            <Text style={styles.trustMetricLabel}>Avg ship</Text>
          </View>
          <View style={styles.trustMetricCard}>
            <Text style={styles.trustMetricNumber}>{trustMetrics.refundRate.toFixed(0)}%</Text>
            <Text style={styles.trustMetricLabel}>Refund rate</Text>
          </View>
        </View>
        {responseTrend.length ? (
          <View style={styles.trendWrap}>
            <Text style={styles.trendTitle}>Response-time trend (last 7 days)</Text>
            <View style={styles.trendChart}>
              {responseTrend.map((entry) => (
                <View key={entry.label} style={styles.trendBarCol}>
                  <View
                    style={[
                      styles.trendBar,
                      { height: `${Math.max(8, (entry.minutes / maxTrendMinutes) * 100)}%` },
                    ]}
                  />
                  <Text style={styles.trendLabel}>{entry.label}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Latest Reviews</Text>
        {reviews.length ? (
          reviews.slice(0, 4).map((review) => (
            <View key={review.review_id} style={styles.reviewRow}>
              <Text style={styles.reviewRating}>
                {review.reviewer_name || `User #${review.reviewer_id}`} - {review.rating}/5
              </Text>
              <Text style={styles.reviewText}>{review.comment}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>No buyer reviews yet.</Text>
        )}
      </View>

      <Text style={styles.sectionHeading}>Seller Products</Text>
      <View style={styles.productGrid}>
        {products.map((product) => (
          <View key={product.$id} style={styles.productShell}>
            <ProductCard product={product} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  heroCard: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 28, backgroundColor: colors.white, padding: 20, ...shadows.card },
  avatar: { width: 82, height: 82, borderRadius: 41 },
  avatarFallback: { width: 82, height: 82, alignItems: 'center', justifyContent: 'center', borderRadius: 41, backgroundColor: colors.brand100 },
  avatarText: { fontSize: 30, fontWeight: '900', color: colors.brand700 },
  sellerInfo: { flex: 1, gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 22, lineHeight: 27, fontWeight: '900', color: colors.ink },
  trustedPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: colors.brand100, paddingHorizontal: 8, paddingVertical: 5 },
  trustedText: { fontSize: 11, fontWeight: '900', color: colors.brand700 },
  meta: { fontSize: 14, color: colors.slate600 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ratingText: { fontSize: 14, fontWeight: '900', color: colors.ink },
  reviewCount: { fontSize: 13, color: colors.slate500 },
  overviewGrid: { flexDirection: 'row', gap: 10 },
  overviewCard: { flex: 1, minHeight: 88, justifyContent: 'center', borderRadius: 22, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 16, ...shadows.card },
  statNumber: { fontSize: 25, lineHeight: 30, fontWeight: '900', color: colors.ink },
  statLabel: { marginTop: 3, fontSize: 12, lineHeight: 16, color: colors.slate600 },
  sectionCard: { borderRadius: 24, backgroundColor: colors.white, padding: 18, gap: 12, ...shadows.card },
  sectionTitle: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: colors.ink },
  reviewRow: { borderRadius: 16, backgroundColor: '#f8fafc', padding: 12 },
  reviewRating: { fontSize: 13, fontWeight: '900', color: colors.brand700 },
  reviewText: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.slate600 },
  emptyText: { fontSize: 14, color: colors.slate500 },
  trustHint: { marginTop: -2, fontSize: 12, fontWeight: '700', color: colors.brand700 },
  trustedBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, backgroundColor: colors.brand100, paddingHorizontal: 12, paddingVertical: 10 },
  trustedBannerText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '800', color: colors.brand700 },
  trustGrid: { flexDirection: 'row', gap: 10 },
  trustMetricCard: { flex: 1, minHeight: 98, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#ffffff', paddingHorizontal: 8, paddingVertical: 14, ...shadows.card },
  trustMetricNumber: { fontSize: 23, lineHeight: 28, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  trustMetricLabel: { marginTop: 5, fontSize: 11, lineHeight: 14, fontWeight: '700', color: colors.slate600, textAlign: 'center' },
  trendWrap: { marginTop: 8, gap: 8 },
  trendTitle: { fontSize: 13, fontWeight: '800', color: colors.slate600 },
  trendChart: {
    height: 120,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  trendBarCol: { flex: 1, alignItems: 'center', gap: 5 },
  trendBar: {
    width: 16,
    borderRadius: 999,
    backgroundColor: colors.brand600,
  },
  trendLabel: { fontSize: 10, fontWeight: '700', color: colors.slate500 },
  sectionHeading: { fontSize: 19, fontWeight: '900', color: colors.ink },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  productShell: { width: '48%' },
});
