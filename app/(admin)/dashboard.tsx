import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { getAdminDashboardData, sendBroadcastNotification } from '@/services/admin-service';

type AdminData = Awaited<ReturnType<typeof getAdminDashboardData>>;
type AdminNav = 'Home' | 'Broadcast' | 'Profile';
type DetailKey = 'users' | 'applications' | 'products' | 'reports' | 'orders' | 'disputes' | 'delivery' | 'withdrawals' | 'logs';

const ADMIN_NAV: Array<{ label: AdminNav; icon: keyof typeof Ionicons.glyphMap }> = [
  { label: 'Home', icon: 'grid-outline' },
  { label: 'Broadcast', icon: 'megaphone-outline' },
  { label: 'Profile', icon: 'person-circle-outline' },
];

const ADMIN_SECTIONS: Array<{ key: DetailKey; label: string; icon: keyof typeof Ionicons.glyphMap; tint: string }> = [
  { key: 'users', label: 'Users', icon: 'people-outline', tint: '#147f5e' },
  { key: 'applications', label: 'Applications', icon: 'person-add-outline', tint: '#7c3aed' },
  { key: 'products', label: 'Products', icon: 'cube-outline', tint: '#2563eb' },
  { key: 'reports', label: 'Reports', icon: 'flag-outline', tint: '#e11d48' },
  { key: 'orders', label: 'Orders', icon: 'receipt-outline', tint: '#f97316' },
  { key: 'disputes', label: 'Disputes', icon: 'shield-half-outline', tint: '#dc2626' },
  { key: 'delivery', label: 'Delivery', icon: 'navigate-outline', tint: '#0f766e' },
  { key: 'withdrawals', label: 'Withdrawals', icon: 'wallet-outline', tint: '#0891b2' },
  { key: 'logs', label: 'Logs', icon: 'document-text-outline', tint: '#475569' },
];

