import { deleteDocument, getCollection, getNextNumericId, isFirebaseConfigured, setDocument, updateDocument } from '@/lib/firebase';
import { findOrCreateGroupThread, findOrCreateThread, sendMessage } from '@/services/chat-service';

const ADMIN_USER_ID = '1';

export type SupportTicket = {
  id: string;
  userId: string;
  subject: string;
  category: string;
  message: string;
  status: 'open' | 'in_review' | 'resolved';
  createdAt: string;
};

export type Dispute = {
  id: string;
  orderId: number;
  userId: string;
  reason: string;
  details: string;
  status: 'open' | 'under_review' | 'resolved' | 'rejected';
  resolution?: string;
  createdAt: string;
};

export type WithdrawalRequest = {
  id: string;
  sellerId: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  createdAt: string;
};

export type WithdrawalAccount = {
  id: string;
  sellerId: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  createdAt: string;
  updatedAt: string;
};

export async function createSupportTicket(params: Omit<SupportTicket, 'id' | 'status' | 'createdAt'>) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const id = await getNextNumericId('supportTickets', 'ticket_id', 5000);
  const ticketPayload = {
    ticket_id: id,
    user_id: params.userId,
    subject: params.subject,
    category: params.category,
    message: params.message,
    status: 'open',
    created_at: new Date().toISOString(),
    thread_id: '',
  };
  await setDocument('supportTickets', id, ticketPayload);

  const thread = await findOrCreateThread({
    productId: `support-${id}`,
    buyerId: params.userId,
    sellerId: ADMIN_USER_ID,
    title: `Support: ${params.subject}`,
    threadType: 'support',
  });
  await updateDocument('supportTickets', id, { thread_id: thread.id });
  await sendMessage(thread.id, ADMIN_USER_ID, 'Hi, UMTShop support received your request. Share any extra details here and an admin can continue this chat.');
  return { id, threadId: thread.id };
}

export async function createDispute(params: Omit<Dispute, 'id' | 'status' | 'createdAt'>) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const id = await getNextNumericId('disputes', 'dispute_id', 6000);
  await setDocument('disputes', id, {
    dispute_id: id,
    order_id: params.orderId,
    user_id: params.userId,
    reason: params.reason,
    details: params.details,
    status: 'open',
    created_at: new Date().toISOString(),
    thread_id: '',
  });

  const [orders, orderItems, products] = await Promise.all([
    getCollection<Record<string, unknown>>('orders'),
    getCollection<Record<string, unknown>>('orderItems'),
    getCollection<Record<string, unknown>>('products'),
  ]);
  const order = orders.find((entry) => Number(entry.order_id) === Number(params.orderId));
  const buyerId = String(order?.buyer_id ?? params.userId);
  const sellerId =
    String(
      products.find((product) =>
        orderItems.some(
          (item) =>
            Number(item.order_id) === Number(params.orderId) &&
            Number(item.product_id) === Number(product.product_id)
        )
      )?.seller_id ?? ''
    ) || '';
  const participants = Array.from(new Set([buyerId, sellerId, ADMIN_USER_ID].filter(Boolean)));
  const thread = await findOrCreateGroupThread({
    groupKey: `dispute-${id}`,
    participantIds: participants,
    title: `Dispute #${id} - Order #${params.orderId}`,
    productId: `dispute-${id}`,
    productName: `Order #${params.orderId}`,
    threadType: 'dispute',
  });
  await updateDocument('disputes', id, {
    thread_id: thread.id,
    seller_id: Number(sellerId || 0),
  });
  const disputedProducts = orderItems
    .filter((item) => Number(item.order_id) === Number(params.orderId))
    .map((item) => {
      const product = products.find((entry) => Number(entry.product_id) === Number(item.product_id));
      return `${Number(item.quantity ?? 1)}x ${String(product?.title ?? `Product #${String(item.product_id)}`)}`;
    })
    .join(', ');
  await sendMessage(
    thread.id,
    ADMIN_USER_ID,
    `Dispute opened for Order #${params.orderId}. Reason: ${params.reason}. Items: ${disputedProducts || 'N/A'}. Please upload evidence photos or tracking screenshots in this group chat.`
  );
  return { id, threadId: thread.id };
}

export async function createWithdrawalRequest(params: Omit<WithdrawalRequest, 'id' | 'status' | 'createdAt'>) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const id = await getNextNumericId('withdrawals', 'withdrawal_id', 7000);
  await setDocument('withdrawals', id, {
    withdrawal_id: id,
    seller_id: params.sellerId,
    bank_name: params.bankName,
    account_name: params.accountName,
    account_number: params.accountNumber,
    amount: params.amount,
    status: 'pending',
    created_at: new Date().toISOString(),
  });
  return id;
}

