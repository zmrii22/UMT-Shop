import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listSupportTickets } from '@/services/support-service';

type DateFilter = 'All' | '7D' | '30D' | '90D';

export default function SupportHistoryScreen() {
  const { user } = useAuth();
  const [records, setRecords] = useState<Record<string, unknown>[]>([]);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('All');

  useEffect(() => {
    if (!user) {
      setRecords([]);
      return;
    }

    listSupportTickets()
      .then((tickets) =>
        setRecords(
          tickets
            .filter((entry) => String(entry.user_id) === String(user.user_id))
            .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
        )
      )
      .catch(() => setRecords([]));
  }, [user]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const now = Date.now();
    const rangeDays = dateFilter === '7D' ? 7 : dateFilter === '30D' ? 30 : dateFilter === '90D' ? 90 : 0;

    return records.filter((record) => {
      const haystack = `${record.ticket_id ?? ''} ${record.subject ?? ''} ${record.message ?? ''}`.toLowerCase();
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
      <Stack.Screen options={{ title: 'Support History' }} />
      <View style={styles.card}>
        <Text style={styles.title}>Support history</Text>
        <Text style={styles.subtitle}>Search tickets and filter by recent date range.</Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search ticket id or subject"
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
        const resolved = ['resolved', 'checked', 'dismissed'].includes(status.toLowerCase());
        return (
          <View key={String(item.ticket_id)} style={styles.rowCard}>
            <View style={styles.rowTop}>
              <Text style={styles.rowTitle}>Ticket #{String(item.ticket_id)} - {String(item.subject ?? 'Support')}</Text>
              <Text style={[styles.status, resolved && styles.statusDone]}>{status}</Text>
            </View>
            <Text style={styles.rowMeta}>{String(item.message ?? '')}</Text>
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
  rowTitle: { flex: 1, fontSize: 13, fontWeight: '900', color: colors.ink },
  status: { borderRadius: 999, overflow: 'hidden', backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '800', color: '#991b1b' },
  statusDone: { backgroundColor: '#dcfce7', color: '#166534' },
  rowMeta: { fontSize: 12, color: colors.slate600 },
  openButton: { alignSelf: 'flex-start', borderRadius: 12, backgroundColor: colors.brand50, paddingHorizontal: 10, paddingVertical: 7 },
  openButtonText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
});
