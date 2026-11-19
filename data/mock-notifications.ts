export type AppNotification = {
  id: string;
  numericId?: number;
  userId?: string;
  title: string;
  body: string;
  type: 'payment' | 'delivery' | 'review' | 'system' | 'chat';
  time: string;
  unread: boolean;
  targetType?: 'chat' | 'order' | 'product' | 'dispute' | 'support' | 'wallet' | 'reviews' | 'announcement';
  targetId?: string;
  targetRoute?: string;
  threadId?: string;
  orderId?: string;
  productId?: string;
  disputeId?: string;
  supportId?: string;
};

export const mockNotifications: AppNotification[] = [
  {
    id: 'notif-1',
    userId: '2',
    title: 'Payment received',
    body: 'Your order #2005 was paid successfully and is now waiting for seller confirmation.',
    type: 'payment',
    time: '5 min ago',
    unread: true,
  },
  {
    id: 'notif-2',
    userId: '2',
    title: 'Package shipped',
    body: 'Laptop order #2001 has been shipped. Tracking updates will appear here.',
    type: 'delivery',
    time: '1 hour ago',
    unread: true,
  },
  {
    id: 'notif-3',
    userId: '2',
    title: 'Leave a review',
    body: 'Your last purchase was delivered. Share a quick review for the seller.',
    type: 'review',
    time: 'Yesterday',
    unread: false,
  },
  {
    id: 'notif-4',
    userId: '2',
    title: 'Listing performance',
    body: 'Your smartphone listing has 24 views today. Try updating the photos for better reach.',
    type: 'system',
    time: '2 days ago',
    unread: false,
  },
];