export async function saveWithdrawalAccountTemplate(params: {
  sellerId: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const normalizedAccount = params.accountNumber.replace(/\s+/g, '');
  const templateId = `${params.sellerId}-${normalizedAccount}`;
  await setDocument('withdrawalAccounts', templateId, {
    account_id: templateId,
    seller_id: params.sellerId,
    bank_name: params.bankName,
    account_name: params.accountName,
    account_number: normalizedAccount,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  return templateId;
}

export async function listWithdrawalAccountTemplates(sellerId: string): Promise<WithdrawalAccount[]> {
  if (!isFirebaseConfigured) {
    return [];
  }

  const rows = await getCollection<Record<string, unknown>>('withdrawalAccounts');
  return rows
    .filter((row) => String(row.seller_id) === String(sellerId))
    .map((row) => ({
      id: String(row.account_id ?? row.firebase_key ?? ''),
      sellerId: String(row.seller_id ?? ''),
      bankName: String(row.bank_name ?? ''),
      accountName: String(row.account_name ?? ''),
      accountNumber: String(row.account_number ?? ''),
      createdAt: String(row.created_at ?? ''),
      updatedAt: String(row.updated_at ?? ''),
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function updateWithdrawalAccountTemplate(params: {
  accountId: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  await updateDocument('withdrawalAccounts', params.accountId, {
    bank_name: params.bankName,
    account_name: params.accountName,
    account_number: params.accountNumber.replace(/\s+/g, ''),
    updated_at: new Date().toISOString(),
  });
}

export async function deleteWithdrawalAccountTemplate(accountId: string) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  await deleteDocument('withdrawalAccounts', accountId);
}

export async function getSellerAvailableBalance(sellerId: string) {
  if (!isFirebaseConfigured) {
    return 0;
  }

  const [orders, orderItems, products, payments, withdrawals] = await Promise.all([
    getCollection<Record<string, unknown>>('orders'),
    getCollection<Record<string, unknown>>('orderItems'),
    getCollection<Record<string, unknown>>('products'),
    getCollection<Record<string, unknown>>('payments'),
    getCollection<Record<string, unknown>>('withdrawals'),
  ]);

  const sellerProductIds = new Set(
    products
      .filter((product) => String(product.seller_id) === String(sellerId))
      .map((product) => Number(product.product_id))
  );

  const releasedOrderIds = new Set(
    payments
      .filter((payment) => String(payment.escrow_status ?? '') === 'Released to Seller')
      .map((payment) => Number(payment.order_id))
  );

  const earned = orderItems.reduce((sum, item) => {
    const productId = Number(item.product_id);
    if (!sellerProductIds.has(productId) || !releasedOrderIds.has(Number(item.order_id))) {
      return sum;
    }

    const product = products.find((record) => Number(record.product_id) === productId);
    return sum + Number(product?.price ?? 0) * Number(item.quantity ?? 1);
  }, 0);

  const requested = withdrawals
    .filter((withdrawal) => String(withdrawal.seller_id) === String(sellerId) && ['approved', 'paid'].includes(String(withdrawal.status)))
    .reduce((sum, withdrawal) => sum + Number(withdrawal.amount ?? 0), 0);

  const buyerRefundCredits = payments
    .filter((payment) => String(payment.escrow_status ?? '') === 'Refunded to Buyer')
    .reduce((sum, payment) => {
      const order = orders.find((entry) => String(entry.order_id) === String(payment.order_id));
      if (!order || String(order.buyer_id) !== String(sellerId)) {
        return sum;
      }
      const amount = Number(payment.amount ?? payment.billpaymentAmount ?? 0);
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);

  return Math.max(earned + buyerRefundCredits - requested, 0);
}

export async function listSupportTickets() {
  return getCollection<Record<string, unknown>>('supportTickets');
}

export async function listDisputes() {
  return getCollection<Record<string, unknown>>('disputes');
}

export async function listWithdrawals() {
  return getCollection<Record<string, unknown>>('withdrawals');
}

export async function updateDispute(disputeId: string | number, patch: Record<string, unknown>) {
  await updateDocument('disputes', disputeId, patch);
}

export async function updateWithdrawal(withdrawalId: string | number, patch: Record<string, unknown>) {
  await updateDocument('withdrawals', withdrawalId, patch);
}

export async function updateSupportTicket(ticketId: string | number, patch: Record<string, unknown>) {
  await updateDocument('supportTickets', ticketId, patch);
}
