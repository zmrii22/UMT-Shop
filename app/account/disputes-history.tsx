import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';

import { useAuth } from '@/hooks/use-auth';
import { getCollection, isFirebaseConfigured } from '@/lib/firebase';
import { colors, shadows } from '@/lib/theme';
import { listDisputes } from '@/services/support-service';

type DateFilter = 'All' | '7D' | '30D' | '90D';

export default function DisputesHistoryScreen() {
  const { user } = useAuth();
  const [records, setRecords] = useState<Record<string, unknown>[]>([]);
  const [orderImageMap, setOrderImageMap] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('All');

  useEffect(() => {
    if (!user) {
      setRecords([]);
      return;
    }

    listDisputes()
      .then((cases) =>
        setRecords(
          cases
            .filter((entry) => String(entry.user_id) === String(user.user_id))
            .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
        )
      )
      .catch(() => setRecords([]));
  }, [user]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setOrderImageMap({});
      return;
    }

    Promise.all([
      getCollection<Record<string, unknown>>('orderItems'),
      getCollection<Record<string, unknown>>('products'),
    ])
      .then(([orderItems, products]) => {
        const map: Record<string, string> = {};
        records.forEach((record) => {
          const orderId = String(record.order_id ?? '');
          const firstItem = orderItems.find((item) => String(item.order_id) === orderId);
          const product = products.find((entry) => String(entry.product_id) === String(firstItem?.product_id ?? ''));
          const imageUrl = Array.isArray(product?.images)
            ? String(product?.images?.[0] ?? '')
            : String(product?.images ?? '').split(',')[0]?.trim() ?? '';
          if (imageUrl) {
            map[orderId] = imageUrl;
          }
        });
        setOrderImageMap(map);
      })
      .catch(() => setOrderImageMap({}));
  }, [records]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const now = Date.now();
    const rangeDays = dateFilter === '7D' ? 7 : dateFilter === '30D' ? 30 : dateFilter === '90D' ? 90 : 0;

    return records.filter((record) => {
      const haystack = `${record.dispute_id ?? ''} ${record.order_id ?? ''} ${record.reason ?? ''} ${record.details ?? ''}`.toLowerCase();
      const passSearch = !query || haystack.includes(query);
      if (!rangeDays) {
        return passSearch;
      }
      const created = new Date(String(record.created_at ?? '')).getTime();
      if (!Number.isFinite(created)) {
        return false;
      }
      const passDate = now - created <= rangeDays * 24 * 60 * 60 * 1000;
      return passSearch && passDate;
    });
  }, [dateFilter, records, search]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 14 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: 'Dispute History' }} />
      <View style={styles.card}>
        <Text style={styles.title}>Dispute history</Text>
        <Text style={styles.subtitle}>Search by case/order and filter by date range.</Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search dispute or order id"
          placeholderTextColor={colors.slate500}
          style={styles.input}
        />
        <View style={styles.filters}>
          {(['All', '7D', '30D', '90D'] as const).map((item) => (
            <Pressable key={item} style={[styles.filterChip, dateFilter === item && styles.filterChipActive]} onPress={() => setDateFilter(item)}>
              <Text style={[styles.filterText, dateFilter === item && styles.filterTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {filtered.map((item) => {
        const status = String(item.status ?? 'open');
        const resolved = ['resolved', 'rejected', 'dismissed'].includes(status.toLowerCase());

        return (
          <View key={String(item.dispute_id)} style={styles.rowCard}>
            <View style={styles.rowTop}>
              <Text style={styles.rowTitle}>Case #{String(item.dispute_id)} - Order #{String(item.order_id)}</Text>
              <Text style={[styles.status, resolved && styles.statusDone]}>{status}</Text>
            </View>
            {orderImageMap[String(item.order_id ?? '')] ? (
              <Image source={{ uri: orderImageMap[String(item.order_id ?? '')] }} style={styles.thumb} />
            ) : null}
            <Text style={styles.rowMeta}>{String(item.reason ?? '')}</Text>
            <Text style={styles.rowMeta}>{String(item.details ?? '')}</Text>
            {String(item.thread_id ?? '') ? (
              <Pressable
                style={styles.openButton}
                onPress={() =>
                  router.push({
                    pathname: '/chat/[id]' as never,
                    params: {
                      id: String(item.thread_id),
                      readonly: resolved ? '1' : '0',
                      status,
                    } as never,
                  })
                }
              >
                <Text style={styles.openButtonText}>{resolved ? 'View Chat' : 'Open Chat'}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 20, backgroundColor: colors.white, padding: 16, gap: 10, ...shadows.card },
  title: { fontSize: 20, fontWeight: '900', color: colors.ink },
  subtitle: { fontSize: 13, color: colors.slate600 },
  input: { borderRadius: 12, backgroundColor: '#f8fafc', paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.ink },
  filters: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  filterChip: { borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 10, paddingVertical: 7 },
  filterChipActive: { backgroundColor: colors.brand700 },
  filterText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  filterTextActive: { color: colors.white },
  rowCard: { borderRadius: 16, backgroundColor: colors.white, padding: 12, gap: 5, ...shadows.card },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  thumb: { width: 46, height: 46, borderRadius: 10, backgroundColor: colors.brand50 },
  rowTitle: { flex: 1, fontSize: 13, fontWeight: '900', color: colors.ink },
  status: { borderRadius: 999, overflow: 'hidden', backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '800', color: '#991b1b' },
  statusDone: { backgroundColor: '#dcfce7', color: '#166534' },
  rowMeta: { fontSize: 12, color: colors.slate600 },
  openButton: { alignSelf: 'flex-start', borderRadius: 12, backgroundColor: colors.brand50, paddingHorizontal: 10, paddingVertical: 7 },
  openButtonText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
});
