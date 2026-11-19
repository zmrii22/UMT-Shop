import { getCollection, getNextNumericId, isFirebaseConfigured, setDocument, updateDocument } from '@/lib/firebase';
import { createNotification } from '@/services/notifications-service';
import type { Offer, OfferStatus } from '@/types/offer';

function mapOffer(record: Record<string, unknown>): Offer {
  return {
    $id: String(record.offer_id ?? record.firebase_key ?? ''),
    offer_id: Number(record.offer_id ?? 0),
    product_id: Number(record.product_id ?? 0),
    buyer_id: Number(record.buyer_id ?? 0),
    seller_id: Number(record.seller_id ?? 0),
    offered_price: Number(record.offered_price ?? 0),
    counter_price: Number(record.counter_price ?? 0) || undefined,
    final_price: Number(record.final_price ?? 0) || undefined,
    note: String(record.note ?? ''),
    seller_note: String(record.seller_note ?? ''),
    status: (String(record.status ?? 'pending') as OfferStatus),
    created_at: String(record.created_at ?? ''),
    updated_at: String(record.updated_at ?? ''),
  };
}

export async function listOffersForBuyer(buyerId: string, productId?: string) {
  if (!isFirebaseConfigured) {
    return [] as Offer[];
  }

  const offers = await getCollection<Record<string, unknown>>('offers');
  return offers
    .map(mapOffer)
    .filter((offer) => String(offer.buyer_id) === String(buyerId))
    .filter((offer) => !productId || String(offer.product_id) === String(productId))
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at));
}

export async function listOffersForSeller(sellerId: string, productId?: string) {
  if (!isFirebaseConfigured) {
    return [] as Offer[];
  }

  const offers = await getCollection<Record<string, unknown>>('offers');
  return offers
    .map(mapOffer)
    .filter((offer) => String(offer.seller_id) === String(sellerId))
    .filter((offer) => !productId || String(offer.product_id) === String(productId))
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at));
}

export async function createOffer(params: {
  productId: string;
  buyerId: string;
  sellerId: string;
  offeredPrice: number;
  note?: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Offer is unavailable in demo mode.');
  }
  if (!Number.isFinite(params.offeredPrice) || params.offeredPrice <= 0) {
    throw new Error('Offer amount must be greater than 0.');
  }

  const now = new Date().toISOString();
  const nextId = await getNextNumericId('offers', 'offer_id', 5000);
  await setDocument('offers', nextId, {
    offer_id: nextId,
    product_id: Number(params.productId),
    buyer_id: Number(params.buyerId),
    seller_id: Number(params.sellerId),
    offered_price: Number(params.offeredPrice),
    counter_price: 0,
    final_price: 0,
    note: params.note?.trim() ?? '',
    seller_note: '',
    status: 'pending',
    created_at: now,
    updated_at: now,
  });

  await createNotification({
    userId: params.sellerId,
    title: 'New offer received',
    body: `A buyer sent an offer for product #${params.productId}.`,
    type: 'system',
    targetType: 'product',
    targetId: params.productId,
    targetRoute: `/product/${params.productId}`,
    productId: params.productId,
  });

  return nextId;
}

