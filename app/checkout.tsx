import { Link, Stack, router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';

import { AuthRequiredCard } from '@/components/auth-required-card';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import type { ShippingAddress } from '@/data/mock-addresses';
import { useAuth } from '@/hooks/use-auth';
import { useCart } from '@/hooks/use-cart';
import { colors, shadows } from '@/lib/theme';
import { getAcceptedOfferPriceMapForBuyer } from '@/services/offer-service';
import { checkout } from '@/services/orders-service';
import { listShippingAddresses } from '@/services/shipping-service';
import { formatCurrency } from '@/utils/currency';

export default function CheckoutScreen() {
  const { selected } = useLocalSearchParams<{ selected?: string }>();
  const { isLoggedIn, user } = useAuth();
  const { clearCart, items, removeItem } = useCart();
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shippingMethod, setShippingMethod] = useState<'delivery' | 'meetup'>('delivery');
  const [meetupSpot, setMeetupSpot] = useState('UMT Library');
  const [acceptedOfferPriceMap, setAcceptedOfferPriceMap] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!user) {
      setAddresses([]);
      return;
    }

    listShippingAddresses(user.user_id)
      .then((nextAddresses) => {
        setAddresses(nextAddresses);
        const primary = nextAddresses.find((address) => address.primary);
        setSelectedAddressId(primary?.id ?? nextAddresses[0]?.id ?? '');
      })
      .catch(() => setAddresses([]));
  }, [user]);

  const selectedAddress = useMemo(
    () => addresses.find((address) => address.id === selectedAddressId) ?? null,
    [addresses, selectedAddressId]
  );
  const selectedIds = useMemo(() => String(selected ?? '').split(',').map((item) => item.trim()).filter(Boolean), [selected]);
  const checkoutItems = useMemo(
    () => (selectedIds.length ? items.filter((item) => selectedIds.includes(item.product.$id)) : items),
    [items, selectedIds]
  );
  const checkoutTotalAmount = useMemo(
    () =>
      checkoutItems.reduce((sum, item) => {
        const offeredPrice = Number(acceptedOfferPriceMap[item.product.$id] ?? 0);
        const effectiveUnitPrice =
          Number.isFinite(offeredPrice) && offeredPrice > 0
            ? Math.min(item.product.price, offeredPrice)
            : item.product.price;
        return sum + item.quantity * effectiveUnitPrice;
      }, 0),
    [acceptedOfferPriceMap, checkoutItems]
  );
  const checkoutTotalItems = useMemo(
    () => checkoutItems.reduce((sum, item) => sum + item.quantity, 0),
    [checkoutItems]
  );

  useEffect(() => {
    if (!user?.user_id || !checkoutItems.length) {
      setAcceptedOfferPriceMap({});
      return;
    }

    getAcceptedOfferPriceMapForBuyer({
      buyerId: user.user_id,
      productIds: checkoutItems.map((item) => item.product.$id),
    })
      .then(setAcceptedOfferPriceMap)
      .catch(() => setAcceptedOfferPriceMap({}));
  }, [checkoutItems, user?.user_id]);

  if (!isLoggedIn || !user) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'Checkout' }} />
        <View style={styles.authWrap}>
          <AuthRequiredCard
            title="Login to continue checkout"
            description="Guests can browse first, but payment and shipping need a logged-in UMT student account."
          />
        </View>
      </View>
    );
  }

  if (!checkoutItems.length) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'Checkout' }} />
        <View style={styles.authWrap}>
          <EmptyState title="No items to checkout" description="Add products into cart first before opening checkout." />
        </View>
      </View>
    );
  }

  const handlePayNow = async () => {
    if (shippingMethod === 'delivery' && !selectedAddress) {
      Alert.alert('Address required', 'Please add and choose a shipping address before payment.');
      return;
    }

    if (checkoutItems.some((item) => String(item.product.seller_id) === String(user.user_id))) {
      Alert.alert('Own listing', 'Please remove your own product from cart before checkout.');
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await checkout({
        user,
        items: checkoutItems,
        totalAmount: checkoutTotalAmount,
        shippingAddress: shippingMethod === 'delivery' ? selectedAddress : null,
        shippingMethod,
        meetupSpot,
      });
      if (selectedIds.length) {
        selectedIds.forEach((productId) => removeItem(productId));
      } else {
        clearCart();
      }
      if (result.browserResultType === 'cancel' || result.browserResultType === 'dismiss') {
        Alert.alert('Payment not completed', 'You left the payment flow before ToyyibPay confirmed the transaction.');
        return;
      }

      Alert.alert('Checkout started', result.message);
    } catch (error) {
      Alert.alert('Checkout unavailable', error instanceof Error ? error.message : 'Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, paddingBottom: 36, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: 'Checkout' }} />

      <View style={styles.heroCard}>
        <Text style={styles.eyebrow}>Secure checkout</Text>
        <Text style={styles.title}>Review before paying</Text>
        <Text style={styles.description}>
          Your order will create a ToyyibPay bill and open payment with both FPX and card options.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Delivery method</Text>
        <View style={styles.methodRow}>
          <Pressable style={[styles.methodChip, shippingMethod === 'delivery' && styles.methodChipActive]} onPress={() => setShippingMethod('delivery')}>
            <Text style={[styles.methodText, shippingMethod === 'delivery' && styles.methodTextActive]}>Delivery</Text>
          </Pressable>
          <Pressable style={[styles.methodChip, shippingMethod === 'meetup' && styles.methodChipActive]} onPress={() => setShippingMethod('meetup')}>
            <Text style={[styles.methodText, shippingMethod === 'meetup' && styles.methodTextActive]}>Campus Meetup</Text>
          </Pressable>
        </View>
        {shippingMethod === 'meetup' ? (
          <View style={styles.meetupCard}>
            {['UMT Library', 'Dewan Sultan Mizan', 'Kolej Siswa Gate'].map((spot) => (
              <Pressable key={spot} style={[styles.addressCard, meetupSpot === spot && styles.addressCardActive]} onPress={() => setMeetupSpot(spot)}>
                <Text style={styles.addressName}>{spot}</Text>
                <Text style={styles.addressText}>Safe public handover point on campus</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {shippingMethod === 'delivery' ? (
        <View style={styles.card}>
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Shipping address</Text>
          <Link href="/account/shipping-address" asChild>
            <Pressable>
              <Text style={styles.linkText}>Manage</Text>
            </Pressable>
          </Link>
        </View>

        {addresses.length ? (
          addresses.map((address) => {
            const active = address.id === selectedAddressId;

            return (
              <Pressable
                key={address.id}
                style={[styles.addressCard, active && styles.addressCardActive]}
                onPress={() => setSelectedAddressId(address.id)}
              >
                <View style={styles.sectionRow}>
                  <Text style={styles.addressName}>{address.name}</Text>
                  <Text style={[styles.addressLabel, active && styles.addressLabelActive]}>{address.label}</Text>
                </View>
                <Text style={styles.addressText}>{address.phone}</Text>
                <Text style={styles.addressText}>{address.line1}</Text>
                <Text style={styles.addressText}>{address.line2}</Text>
                <Text style={styles.addressText}>
                  {address.postalCode} {address.city}, {address.state}
                </Text>
              </Pressable>
            );
          })
        ) : (
          <EmptyState
            title="Add a shipping address"
            description="Checkout needs a recipient address before payment can continue."
          />
        )}
      </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Order items</Text>
        {checkoutItems.map((item) => (
          <View key={item.product.$id} style={styles.itemRow}>
            <Image source={{ uri: item.product.imageUrls[0] ?? item.product.imageUrl }} style={styles.itemImage} />
            <View style={styles.itemInfo}>
              <Text style={styles.itemName}>{item.product.name}</Text>
              <Text style={styles.itemMeta}>
                {item.quantity} x{' '}
                {formatCurrency(
                  Number.isFinite(Number(acceptedOfferPriceMap[item.product.$id] ?? 0)) &&
                    Number(acceptedOfferPriceMap[item.product.$id] ?? 0) > 0
                    ? Math.min(item.product.price, Number(acceptedOfferPriceMap[item.product.$id]))
                    : item.product.price
                )}
              </Text>
              {Number.isFinite(Number(acceptedOfferPriceMap[item.product.$id] ?? 0)) &&
              Number(acceptedOfferPriceMap[item.product.$id] ?? 0) > 0 &&
              Number(acceptedOfferPriceMap[item.product.$id]) < item.product.price ? (
                <Text style={styles.offerMeta}>
                  Offer applied: {formatCurrency(Number(acceptedOfferPriceMap[item.product.$id]))} (was {formatCurrency(item.product.price)})
                </Text>
              ) : null}
            </View>
            <Text style={styles.itemTotal}>
              {formatCurrency(
                item.quantity *
                  (Number.isFinite(Number(acceptedOfferPriceMap[item.product.$id] ?? 0)) &&
                  Number(acceptedOfferPriceMap[item.product.$id] ?? 0) > 0
                    ? Math.min(item.product.price, Number(acceptedOfferPriceMap[item.product.$id]))
                    : item.product.price)
              )}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Payment summary</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Items</Text>
          <Text style={styles.summaryValue}>{checkoutTotalItems}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Subtotal</Text>
          <Text style={styles.summaryValue}>{formatCurrency(checkoutTotalAmount)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Shipping</Text>
          <Text style={styles.summaryValue}>Free</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Payment method</Text>
          <Text style={styles.summaryValue}>ToyyibPay FPX / Card</Text>
        </View>
        <View style={[styles.summaryRow, styles.totalRow]}>
          <Text style={styles.totalLabel}>Total payment</Text>
          <Text style={styles.totalValue}>{formatCurrency(checkoutTotalAmount)}</Text>
        </View>
        <PrimaryButton disabled={isSubmitting} loading={isSubmitting} title="Pay Now" onPress={handlePayNow} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  authWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 24 },
  heroCard: { borderRadius: 28, backgroundColor: colors.white, padding: 24, gap: 10, ...shadows.card },
  eyebrow: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 3, color: colors.brand600 },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  description: { fontSize: 15, lineHeight: 22, color: colors.slate600 },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 20, gap: 14, ...shadows.card },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  linkText: { fontSize: 14, fontWeight: '700', color: colors.brand700 },
  addressCard: { borderRadius: 20, backgroundColor: '#f8fafc', padding: 16, gap: 6, borderWidth: 1, borderColor: 'transparent' },
  addressCardActive: { borderColor: colors.brand300, backgroundColor: colors.brand50 },
  addressName: { fontSize: 16, fontWeight: '700', color: colors.ink },
  addressLabel: { fontSize: 12, fontWeight: '700', color: colors.slate500 },
  addressLabelActive: { color: colors.brand700 },
  addressText: { fontSize: 14, color: colors.slate600 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemImage: { width: 64, height: 64, borderRadius: 18, backgroundColor: colors.brand50 },
  itemInfo: { flex: 1, gap: 6 },
  itemName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  itemMeta: { fontSize: 13, color: colors.slate500 },
  offerMeta: { fontSize: 12, fontWeight: '700', color: colors.brand700 },
  itemTotal: { fontSize: 14, fontWeight: '700', color: colors.ink },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  methodRow: { flexDirection: 'row', gap: 10 },
  methodChip: { flex: 1, borderRadius: 18, backgroundColor: colors.brand50, paddingVertical: 12, paddingHorizontal: 12 },
  methodChipActive: { backgroundColor: colors.brand600 },
  methodText: { textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.brand700 },
  methodTextActive: { color: colors.white },
  meetupCard: { gap: 10 },
  summaryLabel: { fontSize: 15, color: colors.slate600 },
  summaryValue: { fontSize: 15, fontWeight: '600', color: colors.ink },
  totalRow: { marginTop: 4, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.slate200 },
  totalLabel: { fontSize: 18, fontWeight: '700', color: colors.ink },
  totalValue: { fontSize: 22, fontWeight: '800', color: colors.ink },
});
