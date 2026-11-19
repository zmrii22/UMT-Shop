import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ImageGalleryViewer } from '@/components/ui/image-gallery-viewer';
import { useAuth } from '@/hooks/use-auth';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { getCollection } from '@/lib/firebase';
import { colors, shadows } from '@/lib/theme';
import { findOrCreateThread } from '@/services/chat-service';
import { getProductById, listProducts, updateProductMetrics } from '@/services/products-service';
import { listReviewsForProduct } from '@/services/reviews-service';
import type { Product } from '@/types/product';
import type { Review } from '@/types/review';
import type { UserProfile } from '@/types/user';
import { formatCurrency } from '@/utils/currency';

function formatSellerAge(createdAt: string) {
  const createdTime = new Date(createdAt).getTime();
  if (!Number.isFinite(createdTime)) {
    return 'New seller';
  }

  const diffMs = Date.now() - createdTime;
  const years = Math.floor(diffMs / (365 * 24 * 60 * 60 * 1000));
  if (years >= 1) {
    return `${years} year${years > 1 ? 's' : ''}`;
  }

  const months = Math.floor(diffMs / (30 * 24 * 60 * 60 * 1000));
  if (months >= 1) {
    return `${months} month${months > 1 ? 's' : ''}`;
  }

  return 'Joined recently';
}

