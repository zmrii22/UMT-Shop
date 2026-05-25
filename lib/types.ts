export type ProductCondition = 'Like New' | 'Good' | 'Fair';

export type Product = {
  id: string;
  title: string;
  price: number;
  category: string;
  condition: ProductCondition;
  sellerName: string;
  sellerFaculty: string;
  location: string;
  images: string[];
  description: string;
  status: 'Available' | 'Reserved' | 'Sold';
};

export type ChatPreview = {
  id: string;
  name: string;
  lastMessage: string;
  updatedAt: string;
  unread: number;
};

export type OrderStatus = 'Pending' | 'Paid' | 'Shipped' | 'Delivered';

export type Order = {
  id: string;
  productTitle: string;
  buyerName: string;
  sellerName: string;
  trackingNumber: string;
  courier: string;
  status: OrderStatus;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  verified: boolean;
};
