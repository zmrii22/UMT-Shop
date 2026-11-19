import { Link, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthRequiredCard } from '@/components/auth-required-card';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listProductsBySeller } from '@/services/products-service';
import type { Product } from '@/types/product';
import { formatCurrency } from '@/utils/currency';

export default function SellScreen() {
  const insets = useSafeAreaInsets();
  const { isLoggedIn, user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        setProducts([]);
        return;
      }

      listProductsBySeller(user.user_id).then(setProducts).catch(() => setProducts([]));
    }, [user])
  );

  const listingValue = products.reduce((sum, product) => sum + product.price, 0);
  const totalPhotos = products.reduce((sum, product) => sum + Math.max(product.imageUrls.length, 1), 0);
  const totalViews = products.reduce((sum, product) => sum + product.views, 0);
  const totalSaves = products.reduce((sum, product) => sum + product.saves, 0);
  const conversion = totalViews ? `${Math.round((totalSaves / totalViews) * 100)}%` : '0%';

  if (!isLoggedIn || !user) {
    return (
      <View style={styles.guestScreen}>
        <AuthRequiredCard
          title="Login to start selling"
          description="UMT Shop is a C2C marketplace, so any student can sell after logging in. No separate seller approval is needed."
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 168, gap: 16 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heroCard}>
        <Text style={styles.eyebrow}>Seller hub</Text>
        <Text style={styles.title}>Start listing in minutes</Text>
        <Text style={styles.description}>
          Add a product, manage your listings, and keep your buyer communication inside one app.
        </Text>
      </View>

      <Link href="/seller/new-product" asChild>
        <Pressable style={styles.primaryAction}>
          <Text style={styles.primaryActionText}>+ Add New Product</Text>
        </Pressable>
      </Link>

      <Link href="/account/listings" asChild>
        <Pressable style={styles.card}>
          <Text style={styles.cardTitle}>My Listings</Text>
          <Text style={styles.cardDescription}>Edit, update, or delete the products you already posted.</Text>
        </Pressable>
      </Link>

      <Link href="/seller/orders" asChild>
        <Pressable style={styles.card}>
          <Text style={styles.cardTitle}>Seller Orders</Text>
          <Text style={styles.cardDescription}>Manage paid orders, update tracking, and move delivery progress forward.</Text>
        </Pressable>
      </Link>

      <View style={styles.grid}>
        <View style={styles.metricCard}>
          <Text style={styles.metricNumber}>{products.length}</Text>
          <Text style={styles.metricLabel}>Products listed</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricNumber}>{totalPhotos}</Text>
          <Text style={styles.metricLabel}>Photos in catalogue</Text>
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.metricCard}>
          <Text style={styles.metricNumber}>{totalViews}</Text>
          <Text style={styles.metricLabel}>Views</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricNumber}>{totalSaves}</Text>
          <Text style={styles.metricLabel}>Saves</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Listing value</Text>
        <Text style={styles.metricNumber}>{formatCurrency(listingValue)}</Text>
        <Text style={styles.cardDescription}>A quick snapshot of the total value across your active items.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Conversion</Text>
        <Text style={styles.metricNumber}>{conversion}</Text>
        <Text style={styles.cardDescription}>Saves divided by views gives you a quick seller-performance signal.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  guestScreen: {
    flex: 1,
    backgroundColor: colors.sand,
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  heroCard: {
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 24,
    ...shadows.card,
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 3,
    color: colors.brand600,
  },
  title: {
    marginTop: 10,
    fontSize: 30,
    fontWeight: '700',
    color: colors.ink,
  },
  description: {
    marginTop: 10,
    fontSize: 16,
    lineHeight: 24,
    color: colors.slate600,
  },
  primaryAction: {
    borderRadius: 22,
    backgroundColor: colors.brand600,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  primaryActionText: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: colors.white,
  },
  card: {
    borderRadius: 24,
    backgroundColor: colors.white,
    padding: 20,
    ...shadows.card,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  cardDescription: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    color: colors.slate600,
  },
  grid: {
    flexDirection: 'row',
    gap: 14,
  },
  metricCard: {
    flex: 1,
    borderRadius: 24,
    backgroundColor: colors.white,
    padding: 20,
    ...shadows.card,
  },
  metricNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.ink,
  },
  metricLabel: {
    marginTop: 6,
    fontSize: 14,
    color: colors.slate600,
  },
});