export default function ProductDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { isLoggedIn, user } = useAuth();
  const { addItem, items: cartItems } = useCart();
  const { isWishlisted } = useWishlist();
  const [product, setProduct] = useState<Product | null>(null);
  const [seller, setSeller] = useState<UserProfile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [similarProducts, setSimilarProducts] = useState<Product[]>([]);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!params.id) {
      return;
    }

    const load = async () => {
      const nextProduct = await getProductById(params.id);
      setProduct(nextProduct);
      setReviews(await listReviewsForProduct(params.id));
      if (nextProduct) {
        void updateProductMetrics(nextProduct.$id, { views: nextProduct.views + 1 });
        const users = await getCollection<UserProfile>('users');
        setSeller(users.find((entry) => String(entry.user_id) === String(nextProduct.seller_id)) ?? null);
        const allProducts = await listProducts();
        const queryTokens = nextProduct.name.toLowerCase().split(/\s+/).filter(Boolean);
        const nextSimilar = allProducts
          .filter((item) => item.$id !== nextProduct.$id && item.status !== 'sold' && item.stock > 0)
          .map((item) => {
            let score = 0;
            if (item.categoryId === nextProduct.categoryId) score += 3;
            if (item.condition === nextProduct.condition) score += 1;
            const sharedWord = queryTokens.some((token) => item.name.toLowerCase().includes(token));
            if (sharedWord) score += 2;
            const priceGap = Math.abs(item.price - nextProduct.price);
            if (priceGap <= Math.max(20, nextProduct.price * 0.2)) score += 1;
            return { item, score };
          })
          .filter((entry) => entry.score > 0)
          .sort((left, right) => right.score - left.score)
          .slice(0, 8)
          .map((entry) => entry.item);
        setSimilarProducts(nextSimilar);
      } else {
        setSeller(null);
        setSimilarProducts([]);
      }
    };

    load().catch(() => {
      setProduct(null);
      setSeller(null);
      setReviews([]);
      setSimilarProducts([]);
    });
  }, [params.id, user?.user_id]);

  if (!product) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>Product not found.</Text>
      </View>
    );
  }

  const unavailable = product.status === 'sold' || product.stock <= 0;
  const cartBadgeCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const liveWishlistCount = product.saves + (isWishlisted(product.$id) ? 1 : 0);
  const sellerReviews = reviews.filter((review) => String(review.reviewee_id) === String(product.seller_id) || String(review.product_id) === String(product.product_id));
  const averageRating = sellerReviews.length
    ? sellerReviews.reduce((sum, review) => sum + Number(review.rating ?? 0), 0) / sellerReviews.length
    : 0;
  const sellerYears = seller?.created_at
    ? formatSellerAge(seller.created_at)
    : 'New seller';

  const addProductToCart = () => {
    if (!isLoggedIn) {
      Alert.alert('Login required', 'Please log in first before adding items to cart.');
      return false;
    }

    if (String(product.seller_id) === String(user?.user_id)) {
      Alert.alert('Own listing', 'You cannot buy your own listing.');
      return false;
    }

    if (unavailable) {
      Alert.alert('Unavailable', 'This listing is not available for purchase.');
      return false;
    }

    if (cartItems.some((item) => item.product.$id === product.$id)) {
      return true;
    }

    const result = addItem(product);
    if (!result.ok) {
      Alert.alert('Stock limit', result.reason ?? 'Unable to add more of this item.');
      return false;
    }

    Alert.alert('Added to cart', `${product.name} is now in your cart.`);
    return true;
  };

  const chatWithSeller = async () => {
    if (!isLoggedIn || !user) {
      Alert.alert('Login required', 'Please log in first before starting a chat.');
      return;
    }

    if (String(product.seller_id) === String(user.user_id)) {
      Alert.alert('Own listing', 'You are the seller of this listing.');
      return;
    }

    try {
      const thread = await findOrCreateThread({
        productId: product.$id,
        buyerId: user.user_id,
        sellerId: String(product.seller_id),
        title: `${product.name} inquiry`,
      });
      router.push({
        pathname: '/chat/[id]' as never,
        params: {
          id: thread.id,
          productId: product.$id,
          productName: product.name,
          productPrice: String(product.price),
          productImage: product.imageUrl,
        } as never,
      });
    } catch (error) {
      Alert.alert('Chat unavailable', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const buyNow = () => {
    if (addProductToCart()) {
      router.push({
        pathname: '/checkout' as never,
        params: { selected: product.$id } as never,
      });
    }
  };

  const openOfferChat = async () => {
    if (!isLoggedIn || !user) {
      Alert.alert('Login required', 'Please log in first before making an offer.');
      return;
    }
    if (String(product.seller_id) === String(user.user_id)) {
      Alert.alert('Own listing', 'You cannot make an offer on your own listing.');
      return;
    }
    if (unavailable) {
      Alert.alert('Unavailable', 'This listing is not available for offers.');
      return;
    }

    try {
      const thread = await findOrCreateThread({
        productId: product.$id,
        buyerId: user.user_id,
        sellerId: String(product.seller_id),
        title: `${product.name} offer`,
      });
      router.push({
        pathname: '/chat/[id]' as never,
        params: {
          id: thread.id,
          productId: product.$id,
          productName: product.name,
          productPrice: String(product.price),
          productImage: product.imageUrl,
          offer: '1',
        } as never,
      });
    } catch (error) {
      Alert.alert('Offer unavailable', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 110, gap: 16 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <Stack.Screen
          options={{
            title: product.name,
            headerRight: () => (
              <Pressable
                accessibilityLabel="Open cart"
                style={styles.headerCartButton}
                onPress={() => {
                  router.push('/(tabs)/cart' as never);
                }}
              >
                <Ionicons name="cart-outline" size={22} color={colors.brand700} />
                {cartBadgeCount > 0 ? <Text style={styles.headerCartBadge}>{cartBadgeCount}</Text> : null}
              </Pressable>
            ),
          }}
        />
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {product.imageUrls.map((imageUrl, index) => (
            <Pressable key={imageUrl} onPress={() => setGalleryIndex(index)}>
              <Image
                source={{ uri: imageUrl }}
                style={{ width: 340, height: 320, borderRadius: 28, marginRight: 12 }}
              />
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.card}>
          <View style={styles.metaRow}>
            <Text style={styles.category}>{product.category}</Text>
            <Text style={[styles.statusChip, unavailable ? styles.statusSold : styles.statusActive]}>
              {product.status === 'sold' ? 'Sold Out' : product.status === 'reserved' ? 'Reserved' : `${product.stock} left`}
            </Text>
          </View>
          <Text style={styles.title}>{product.name}</Text>
          <Text style={styles.price}>{formatCurrency(product.price)}</Text>
          <View style={styles.detailsDivider} />
          <Text style={styles.sectionTitle}>Details</Text>
          <View style={styles.detailBlock}>
            <Text style={styles.detailLabel}>Condition</Text>
            <Text style={styles.detailValue}>{product.condition}</Text>
          </View>
          <View style={styles.detailBlock}>
            <Text style={styles.detailLabel}>Description</Text>
            <Text style={styles.description}>{product.description}</Text>
          </View>
          <View style={styles.statsRow}>
            <Text style={styles.stock}>Views: {product.views}</Text>
            <Text style={styles.stock}>Add to Wishlist: {liveWishlistCount}</Text>
          </View>
          {product.meetupAvailable ? <Text style={styles.pickup}>Meetup available at {product.pickupSpot}</Text> : null}
        </View>

        <View style={styles.sellerSection}>
          <Text style={styles.sectionTitle}>About this seller</Text>
          <Pressable
            style={styles.sellerCard}
            onPress={() => router.push({ pathname: '/seller-profile/[id]' as never, params: { id: String(product.seller_id) } as never })}
          >
            {seller?.profile_picture ? (
              <Image source={{ uri: seller.profile_picture }} style={styles.sellerAvatarImage} />
            ) : (
              <View style={styles.sellerAvatar}>
                <Text style={styles.sellerAvatarText}>{seller?.full_name?.[0] ?? 'S'}</Text>
              </View>
            )}
            <View style={styles.sellerCopy}>
              <Text style={styles.sellerName}>{seller?.full_name ?? `Seller #${product.seller_id}`}</Text>
              <Text style={styles.sellerMeta}>Profile details</Text>
              <View style={styles.sellerStats}>
                <View style={styles.sellerStat}>
                  <Text style={styles.sellerStatValue}>{averageRating ? `${averageRating.toFixed(1)} rating` : 'New'}</Text>
                  <Text style={styles.sellerStatLabel}>{sellerReviews.length} reviews</Text>
                </View>
                <View style={styles.sellerDivider} />
                <View style={styles.sellerStat}>
                  <Text style={styles.sellerStatValue}>{sellerYears}</Text>
                  <Text style={styles.sellerStatLabel}>on UMT Shop</Text>
                </View>
              </View>
            </View>
            <Text style={styles.sellerArrow}>{'>'}</Text>
          </Pressable>
          <View style={styles.actionGrid}>
            <Pressable style={styles.chatButton} onPress={chatWithSeller}>
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.brand700} />
              <Text style={styles.chatButtonText}>Chat</Text>
            </Pressable>
            <Pressable style={[styles.cartButton, unavailable && styles.cartButtonDisabled]} onPress={addProductToCart}>
              <Ionicons name="cart-outline" size={18} color={colors.white} />
              <Text style={styles.cartButtonText}>{unavailable ? 'Unavailable' : 'Add Cart'}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.reviewsCard}>
          <Text style={styles.reviewsTitle}>Product Reviews</Text>
          {reviews.length ? (
            reviews.map((review) => (
              <View key={review.review_id} style={styles.reviewRow}>
                <Text style={styles.reviewMeta}>
                  {review.reviewer_name || `User #${review.reviewer_id}`} - {review.rating.toFixed(1)}/5
                </Text>
                <Text style={styles.reviewText}>{review.comment}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptyReviews}>No reviews for this product yet.</Text>
          )}
        </View>

        {similarProducts.length ? (
          <View style={styles.reviewsCard}>
            <Text style={styles.reviewsTitle}>Similar Items For You</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.similarRow}>
              {similarProducts.map((item) => (
                <Pressable
                  key={item.$id}
                  style={styles.similarCard}
                  onPress={() =>
                    router.push({
                      pathname: '/product/[id]' as never,
                      params: { id: item.$id } as never,
                    })
                  }
                >
                  <Image source={{ uri: item.imageUrls[0] ?? item.imageUrl }} style={styles.similarImage} />
                  <Text numberOfLines={2} style={styles.similarName}>{item.name}</Text>
                  <Text style={styles.similarPrice}>{formatCurrency(item.price)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      <ImageGalleryViewer
        images={product.imageUrls}
        initialIndex={galleryIndex ?? 0}
        visible={galleryIndex !== null}
        onClose={() => setGalleryIndex(null)}
      />

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable style={styles.offerBarButton} onPress={openOfferChat}>
          <Ionicons name="pricetag-outline" size={18} color={colors.brand700} />
          <Text style={styles.offerBarText}>Make Offer</Text>
        </Pressable>
        <Pressable style={[styles.buyNowButton, unavailable && styles.buyNowButtonDisabled]} onPress={buyNow}>
          <Ionicons name="flash-outline" size={18} color={colors.white} />
          <Text style={styles.buyNowText}>{unavailable ? 'Unavailable' : 'Buy Now'}</Text>
        </Pressable>
      </View>

    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sand, paddingHorizontal: 32 },
  emptyText: { textAlign: 'center', fontSize: 18, color: colors.slate600 },
  card: { borderRadius: 28, backgroundColor: colors.white, padding: 24, ...shadows.card },
  headerCartButton: {
    position: 'relative',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.brand50,
  },
  headerCartBadge: {
    position: 'absolute',
    top: 2,
    right: 1,
    minWidth: 17,
    height: 17,
    overflow: 'hidden',
    borderRadius: 9,
    backgroundColor: '#ef4444',
    paddingHorizontal: 4,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 10,
    fontWeight: '900',
    color: colors.white,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  category: { fontSize: 13, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 3, color: colors.brand600 },
  statusChip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, overflow: 'hidden', fontSize: 12, fontWeight: '800', color: colors.white },
  statusActive: { backgroundColor: colors.brand600 },
  statusSold: { backgroundColor: colors.coral },
  title: { marginTop: 12, fontSize: 30, fontWeight: '700', color: colors.ink },
  price: { marginTop: 12, fontSize: 24, fontWeight: '700', color: colors.coral },
  detailsDivider: { height: 1, marginVertical: 18, backgroundColor: colors.slate200 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  detailBlock: { gap: 5, marginTop: 14 },
  detailLabel: { fontSize: 13, color: colors.slate500 },
  detailValue: { fontSize: 16, fontWeight: '900', color: colors.ink },
  description: { fontSize: 16, lineHeight: 26, color: colors.slate600 },
  sellerSection: { borderRadius: 24, backgroundColor: colors.white, padding: 18, gap: 12, ...shadows.card },
  sellerCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.slate200, backgroundColor: colors.white, padding: 14 },
  sellerAvatar: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: colors.brand600 },
  sellerAvatarImage: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brand50 },
  sellerAvatarText: { fontSize: 20, fontWeight: '900', color: colors.white },
  sellerCopy: { flex: 1 },
  sellerName: { fontSize: 15, fontWeight: '900', color: colors.ink },
  sellerMeta: { marginTop: 3, fontSize: 12, fontWeight: '800', color: colors.brand700 },
  sellerStats: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 14 },
  sellerStat: { minWidth: 74 },
  sellerStatValue: { fontSize: 13, fontWeight: '900', color: colors.ink },
  sellerStatLabel: { marginTop: 2, fontSize: 11, color: colors.slate600 },
  sellerDivider: { width: 1, height: 34, backgroundColor: colors.slate200 },
  sellerArrow: { fontSize: 24, color: colors.brand700 },
  statsRow: { flexDirection: 'row', gap: 18, marginTop: 16 },
  stock: { fontSize: 14, fontWeight: '500', color: colors.brand700 },
  pickup: { marginTop: 12, fontSize: 14, color: colors.slate600 },
  actionGrid: { flexDirection: 'row', gap: 10 },
  chatButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cde7dc',
    backgroundColor: colors.brand50,
    paddingVertical: 14,
  },
  chatButtonText: { fontSize: 14, fontWeight: '900', color: colors.brand700 },
  cartButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    backgroundColor: colors.brand600,
    paddingVertical: 14,
  },
  cartButtonDisabled: { backgroundColor: colors.slate400 },
  cartButtonText: { fontSize: 14, fontWeight: '900', color: colors.white },
  reviewsCard: { borderRadius: 24, backgroundColor: colors.white, padding: 18, gap: 10, ...shadows.card },
  reviewsTitle: { fontSize: 18, fontWeight: '900', color: colors.ink },
  reviewRow: { borderRadius: 14, backgroundColor: '#f8fafc', padding: 12 },
  reviewMeta: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  reviewText: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.slate600 },
  emptyReviews: { fontSize: 14, color: colors.slate500 },
  similarRow: { gap: 10, paddingRight: 8 },
  similarCard: { width: 140, gap: 6, borderRadius: 14, backgroundColor: '#f8fafc', padding: 8 },
  similarImage: { width: '100%', height: 100, borderRadius: 10, backgroundColor: colors.brand50 },
  similarName: { fontSize: 12, fontWeight: '700', color: colors.ink },
  similarPrice: { fontSize: 12, fontWeight: '900', color: colors.brand700 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: 'rgba(255,255,255,0.96)',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  offerBarButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#cde7dc',
    backgroundColor: colors.brand50,
    paddingVertical: 15,
  },
  offerBarText: { fontSize: 15, fontWeight: '900', color: colors.brand700 },
  buyNowButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 18,
    backgroundColor: colors.brand600,
    paddingVertical: 15,
  },
  buyNowButtonDisabled: { backgroundColor: colors.slate400 },
  buyNowText: { fontSize: 15, fontWeight: '900', color: colors.white },
});
