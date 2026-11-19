import { mockProducts } from '@/data/mock-products';
import { deleteDocument, getCollection, getNextNumericId, isFirebaseConfigured, setDocument, updateDocument } from '@/lib/firebase';
import { getCategoryLabel } from '@/lib/marketplace';
import type { Product, ProductStatus } from '@/types/product';

function mapProduct(record: Record<string, unknown>): Product {
  const rawImages = record.images;
  const imageUrls = Array.isArray(rawImages)
    ? rawImages.map((value) => String(value))
    : typeof rawImages === 'string'
      ? rawImages.split(',').map((value) => value.trim()).filter(Boolean)
      : [];
  const stock = Number(record.stock ?? 1);
  const rawStatus = String(record.status ?? (stock <= 0 ? 'sold' : 'active')) as ProductStatus;
  const status = rawStatus === 'reserved' && stock > 0 ? 'active' : rawStatus;

  return {
    $id: String(record.product_id),
    product_id: Number(record.product_id),
    seller_id: Number(record.seller_id),
    name: String(record.title ?? ''),
    price: Number(record.price),
    description: String(record.description ?? ''),
    imageUrl: imageUrls[0] ?? '',
    imageUrls,
    stock,
    categoryId: Number(record.category_id),
    condition: String(record.condition ?? ''),
    category: getCategoryLabel(Number(record.category_id)),
    status,
    meetupAvailable: Boolean(record.meetup_available),
    pickupSpot: String(record.pickup_spot ?? ''),
    views: Number(record.views ?? 0),
    saves: Number(record.saves ?? 0),
  };
}

export async function listProducts(): Promise<Product[]> {
  if (!isFirebaseConfigured) {
    return mockProducts;
  }

  try {
    const products = await getCollection<Record<string, unknown>>('products');
    return products.map(mapProduct);
  } catch {
    return mockProducts;
  }
}

export async function getProductById(id: string): Promise<Product | null> {
  const products = await listProducts();
  return products.find((product) => product.$id === id) ?? null;
}

export async function listProductsBySeller(userId: string): Promise<Product[]> {
  const products = await listProducts();
  return products.filter((product) => String(product.seller_id) === String(userId));
}

type ProductPayload = {
  sellerId: string;
  title: string;
  description: string;
  price: number;
  categoryId: number;
  condition: string;
  images: string[];
  stock?: number;
  status?: ProductStatus;
  meetupAvailable?: boolean;
  pickupSpot?: string;
};

function validateProductImages(images: string[]) {
  const cleanImages = images.map((image) => String(image).trim()).filter(Boolean);
  if (!cleanImages.length) {
    throw new Error('Please upload at least one product image before publishing.');
  }

  return cleanImages.slice(0, 5);
}

export async function createProduct(payload: ProductPayload) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const images = validateProductImages(payload.images);
  const productId = await getNextNumericId('products', 'product_id', 100);
  await setDocument('products', productId, {
    product_id: productId,
    seller_id: Number(payload.sellerId),
    title: payload.title,
    description: payload.description,
    price: payload.price,
    category_id: payload.categoryId,
    condition: payload.condition,
    images,
    stock: payload.stock ?? 1,
    status: payload.status ?? ((payload.stock ?? 1) > 0 ? 'active' : 'sold'),
    meetup_available: Boolean(payload.meetupAvailable),
    pickup_spot: payload.pickupSpot ?? '',
    views: 0,
    saves: 0,
  });

  return productId;
}

export async function updateProduct(productId: string, payload: ProductPayload) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const images = validateProductImages(payload.images);
  await setDocument('products', productId, {
    product_id: Number(productId),
    seller_id: Number(payload.sellerId),
    title: payload.title,
    description: payload.description,
    price: payload.price,
    category_id: payload.categoryId,
    condition: payload.condition,
    images,
    stock: payload.stock ?? 1,
    status: payload.status ?? ((payload.stock ?? 1) > 0 ? 'active' : 'sold'),
    meetup_available: Boolean(payload.meetupAvailable),
    pickup_spot: payload.pickupSpot ?? '',
  });
}

export async function updateProductMetrics(productId: string, patch: Partial<Pick<Product, 'views' | 'saves' | 'stock' | 'status'>>) {
  if (!isFirebaseConfigured) {
    return;
  }

  await updateDocument('products', productId, patch);
}

export async function removeProduct(productId: string) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  await deleteDocument('products', productId);
}
