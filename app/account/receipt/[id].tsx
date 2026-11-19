import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listMyOrders } from '@/services/orders-service';
import type { Order } from '@/types/order';
import { formatCurrency } from '@/utils/currency';

const UMT_ADDRESS = 'Universiti Malaysia Terengganu, 21030 Kuala Nerus, Terengganu, Malaysia';

function buildReceiptHtml(order: Order, logoUri: string, umtLogoUri: string) {
  const rows = order.itemList
    .map(
      (item, index) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${index + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${item.name}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:center;">${item.quantity}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:right;">RM ${(item.price * item.quantity).toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return `
  <html>
    <body style="font-family: Arial, sans-serif; margin: 22px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f766e;padding-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <img src="${logoUri}" style="width:56px;height:56px;border-radius:10px;" />
          <div>
            <div style="font-size:22px;font-weight:800;color:#0f766e;">UMT Shop</div>
            <div style="font-size:12px;color:#475569;">Student-to-student marketplace receipt</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <img src="${umtLogoUri}" style="width:48px;height:48px;" />
        </div>
      </div>

      <div style="margin-top:10px;font-size:12px;color:#334155;">
        <strong>Issued by:</strong> UMT Shop
      </div>

      <div style="margin-top:16px;display:grid;grid-template-columns:1fr 1fr;gap:14px;font-size:13px;">
        <div>
          <div><strong>Receipt:</strong> RCPT-${order.order_id}</div>
          <div><strong>Order ID:</strong> #${order.order_id}</div>
          <div><strong>Date:</strong> ${new Date(order.orderDate).toLocaleString('en-MY')}</div>
          <div><strong>Status:</strong> ${order.status}</div>
        </div>
        <div>
          <div><strong>Payment:</strong> ${order.paymentMethod ?? 'ToyyibPay'}</div>
          <div><strong>Bill Code:</strong> ${order.billCode || '-'}</div>
          <div><strong>Shipping:</strong> ${order.shippingMethod === 'meetup' ? `Meetup at ${order.meetupSpot || 'UMT'}` : 'Delivery'}</div>
          <div><strong>Tracking:</strong> ${order.trackingNumber || '-'}</div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:18px;font-size:13px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:8px;text-align:left;">No</th>
            <th style="padding:8px;text-align:left;">Item</th>
            <th style="padding:8px;text-align:center;">Qty</th>
            <th style="padding:8px;text-align:right;">Subtotal</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="margin-top:18px;display:flex;justify-content:flex-end;">
        <div style="width:260px;">
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #e2e8f0;">
            <span>Total Items</span>
            <span>${order.itemList.reduce((sum, item) => sum + item.quantity, 0)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:8px 0;font-size:18px;font-weight:800;color:#0f172a;">
            <span>Total</span>
            <span>${formatCurrency(order.totalAmount)}</span>
          </div>
        </div>
      </div>

      <div style="margin-top:28px;font-size:11px;color:#64748b;text-align:center;">
        This is a system-generated receipt. Keep this copy for your records.
      </div>
    </body>
  </html>`;
}

export default function ReceiptDetailScreen() {
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!user || !id) {
      setOrder(null);
      return;
    }

    listMyOrders(user.user_id)
      .then((orders) => setOrder(orders.find((entry) => String(entry.order_id) === String(id)) ?? null))
      .catch(() => setOrder(null));
  }, [id, user]);

  const logoUri = useMemo(() => Asset.fromModule(require('../../../assets/logo.png')).uri, []);
  const umtLogoUri = useMemo(() => Asset.fromModule(require('../../../assets/umtlogo.png')).uri, []);

  const handlePrintOrDownload = async () => {
    if (!order) {
      return;
    }
    setIsProcessing(true);
    try {
      const html = buildReceiptHtml(order, logoUri, umtLogoUri);
      await Print.printAsync({ html });
      const file = await Print.printToFileAsync({ html, width: 595, height: 842 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/pdf',
          dialogTitle: `Receipt order ${order.order_id}`,
        });
      }
    } catch (error) {
      Alert.alert('Receipt error', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!order) {
    return (
      <View style={styles.emptyWrap}>
        <Stack.Screen options={{ title: 'Receipt' }} />
        <Text style={styles.emptyTitle}>Receipt not found</Text>
        <Text style={styles.emptyDesc}>The order might be unavailable for this account.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: 20, gap: 14 }}>
      <Stack.Screen options={{ title: `Receipt #${order.order_id}` }} />
      <View style={styles.previewCard}>
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <Image source={require('../../../assets/logo.png')} style={styles.logo} />
            <View>
              <Text style={styles.brandTitle}>UMT Shop</Text>
              <Text style={styles.brandSubtitle}>Official receipt preview</Text>
            </View>
          </View>
          <Image source={require('../../../assets/umtlogo.png')} style={styles.umtLogo} />
        </View>

        <Text style={styles.address}>{UMT_ADDRESS}</Text>
        <Text style={styles.line}>Order: #{order.order_id}</Text>
        <Text style={styles.line}>Date: {new Date(order.orderDate).toLocaleString('en-MY')}</Text>
        <Text style={styles.line}>Status: {order.status}</Text>
        <Text style={styles.line}>Payment: {order.paymentMethod || 'ToyyibPay'} {order.billCode ? `(${order.billCode})` : ''}</Text>

        <View style={styles.itemsTable}>
          {order.itemList.map((item) => (
            <View key={`${order.order_id}-${item.productId}`} style={styles.itemRow}>
              <Text style={styles.itemName}>{item.quantity}x {item.name}</Text>
              <Text style={styles.itemAmount}>{formatCurrency(item.price * item.quantity)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalAmount}>{formatCurrency(order.totalAmount)}</Text>
        </View>
      </View>

      <Pressable style={styles.printButton} disabled={isProcessing} onPress={() => void handlePrintOrDownload()}>
        <Text style={styles.printText}>{isProcessing ? 'Preparing...' : 'Print / Download PDF'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.sand },
  emptyTitle: { fontSize: 22, fontWeight: '900', color: colors.ink },
  emptyDesc: { marginTop: 8, fontSize: 14, color: colors.slate600, textAlign: 'center' },
  previewCard: { borderRadius: 20, backgroundColor: colors.white, padding: 18, gap: 10, ...shadows.card },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 52, height: 52, borderRadius: 10 },
  umtLogo: { width: 48, height: 48 },
  brandTitle: { fontSize: 22, fontWeight: '900', color: colors.brand700 },
  brandSubtitle: { fontSize: 12, color: colors.slate600 },
  address: { fontSize: 12, color: colors.slate600 },
  line: { fontSize: 13, color: colors.ink },
  itemsTable: { marginTop: 6, borderRadius: 14, backgroundColor: '#f8fafc', padding: 10, gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  itemName: { flex: 1, fontSize: 13, color: colors.ink },
  itemAmount: { fontSize: 13, fontWeight: '800', color: colors.ink },
  totalRow: { marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontSize: 15, fontWeight: '800', color: colors.ink },
  totalAmount: { fontSize: 22, fontWeight: '900', color: colors.brand700 },
  printButton: { borderRadius: 14, backgroundColor: colors.brand700, paddingVertical: 14 },
  printText: { textAlign: 'center', fontSize: 14, fontWeight: '900', color: colors.white },
});
