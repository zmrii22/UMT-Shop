import { mockMessages, mockThreads } from '@/data/mock-chats';
import { getCollection, getNextNumericId, isFirebaseConfigured, pushDocument, setDocument, updateDocument } from '@/lib/firebase';
import { createNotification } from '@/services/notifications-service';
import { getProductById, listProductsBySeller } from '@/services/products-service';
import type { ChatMessage, ChatThread } from '@/types/chat';

function parseUnreadMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const entries = Object.entries(value as Record<string, unknown>);
  return entries.reduce<Record<string, number>>((acc, [key, unread]) => {
    const numeric = Number(unread ?? 0);
    acc[String(key)] = Number.isFinite(numeric) ? numeric : 0;
    return acc;
  }, {});
}

function mapThread(thread: Record<string, unknown>, currentUserId?: string): ChatThread {
  const participantsRaw = thread.participant_ids;
  const participantIds = Array.isArray(participantsRaw)
    ? participantsRaw.map((entry) => String(entry)).filter(Boolean)
    : [];
  const unreadMap = parseUnreadMap(thread.unread_count_map);
  const hasUnreadMapEntry = currentUserId
    ? Object.prototype.hasOwnProperty.call(unreadMap, currentUserId)
    : false;
  const legacyUnreadForCurrentUser =
    currentUserId && String(thread.unread_for_user_id ?? '') === String(currentUserId)
      ? Number(thread.unread_count ?? 0)
      : 0;
  const unreadForCurrentUser = currentUserId
    ? hasUnreadMapEntry
      ? Number(unreadMap[currentUserId] ?? 0)
      : legacyUnreadForCurrentUser
    : 0;

  return {
    id: String(thread.id ?? ''),
    productId: String(thread.product_id ?? ''),
    productName: String(thread.product_name ?? ''),
    buyerId: String(thread.buyer_id ?? ''),
    sellerId: String(thread.seller_id ?? ''),
    participantIds,
    threadType: String(thread.thread_type ?? 'direct') as ChatThread['threadType'],
    title: String(thread.title ?? 'Chat'),
    lastMessage: String(thread.last_message ?? ''),
    lastMessageAt: String(thread.last_message_at ?? ''),
    unreadCount: currentUserId ? unreadForCurrentUser : Number(thread.unread_count ?? 0),
    unreadForUserId: currentUserId
      ? unreadForCurrentUser > 0
        ? currentUserId
        : ''
      : String(thread.unread_for_user_id ?? ''),
  };
}

export async function listChatThreads(userId: string): Promise<ChatThread[]> {
  if (!isFirebaseConfigured) {
    return mockThreads.filter((thread) => thread.buyerId === userId || thread.sellerId === userId);
  }

  try {
    const threads = await getCollection<Record<string, unknown>>('chatThreads');
    return threads
      .filter((thread) => {
        const participantIds = Array.isArray(thread.participant_ids)
          ? thread.participant_ids.map((entry) => String(entry))
          : [];
        const hiddenForUserIds = Array.isArray(thread.hidden_for_user_ids)
          ? thread.hidden_for_user_ids.map((entry) => String(entry))
          : [];
        if (hiddenForUserIds.includes(String(userId))) {
          return false;
        }
        return (
          String(thread.buyer_id) === userId ||
          String(thread.seller_id) === userId ||
          participantIds.includes(userId)
        );
      })
      .map((thread) => mapThread(thread, userId))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  } catch {
    return mockThreads.filter((thread) => thread.buyerId === userId || thread.sellerId === userId);
  }
}

export async function getChatThread(threadId: string): Promise<ChatThread | null> {
  if (!isFirebaseConfigured) {
    return mockThreads.find((thread) => thread.id === threadId) ?? null;
  }

  const threads = await getCollection<Record<string, unknown>>('chatThreads');
  const thread = threads.find((entry) => String(entry.id) === threadId);
  return thread ? mapThread(thread) : null;
}

