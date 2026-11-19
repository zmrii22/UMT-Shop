import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listReviewsByReviewer } from '@/services/reviews-service';
import type { Review } from '@/types/review';

export default function ReviewsScreen() {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    if (!user) {
      setReviews([]);
      return;
    }

    listReviewsByReviewer(user.user_id).then(setReviews).catch(() => setReviews([]));
  }, [user]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: 20, gap: 16 }}>
      {reviews.map((review) => (
        <Pressable
          key={review.review_id}
          style={styles.card}
          onPress={() => {
            if (!review.product_id) {
              return;
            }
            router.push({ pathname: '/product/[id]' as never, params: { id: String(review.product_id) } as never });
          }}
        >
          <View style={styles.row}>
            <Text style={styles.title}>Order #{review.order_id}</Text>
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={14} color="#f4b400" />
              <Text style={styles.rating}>{review.rating.toFixed(1)}</Text>
            </View>
          </View>
          <Text style={styles.comment}>{review.comment}</Text>
          <Text style={styles.hint}>{review.product_id ? 'Tap to view this product' : 'Product link unavailable'}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 20, ...shadows.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rating: { fontSize: 14, fontWeight: '700', color: colors.ink },
  comment: { marginTop: 10, fontSize: 15, lineHeight: 22, color: colors.slate600 },
  hint: { marginTop: 8, fontSize: 12, fontWeight: '700', color: colors.brand700 },
});