export async function respondToOfferAsSeller(params: {
  offerId: number;
  sellerId: string;
  action: 'accept' | 'reject' | 'counter';
  counterPrice?: number;
  sellerNote?: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Offer response is unavailable in demo mode.');
  }

  const offers = await getCollection<Record<string, unknown>>('offers');
  const offer = offers.map(mapOffer).find((entry) => Number(entry.offer_id) === Number(params.offerId));
  if (!offer || String(offer.seller_id) !== String(params.sellerId)) {
    throw new Error('Offer not found for this seller.');
  }
  if (offer.status === 'accepted' || offer.status === 'rejected' || offer.status === 'cancelled') {
    throw new Error('Offer is already finalized.');
  }

  const now = new Date().toISOString();
  if (params.action === 'accept') {
    const finalPrice = Number(offer.counter_price ?? offer.offered_price);
    await updateDocument('offers', params.offerId, {
      status: 'accepted',
      final_price: finalPrice,
      seller_note: params.sellerNote?.trim() ?? offer.seller_note ?? '',
      updated_at: now,
    });
    await createNotification({
      userId: String(offer.buyer_id),
      title: 'Offer accepted',
      body: `Your offer for product #${offer.product_id} was accepted at RM ${finalPrice.toFixed(2)}.`,
      type: 'system',
      targetType: 'product',
      targetId: offer.product_id,
      targetRoute: `/product/${offer.product_id}`,
      productId: offer.product_id,
    });
    return;
  }

  if (params.action === 'reject') {
    await updateDocument('offers', params.offerId, {
      status: 'rejected',
      seller_note: params.sellerNote?.trim() ?? offer.seller_note ?? '',
      updated_at: now,
    });
    await createNotification({
      userId: String(offer.buyer_id),
      title: 'Offer rejected',
      body: `Your offer for product #${offer.product_id} was rejected by seller.`,
      type: 'system',
      targetType: 'product',
      targetId: offer.product_id,
      targetRoute: `/product/${offer.product_id}`,
      productId: offer.product_id,
    });
    return;
  }

  if (!Number.isFinite(Number(params.counterPrice)) || Number(params.counterPrice ?? 0) <= 0) {
    throw new Error('Counter offer must be greater than 0.');
  }
  await updateDocument('offers', params.offerId, {
    status: 'countered',
    counter_price: Number(params.counterPrice),
    seller_note: params.sellerNote?.trim() ?? offer.seller_note ?? '',
    updated_at: now,
  });
  await createNotification({
    userId: String(offer.buyer_id),
    title: 'Counter offer received',
    body: `Seller sent a counter offer for product #${offer.product_id}: RM ${Number(params.counterPrice).toFixed(2)}.`,
    type: 'system',
    targetType: 'product',
    targetId: offer.product_id,
    targetRoute: `/product/${offer.product_id}`,
    productId: offer.product_id,
  });
}

export async function acceptCounterOfferAsBuyer(params: {
  offerId: number;
  buyerId: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Offer acceptance is unavailable in demo mode.');
  }

  const offers = await getCollection<Record<string, unknown>>('offers');
  const offer = offers.map(mapOffer).find((entry) => Number(entry.offer_id) === Number(params.offerId));
  if (!offer || String(offer.buyer_id) !== String(params.buyerId)) {
    throw new Error('Offer not found for this buyer.');
  }
  if (offer.status !== 'countered') {
    throw new Error('Only countered offers can be accepted by buyer.');
  }

  const finalPrice = Number(offer.counter_price ?? offer.offered_price);
  await updateDocument('offers', params.offerId, {
    status: 'accepted',
    final_price: finalPrice,
    updated_at: new Date().toISOString(),
  });
  await createNotification({
    userId: String(offer.seller_id),
    title: 'Counter offer accepted',
    body: `Buyer accepted your counter offer for product #${offer.product_id}.`,
    type: 'system',
    targetType: 'product',
    targetId: offer.product_id,
    targetRoute: `/product/${offer.product_id}`,
    productId: offer.product_id,
  });
}

export async function getAcceptedOfferPriceMapForBuyer(params: {
  buyerId: string;
  productIds: string[];
}) {
  if (!isFirebaseConfigured || !params.productIds.length) {
    return {} as Record<string, number>;
  }

  const targetProductIds = new Set(params.productIds.map((id) => String(id)));
  const offers = await listOffersForBuyer(params.buyerId);
  const accepted = offers
    .filter((offer) => offer.status === 'accepted')
    .filter((offer) => targetProductIds.has(String(offer.product_id)))
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at));

  return accepted.reduce<Record<string, number>>((acc, offer) => {
    const productId = String(offer.product_id);
    if (acc[productId]) {
      return acc;
    }
    const effectivePrice = Number(offer.final_price ?? offer.counter_price ?? offer.offered_price);
    if (Number.isFinite(effectivePrice) && effectivePrice > 0) {
      acc[productId] = effectivePrice;
    }
    return acc;
  }, {});
}
