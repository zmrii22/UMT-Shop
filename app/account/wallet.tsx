import { Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';

import { ImageGalleryViewer } from '@/components/ui/image-gallery-viewer';
import { useAuth } from '@/hooks/use-auth';
import { getCollection, isFirebaseConfigured } from '@/lib/firebase';
import { colors, shadows } from '@/lib/theme';
import { getSellerAvailableBalance, listWithdrawals } from '@/services/support-service';
import { formatCurrency } from '@/utils/currency';

export default function WalletScreen() {
  const { user } = useAuth();
  const [balance, setBalance] = useState(0);
  const [withdrawals, setWithdrawals] = useState<Record<string, unknown>[]>([]);
  const [refunds, setRefunds] = useState<Array<{ orderId: string; amount: number; date: string; imageUrl: string }>>([]);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [refundSearch, setRefundSearch] = useState('');

  useEffect(() => {
    if (!user) return;
    const loadWalletData = async () => {
      getSellerAvailableBalance(user.user_id).then(setBalance).catch(() => setBalance(0));
      listWithdrawals()
        .then((items) =>
          setWithdrawals(
            items
              .filter((item) => String(item.seller_id) === String(user.user_id))
              .sort((a, b) => String(b.updated_at ?? b.created_at ?? '').localeCompare(String(a.updated_at ?? a.created_at ?? '')))
          )
        )
        .catch(() => setWithdrawals([]));

      if (isFirebaseConfigured) {
        Promise.all([
          getCollection<Record<string, unknown>>('orders'),
          getCollection<Record<string, unknown>>('orderItems'),
          getCollection<Record<string, unknown>>('products'),
          getCollection<Record<string, unknown>>('payments'),
        ])
          .then(([orders, orderItems, products, payments]) => {
            const buyerOrderIds = new Set(
              orders
                .filter((order) => String(order.buyer_id) === String(user.user_id))
                .map((order) => String(order.order_id))
            );
            const refunded = payments
              .filter(
                (payment) =>
                  buyerOrderIds.has(String(payment.order_id)) &&
                  String(payment.escrow_status ?? '').toLowerCase() === 'refunded to buyer'
              )
              .map((payment) => {
                const orderId = String(payment.order_id);
                const itemsForOrder = orderItems.filter((item) => String(item.order_id) === orderId);
                const firstOrderItem = itemsForOrder[0];
                const product = products.find((entry) => String(entry.product_id) === String(firstOrderItem?.product_id ?? ''));
                const imageUrl = Array.isArray(product?.images)
                  ? String(product?.images?.[0] ?? '')
                  : String(product?.images ?? '').split(',')[0]?.trim() ?? '';
                const fallbackAmount = itemsForOrder.reduce((sum, item) => {
                  const itemProduct = products.find((entry) => String(entry.product_id) === String(item.product_id));
                  return sum + Number(itemProduct?.price ?? 0) * Number(item.quantity ?? 1);
                }, 0);
                const amount = Number(payment.amount ?? payment.billpaymentAmount ?? 0) || fallbackAmount;

                return {
                  orderId,
                  amount,
                  date: String(payment.payment_timestamp ?? ''),
                  imageUrl,
                };
              });
            setRefunds(refunded.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))));
          })
          .catch(() => setRefunds([]));
      } else {
        setRefunds([]);
      }
    };

    void loadWalletData();
    const interval = setInterval(() => void loadWalletData(), 5000);
    return () => clearInterval(interval);
  }, [user]);

  const filteredWithdrawals = useMemo(() => {
    const query = withdrawalSearch.trim().toLowerCase();
    if (!query) return withdrawals;
    return withdrawals.filter((withdrawal) =>
      `${withdrawal.withdrawal_id ?? ''} ${withdrawal.bank_name ?? ''} ${withdrawal.account_number ?? ''} ${withdrawal.status ?? ''}`
        .toLowerCase()
        .includes(query)
    );
  }, [withdrawalSearch, withdrawals]);

  const filteredRefunds = useMemo(() => {
    const query = refundSearch.trim().toLowerCase();
    if (!query) return refunds;
    return refunds.filter((refund) =>
      `${refund.orderId} ${refund.amount} ${refund.date}`
        .toLowerCase()
        .includes(query)
    );
  }, [refundSearch, refunds]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: 'Wallet' }} />
      <View style={styles.balanceCard}>
        <Text style={styles.label}>Available balance</Text>
        <Text style={styles.balance}>{formatCurrency(balance)}</Text>
        <Text style={styles.balanceHint}>Includes released sales and buyer refunds.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Withdrawal history</Text>
        <TextInput
          value={withdrawalSearch}
          onChangeText={setWithdrawalSearch}
          placeholder="Search withdrawal id, bank, account, status"
          placeholderTextColor={colors.slate500}
          style={styles.searchInput}
        />
        {filteredWithdrawals.length ? (
          <ScrollView style={styles.historyList} nestedScrollEnabled>
            {filteredWithdrawals.map((withdrawal) => (
              <View key={String(withdrawal.withdrawal_id)} style={styles.row}>
                <Text style={styles.rowTitle}>RM {String(withdrawal.amount ?? 0)}</Text>
                <Text style={styles.rowMeta}>{String(withdrawal.bank_name)} | {String(withdrawal.status)}</Text>
                {String(withdrawal.admin_reason ?? '') ? <Text style={styles.rowMeta}>Reason: {String(withdrawal.admin_reason)}</Text> : null}
                {String(withdrawal.evidence_url ?? '') ? (
                  <Pressable onPress={() => { setGalleryImages([String(withdrawal.evidence_url)]); setGalleryIndex(0); }}>
                    <Image source={{ uri: String(withdrawal.evidence_url) }} style={styles.evidenceImage} />
                    <Text style={styles.evidenceText}>Payout evidence attached</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.rowMeta}>No withdrawal records found.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Refund history</Text>
        <TextInput
          value={refundSearch}
          onChangeText={setRefundSearch}
          placeholder="Search order id or amount"
          placeholderTextColor={colors.slate500}
          style={styles.searchInput}
        />
        {filteredRefunds.length ? (
          <ScrollView style={styles.historyList} nestedScrollEnabled>
            {filteredRefunds.map((refund) => (
              <View key={`refund-${refund.orderId}`} style={styles.row}>
                <View style={styles.refundTop}>
                  {refund.imageUrl ? (
                    <Pressable onPress={() => { setGalleryImages(filteredRefunds.map((entry) => entry.imageUrl).filter(Boolean)); setGalleryIndex(filteredRefunds.filter((entry) => entry.imageUrl).findIndex((entry) => entry.orderId === refund.orderId)); }}>
                      <Image source={{ uri: refund.imageUrl }} style={styles.refundImage} />
                    </Pressable>
                  ) : null}
                  <Text style={styles.rowTitle}>Order #{refund.orderId}</Text>
                </View>
                <Text style={styles.rowMeta}>
                  Refunded amount: {formatCurrency(refund.amount)} | {refund.date ? new Date(refund.date).toLocaleString('en-MY') : 'No date'}
                </Text>
              </View>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.rowMeta}>No refund records found.</Text>
        )}
      </View>

      <ImageGalleryViewer
        images={galleryImages}
        initialIndex={galleryIndex ?? 0}
        visible={galleryIndex !== null}
        onClose={() => setGalleryIndex(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  balanceCard: { borderRadius: 18, backgroundColor: colors.brand600, padding: 22, ...shadows.card },
  label: { fontSize: 13, fontWeight: '800', color: colors.white },
  balance: { marginTop: 6, fontSize: 34, fontWeight: '900', color: colors.white },
  balanceHint: { marginTop: 4, fontSize: 12, color: '#dcfce7' },
  card: { borderRadius: 18, backgroundColor: colors.white, padding: 18, gap: 12, ...shadows.card },
  title: { fontSize: 20, fontWeight: '900', color: colors.ink },
  searchInput: { borderRadius: 10, backgroundColor: '#f8fafc', paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: colors.ink },
  historyList: { maxHeight: 250 },
  row: { borderRadius: 12, backgroundColor: '#f8fafc', padding: 12, marginBottom: 8 },
  refundTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  refundImage: { width: 42, height: 42, borderRadius: 8, backgroundColor: colors.brand50 },
  rowTitle: { fontSize: 16, fontWeight: '900', color: colors.ink },
  rowMeta: { marginTop: 4, fontSize: 13, color: colors.slate600 },
  evidenceImage: { marginTop: 8, width: 96, height: 78, borderRadius: 10, backgroundColor: colors.brand50 },
  evidenceText: { marginTop: 4, fontSize: 12, fontWeight: '800', color: colors.brand700 },
});
