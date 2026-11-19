export type OfferStatus = 'pending' | 'accepted' | 'countered' | 'rejected' | 'cancelled';

export type Offer = {
  $id: string;
  offer_id: number;
  product_id: number;
  buyer_id: number;
  seller_id: number;
  offered_price: number;
  counter_price?: number;
  final_price?: number;
  note?: string;
  seller_note?: string;
  status: OfferStatus;
  created_at: string;
  updated_at: string;
};
