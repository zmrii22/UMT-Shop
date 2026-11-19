import { mockNotifications, type AppNotification } from '@/data/mock-notifications';
import { deleteDocument, getCollection, getNextNumericId, isFirebaseConfigured, setDocument, updateDocument } from '@/lib/firebase';
import { sendExpoPushNotification } from '@/services/push-service';

export async function listNotifications(userId?: string): Promise<AppNotification[]> {
  if (!isFirebaseConfigured) {
    return mockNotifications;
  }

  try {
    const notifications = await getCollection<Record<string, unknown>>('notifications');
    const filtered = userId
      ? notifications.filter((notification) => String(notification.user_id ?? '') === String(userId))
      : notifications;

    return filtered
      .filter((notification) => String(notification.type ?? '') !== 'chat' && String(notification.target_type ?? '') !== 'chat')
      .map((notification, index) => ({
      id: String(notification.id ?? `notif-${index}`),
      numericId: Number(notification.numeric_id ?? 0) || undefined,
      userId: String(notification.user_id ?? ''),
      title: String(notification.title ?? 'Notification'),
      body: String(notification.body ?? ''),
      type: (String(notification.type ?? 'system') as AppNotification['type']),
      time: String(notification.time ?? ''),
      unread: Boolean(notification.unread),
      targetType: String(notification.target_type ?? '') as AppNotification['targetType'],
      targetId: String(notification.target_id ?? ''),
      targetRoute: String(notification.target_route ?? ''),
      threadId: String(notification.thread_id ?? ''),
      orderId: String(notification.order_id ?? ''),
      productId: String(notification.product_id ?? ''),
      disputeId: String(notification.dispute_id ?? ''),
      supportId: String(notification.support_id ?? ''),
    }));
  } catch {
    return userId ? mockNotifications.filter((notification) => notification.userId === userId) : mockNotifications;
  }
}

export async function countUnreadNotifications(userId?: string) {
  const notifications = await listNotifications(userId);
  return notifications.filter((notification) => notification.unread).length;
}

export async function markAllNotificationsRead(userId: string) {
  if (!isFirebaseConfigured) {
    return;
  }

  const notifications = await listNotifications(userId);
  const targets = notifications.filter((notification) => notification.unread);

  await Promise.all(
    targets.map((notification) => updateDocument('notifications', String(notification.numericId ?? notification.id), { unread: false }))
  );
}

export async function markNotificationRead(notification: AppNotification) {
  if (!isFirebaseConfigured || !notification.unread) {
    return;
  }

  await updateDocument('notifications', String(notification.numericId ?? notification.id), { unread: false });
}

export async function deleteReadNotifications(userId: string, notificationIds: string[]) {
  if (!isFirebaseConfigured || !notificationIds.length) {
    return;
  }

  const idSet = new Set(notificationIds.map((id) => String(id)));
  const notifications = await listNotifications(userId);
  const deletable = notifications.filter(
    (notification) => idSet.has(String(notification.id)) && !notification.unread
  );

  await Promise.all(
    deletable.map((notification) =>
      deleteDocument('notifications', String(notification.numericId ?? notification.id))
    )
  );
}

export async function createNotification(params: {
  userId: string;
  title: string;
  body: string;
  type: AppNotification['type'];
  targetType?: AppNotification['targetType'];
  targetId?: string | number;
  targetRoute?: string;
  threadId?: string | number;
  orderId?: string | number;
  productId?: string | number;
  disputeId?: string | number;
  supportId?: string | number;
  inApp?: boolean;
}) {
  if (!isFirebaseConfigured) {
    return;
  }

  const displayTitle = formatNotificationTitle(params.type, params.title);
  const displayBody = formatNotificationBody(params.body);
  const pushTitle = formatPushTitle(params.type, params.title, displayTitle);
  const pushBody = formatPushBody(params.type, params.body);

  if (params.inApp !== false) {
    const nextId = await getNextNumericId('notifications', 'numeric_id', 0);
    await setDocument('notifications', nextId, {
      numeric_id: nextId,
      id: `notif-${nextId}`,
      user_id: params.userId,
      title: displayTitle,
      body: displayBody,
      type: params.type,
      time: new Date().toISOString(),
      unread: true,
      target_type: params.targetType ?? '',
      target_id: params.targetId ? String(params.targetId) : '',
      target_route: params.targetRoute ?? '',
      thread_id: params.threadId ? String(params.threadId) : '',
      order_id: params.orderId ? String(params.orderId) : '',
      product_id: params.productId ? String(params.productId) : '',
      dispute_id: params.disputeId ? String(params.disputeId) : '',
      support_id: params.supportId ? String(params.supportId) : '',
    });
  }

  try {
    const users = await getCollection<Record<string, unknown>>('users');
    const targetUser = users.find((user) => String(user.user_id) === String(params.userId));
    const targetToken = String(targetUser?.expo_push_token ?? '');
    if (!targetToken) {
      console.warn(`No Expo push token saved for user ${params.userId}. Open the app on a real device and allow notifications.`);
      return;
    }
    await sendExpoPushNotification({
      to: targetToken,
      title: pushTitle,
      body: pushBody,
      data: {
        type: params.type,
        userId: params.userId,
        targetType: params.targetType ?? '',
        targetId: params.targetId ? String(params.targetId) : '',
        targetRoute: params.targetRoute ?? '',
        threadId: params.threadId ? String(params.threadId) : '',
        orderId: params.orderId ? String(params.orderId) : '',
        productId: params.productId ? String(params.productId) : '',
        disputeId: params.disputeId ? String(params.disputeId) : '',
        supportId: params.supportId ? String(params.supportId) : '',
      },
    });
  } catch (error) {
    // In-app notifications should still be saved when push delivery is unavailable.
    console.warn('Expo push notification failed:', error instanceof Error ? error.message : error);
  }
}

