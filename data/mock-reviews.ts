import type { Review } from '@/types/review';

export const mockReviews: Review[] = [
  {
    review_id: 4001,
    order_id: 2001,
    reviewer_id: 2,
    reviewee_id: 1,
    rating: 5,
    comment: 'Fast response, item was as described',
  },
  {
    review_id: 4002,
    order_id: 2002,
    reviewer_id: 3,
    reviewee_id: 2,
    rating: 4,
    comment: 'Great condition, fast delivery',
  },
  {
    review_id: 4003,
    order_id: 2003,
    reviewer_id: 1,
    reviewee_id: 3,
    rating: 5,
    comment: 'Excellent transaction, highly recommend',
  },
];