export async function listMessages(threadId: string): Promise<ChatMessage[]> {
  if (!isFirebaseConfigured) {
    return mockMessages.filter((message) => message.threadId === threadId);
  }

  try {
    const messages = await getCollection<Record<string, unknown>>('chatMessages');
    return messages
      .filter((message) => String(message.thread_id) === threadId)
      .map((message) => ({
        id: String(message.firebase_key ?? message.id ?? ''),
        threadId: String(message.thread_id ?? ''),
        senderId: String(message.sender_id ?? ''),
        text: String(message.text ?? ''),
        imageUrl: String(message.image_url ?? ''),
        productId: String(message.product_id ?? ''),
        productName: String(message.product_name ?? ''),
        productPrice: Number(message.product_price ?? 0),
        productImageUrl: String(message.product_image_url ?? ''),
        createdAt: String(message.created_at ?? ''),
        readAt: String(message.read_at ?? ''),
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return mockMessages.filter((message) => message.threadId === threadId);
  }
}

export async function findOrCreateThread(params: {
  productId: string;
  buyerId: string;
  sellerId: string;
  title: string;
  threadType?: 'direct' | 'support';
}) {
  if (!isFirebaseConfigured) {
    return mockThreads.find(
      (thread) =>
        thread.productId === params.productId &&
        thread.buyerId === params.buyerId &&
        thread.sellerId === params.sellerId
    ) ?? {
      id: `thread-${Date.now()}`,
      productId: params.productId,
      productName: params.title,
      buyerId: params.buyerId,
      sellerId: params.sellerId,
      title: params.title,
      lastMessage: 'Start the conversation',
      lastMessageAt: new Date().toISOString(),
      unreadCount: 0,
      unreadForUserId: '',
      threadType: params.threadType ?? 'direct',
    };
  }

  const threads = await getCollection<Record<string, unknown>>('chatThreads');
  const existing = threads.find(
    (thread) =>
      String(thread.product_id) === params.productId &&
      String(thread.buyer_id) === params.buyerId &&
      String(thread.seller_id) === params.sellerId
  );

  if (existing) {
    return mapThread(existing);
  }

  const nextId = await getNextNumericId('chatThreads', 'numeric_id', 0);
  const payload = {
    numeric_id: nextId,
    id: `thread-${nextId}`,
    product_id: params.productId,
    product_name: params.title,
    buyer_id: params.buyerId,
    seller_id: params.sellerId,
    participant_ids: [params.buyerId, params.sellerId],
    thread_type: params.threadType ?? 'direct',
    title: params.title,
    last_message: 'Conversation started',
    last_message_at: new Date().toISOString(),
    unread_count: 0,
    unread_for_user_id: '',
    unread_count_map: {
      [params.buyerId]: 0,
      [params.sellerId]: 0,
    },
  };

  await setDocument('chatThreads', nextId, payload);
  return mapThread(payload);
}

export async function findOrCreateGroupThread(params: {
  groupKey: string;
  participantIds: string[];
  title: string;
  productId?: string;
  productName?: string;
  threadType?: 'group' | 'dispute' | 'support';
}) {
  const sanitizedParticipants = Array.from(new Set(params.participantIds.map((entry) => String(entry)).filter(Boolean)));
  if (!sanitizedParticipants.length) {
    throw new Error('Group thread needs at least one participant.');
  }

  if (!isFirebaseConfigured) {
    return {
      id: `group-${Date.now()}`,
      productId: params.productId ?? params.groupKey,
      productName: params.productName ?? params.title,
      buyerId: sanitizedParticipants[0] ?? '',
      sellerId: sanitizedParticipants[1] ?? '',
      participantIds: sanitizedParticipants,
      threadType: params.threadType ?? 'group',
      title: params.title,
      lastMessage: 'Group chat created',
      lastMessageAt: new Date().toISOString(),
      unreadCount: 0,
      unreadForUserId: '',
    } satisfies ChatThread;
  }

  const threads = await getCollection<Record<string, unknown>>('chatThreads');
  const existing = threads.find((entry) => String(entry.group_key ?? '') === params.groupKey);
  if (existing) {
    return mapThread(existing);
  }

  const nextId = await getNextNumericId('chatThreads', 'numeric_id', 0);
  const payload = {
    numeric_id: nextId,
    id: `thread-${nextId}`,
    group_key: params.groupKey,
    product_id: params.productId ?? params.groupKey,
    product_name: params.productName ?? params.title,
    buyer_id: sanitizedParticipants[0] ?? '',
    seller_id: sanitizedParticipants[1] ?? '',
    participant_ids: sanitizedParticipants,
    thread_type: params.threadType ?? 'group',
    title: params.title,
    last_message: 'Group chat created',
    last_message_at: new Date().toISOString(),
    unread_count: 0,
    unread_for_user_id: '',
    unread_count_map: sanitizedParticipants.reduce<Record<string, number>>((acc, participantId) => {
      acc[participantId] = 0;
      return acc;
    }, {}),
  };

  await setDocument('chatThreads', nextId, payload);
  return mapThread(payload);
}

export async function sendMessage(
  threadId: string,
  senderId: string,
  text: string,
  options?: {
    imageUrl?: string;
    productId?: string;
    productName?: string;
    productPrice?: number;
    productImageUrl?: string;
  }
) {
  const createdAt = new Date().toISOString();
  const localMessageId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const messageText = text.trim();
  if (!messageText && !options?.imageUrl) {
    throw new Error('Message content cannot be empty.');
  }
  const payload = {
    id: localMessageId,
    thread_id: threadId,
    sender_id: senderId,
    text: messageText,
    image_url: options?.imageUrl ?? '',
    product_id: options?.productId ?? '',
    product_name: options?.productName ?? '',
    product_price: Number(options?.productPrice ?? 0),
    product_image_url: options?.productImageUrl ?? '',
    created_at: createdAt,
    read_at: '',
  };
  let messageKey = localMessageId;

  if (isFirebaseConfigured) {
    await setTypingStatus(threadId, senderId, false);
    messageKey = await pushDocument('chatMessages', {
      ...payload,
      id: '',
    });

    const threads = await getCollection<Record<string, unknown>>('chatThreads');
    const thread = threads.find((entry) => String(entry.id) === threadId);
    if (thread) {
      const buyerId = String(thread.buyer_id ?? '');
      const sellerId = String(thread.seller_id ?? '');
      const participantIds = Array.isArray(thread.participant_ids)
        ? thread.participant_ids.map((entry) => String(entry)).filter(Boolean)
        : [buyerId, sellerId].filter(Boolean);
      const recipientId = String(senderId) === buyerId ? sellerId : buyerId;
      const recipients = participantIds.filter((entry) => entry && String(entry) !== String(senderId));
      const hiddenForUserIds = Array.isArray(thread.hidden_for_user_ids)
        ? thread.hidden_for_user_ids.map((entry) => String(entry)).filter(Boolean)
        : [];
      const previewMessage = options?.imageUrl
        ? messageText
          ? `Image: ${messageText}`
          : 'Image attachment'
        : messageText;
      const isGroup = String(thread.thread_type ?? '') === 'group' || String(thread.thread_type ?? '') === 'dispute' || participantIds.length > 2;
      const isSupportThread = String(thread.thread_type ?? '') === 'support' || String(thread.product_id ?? '').startsWith('support-');
      const users = await getCollection<Record<string, unknown>>('users');
      const sender = users.find((entry) => String(entry.user_id ?? '') === String(senderId));
      const senderName = String(sender?.full_name ?? sender?.name ?? 'UMT Shop user').trim() || 'UMT Shop user';
      const pushTitle = isSupportThread
        ? `${senderName}: Support message`
        : isGroup
          ? `${senderName}: Group message`
          : `${senderName}: New message`;
      const unreadMap = parseUnreadMap(thread.unread_count_map);
      const nextUnreadMap = { ...unreadMap };
      recipients.forEach((recipient) => {
        nextUnreadMap[recipient] = Number(nextUnreadMap[recipient] ?? 0) + 1;
      });
      if (!nextUnreadMap[String(senderId)]) {
        nextUnreadMap[String(senderId)] = Number(nextUnreadMap[String(senderId)] ?? 0);
      }

      await updateDocument('chatThreads', String(thread.numeric_id ?? threadId), {
        last_message: previewMessage,
        last_message_at: payload.created_at,
        unread_count_map: nextUnreadMap,
        unread_count: isGroup
          ? 0
          : String(thread.unread_for_user_id ?? '') === recipientId
            ? Number(thread.unread_count ?? 0) + 1
            : 1,
        unread_for_user_id: isGroup ? '' : recipientId,
        hidden_for_user_ids: hiddenForUserIds.filter((entry) => !recipients.includes(entry)),
      });

      if (recipients.length) {
        await createNotification({
          userId: recipients[0],
          title: pushTitle,
          body: previewMessage.length > 72 ? `${previewMessage.slice(0, 72)}...` : previewMessage,
          type: isSupportThread ? 'system' : 'chat',
          targetType: 'chat',
          targetId: threadId,
          targetRoute: `/chat/${threadId}`,
          threadId,
          productId: String(thread.product_id ?? '').match(/^\d+$/) ? String(thread.product_id) : '',
          inApp: false,
        });
        if (recipients.length > 1) {
          await Promise.all(
            recipients.slice(1).map((targetUserId) =>
              createNotification({
                userId: targetUserId,
                title: pushTitle,
                body: previewMessage.length > 72 ? `${previewMessage.slice(0, 72)}...` : previewMessage,
                type: isSupportThread ? 'system' : 'chat',
                targetType: 'chat',
                targetId: threadId,
                targetRoute: `/chat/${threadId}`,
                threadId,
                productId: String(thread.product_id ?? '').match(/^\d+$/) ? String(thread.product_id) : '',
                inApp: false,
              })
            )
          );
        }
      }
    }
  }

  return {
    ...payload,
    text: messageText,
    image_url: options?.imageUrl ?? '',
    product_id: options?.productId ?? '',
    product_name: options?.productName ?? '',
    product_price: Number(options?.productPrice ?? 0),
    product_image_url: options?.productImageUrl ?? '',
    id: messageKey,
  };
}

export async function markThreadRead(threadId: string, userId?: string) {
  if (!isFirebaseConfigured) {
    return;
  }

  const threads = await getCollection<Record<string, unknown>>('chatThreads');
  const thread = threads.find((entry) => String(entry.id) === threadId);
  if (!thread) {
    return;
  }

  const participantIds = Array.isArray(thread.participant_ids)
    ? thread.participant_ids.map((entry) => String(entry)).filter(Boolean)
    : [];
  const unreadMap = parseUnreadMap(thread.unread_count_map);
  if (userId) {
    unreadMap[String(userId)] = 0;
  }
  const isGroup = String(thread.thread_type ?? '') === 'group' || String(thread.thread_type ?? '') === 'dispute' || participantIds.length > 2;
  const isCurrentUnreadTarget = userId && String(thread.unread_for_user_id ?? '') === String(userId);

  await updateDocument('chatThreads', String(thread.numeric_id ?? threadId), {
    unread_count_map: unreadMap,
    unread_count: !isGroup && isCurrentUnreadTarget ? 0 : Number(thread.unread_count ?? 0),
    unread_for_user_id: !isGroup && isCurrentUnreadTarget ? '' : String(thread.unread_for_user_id ?? ''),
  });

  const messages = await getCollection<Record<string, unknown>>('chatMessages');
  const unreadMessages = messages.filter(
    (message) =>
      String(message.thread_id) === threadId &&
      String(message.sender_id) !== String(userId) &&
      !String(message.read_at ?? '')
  );

  await Promise.all(
    unreadMessages.map((message) =>
      updateDocument('chatMessages', String(message.firebase_key ?? message.numeric_id ?? message.id), { read_at: new Date().toISOString() })
    )
  );
}

export async function countUnreadThreads(userId: string) {
  const threads = await listChatThreads(userId);
  return threads.reduce((sum, thread) => sum + Number(thread.unreadCount ?? 0), 0);
}

export async function removeChatThreadForUser(threadId: string, userId: string) {
  if (!isFirebaseConfigured) {
    return;
  }

  const threads = await getCollection<Record<string, unknown>>('chatThreads');
  const thread = threads.find((entry) => String(entry.id) === threadId);
  if (!thread) {
    return;
  }

  const participantIds = Array.isArray(thread.participant_ids)
    ? thread.participant_ids.map((entry) => String(entry)).filter(Boolean)
    : [String(thread.buyer_id ?? ''), String(thread.seller_id ?? '')].filter(Boolean);

  if (!participantIds.includes(String(userId))) {
    throw new Error('You can only remove your own chat.');
  }

  const hiddenForUserIds = Array.isArray(thread.hidden_for_user_ids)
    ? thread.hidden_for_user_ids.map((entry) => String(entry)).filter(Boolean)
    : [];

  await updateDocument('chatThreads', String(thread.numeric_id ?? thread.firebase_key ?? threadId), {
    hidden_for_user_ids: Array.from(new Set([...hiddenForUserIds, String(userId)])),
  });
}

export async function listAskableSellerProducts(sellerId: string) {
  return listProductsBySeller(sellerId);
}

export async function switchThreadProduct(threadId: string, productId: string) {
  if (!isFirebaseConfigured) {
    return;
  }

  const [threads, product] = await Promise.all([
    getCollection<Record<string, unknown>>('chatThreads'),
    getProductById(productId),
  ]);
  const thread = threads.find((entry) => String(entry.id) === threadId);

  if (!thread || !product) {
    return;
  }

  await updateDocument('chatThreads', String(thread.numeric_id ?? threadId), {
    product_id: product.$id,
    product_name: product.name,
    title: `${product.name} inquiry`,
  });
}

function typingDocId(threadId: string, userId: string) {
  return `${encodeURIComponent(threadId)}__${encodeURIComponent(userId)}`;
}

export async function setTypingStatus(threadId: string, userId: string, isTyping: boolean) {
  if (!isFirebaseConfigured || !threadId || !userId) {
    return;
  }

  const updatedAt = new Date().toISOString();
  await setDocument('chatTyping', typingDocId(threadId, userId), {
    id: typingDocId(threadId, userId),
    thread_id: threadId,
    user_id: userId,
    is_typing: isTyping,
    updated_at: updatedAt,
  });
}

export async function listTypingUsers(threadId: string): Promise<string[]> {
  if (!isFirebaseConfigured || !threadId) {
    return [];
  }

  const rows = await getCollection<Record<string, unknown>>('chatTyping');
  const now = Date.now();
  return rows
    .filter((row) => String(row.thread_id ?? '') === threadId)
    .filter((row) => Boolean(row.is_typing))
    .filter((row) => {
      const timestamp = new Date(String(row.updated_at ?? '')).getTime();
      return Number.isFinite(timestamp) && now - timestamp <= 12_000;
    })
    .map((row) => String(row.user_id ?? ''))
    .filter(Boolean);
}

type ResponsePair = {
  replyTimestamp: number;
  responseMinutes: number;
};

function collectResponsePairsForThread(
  messages: Array<Record<string, unknown>>,
  buyerId: string,
  sellerId: string
) {
  const sorted = [...messages].sort((a, b) =>
    String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
  );
  const pairs: ResponsePair[] = [];
  let waitingBuyerAt: number | null = null;

  for (const message of sorted) {
    const senderId = String(message.sender_id ?? '');
    const createdAt = new Date(String(message.created_at ?? '')).getTime();
    if (!Number.isFinite(createdAt)) continue;

    if (senderId === buyerId) {
      if (waitingBuyerAt === null) {
        waitingBuyerAt = createdAt;
      }
      continue;
    }

    if (senderId === sellerId && waitingBuyerAt !== null && createdAt >= waitingBuyerAt) {
      pairs.push({
        replyTimestamp: createdAt,
        responseMinutes: (createdAt - waitingBuyerAt) / 60_000,
      });
      waitingBuyerAt = null;
    }
  }

  return pairs;
}

export function formatResponseTimeBadge(minutes: number, samples: number) {
  if (!samples || !Number.isFinite(minutes)) {
    return 'Usually replies in around 1 hour';
  }
  if (minutes < 1) return 'Usually replies in <1 min';
  if (minutes < 60) return `Usually replies in ${Math.max(1, Math.round(minutes))} min`;
  const hours = minutes / 60;
  if (hours < 24) return `Usually replies in ${Math.max(1, Math.round(hours))} hour${Math.round(hours) > 1 ? 's' : ''}`;
  return 'Usually replies in about 1 day';
}

export async function getSellerResponseAnalytics(sellerId: string) {
  const emptyTrend = Array.from({ length: 7 }).map((_, index) => {
    const date = new Date(Date.now() - (6 - index) * 24 * 60 * 60 * 1000);
    return {
      label: date.toLocaleDateString('en-MY', { weekday: 'short' }),
      minutes: 0,
    };
  });

  if (!isFirebaseConfigured || !sellerId) {
    return {
      averageMinutes: 0,
      samples: 0,
      badge: formatResponseTimeBadge(0, 0),
      trend: emptyTrend,
    };
  }

  const [threads, messages] = await Promise.all([
    getCollection<Record<string, unknown>>('chatThreads'),
    getCollection<Record<string, unknown>>('chatMessages'),
  ]);

  const sellerThreads = threads.filter((thread) => {
    const threadType = String(thread.thread_type ?? 'direct');
    return (
      String(thread.seller_id ?? '') === String(sellerId) &&
      (threadType === 'direct' || !threadType)
    );
  });

  if (!sellerThreads.length) {
    return {
      averageMinutes: 0,
      samples: 0,
      badge: formatResponseTimeBadge(0, 0),
      trend: emptyTrend,
    };
  }

  const byThread = new Map<string, Array<Record<string, unknown>>>();
  const sellerThreadIds = new Set(sellerThreads.map((thread) => String(thread.id ?? '')));
  messages.forEach((message) => {
    const threadId = String(message.thread_id ?? '');
    if (!sellerThreadIds.has(threadId)) return;
    const current = byThread.get(threadId) ?? [];
    current.push(message);
    byThread.set(threadId, current);
  });

  const responsePairs: ResponsePair[] = [];
  sellerThreads.forEach((thread) => {
    const threadId = String(thread.id ?? '');
    const threadMessages = byThread.get(threadId) ?? [];
    const pairs = collectResponsePairsForThread(
      threadMessages,
      String(thread.buyer_id ?? ''),
      String(thread.seller_id ?? '')
    );
    responsePairs.push(...pairs);
  });

  const samples = responsePairs.length;
  const averageMinutes =
    samples > 0
      ? responsePairs.reduce((sum, pair) => sum + pair.responseMinutes, 0) / samples
      : 0;

  const dayBuckets = Array.from({ length: 7 }).map((_, index) => {
    const date = new Date(Date.now() - (6 - index) * 24 * 60 * 60 * 1000);
    const key = date.toISOString().slice(0, 10);
    return {
      key,
      label: date.toLocaleDateString('en-MY', { weekday: 'short' }),
      values: [] as number[],
    };
  });

  const bucketMap = new Map(dayBuckets.map((bucket) => [bucket.key, bucket]));
  responsePairs.forEach((pair) => {
    const key = new Date(pair.replyTimestamp).toISOString().slice(0, 10);
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.values.push(pair.responseMinutes);
    }
  });

  return {
    averageMinutes,
    samples,
    badge: formatResponseTimeBadge(averageMinutes, samples),
    trend: dayBuckets.map((bucket) => ({
      label: bucket.label,
      minutes: bucket.values.length
        ? bucket.values.reduce((sum, value) => sum + value, 0) / bucket.values.length
        : 0,
    })),
  };
}
