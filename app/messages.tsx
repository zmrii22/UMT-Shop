import { Image } from 'expo-image';
import { Link, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { SwipeActionRow } from '@/components/ui/swipe-action-row';
import { useAuth } from '@/hooks/use-auth';
import { getCollection } from '@/lib/firebase';
import { colors, shadows } from '@/lib/theme';
import { countUnreadThreads, listChatThreads, removeChatThreadForUser } from '@/services/chat-service';
import type { ChatThread } from '@/types/chat';

function formatThreadTime(value: string) {
  if (!value) return '';
  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) return value;
  return parsedDate.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' });
}

export default function MessagesScreen() {
  const { user } = useAuth();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [unread, setUnread] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Dispute' | 'Support' | 'Product'>('All');
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [userProfiles, setUserProfiles] = useState<
    Record<string, { name: string; image: string; lastSeen: string; presence: 'online' | 'offline' }>
  >({});

  const loadThreads = () => {
    if (!user) {
      setThreads([]);
      setUnread(0);
      return;
    }

    listChatThreads(user.user_id).then(setThreads).catch(() => setThreads([]));
    countUnreadThreads(user.user_id).then(setUnread).catch(() => setUnread(0));
  };

  useEffect(() => {
    if (!user) {
      setThreads([]);
      setUnread(0);
      return;
    }

    loadThreads();
    const interval = setInterval(loadThreads, 3000);
    return () => clearInterval(interval);
  }, [user?.user_id]);

  useEffect(() => {
    if (!user) {
      setUserProfiles({});
      return;
    }

    getCollection<Record<string, unknown>>('users')
      .then((entries) => {
        const map = entries.reduce<
          Record<string, { name: string; image: string; lastSeen: string; presence: 'online' | 'offline' }>
        >((acc, entry) => {
          const id = String(entry.user_id ?? '');
          if (!id) return acc;
          acc[id] = {
            name: String(entry.full_name ?? entry.name ?? `User ${id}`),
            image: String(entry.profile_picture ?? ''),
            lastSeen: String(entry.last_seen ?? ''),
            presence: String(entry.presence_status ?? 'offline') === 'online' ? 'online' : 'offline',
          };
          return acc;
        }, {});
        setUserProfiles(map);
      })
      .catch(() => setUserProfiles({}));
  }, [user?.user_id]);

  const classifyThread = (thread: ChatThread): 'Dispute' | 'Support' | 'Product' => {
    const productId = String(thread.productId ?? '');
    if (thread.threadType === 'dispute' || productId.startsWith('dispute-')) return 'Dispute';
    if (thread.threadType === 'support' || productId.startsWith('support-')) return 'Support';
    return 'Product';
  };

  const filteredThreads = useMemo(() => {
    const query = search.trim().toLowerCase();
    return threads
      .map((thread) => ({ thread, kind: classifyThread(thread) }))
      .filter(({ thread, kind }) => {
        const passFilter = filter === 'All' || kind === filter;
        const haystack = `${thread.title} ${thread.lastMessage} ${thread.productName || ''}`.toLowerCase();
        const passSearch = !query || haystack.includes(query);
        return passFilter && passSearch;
      })
      .sort((a, b) => {
        return new Date(b.thread.lastMessageAt).getTime() - new Date(a.thread.lastMessageAt).getTime();
      });
  }, [filter, search, threads]);

  const getThreadAvatar = (thread: ChatThread) => {
    const participantIds = Array.isArray(thread.participantIds)
      ? thread.participantIds.map((entry) => String(entry)).filter(Boolean)
      : [String(thread.buyerId ?? ''), String(thread.sellerId ?? '')].filter(Boolean);

    const otherParticipantId =
      participantIds.find((participantId) => String(participantId) !== String(user?.user_id)) ||
      participantIds[0] ||
      String(thread.sellerId ?? thread.buyerId ?? '');

    const profile = userProfiles[String(otherParticipantId)];
    const lastSeenValue = profile?.lastSeen ?? '';
    const lastSeenTime = new Date(lastSeenValue).getTime();
    const recentlySeen = Number.isFinite(lastSeenTime) && Date.now() - lastSeenTime <= 5 * 60 * 1000;
    const isOnline = (profile?.presence ?? 'offline') === 'online' || recentlySeen;

    return {
      image: profile?.image ?? '',
      initial: (profile?.name ?? thread.title ?? 'C').charAt(0).toUpperCase(),
      partnerName: profile?.name ?? thread.title ?? 'Chat',
      isOnline,
      statusLabel: isOnline ? 'Online' : 'Offline',
    };
  };

  const confirmRemoveThread = (thread: ChatThread) => {
    if (!user) return;
    Alert.alert(
      'Remove chat?',
      'This chat will be removed from your messages. It can reappear if the other user sends a new message.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeChatThreadForUser(thread.id, user.user_id);
              setThreads((current) => current.filter((entry) => entry.id !== thread.id));
              setUnread((current) => Math.max(0, current - Number(thread.unreadCount ?? 0)));
            } catch (error) {
              Alert.alert('Unable to remove chat', error instanceof Error ? error.message : 'Please try again.');
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      scrollEnabled={scrollEnabled}
    >
      <Stack.Screen options={{ title: 'Messages' }} />
      <View style={styles.heroCard}>
        <Text style={styles.title}>Seller chats</Text>
        <Text style={styles.description}>Keep buyer and seller conversation inside the app.</Text>
        <Text style={styles.unread}>{unread} unread conversations</Text>
      </View>
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search messages"
        placeholderTextColor={colors.slate500}
        style={styles.searchInput}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {(['All', 'Dispute', 'Support', 'Product'] as const).map((item) => (
          <Pressable key={item} style={[styles.filterChip, filter === item && styles.filterChipActive]} onPress={() => setFilter(item)}>
            <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>{item}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {filteredThreads.length ? (
        <View style={styles.threadStack}>
          {filteredThreads.map(({ thread, kind }) => {
            const avatar = getThreadAvatar(thread);
            return (
              <SwipeActionRow
                key={thread.id}
                actionLabel="Remove"
                onAction={() => confirmRemoveThread(thread)}
                onSwipeActiveChange={(active) => setScrollEnabled(!active)}
              >
                <Link href={{ pathname: '/chat/[id]' as never, params: { id: thread.id } as never }} asChild>
                  <Pressable style={styles.threadCard}>
                    {avatar.image ? (
                      <Image source={{ uri: avatar.image }} style={styles.avatarImage} />
                    ) : (
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{avatar.initial}</Text>
                      </View>
                    )}
                    <View style={styles.threadBody}>
                      <View style={styles.row}>
                        <View style={styles.titleCol}>
                          <Text style={styles.threadTitle}>{avatar.partnerName}</Text>
                          <View style={styles.presenceRow}>
                            <View style={[styles.presenceDot, avatar.isOnline ? styles.presenceOnline : styles.presenceOffline]} />
                            <Text style={styles.presenceText}>{avatar.statusLabel}</Text>
                          </View>
                        </View>
                        {thread.unreadCount > 0 ? (
                          <Text style={styles.badge}>{thread.unreadCount > 99 ? '99+' : String(thread.unreadCount)}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.lastMessage} numberOfLines={1}>{thread.lastMessage}</Text>
                      <View style={styles.threadFooter}>
                        <Text style={styles.productName} numberOfLines={1}>{thread.productName || 'General chat'}</Text>
                        <Text style={styles.time}>{formatThreadTime(thread.lastMessageAt)}</Text>
                      </View>
                      <Text style={styles.kindTag}>{kind}</Text>
                    </View>
                  </Pressable>
                </Link>
              </SwipeActionRow>
            );
          })}
        </View>
      ) : (
        <EmptyState title="No chats yet" description="New buyer and seller messages will appear here." />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  heroCard: { borderRadius: 18, backgroundColor: colors.white, padding: 20, gap: 8, ...shadows.card },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  description: { fontSize: 15, color: colors.slate600 },
  unread: { fontSize: 13, fontWeight: '700', color: colors.brand700 },
  searchInput: { borderRadius: 14, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.ink, ...shadows.card },
  filterRow: { gap: 8 },
  filterChip: { borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 8 },
  filterChipActive: { backgroundColor: colors.brand700 },
  filterText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  filterTextActive: { color: colors.white },
  threadStack: { gap: 12 },
  threadCard: {
    flexDirection: 'row',
    gap: 12,
    borderRadius: 18,
    backgroundColor: colors.white,
    padding: 14,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadows.card,
  },
  avatar: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand600 },
  avatarImage: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.brand50 },
  avatarText: { fontSize: 16, fontWeight: '900', color: colors.white },
  threadBody: { flex: 1, gap: 5 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleCol: { flex: 1, gap: 2 },
  threadTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  presenceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  presenceDot: { width: 8, height: 8, borderRadius: 4 },
  presenceOnline: { backgroundColor: '#16a34a' },
  presenceOffline: { backgroundColor: '#94a3b8' },
  presenceText: { fontSize: 11, fontWeight: '700', color: colors.slate500 },
  badge: { minWidth: 34, paddingHorizontal: 8, height: 22, borderRadius: 11, textAlign: 'center', textAlignVertical: 'center', backgroundColor: '#ef4444', color: colors.white, fontSize: 11, fontWeight: '900' },
  lastMessage: { fontSize: 14, lineHeight: 20, color: colors.slate600 },
  threadFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  productName: { flex: 1, fontSize: 11, fontWeight: '700', color: colors.brand700 },
  time: { alignSelf: 'flex-end', fontSize: 11, color: colors.slate500 },
  kindTag: { marginTop: 5, alignSelf: 'flex-start', borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 8, paddingVertical: 4, fontSize: 10, fontWeight: '800', color: colors.brand700, overflow: 'hidden' },
});
