export type Payment = {
  payment_id: number;
  order_id: number;
  bill_code: string;
  transaction_id: string;
  payment_method: string;
  escrow_status: string;
  amount?: number;
  payment_timestamp: string;
};