export default function AdminDashboardScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user, logout } = useAuth();
  const [activeNav, setActiveNav] = useState<AdminNav>('Home');
  const [data, setData] = useState<AdminData | null>(null);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const barWidth = Math.min(width - 28, 420);

  const isAdmin = user?.role === 'admin' || user?.user_id === '1' || user?.email?.startsWith('admin@');

  const loadAdminData = async () => {
    try {
      setData(await getAdminDashboardData());
    } catch {
      setData(null);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
    }
  }, [isAdmin]);

  const counts = useMemo(
    () => ({
      users: data?.users.length ?? 0,
      applications: data?.adminApplications.filter((item) => String(item.status) === 'pending').length ?? 0,
      products: data?.products.length ?? 0,
      reports:
        (data?.productReports.filter((report) => String(report.status ?? 'open') !== 'checked').length ?? 0) +
        (data?.userReports.filter((report) => String(report.status ?? 'open') !== 'checked').length ?? 0) +
        (data?.tickets.filter((ticket) => !['resolved', 'checked'].includes(String(ticket.status ?? 'open'))).length ?? 0),
      orders: data?.orders.length ?? 0,
      disputes: data?.disputes.length ?? 0,
      delivery: data?.orders.filter((order) => String(order.tracking_number ?? '') || ['Shipped', 'Delivered'].includes(String(order.order_status))).length ?? 0,
      withdrawals: data?.withdrawals.length ?? 0,
      logs: data?.auditLogs.length ?? 0,
    }),
    [data]
  );

  const alertCounts = useMemo(
    () => ({
      users: data?.users.filter((entry) => ['suspended', 'banned'].includes(String(entry.status ?? 'active'))).length ?? 0,
      applications: data?.adminApplications.filter((item) => String(item.status ?? 'pending') === 'pending').length ?? 0,
      products: data?.products.filter((item) => ['pending_review', 'reserved'].includes(String(item.status ?? 'active'))).length ?? 0,
      reports:
        (data?.productReports.filter((report) => !['resolved', 'checked', 'dismissed'].includes(String(report.status ?? 'open'))).length ?? 0) +
        (data?.userReports.filter((report) => !['resolved', 'checked', 'dismissed'].includes(String(report.status ?? 'open'))).length ?? 0) +
        (data?.tickets.filter((ticket) => !['resolved', 'checked'].includes(String(ticket.status ?? 'open'))).length ?? 0),
      orders:
        data?.orders.filter((order) => {
          const payment = data?.payments.find((entry) => String(entry.order_id) === String(order.order_id));
          const escrow = String(payment?.escrow_status ?? '').toLowerCase();
          return escrow !== 'released to seller' && escrow !== 'refunded to buyer';
        }).length ?? 0,
      disputes: data?.disputes.filter((dispute) => ['open', 'under_review'].includes(String(dispute.status ?? 'open'))).length ?? 0,
      delivery: data?.orders.filter((order) => ['Shipped'].includes(String(order.order_status ?? ''))).length ?? 0,
      withdrawals: data?.withdrawals.filter((withdrawal) => String(withdrawal.status ?? 'pending') === 'pending').length ?? 0,
      logs: 0,
    }),
    [data]
  );

  const graphBars = useMemo(
    () => [
      { label: 'Users', value: data?.metrics.totalUsers ?? 0, color: colors.brand600 },
      { label: 'Orders', value: data?.metrics.totalOrders ?? 0, color: '#2563eb' },
      { label: 'Paid', value: data?.metrics.paidOrders ?? 0, color: '#f97316' },
      { label: 'Disputes', value: data?.metrics.openDisputes ?? 0, color: '#e11d48' },
      { label: 'Payouts', value: data?.metrics.pendingWithdrawals ?? 0, color: '#7c3aed' },
    ],
    [data]
  );
  const maxGraphValue = Math.max(1, ...graphBars.map((bar) => bar.value));

  if (!isAdmin) {
    return (
      <View style={styles.centerScreen}>
        <Text style={styles.title}>Access denied</Text>
        <Text style={styles.description}>Only approved admin accounts can access this console.</Text>
      </View>
    );
  }

  const openSection = (section: DetailKey) => {
    router.push({ pathname: '/(admin)/[section]', params: { section } } as never);
  };

  const handleBroadcast = async () => {
    if (!broadcastTitle.trim() || !broadcastBody.trim()) {
      Alert.alert('Missing message', 'Add broadcast title and body first.');
      return;
    }

    await sendBroadcastNotification(broadcastTitle.trim(), broadcastBody.trim());
    setBroadcastTitle('');
    setBroadcastBody('');
    await loadAdminData();
    Alert.alert('Broadcast sent', 'All users will receive this notification.');
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 18, paddingTop: insets.top + 12, paddingBottom: 120, gap: 16 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.adminBadge}>
              <Ionicons name="shield-checkmark" size={16} color={colors.brand700} />
              <Text style={styles.kicker}>Admin Console</Text>
            </View>
            <Pressable style={styles.syncButton} onPress={() => void loadAdminData()}>
              <Ionicons name="refresh" size={16} color={colors.white} />
              <Text style={styles.syncText}>Sync</Text>
            </Pressable>
          </View>
          <Text style={styles.title}>UMT Shop Control Center</Text>
          <Text style={styles.description}>Manage safety, escrow, reports, disputes, withdrawals, products, and user activity.</Text>
        </View>

        {activeNav === 'Home' ? (
          <>
            <View style={styles.metricGrid}>
              <Metric label="Users" value={data?.metrics.totalUsers ?? 0} />
              <Metric label="Products" value={data?.metrics.totalProducts ?? 0} />
              <Metric label="Orders" value={data?.metrics.totalOrders ?? 0} />
              <Metric label="Reports" value={data?.metrics.openReports ?? 0} urgent />
            </View>

            <View style={styles.panel}>
              <View style={styles.panelHeader}>
                <Text style={styles.panelTitle}>Analytics</Text>
                <Text style={styles.panelHint}>Graph overview</Text>
              </View>
              <View style={styles.graphBox}>
                {graphBars.map((bar) => (
                  <View key={bar.label} style={styles.graphRow}>
                    <Text style={styles.graphLabel}>{bar.label}</Text>
                    <View style={styles.graphTrack}>
                      <View style={[styles.graphFill, { width: `${Math.max(8, (bar.value / maxGraphValue) * 100)}%`, backgroundColor: bar.color }]} />
                    </View>
                    <Text style={styles.graphValue}>{bar.value}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.sectionGrid}>
              {ADMIN_SECTIONS.map((section) => (
                <Pressable key={section.key} style={styles.sectionButton} onPress={() => openSection(section.key)}>
                  <View style={[styles.sectionIcon, { backgroundColor: `${section.tint}18` }]}>
                    <Ionicons name={section.icon} size={20} color={section.tint} />
                  </View>
                  <View style={styles.sectionCopy}>
                    <Text style={styles.sectionCount}>{counts[section.key]}</Text>
                    <Text style={styles.sectionLabel}>{section.label}</Text>
                  </View>
                  {alertCounts[section.key] > 0 ? <Text style={styles.sectionBadge}>{alertCounts[section.key]}</Text> : null}
                  <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {activeNav === 'Broadcast' ? (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Broadcast Notifications</Text>
            <Text style={styles.description}>Send app-wide messages for maintenance, payment warnings, or campus exchange reminders.</Text>
            <TextInput value={broadcastTitle} onChangeText={setBroadcastTitle} placeholder="Title" style={styles.input} />
            <TextInput value={broadcastBody} onChangeText={setBroadcastBody} placeholder="Message" style={[styles.input, styles.textArea]} multiline />
            <Pressable style={styles.actionPrimary} onPress={() => void handleBroadcast()}>
              <Ionicons name="send-outline" size={17} color={colors.white} />
              <Text style={styles.actionPrimaryText}>Send Broadcast</Text>
            </Pressable>
          </View>
        ) : null}

        {activeNav === 'Profile' ? (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Admin Profile</Text>
            <View style={styles.profileBlock}>
              <View style={styles.profileAvatar}>
                <Ionicons name="shield-checkmark" size={28} color={colors.white} />
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.rowTitle}>{user?.full_name ?? 'Admin'}</Text>
                <Text style={styles.rowMeta}>{user?.email}</Text>
                <Text style={styles.statusPill}>Role: Admin</Text>
              </View>
            </View>
            <ProfileRow label="Audit logs" value={`${data?.auditLogs.length ?? 0} actions recorded`} />
            <ProfileRow label="Pending applications" value={`${counts.applications} requests`} />
            <ProfileRow label="Open disputes" value={`${data?.metrics.openDisputes ?? 0} cases`} />
            <Pressable style={styles.logoutWideButton} onPress={() => void handleLogout()}>
              <Ionicons name="log-out-outline" size={18} color="#be123c" />
              <Text style={styles.logoutText}>Logout Admin</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View pointerEvents="box-none" style={[styles.navWrapper, { bottom: Math.max(insets.bottom, 12) }]}>
        <View style={[styles.navBar, { width: barWidth }]}>
          {ADMIN_NAV.map((item) => {
            const active = activeNav === item.label;

            return (
              <Pressable key={item.label} style={[styles.navItem, active && styles.navItemActive]} onPress={() => setActiveNav(item.label)}>
                <Ionicons name={item.icon} size={20} color={active ? colors.brand700 : colors.slate500} />
                <Text style={[styles.navText, active && styles.navTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function Metric({ label, value, urgent }: { label: string; value: number; urgent?: boolean }) {
  return (
    <View style={[styles.metricCard, urgent && styles.metricUrgent]}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.profileRow}>
      <Text style={styles.profileLabel}>{label}</Text>
      <Text style={styles.profileValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#eef7f2' },
  centerScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eef7f2', padding: 24 },
  hero: { borderRadius: 28, backgroundColor: colors.white, padding: 20, gap: 12, borderWidth: 1, borderColor: '#d8efe4', ...shadows.card },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  adminBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 8 },
  kicker: { fontSize: 12, fontWeight: '900', letterSpacing: 1, color: colors.brand700, textTransform: 'uppercase' },
  title: { fontSize: 29, fontWeight: '900', color: colors.ink },
  description: { fontSize: 14, lineHeight: 21, color: colors.slate600 },
  syncButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.ink, paddingHorizontal: 13, paddingVertical: 10 },
  syncText: { fontSize: 12, fontWeight: '900', color: colors.white },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: { flex: 1, minWidth: '45%', borderRadius: 22, backgroundColor: colors.white, padding: 16, ...shadows.card },
  metricUrgent: { backgroundColor: '#fff1f2' },
  metricValue: { fontSize: 26, fontWeight: '900', color: colors.ink },
  metricLabel: { marginTop: 3, fontSize: 13, color: colors.slate600 },
  panel: { borderRadius: 26, backgroundColor: colors.white, padding: 18, gap: 14, ...shadows.card },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  panelHint: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  graphBox: { gap: 12 },
  graphRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  graphLabel: { width: 60, fontSize: 12, fontWeight: '800', color: colors.slate600 },
  graphTrack: { flex: 1, height: 14, overflow: 'hidden', borderRadius: 999, backgroundColor: '#eef2f7' },
  graphFill: { height: '100%', borderRadius: 999 },
  graphValue: { width: 34, textAlign: 'right', fontSize: 12, fontWeight: '900', color: colors.ink },
  sectionGrid: { gap: 10 },
  sectionButton: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 24, backgroundColor: colors.white, padding: 16, borderWidth: 1, borderColor: '#d8efe4', ...shadows.card },
  sectionIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  sectionCopy: { flex: 1 },
  sectionCount: { fontSize: 22, fontWeight: '900', color: colors.ink },
  sectionLabel: { fontSize: 13, fontWeight: '800', color: colors.slate600 },
  sectionBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#ef4444',
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.white,
    fontSize: 11,
    fontWeight: '900',
  },
  input: { borderRadius: 16, backgroundColor: '#f8fafc', paddingHorizontal: 14, paddingVertical: 13, fontSize: 14, color: colors.ink },
  textArea: { minHeight: 120, textAlignVertical: 'top' },
  actionPrimary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 18, backgroundColor: colors.brand600, paddingVertical: 14 },
  actionPrimaryText: { textAlign: 'center', fontSize: 15, fontWeight: '900', color: colors.white },
  profileBlock: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, backgroundColor: '#f8fafc', padding: 14 },
  profileAvatar: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29, backgroundColor: colors.brand700 },
  profileInfo: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  rowMeta: { fontSize: 13, lineHeight: 19, color: colors.slate600 },
  statusPill: { alignSelf: 'flex-start', borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 10, paddingVertical: 5, fontSize: 12, fontWeight: '800', color: colors.brand700 },
  profileRow: { borderRadius: 16, backgroundColor: '#f8fafc', padding: 13 },
  profileLabel: { fontSize: 13, fontWeight: '900', color: colors.ink },
  profileValue: { marginTop: 3, fontSize: 13, color: colors.slate600 },
  logoutWideButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 18, backgroundColor: '#fff1f2', paddingVertical: 14 },
  logoutText: { fontSize: 15, fontWeight: '900', color: '#be123c' },
  navWrapper: { position: 'absolute', right: 0, left: 0, alignItems: 'center' },
  navBar: { flexDirection: 'row', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.96)', padding: 10, ...shadows.card },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 999, paddingVertical: 9 },
  navItemActive: { backgroundColor: colors.brand100 },
  navText: { fontSize: 11, fontWeight: '900', color: colors.slate500 },
  navTextActive: { color: colors.brand700 },
});
