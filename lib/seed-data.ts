import { ChatPreview, Order, Product } from '@/lib/types';

export const categories = ['All', 'Textbooks', 'Electronics', 'Dorm', 'Fashion', 'Sports'];

export const featuredProducts: Product[] = [
  {
    id: 'calc-1',
    title: 'Casio Scientific Calculator FX-570EX',
    price: 45,
    category: 'Textbooks',
    condition: 'Good',
    sellerName: 'Aina Ramli',
    sellerFaculty: 'Fisheries',
    location: 'Kolej Siswa 1',
    images: [
      'https://images.unsplash.com/photo-1587145820266-a5951ee6f620?auto=format&fit=crop&w=1200&q=80',
    ],
    description:
      'Well-kept calculator used for engineering mathematics. Buttons work perfectly and includes hard cover.',
    status: 'Available',
  },
  {
    id: 'desk-lamp',
    title: 'LED Study Lamp with USB Port',
    price: 35,
    category: 'Dorm',
    condition: 'Like New',
    sellerName: 'Hakim Zulkifli',
    sellerFaculty: 'Ocean Engineering',
    location: 'Kolej Siswa 2',
    images: [
      'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80',
    ],
    description:
      'Adjustable brightness lamp suitable for late-night study sessions. USB charging port still works well.',
    status: 'Available',
  },
  {
    id: 'headphones',
    title: 'Sony WH-CH520 Wireless Headphones',
    price: 120,
    category: 'Electronics',
    condition: 'Good',
    sellerName: 'Nur Iman',
    sellerFaculty: 'Informatics',
    location: 'Library Pickup Point',
    images: [
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1200&q=80',
    ],
    description:
      'Battery lasts about 30 hours. Great for lectures, editing work, and daily commuting around campus.',
    status: 'Reserved',
  },
  {
    id: 'microwave',
    title: 'Compact Microwave for Dorm Use',
    price: 180,
    category: 'Dorm',
    condition: 'Fair',
    sellerName: 'Syafiq Rahman',
    sellerFaculty: 'Marine Science',
    location: 'Kolej Siswa 3',
    images: [
      'https://images.unsplash.com/photo-1574269909862-7e1d70bb8078?auto=format&fit=crop&w=1200&q=80',
    ],
    description:
      'Still heats evenly and comes with the original tray. Minor scratches on top but no functional issues.',
    status: 'Available',
  },
];

export const inboxPreview: ChatPreview[] = [
  {
    id: 'chat-1',
    name: 'Aina Ramli',
    lastMessage: 'Can we meet at the library after 4 PM?',
    updatedAt: '10:24 AM',
    unread: 2,
  },
  {
    id: 'chat-2',
    name: 'Hakim Zulkifli',
    lastMessage: 'I have uploaded the parcel receipt for you.',
    updatedAt: 'Yesterday',
    unread: 0,
  },
];

export const orders: Order[] = [
  {
    id: 'order-1',
    productTitle: 'Sony WH-CH520 Wireless Headphones',
    buyerName: 'Sarah Lee',
    sellerName: 'Nur Iman',
    trackingNumber: 'TRK-UMT-240424',
    courier: 'Pos Laju',
    status: 'Shipped',
  },
  {
    id: 'order-2',
    productTitle: 'LED Study Lamp with USB Port',
    buyerName: 'Firdaus Hanif',
    sellerName: 'Hakim Zulkifli',
    trackingNumber: 'TRK-UMT-240411',
    courier: 'J&T Express',
    status: 'Delivered',
  },
];
