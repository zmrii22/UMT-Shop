export type Review = {
  review_id: number;
  order_id: number;
  product_id?: number;
  reviewer_id: number;
  reviewer_name?: string;
  reviewer_profile_picture?: string;
  reviewee_id: number;
  rating: number;
  comment: string;
};
