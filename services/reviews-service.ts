import { mockReviews } from '@/data/mock-reviews';
import { getCollection, getNextNumericId, isFirebaseConfigured, setDocument } from '@/lib/firebase';
import type { Review } from '@/types/review';

function mapReview(record: Record<string, unknown>): Review {
  return {
    review_id: Number(record.review_id),
    order_id: Number(record.order_id),
    product_id: Number(record.product_id ?? 0) || undefined,
    reviewer_id: Number(record.reviewer_id),
    reviewer_name: String(record.reviewer_name ?? ''),
    reviewer_profile_picture: String(record.reviewer_profile_picture ?? ''),
    reviewee_id: Number(record.reviewee_id),
    rating: Number(record.rating),
    comment: String(record.comment ?? ''),
  };
}

async function enrichReviewsWithOrderData(reviews: Review[]) {
  if (!isFirebaseConfigured || !reviews.length) {
    return reviews;
  }

  const [users, orderItems] = await Promise.all([
    getCollection<Record<string, unknown>>('users'),
    getCollection<Record<string, unknown>>('orderItems'),
  ]);

  return reviews.map((review) => {
    const reviewer = users.find((entry) => Number(entry.user_id) === Number(review.reviewer_id));
    const orderItem = orderItems.find((entry) => Number(entry.order_id) === Number(review.order_id));

    return {
      ...review,
      product_id: (review.product_id ?? Number(orderItem?.product_id ?? 0)) || undefined,
      reviewer_name: review.reviewer_name || String(reviewer?.full_name ?? ''),
      reviewer_profile_picture: review.reviewer_profile_picture || String(reviewer?.profile_picture ?? ''),
    };
  });
}

export async function listReviewsByReviewer(userId: string): Promise<Review[]> {
  if (!isFirebaseConfigured) {
    return mockReviews.filter((review) => String(review.reviewer_id) === String(userId));
  }

  try {
    const reviews = await getCollection<Record<string, unknown>>('reviews');
    const mapped = reviews
      .filter((review) => String(review.reviewer_id ?? '') === String(userId))
      .map(mapReview);
    return enrichReviewsWithOrderData(mapped);
  } catch {
    return mockReviews.filter((review) => String(review.reviewer_id) === String(userId));
  }
}

export async function listReviewsForSeller(userId: string): Promise<Review[]> {
  if (!isFirebaseConfigured) {
    return mockReviews.filter((review) => String(review.reviewee_id) === String(userId));
  }

  try {
    const reviews = await getCollection<Record<string, unknown>>('reviews');
    const mapped = reviews
      .filter((review) => String(review.reviewee_id ?? '') === String(userId))
      .map(mapReview);
    return enrichReviewsWithOrderData(mapped);
  } catch {
    return mockReviews.filter((review) => String(review.reviewee_id) === String(userId));
  }
}

export async function listReviewsForProduct(productId: string): Promise<Review[]> {
  if (!isFirebaseConfigured) {
    return mockReviews.filter((review) => String((review as Review).product_id ?? '') === String(productId));
  }

  try {
    const reviews = await getCollection<Record<string, unknown>>('reviews');
    const mapped = reviews.map(mapReview);
    const enriched = await enrichReviewsWithOrderData(mapped);
    return enriched.filter((review) => String(review.product_id ?? '') === String(productId));
  } catch {
    return [];
  }
}

export async function listReviewIdsForUser(userId: string): Promise<Set<number>> {
  const reviews = await listReviewsByReviewer(userId);
  return new Set(reviews.map((review) => review.order_id));
}

export async function submitReview(params: {
  orderId: number;
  productId: number;
  reviewerId: string;
  reviewerName?: string;
  reviewerProfilePicture?: string;
  revieweeId: string;
  rating: number;
  comment: string;
}) {
  if (!params.comment.trim()) {
    throw new Error('Please add a review comment.');
  }

  if (params.rating < 1 || params.rating > 5) {
    throw new Error('Rating must be between 1 and 5.');
  }

  const reviewId = isFirebaseConfigured ? await getNextNumericId('reviews', 'review_id', 4000) : Date.now();
  const payload = {
    review_id: reviewId,
    order_id: params.orderId,
    product_id: params.productId || 0,
    reviewer_id: Number(params.reviewerId),
    reviewer_name: params.reviewerName ?? '',
    reviewer_profile_picture: params.reviewerProfilePicture ?? '',
    reviewee_id: Number(params.revieweeId),
    rating: params.rating,
    comment: params.comment.trim(),
  };

  if (isFirebaseConfigured) {
    await setDocument('reviews', reviewId, payload);
  }

  return payload;
}