function formatNotificationTitle(type: AppNotification['type'], title: string) {
  const basePrefix: Record<AppNotification['type'], string> = {
    payment: 'Payment Update',
    delivery: 'Delivery Update',
    review: 'Review Reminder',
    system: 'System Notice',
    chat: 'Chat',
  };

  if (
    title.toLowerCase().startsWith('umt shop notice') ||
    title.toLowerCase().startsWith('support notice') ||
    title.toLowerCase().startsWith('system notice') ||
    title.toLowerCase().startsWith('chat') ||
    title.includes(':')
  ) {
    return title;
  }

  if (type === 'system') {
    const normalizedTitle = title.toLowerCase();
    const supportLike = ['support', 'ticket', 'agent', 'customer support'].some((keyword) =>
      normalizedTitle.includes(keyword)
    );
    const announcementLike = ['broadcast', 'announcement', 'notice'].some((keyword) =>
      normalizedTitle.includes(keyword)
    );
    const prefix = supportLike
      ? 'Support Notice'
      : announcementLike
        ? 'UMT Shop Notice'
        : basePrefix.system;
    return `${prefix}: ${title}`;
  }

  return `${basePrefix[type]}: ${title}`;
}

function formatNotificationBody(body: string) {
  const trimmed = body.trim();
  if (!trimmed) {
    return 'Please open UMT Shop for the latest update.';
  }
  return trimmed.endsWith('.') ? trimmed : `${trimmed}.`;
}

function stripNotificationPrefix(title: string) {
  return title
    .replace(/^(Payment Update|Delivery Update|Review Reminder|System Notice|Support Notice|UMT Shop Notice|Chat):\s*/i, '')
    .trim();
}

function formatPushTitle(type: AppNotification['type'], rawTitle: string, displayTitle: string) {
  const title = stripNotificationPrefix(rawTitle || displayTitle);
  const lowerTitle = title.toLowerCase();

  if (type === 'chat') {
    if (lowerTitle.includes('sent') || lowerTitle.includes('message')) {
      return title;
    }
    return `${title} sent a message`;
  }

  if (type === 'payment') {
    if (lowerTitle.includes('refund')) return 'Refund update';
    if (lowerTitle.includes('escrow')) return 'Escrow update';
    if (lowerTitle.includes('successful') || lowerTitle.includes('paid')) return 'Payment confirmed';
    if (lowerTitle.includes('cancel')) return 'Payment cancelled';
    return 'Payment update';
  }

  if (type === 'delivery') {
    if (lowerTitle.includes('shipped')) return 'Parcel shipped';
    if (lowerTitle.includes('delivered')) return 'Delivery confirmed';
    if (lowerTitle.includes('packed')) return 'Order packed';
    return 'Delivery update';
  }

  if (type === 'review') {
    return 'Review your purchase';
  }

  if (lowerTitle.includes('support')) {
    return 'Support update';
  }
  if (lowerTitle.includes('dispute')) {
    return 'Dispute update';
  }

  return title || 'UMT Shop update';
}

function formatPushBody(type: AppNotification['type'], body: string) {
  const cleaned = formatNotificationBody(body)
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return 'Open UMT Shop to view the latest update.';
  }

  const shortened = cleaned.length > 110 ? `${cleaned.slice(0, 107).trim()}...` : cleaned;
  if (type === 'chat') {
    return shortened;
  }
  if (type === 'payment') {
    return `${shortened} View details in Wallet or My Orders.`;
  }
  if (type === 'delivery') {
    return `${shortened} Track the progress in My Orders.`;
  }
  if (type === 'review') {
    return `${shortened} Your feedback helps the UMT community.`;
  }
  return shortened;
}
