import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listMyOrders } from '@/services/orders-service';
import { createDispute } from '@/services/support-service';
import type { Order } from '@/types/order';

export default function DisputesScreen() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [reason, setReason] = useState('Item not as described');
  const [details, setDetails] = useState('');

  useEffect(() => {
    if (!user) return;
    listMyOrders(user.user_id).then((nextOrders) => {
      const delivered = nextOrders.filter((order) => order.status === 'Delivered');
      setOrders(delivered);
      setOrderId(delivered[0]?.order_id ?? null);
    }).catch(() => setOrders([]));
  }, [user]);

  const submitDispute = async () => {
    if (!user || !orderId) return;
    if (!details.trim()) {
      Alert.alert('Details required', 'Please explain your refund or dispute reason.');
      return;
    }

    try {
      const dispute = await createDispute({ orderId, userId: user.user_id, reason, details: details.trim() });
      Alert.alert('Dispute submitted', 'Admin will review the order, tracking, chat history, and evidence.', [
        { text: 'Later' },
        {
          text: 'Open dispute chat',
          onPress: () => {
            if (dispute.threadId) {
              router.push({ pathname: '/chat/[id]' as never, params: { id: dispute.threadId } as never });
            }
          },
        },
      ]);
      setDetails('');
    } catch (error) {
      Alert.alert('Unable to submit', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: 'Refund & Disputes' }} />
      <View style={styles.card}>
        <Text style={styles.title}>Refund and dispute</Text>
        <Text style={styles.description}>Raise a dispute after delivery. Escrow can stay held while admin reviews the case.</Text>
        <Pressable style={styles.mapButton} onPress={() => router.push('/account/disputes-history' as never)}>
          <Text style={styles.mapButtonText}>Open Dispute History</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Delivered order</Text>
        <View style={styles.chipRow}>
          {orders.map((order) => (
            <Pressable key={order.$id} style={[styles.chip, orderId === order.order_id && styles.chipActive]} onPress={() => setOrderId(order.order_id)}>
              <Text style={[styles.chipText, orderId === order.order_id && styles.chipTextActive]}>#{order.order_id}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Reason</Text>
        <View style={styles.chipRow}>
          {['Item not as described', 'Parcel not received', 'Damaged item', 'Wrong item'].map((item) => (
            <Pressable key={item} style={[styles.chip, reason === item && styles.chipActive]} onPress={() => setReason(item)}>
              <Text style={[styles.chipText, reason === item && styles.chipTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput value={details} onChangeText={setDetails} placeholder="Describe the issue and evidence" style={styles.textArea} multiline />
        <Pressable style={styles.button} onPress={() => void submitDispute()}>
          <Text style={styles.buttonText}>Submit Dispute</Text>
        </Pressable>
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 8, backgroundColor: colors.white, padding: 18, gap: 12, ...shadows.card },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  description: { fontSize: 15, lineHeight: 22, color: colors.slate600 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, backgroundColor: '#eef2f7', paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: colors.brand600 },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.slate600 },
  chipTextActive: { color: colors.white },
  textArea: { minHeight: 130, borderRadius: 8, backgroundColor: '#f8fafc', padding: 14, textAlignVertical: 'top', fontSize: 15 },
  button: { borderRadius: 8, backgroundColor: colors.brand600, paddingVertical: 15 },
  buttonText: { textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.white },
  mapButton: { alignSelf: 'flex-start', borderRadius: 16, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 8 },
  mapButtonText: { fontSize: 12, fontWeight: '700', color: colors.brand700 },
});
