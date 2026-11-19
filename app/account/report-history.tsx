import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { listReportsByUser, type ReportHistoryItem } from '@/services/report-service';

function isResolved(status: string) {
  return ['resolved', 'checked', 'dismissed', 'rejected'].includes(status.toLowerCase());
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'No date';
  }
  return date.toLocaleString('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ReportHistoryScreen() {
  const { user } = useAuth();
  const [reports, setReports] = useState<ReportHistoryItem[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | 'Unresolved' | 'Resolved'>('All');

  useEffect(() => {
    if (!user?.user_id) {
      setReports([]);
      return;
    }

    listReportsByUser(user.user_id)
      .then(setReports)
      .catch(() => setReports([]));
  }, [user?.user_id]);

  const filteredReports = useMemo(() => {
    const nextQuery = query.trim().toLowerCase();
    return reports.filter((report) => {
      const resolved = isResolved(report.status);
      const matchesFilter =
        filter === 'All' ||
        (filter === 'Resolved' && resolved) ||
        (filter === 'Unresolved' && !resolved);
      const matchesQuery =
        !nextQuery ||
        `${report.title} ${report.reason} ${report.status} ${report.type}`
          .toLowerCase()
          .includes(nextQuery);
      return matchesFilter && matchesQuery;
    });
  }, [filter, query, reports]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Report History' }} />
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="flag-outline" size={24} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>Safety center</Text>
          <Text style={styles.title}>Your submitted reports</Text>
          <Text style={styles.subtitle}>Track whether admin has resolved each case.</Text>
        </View>
      </View>

      <View style={styles.filterCard}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search reports"
          placeholderTextColor={colors.slate500}
          style={styles.searchInput}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(['All', 'Unresolved', 'Resolved'] as const).map((item) => (
            <Pressable
              key={item}
              style={[styles.filterChip, filter === item && styles.filterChipActive]}
              onPress={() => setFilter(item)}
            >
              <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {filteredReports.length ? (
        filteredReports.map((report) => {
          const resolved = isResolved(report.status);
          return (
            <View key={`${report.type}-${report.id}`} style={styles.reportCard}>
              <View style={styles.reportHeader}>
                {report.imageUrl ? (
                  <Image source={{ uri: report.imageUrl }} style={styles.thumb} />
                ) : (
                  <View style={styles.thumbFallback}>
                    <Ionicons name={report.type === 'product' ? 'cube-outline' : 'person-outline'} size={20} color={colors.brand700} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.reportType}>{report.type} report</Text>
                  <Text numberOfLines={2} style={styles.reportTitle}>{report.title}</Text>
                  <Text style={styles.reportDate}>{formatDate(report.createdAt)}</Text>
                </View>
                <Text style={[styles.statusBadge, resolved ? styles.statusResolved : styles.statusUnresolved]}>
                  {resolved ? 'Resolved' : 'Unresolved'}
                </Text>
              </View>
              <View style={styles.reasonBox}>
                <Text style={styles.reasonLabel}>Reason</Text>
                <Text style={styles.reasonText}>{report.reason}</Text>
              </View>
              <Text style={styles.rawStatus}>Admin status: {report.status}</Text>
            </View>
          );
        })
      ) : (
        <View style={styles.emptyCard}>
          <Ionicons name="checkmark-circle-outline" size={32} color={colors.brand700} />
          <Text style={styles.emptyTitle}>No reports found</Text>
          <Text style={styles.emptyText}>Your submitted report cases will appear here.</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  content: { padding: 20, paddingBottom: 40, gap: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 28, backgroundColor: colors.white, padding: 18, ...shadows.card },
  heroIcon: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27, backgroundColor: '#dc2626' },
  kicker: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: '#dc2626' },
  title: { marginTop: 3, fontSize: 22, fontWeight: '900', color: colors.ink },
  subtitle: { marginTop: 4, fontSize: 13, lineHeight: 19, color: colors.slate600 },
  filterCard: { borderRadius: 22, backgroundColor: colors.white, padding: 14, gap: 10, ...shadows.card },
  searchInput: { borderRadius: 14, backgroundColor: '#f8fafc', paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.ink },
  filterRow: { gap: 8 },
  filterChip: { borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 14, paddingVertical: 9 },
  filterChipActive: { backgroundColor: colors.brand700 },
  filterText: { fontSize: 12, fontWeight: '900', color: colors.brand700 },
  filterTextActive: { color: colors.white },
  reportCard: { borderRadius: 24, backgroundColor: colors.white, padding: 16, gap: 12, ...shadows.card },
  reportHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.brand50 },
  thumbFallback: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: colors.brand50 },
  reportType: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.6, color: colors.brand700 },
  reportTitle: { marginTop: 2, fontSize: 16, fontWeight: '900', color: colors.ink },
  reportDate: { marginTop: 3, fontSize: 12, color: colors.slate500 },
  statusBadge: { overflow: 'hidden', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, fontSize: 10, fontWeight: '900' },
  statusResolved: { backgroundColor: '#dcfce7', color: '#166534' },
  statusUnresolved: { backgroundColor: '#fee2e2', color: '#991b1b' },
  reasonBox: { borderRadius: 16, backgroundColor: '#fff7ed', padding: 12, gap: 4 },
  reasonLabel: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.6, color: '#c2410c' },
  reasonText: { fontSize: 13, lineHeight: 19, fontWeight: '700', color: colors.ink },
  rawStatus: { fontSize: 12, fontWeight: '800', color: colors.slate600 },
  emptyCard: { alignItems: 'center', borderRadius: 24, backgroundColor: colors.white, padding: 24, gap: 8, ...shadows.card },
  emptyTitle: { fontSize: 17, fontWeight: '900', color: colors.ink },
  emptyText: { textAlign: 'center', fontSize: 13, color: colors.slate600 },
});
