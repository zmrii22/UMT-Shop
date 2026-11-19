export type ProductStatus = 'active' | 'reserved' | 'sold';

export type Product = {
  $id: string;
  product_id: number;
  seller_id: number;
  name: string;
  price: number;
  description: string;
  imageUrl: string;
  imageUrls: string[];
  stock: number;
  categoryId: number;
  condition: string;
  category: string;
  status: ProductStatus;
  meetupAvailable: boolean;
  pickupSpot: string;
  views: number;
  saves: number;
};
