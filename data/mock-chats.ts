import type { ChatMessage, ChatThread } from '@/types/chat';

export const mockThreads: ChatThread[] = [
  {
    id: 'thread-1',
    productId: '101',
    productName: 'Laptop',
    buyerId: '2',
    sellerId: '1',
    title: 'Laptop inquiry',
    lastMessage: 'Can meet near the library tonight?',
    lastMessageAt: '10:30 AM',
    unreadCount: 2,
    unreadForUserId: '1',
  },
  {
    id: 'thread-2',
    productId: '105',
    productName: 'Smartphone',
    buyerId: '3',
    sellerId: '5',
    title: 'Smartphone condition',
    lastMessage: 'Battery health still above 90%.',
    lastMessageAt: 'Yesterday',
    unreadCount: 0,
    unreadForUserId: '',
  },
];

export const mockMessages: ChatMessage[] = [
  {
    id: 'msg-1',
    threadId: 'thread-1',
    senderId: '1',
    text: 'Hi, yes the laptop is still available.',
    createdAt: '2026-04-24T09:00:00.000Z',
    readAt: '2026-04-24T09:02:00.000Z',
  },
  {
    id: 'msg-2',
    threadId: 'thread-1',
    senderId: '2',
    text: 'Can meet near the library tonight?',
    createdAt: '2026-04-24T10:30:00.000Z',
    readAt: '',
  },
];
