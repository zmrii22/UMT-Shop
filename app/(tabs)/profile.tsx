import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthRequiredCard } from '@/components/auth-required-card';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listMyOrders, listSellerOrders } from '@/services/orders-service';
import type { Order } from '@/types/order';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { isLoading, isLoggedIn, logout, user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);

  const loadCounts = useCallback(() => {
    if (!user) {
      setOrders([]);
      setSellerOrders([]);
      return;
    }

    listMyOrders(user.user_id).then(setOrders).catch(() => setOrders([]));
    listSellerOrders(user.user_id).then(setSellerOrders).catch(() => setSellerOrders([]));
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadCounts();
    }, [loadCounts])
  );

  const buyerAttentionCount = orders.filter((order) => ['Pending', 'Paid', 'Packed', 'Shipped'].includes(order.status)).length;
  const sellerAttentionCount = sellerOrders.filter((order) => ['Paid', 'Packed', 'Shipped'].includes(order.status)).length;

  if (!isLoggedIn) {
    return (
      <View style={styles.guestScreen}>
        <AuthRequiredCard
          title="Welcome to UMTShop"
          description="Guests can browse the homepage first. Login or sign up to access your profile, wishlist, and cart."
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) + 168, gap: 16 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.profileCard}>
        <View style={styles.profileBackdrop} />
        <View style={styles.profileGlowOne} />
        <View style={styles.profileGlowTwo} />
        <Link href="/account/edit-profile" asChild>
          <Pressable style={styles.avatarFrame}>
            <View style={styles.avatarRing}>
              {user?.profile_picture ? (
                <Image source={{ uri: user.profile_picture }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{user?.name?.[0] ?? 'U'}</Text>
                </View>
              )}
              <View style={styles.cameraButton}>
                <Ionicons name="camera-outline" size={14} color={colors.white} />
              </View>
            </View>
          </Pressable>
        </Link>
        <Text style={styles.profileEyebrow}>UMT member</Text>
        <Text style={styles.profileName}>{user?.name ?? 'Student'}</Text>
        <Text style={styles.profileEmail}>{user?.email}</Text>
        <Text style={styles.statusChip}>Verified campus account</Text>
      </View>

      <View style={styles.quickGrid}>
        <View style={styles.quickCard}>
          <Text style={styles.quickNumber}>{orders.length}</Text>
          <Text style={styles.quickLabel}>Orders</Text>
        </View>
        <View style={styles.quickCard}>
          <Text style={styles.quickNumber}>4.8</Text>
          <Text style={styles.quickLabel}>Rating</Text>
        </View>
      </View>

      <View style={styles.menuCard}>
        {user?.role === 'admin' ? (
          <Link href={'/(admin)/dashboard' as never} asChild>
            <Pressable style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.brand700} />
                <Text style={styles.menuLabel}>Admin Console</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
            </Pressable>
          </Link>
        ) : null}

        <Link href="/account/edit-profile" asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="create-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Edit Profile</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href="/account/orders" asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="receipt-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>My Orders</Text>
            </View>
            <View style={styles.menuRight}>
              {buyerAttentionCount > 0 ? <Text style={styles.menuBadge}>{buyerAttentionCount}</Text> : null}
              <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
            </View>
          </Pressable>
        </Link>

        <Link href="/account/shipping-address" asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="location-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Shipping Address</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href="/account/reviews" asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="star-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>My Reviews</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href="/account/listings" asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="pricetag-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>My Listings</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        {user?.user_id ? (
          <Link
            href={{
              pathname: '/seller-profile/[id]' as never,
              params: { id: String(user.user_id) } as never,
            }}
            asChild
          >
            <Pressable style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <Ionicons name="person-circle-outline" size={18} color={colors.brand700} />
                <Text style={styles.menuLabel}>My Seller Profile</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
            </Pressable>
          </Link>
        ) : null}

        <Link href="/seller/orders" asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="cube-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Sales & Tracking</Text>
            </View>
            <View style={styles.menuRight}>
              {sellerAttentionCount > 0 ? <Text style={styles.menuBadge}>{sellerAttentionCount}</Text> : null}
              <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
            </View>
          </Pressable>
        </Link>

        <Link href="/account/settings" asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="settings-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Settings</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href={'/account/support' as never} asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="headset-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Customer Support</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href={'/account/disputes' as never} asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Refund & Disputes</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href={'/account/report-history' as never} asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="flag-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Report History</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href={'/account/withdrawal' as never} asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="wallet-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Seller Withdrawal</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>

        <Link href={'/account/wallet' as never} asChild>
          <Pressable style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Ionicons name="card-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuLabel}>Wallet</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
          </Pressable>
        </Link>
      </View>

      <View style={styles.actions}>
        <PrimaryButton
          disabled={isLoading}
          title="Log out"
          onPress={async () => {
            try {
              await logout();
            } catch (error) {
              Alert.alert('Logout failed', error instanceof Error ? error.message : 'Please try again.');
            }
          }}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  guestScreen: {
    flex: 1,
    backgroundColor: colors.sand,
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  profileCard: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 24,
    alignItems: 'center',
    ...shadows.card,
  },
  profileBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    height: 108,
    backgroundColor: colors.brand50,
  },
  profileGlowOne: {
    position: 'absolute',
    top: -54,
    right: -42,
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: 'rgba(20,127,94,0.14)',
  },
  profileGlowTwo: {
    position: 'absolute',
    top: 34,
    left: -34,
    width: 102,
    height: 102,
    borderRadius: 51,
    backgroundColor: 'rgba(239,125,87,0.13)',
  },
  avatarFrame: {
    position: 'relative',
    marginTop: 12,
  },
  avatarRing: {
    position: 'relative',
    padding: 5,
    borderRadius: 48,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  avatar: {
    height: 72,
    width: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 36,
    backgroundColor: colors.brand100,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.brand700,
  },
  avatarImage: {
    height: 72,
    width: 72,
    borderRadius: 36,
  },
  cameraButton: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    height: 28,
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.brand600,
  },
  profileEyebrow: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 3,
    color: colors.brand600,
  },
  profileName: {
    marginTop: 12,
    fontSize: 30,
    fontWeight: '700',
    color: colors.ink,
  },
  profileEmail: {
    marginTop: 8,
    fontSize: 16,
    color: colors.slate600,
    textAlign: 'center',
  },
  statusChip: {
    marginTop: 16,
    borderRadius: 999,
    backgroundColor: colors.brand50,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '500',
    color: colors.brand700,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 14,
  },
  quickCard: {
    flex: 1,
    borderRadius: 24,
    backgroundColor: colors.white,
    padding: 18,
    ...shadows.card,
  },
  quickNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.ink,
  },
  quickLabel: {
    marginTop: 6,
    fontSize: 14,
    color: colors.slate600,
  },
  menuCard: {
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 20,
    ...shadows.card,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  menuBadge: {
    minWidth: 20,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#ef4444',
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  menuLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  actions: {
    gap: 12,
  },
});
