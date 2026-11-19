export type OrderStatus = 'Pending' | 'Paid' | 'Packed' | 'Shipped' | 'Delivered' | 'Cancelled' | 'Refund';

export type OrderTimelineStep = {
  key: OrderStatus;
  label: string;
  done: boolean;
};

export type OrderItem = {
  productId: number;
  sellerId?: number;
  name: string;
  imageUrl?: string;
  price: number;
  quantity: number;
};

export type Order = {
  $id: string;
  order_id: number;
  userId: string;
  buyer_id: number;
  orderDate: string;
  totalAmount: number;
  status: OrderStatus;
  itemList: OrderItem[];
  paymentMethod?: string;
  billCode?: string;
  cancelReason?: string;
  shippingMethod?: 'delivery' | 'meetup';
  meetupSpot?: string;
  trackingNumber?: string;
  courierName?: string;
  packedAt?: string;
  shippedAt?: string;
  deliveredAt?: string;
  buyerProtectionUntil?: string;
  reviewSubmitted?: boolean;
  timeline: OrderTimelineStep[];
};
