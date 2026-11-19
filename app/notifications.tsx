import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useEffect, useMemo, useState } from 'react';

import { SwipeActionRow } from '@/components/ui/swipe-action-row';
import type { AppNotification } from '@/data/mock-notifications';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { countUnreadNotifications, deleteReadNotifications, listNotifications, markAllNotificationsRead, markNotificationRead } from '@/services/notifications-service';

type NotificationBucket = 'Payment' | 'Delivery' | 'Support' | 'Dispute' | 'Announcement';

function formatNotificationTime(value: string) {
  if (!value) return '';
  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) return value;

  const now = Date.now();
  const diffMs = now - parsedDate.getTime();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) return 'Just now';
  if (diffMs < hour) return `${Math.floor(diffMs / minute)}m ago`;
  if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
  if (diffMs < 2 * day) return 'Yesterday';
  if (diffMs < 7 * day) return `${Math.floor(diffMs / day)}d ago`;

  return parsedDate.toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
  });
}

export default function NotificationsScreen() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | NotificationBucket>('All');
  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const loadNotifications = async () => {
    try {
      const [nextNotifications, nextUnread] = await Promise.all([
        listNotifications(user?.user_id),
        countUnreadNotifications(user?.user_id),
      ]);
      setNotifications(nextNotifications);
      setUnreadCount(nextUnread);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
      setSelectedIds(new Set());
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, [user?.user_id]);

  const classifyNotification = (notification: AppNotification): NotificationBucket => {
    const haystack = `${notification.title} ${notification.body}`.toLowerCase();
    if (haystack.includes('support') || haystack.includes('ticket') || haystack.includes('agent')) {
      return 'Support';
    }
    if (haystack.includes('dispute') || haystack.includes('case')) {
      return 'Dispute';
    }
    if (notification.type === 'payment' || haystack.includes('payment') || haystack.includes('escrow') || haystack.includes('refund')) {
      return 'Payment';
    }
    if (notification.type === 'delivery' || haystack.includes('delivery') || haystack.includes('tracking') || haystack.includes('shipped')) {
      return 'Delivery';
    }
    return 'Announcement';
  };

  const iconForBucket = (bucket: NotificationBucket) => {
    switch (bucket) {
      case 'Payment':
        return 'card-outline';
      case 'Delivery':
        return 'cube-outline';
      case 'Support':
        return 'headset-outline';
      case 'Dispute':
        return 'shield-half-outline';
      default:
        return 'notifications-outline';
    }
  };

  const bucketAccent = (bucket: NotificationBucket) => {
    switch (bucket) {
      case 'Payment':
        return { color: '#0f766e', bg: '#ccfbf1', soft: '#f0fdfa' };
      case 'Delivery':
        return { color: '#2563eb', bg: '#dbeafe', soft: '#eff6ff' };
      case 'Support':
        return { color: '#7c3aed', bg: '#ede9fe', soft: '#f5f3ff' };
      case 'Dispute':
        return { color: '#dc2626', bg: '#fee2e2', soft: '#fff1f2' };
      default:
        return { color: colors.brand700, bg: colors.brand100, soft: colors.brand50 };
    }
  };

  const parseOrderId = (notification: AppNotification) => {
    if (notification.orderId) {
      return notification.orderId;
    }
    if (notification.targetType === 'order' && notification.targetId) {
      return notification.targetId;
    }
    const hit = `${notification.title} ${notification.body}`.match(/order\s*#?\s*(\d+)/i);
    return hit?.[1] ?? '';
  };

  const parseProductId = (notification: AppNotification) => {
    if (notification.productId) {
      return notification.productId;
    }
    if (notification.targetType === 'product' && notification.targetId) {
      return notification.targetId;
    }
    const hit = `${notification.title} ${notification.body}`.match(/product\s*#?\s*(\d+)/i);
    return hit?.[1] ?? '';
  };

  const openNotificationTarget = async (notification: AppNotification) => {
    if (deleteMode) {
      toggleSelection(notification);
      return;
    }

    await markNotificationRead(notification).catch(() => undefined);
    setNotifications((current) =>
      current.map((entry) => (entry.id === notification.id ? { ...entry, unread: false } : entry))
    );
    setUnreadCount((current) => Math.max(0, current - (notification.unread ? 1 : 0)));

    if (notification.targetRoute) {
      router.push(notification.targetRoute as never);
      return;
    }

    const threadId =
      notification.threadId ||
      (notification.targetType === 'chat' ? notification.targetId ?? '' : '') ||
      '';
    if (threadId) {
      router.push({
        pathname: '/chat/[id]' as never,
        params: { id: threadId } as never,
      });
      return;
    }

    const productId = parseProductId(notification);
    if (productId) {
      router.push({
        pathname: '/product/[id]' as never,
        params: { id: productId } as never,
      });
      return;
    }

    if (notification.targetType === 'wallet') {
      router.push('/account/wallet' as never);
      return;
    }
    if (notification.targetType === 'reviews' || notification.type === 'review') {
      router.push('/account/reviews' as never);
      return;
    }

    const bucket = classifyNotification(notification);
    const orderId = parseOrderId(notification);
    if (bucket === 'Payment' || bucket === 'Delivery') {
      router.push({
        pathname: '/account/orders' as never,
        params: orderId ? { orderId } : undefined,
      } as never);
      return;
    }
    if (bucket === 'Support') {
      if (notification.supportId) {
        router.push('/account/support-history' as never);
      } else {
        router.push('/account/support-history' as never);
      }
      return;
    }
    if (bucket === 'Dispute') {
      router.push('/account/disputes-history' as never);
      return;
    }
    router.push('/(tabs)/home' as never);
  };

  const toggleSelection = (notification: AppNotification) => {
    if (notification.unread) {
      Alert.alert('Unread notification', 'Open or mark this notification as read before deleting it.');
      return;
    }

    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(notification.id)) {
        next.delete(notification.id);
      } else {
        next.add(notification.id);
      }
      return next;
    });
  };

  const deleteSelectedReadNotifications = async (ids: string[]) => {
    if (!user || !ids.length) {
      return;
    }

    try {
      await deleteReadNotifications(user.user_id, ids);
      setNotifications((current) => current.filter((notification) => !ids.includes(notification.id)));
      setSelectedIds(new Set());
      if (!notifications.some((notification) => !ids.includes(notification.id) && !notification.unread)) {
        setDeleteMode(false);
      }
    } catch (error) {
      Alert.alert('Unable to delete notifications', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const confirmDeleteSelected = () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) {
      Alert.alert('Nothing selected', 'Tick at least one read notification to delete.');
      return;
    }

    Alert.alert('Delete selected notifications?', 'Only read notifications will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteSelectedReadNotifications(ids) },
    ]);
  };

  const confirmSwipeDelete = (notification: AppNotification) => {
    if (notification.unread) {
      Alert.alert('Unread notification', 'Open or mark this notification as read before deleting it.');
      return;
    }

    Alert.alert('Delete notification?', 'This read notification will be removed from your history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteSelectedReadNotifications([notification.id]) },
    ]);
  };

  const filteredNotifications = useMemo(() => {
    const query = search.trim().toLowerCase();
    return notifications
      .map((notification) => ({ notification, bucket: classifyNotification(notification) }))
      .filter(({ notification, bucket }) => {
        const passFilter = filter === 'All' || bucket === filter;
        const haystack = `${notification.title} ${notification.body}`.toLowerCase();
        const passSearch = !query || haystack.includes(query);
        return passFilter && passSearch;
      })
      .sort((a, b) => {
        const left = new Date(a.notification.time).getTime();
        const right = new Date(b.notification.time).getTime();
        return (Number.isFinite(right) ? right : 0) - (Number.isFinite(left) ? left : 0);
      });
  }, [filter, notifications, search]);

  const readNotificationIds = useMemo(
    () => filteredNotifications
      .filter(({ notification }) => !notification.unread)
      .map(({ notification }) => notification.id),
    [filteredNotifications]
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, paddingTop: 16, gap: 14 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      scrollEnabled={scrollEnabled}
    >
      <Stack.Screen
        options={{
          title: 'Notifications',
          headerRight: () => (
            <Pressable
              style={styles.headerBinButton}
              onPress={() => {
                setDeleteMode((current) => !current);
                setSelectedIds(new Set());
              }}
            >
              <Ionicons name={deleteMode ? 'close-outline' : 'trash-outline'} size={20} color={colors.brand700} />
            </Pressable>
          ),
        }}
      />
      <View style={styles.summaryCard}>
        <View style={styles.summaryGlow} />
        <View>
          <Text style={styles.summaryEyebrow}>UMT Shop updates</Text>
          <Text style={styles.summaryTitle}>Notification centre</Text>
          <Text style={styles.summaryText}>
            {unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'} need your attention.` : 'You are all caught up.'}
          </Text>
        </View>
        <View style={styles.summaryActions}>
          <Pressable
            style={styles.markButton}
            onPress={async () => {
              if (!user) return;
              await markAllNotificationsRead(user.user_id);
              await loadNotifications();
            }}
          >
            <Ionicons name="checkmark-done-outline" size={15} color={colors.brand700} />
            <Text style={styles.markButtonText}>Mark all read</Text>
          </Pressable>
        </View>
      </View>
      {deleteMode ? (
        <View style={styles.deleteToolbar}>
          <Text style={styles.deleteToolbarText}>{selectedIds.size} selected</Text>
          <Pressable
            style={styles.toolbarButton}
            onPress={() => {
              setSelectedIds(new Set(readNotificationIds));
            }}
          >
            <Text style={styles.toolbarButtonText}>Select all read</Text>
          </Pressable>
          <Pressable style={[styles.toolbarButton, styles.toolbarDanger]} onPress={confirmDeleteSelected}>
            <Text style={[styles.toolbarButtonText, styles.toolbarDangerText]}>Delete</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.searchShell}>
        <Ionicons name="search-outline" size={18} color={colors.slate500} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search notifications"
          placeholderTextColor={colors.slate500}
          style={styles.searchInput}
        />
        {search ? (
          <Pressable onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color={colors.slate500} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {(['All', 'Payment', 'Delivery', 'Support', 'Dispute', 'Announcement'] as const).map((item) => (
          <Pressable key={item} style={[styles.filterChip, filter === item && styles.filterChipActive]} onPress={() => setFilter(item)}>
            <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>{item}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {filteredNotifications.length ? (
        filteredNotifications.map(({ notification, bucket }) => {
          const accent = bucketAccent(bucket);
          return (
            <SwipeActionRow
              key={notification.id}
              actionLabel={notification.unread ? 'Read first' : 'Delete'}
              onAction={() => confirmSwipeDelete(notification)}
              onSwipeActiveChange={(active) => setScrollEnabled(!active)}
            >
              <Pressable
                style={[
                  styles.card,
                  { backgroundColor: notification.unread ? accent.soft : colors.white },
                  notification.unread && styles.cardUnread,
                  deleteMode && notification.unread && styles.cardLocked,
                ]}
                onPress={() => void openNotificationTarget(notification)}
              >
                <View style={styles.row}>
                  {deleteMode ? (
                    <View style={[styles.selectCircle, selectedIds.has(notification.id) && styles.selectCircleActive, notification.unread && styles.selectCircleDisabled]}>
                      {selectedIds.has(notification.id) ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
                    </View>
                  ) : null}
                  <View style={[styles.iconWrap, { backgroundColor: accent.bg }]}>
                    <Ionicons name={iconForBucket(bucket)} size={20} color={accent.color} />
                  </View>
                  <View style={styles.content}>
                    <View style={styles.metaRow}>
                      <Text style={[styles.bucketText, { color: accent.color }]}>{bucket}</Text>
                      <Text style={styles.time}>{formatNotificationTime(notification.time)}</Text>
                    </View>
                    <Text style={styles.title}>{notification.title}</Text>
                    <Text style={styles.body}>{notification.body}</Text>
                    <View style={styles.cardFooter}>
                      {notification.unread ? <Text style={[styles.statusPill, { color: accent.color, backgroundColor: accent.bg }]}>New</Text> : <Text style={styles.readPill}>Read</Text>}
                      {notification.unread && deleteMode ? <Text style={styles.lockedText}>Read first</Text> : null}
                      <Ionicons style={styles.openChevron} name="chevron-forward" size={14} color={colors.slate500} />
                    </View>
                  </View>
                </View>
              </Pressable>
            </SwipeActionRow>
          );
        })
      ) : (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons name="notifications-off-outline" size={24} color={colors.brand700} />
          </View>
          <Text style={styles.emptyTitle}>No notifications found</Text>
          <Text style={styles.emptyText}>Try another filter or search term.</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  card: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 22,
    backgroundColor: colors.white,
    padding: 14,
    borderWidth: 1,
    borderColor: '#eef2f7',
  },
  cardUnread: {
    borderColor: colors.brand200,
  },
  cardLocked: {
    opacity: 0.72,
  },
  summaryCard: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 28,
    backgroundColor: colors.brand700,
    padding: 17,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    ...shadows.card,
  },
  summaryGlow: {
    position: 'absolute',
    right: -34,
    top: -38,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  summaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerBinButton: {
    height: 36,
    width: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand50,
  },
  deleteToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 18,
    backgroundColor: colors.white,
    padding: 10,
    ...shadows.card,
  },
  deleteToolbarText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: colors.ink,
  },
  toolbarButton: {
    borderRadius: 999,
    backgroundColor: colors.brand50,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  toolbarButtonText: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.brand700,
  },
  toolbarDanger: {
    backgroundColor: '#fee2e2',
  },
  toolbarDangerText: {
    color: '#dc2626',
  },
  searchShell: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 4, borderWidth: 1, borderColor: '#eef2f7' },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: colors.ink },
  filterRow: { gap: 8, paddingRight: 8 },
  filterChip: { borderRadius: 999, backgroundColor: colors.white, borderWidth: 1, borderColor: '#e5edf5', paddingHorizontal: 13, paddingVertical: 9 },
  filterChipActive: { backgroundColor: colors.brand700 },
  filterText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  filterTextActive: { color: colors.white },
  summaryEyebrow: {
    marginBottom: 5,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.78)',
  },
  summaryTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: colors.white,
  },
  summaryText: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.82)',
  },
  markButton: {
    alignSelf: 'center',
    borderRadius: 999,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  markButtonText: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.brand700,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  selectCircle: {
    height: 24,
    width: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.brand200,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  selectCircleActive: {
    borderColor: colors.brand700,
    backgroundColor: colors.brand700,
  },
  selectCircleDisabled: {
    borderColor: '#cbd5e1',
    backgroundColor: '#f1f5f9',
  },
  iconWrap: {
    height: 42,
    width: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: colors.brand50,
  },
  content: {
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 7,
  },
  bucketText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  title: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '900',
    color: colors.ink,
  },
  time: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate500,
  },
  body: {
    marginTop: 5,
    fontSize: 13,
    lineHeight: 19,
    color: colors.slate600,
  },
  cardFooter: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, fontSize: 10, fontWeight: '900', overflow: 'hidden' },
  readPill: { alignSelf: 'flex-start', borderRadius: 999, backgroundColor: '#f1f5f9', paddingHorizontal: 9, paddingVertical: 4, fontSize: 10, fontWeight: '900', color: colors.slate500, overflow: 'hidden' },
  openChevron: {
    marginLeft: 'auto',
  },
  lockedText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate500,
  },
  emptyCard: {
    alignItems: 'center',
    borderRadius: 28,
    backgroundColor: colors.white,
    padding: 28,
    ...shadows.card,
  },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand50,
  },
  emptyTitle: {
    marginTop: 12,
    fontSize: 17,
    fontWeight: '900',
    color: colors.ink,
  },
  emptyText: {
    marginTop: 6,
    fontSize: 13,
    color: colors.slate600,
  },
});
