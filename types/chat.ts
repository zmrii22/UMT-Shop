export type ChatThread = {
  id: string;
  productId: string;
  productName?: string;
  buyerId: string;
  sellerId: string;
  participantIds?: string[];
  threadType?: 'direct' | 'group' | 'dispute' | 'support';
  title: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  unreadForUserId?: string;
};

export type ChatMessage = {
  id: string;
  threadId: string;
  senderId: string;
  text: string;
  imageUrl?: string;
  productId?: string;
  productName?: string;
  productPrice?: number;
  productImageUrl?: string;
  createdAt: string;
  readAt?: string;
};
