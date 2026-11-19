import { deleteDocument, getCollection, getNextNumericId, setDocument, updateDocument } from '@/lib/firebase';
import { findOrCreateGroupThread, sendMessage } from '@/services/chat-service';
import { createNotification } from '@/services/notifications-service';
import { listDisputes, listSupportTickets, listWithdrawals, updateDispute, updateSupportTicket, updateWithdrawal } from '@/services/support-service';
import type { OrderStatus } from '@/types/order';
import type { ProductStatus } from '@/types/product';

export async function getAdminDashboardData() {
  const [users, products, orders, orderItems, payments, disputes, withdrawals, tickets, notifications, adminApplications, productReports, userReports, auditLogs] = await Promise.all([
    getCollection<Record<string, unknown>>('users'),
    getCollection<Record<string, unknown>>('products'),
    getCollection<Record<string, unknown>>('orders'),
    getCollection<Record<string, unknown>>('orderItems'),
    getCollection<Record<string, unknown>>('payments'),
    listDisputes(),
    listWithdrawals(),
    listSupportTickets(),
    getCollection<Record<string, unknown>>('notifications'),
    getCollection<Record<string, unknown>>('adminApplications'),
    getCollection<Record<string, unknown>>('productReports'),
    getCollection<Record<string, unknown>>('userReports'),
    getCollection<Record<string, unknown>>('adminAuditLogs'),
  ]);

  const openProductReports = productReports.filter((report) => String(report.status ?? 'open') !== 'checked');
  const openUserReports = userReports.filter((report) => String(report.status ?? 'open') !== 'checked');
  const openSupportTickets = tickets.filter((ticket) => !['resolved', 'checked'].includes(String(ticket.status ?? 'open')));
  const paidOrders = orders.filter((order) => ['Paid', 'Packed', 'Shipped', 'Delivered'].includes(String(order.order_status)));
  const revenue = paidOrders.reduce((sum, order) => {
    const orderId = Number(order.order_id);
    const payment = payments.find((entry) => Number(entry.order_id) === orderId);
    return sum + Number(payment?.amount ?? 0);
  }, 0);

  return {
    users,
    products,
    orders,
    orderItems,
    payments,
    disputes,
    withdrawals,
    tickets,
    notifications,
    adminApplications,
    productReports,
    userReports,
    auditLogs,
    metrics: {
      totalUsers: users.length,
      totalProducts: products.length,
      totalOrders: orders.length,
      paidOrders: paidOrders.length,
      openDisputes: disputes.filter((dispute) => String(dispute.status) === 'open').length,
      pendingWithdrawals: withdrawals.filter((withdrawal) => String(withdrawal.status) === 'pending').length,
      revenue,
      openReports: openProductReports.length + openUserReports.length + openSupportTickets.length,
    },
  };
}

export async function addAdminAuditLog(action: string, target: string, adminId = 'predefined-admin') {
  const id = await getNextNumericId('adminAuditLogs', 'audit_id', 10000);
  await setDocument('adminAuditLogs', id, {
    audit_id: id,
    admin_id: adminId,
    action,
    target,
    created_at: new Date().toISOString(),
  });
}

export async function updateAdminApplication(applicationId: string | number, patch: Record<string, unknown>) {
  await updateDocument('adminApplications', applicationId, patch);
  await addAdminAuditLog('update_admin_application', String(applicationId));
}

export async function approveAdminApplication(application: Record<string, unknown>) {
  await updateAdminApplication(String(application.application_id), {
    status: 'approved',
    reviewed_at: new Date().toISOString(),
  });
  await updateUserAdmin(String(application.user_id), { role: 'admin' });
  await createNotification({
    userId: String(application.user_id),
    title: 'Admin access approved',
    body: 'Your admin role request has been approved.',
    type: 'system',
  });
}

export async function rejectAdminApplication(application: Record<string, unknown>) {
  await updateAdminApplication(String(application.application_id), {
    status: 'rejected',
    reviewed_at: new Date().toISOString(),
  });
  await createNotification({
    userId: String(application.user_id),
    title: 'Admin access rejected',
    body: 'Your admin role request was rejected by the predefined admin.',
    type: 'system',
  });
}

export async function updateUserAdmin(userId: string | number, patch: Record<string, unknown>) {
  await updateDocument('users', userId, patch);
  await addAdminAuditLog('update_user', String(userId));
}

export async function deleteUserAdmin(userId: string | number) {
  await deleteDocument('users', userId);
  await addAdminAuditLog('delete_user', String(userId));
}

export async function updateReportAdmin(params: {
  reportType: 'product' | 'user' | 'support';
  reportId: string | number;
  status: 'open' | 'checked' | 'under_review' | 'resolved' | 'dismissed';
}) {
  if (params.reportType === 'support') {
    await updateSupportTicket(params.reportId, {
      status: ['checked', 'resolved', 'dismissed'].includes(params.status) ? 'resolved' : params.status === 'under_review' ? 'in_review' : 'open',
      reviewed_at: ['checked', 'resolved', 'dismissed'].includes(params.status) ? new Date().toISOString() : '',
    });
    await addAdminAuditLog(`mark_support_report_${params.status}`, String(params.reportId));
    return;
  }

  await updateDocument(params.reportType === 'product' ? 'productReports' : 'userReports', params.reportId, {
    status: params.status,
    reviewed_at: ['checked', 'resolved', 'dismissed'].includes(params.status) ? new Date().toISOString() : '',
  });
  await addAdminAuditLog(`mark_${params.reportType}_report_${params.status}`, String(params.reportId));
}

export async function updateReportInternalNoteAdmin(params: {
  reportType: 'product' | 'user' | 'support';
  reportId: string | number;
  note: string;
}) {
  const patch = {
    internal_note: params.note,
    internal_note_updated_at: new Date().toISOString(),
  };

  if (params.reportType === 'support') {
    await updateSupportTicket(params.reportId, patch);
  } else {
    await updateDocument(params.reportType === 'product' ? 'productReports' : 'userReports', params.reportId, patch);
  }

  await addAdminAuditLog(`note_${params.reportType}_report`, String(params.reportId));
}

export async function attachReportThreadAdmin(params: {
  reportType: 'product' | 'user' | 'support';
  reportId: string | number;
  threadId: string;
}) {
  if (params.reportType === 'support') {
    await updateSupportTicket(params.reportId, { thread_id: params.threadId });
  } else {
    await updateDocument(params.reportType === 'product' ? 'productReports' : 'userReports', params.reportId, {
      thread_id: params.threadId,
    });
  }

  await addAdminAuditLog(`attach_${params.reportType}_report_thread`, String(params.reportId));
}

export async function updateProductAdmin(productId: string | number, patch: Partial<{
  status: ProductStatus | 'removed' | 'pending_review';
  title: string;
  price: number;
  description: string;
}>) {
  await updateDocument('products', productId, patch);
  await addAdminAuditLog('update_product', String(productId));
}

export async function removeProductAdmin(productId: string | number) {
  await deleteDocument('products', productId);
  await addAdminAuditLog('remove_product', String(productId));
}

export async function updateOrderAdmin(orderId: string | number, patch: Partial<{
  order_status: OrderStatus | 'Cancelled' | 'Refund';
  tracking_number: string;
  escrow_status: string;
  tracking_status: string;
  delivery_flag: string;
  admin_override_note: string;
  admin_confirmed_at: string;
}>) {
  const { escrow_status: escrowStatus, ...orderPatch } = patch;
  const orders = await getCollection<Record<string, unknown>>('orders');
  const order = orders.find((entry) => String(entry.order_id) === String(orderId));

  if (Object.keys(orderPatch).length) {
    await updateDocument('orders', orderId, orderPatch);
  }

  if (escrowStatus) {
    const payments = await getCollection<Record<string, unknown>>('payments');
    const payment = payments.find((entry) => String(entry.order_id) === String(orderId));
    if (payment) {
      await updateDocument('payments', String(payment.payment_id ?? payment.firebase_key), { escrow_status: escrowStatus });
    }

    if (escrowStatus === 'Refunded to Buyer') {
      await updateDocument('orders', orderId, { order_status: 'Refund' });
      if (order) {
        await createNotification({
          userId: String(order.buyer_id ?? ''),
          title: 'Refund completed',
          body: `Order #${String(order.order_id)} has been refunded and credited to your available balance.`,
          type: 'payment',
          targetType: 'wallet',
          targetId: String(order.order_id),
          targetRoute: '/account/wallet',
          orderId: String(order.order_id),
        });
      }
    }

    if (escrowStatus === 'Released to Seller' && order) {
      const orderItems = await getCollection<Record<string, unknown>>('orderItems');
      const products = await getCollection<Record<string, unknown>>('products');
      const sellerIds = Array.from(
        new Set(
          orderItems
            .filter((item) => String(item.order_id) === String(orderId))
            .map((item) => {
              const product = products.find((entry) => String(entry.product_id) === String(item.product_id));
              return String(product?.seller_id ?? '');
            })
            .filter(Boolean)
        )
      );

      await Promise.all(
        sellerIds.map((sellerId) =>
          createNotification({
            userId: sellerId,
            title: 'Escrow released',
            body: `Order #${String(order.order_id)} payment has been released to your seller wallet balance.`,
            type: 'payment',
            targetType: 'wallet',
            targetId: String(order.order_id),
            targetRoute: '/account/wallet',
            orderId: String(order.order_id),
          })
        )
      );
    }
  }
  await addAdminAuditLog('update_order', String(orderId));
}

export async function resolveDisputeAdmin(params: {
  disputeId: string | number;
  userId: string;
  outcome: 'full_refund' | 'partial_refund' | 'release_to_seller' | 'rejected';
  note: string;
}) {
  await updateDispute(params.disputeId, {
    status: params.outcome === 'rejected' ? 'rejected' : 'resolved',
    resolution: params.outcome,
    admin_note: params.note,
    resolved_at: new Date().toISOString(),
  });

  await createNotification({
    userId: params.userId,
    title: 'Dispute updated',
    body: `Admin resolution: ${params.outcome.replace(/_/g, ' ')}.`,
    type: 'payment',
    targetType: 'dispute',
    targetId: params.disputeId,
    targetRoute: '/account/disputes-history',
    disputeId: params.disputeId,
  });
  await addAdminAuditLog('resolve_dispute', String(params.disputeId));
}

export async function updateDisputeStatusAdmin(params: {
  disputeId: string | number;
  userId: string;
  status: 'open' | 'under_review';
  note: string;
  extraPatch?: Record<string, unknown>;
}) {
  await updateDispute(params.disputeId, {
    status: params.status,
    admin_note: params.note,
    reviewed_at: new Date().toISOString(),
    ...params.extraPatch,
  });

  await createNotification({
    userId: params.userId,
    title: 'Dispute review updated',
    body: params.note,
    type: 'payment',
    targetType: 'dispute',
    targetId: params.disputeId,
    targetRoute: '/account/disputes-history',
    disputeId: params.disputeId,
  });
  await addAdminAuditLog('update_dispute_status', String(params.disputeId));
}

export async function markDisputeResolvedAdmin(params: {
  disputeId: string | number;
  buyerId: string;
  sellerId?: string;
  note?: string;
}) {
  await updateDispute(params.disputeId, {
    status: 'resolved',
    resolution: params.note?.trim() || 'Resolved by admin',
    resolved_at: new Date().toISOString(),
  });

  await createNotification({
    userId: params.buyerId,
    title: 'Dispute resolved',
    body: `Dispute #${String(params.disputeId)} has been marked as resolved.`,
    type: 'system',
    targetType: 'dispute',
    targetId: params.disputeId,
    targetRoute: '/account/disputes-history',
    disputeId: params.disputeId,
  });
  if (params.sellerId) {
    await createNotification({
      userId: params.sellerId,
      title: 'Dispute resolved',
      body: `Dispute #${String(params.disputeId)} has been marked as resolved.`,
      type: 'system',
      targetType: 'dispute',
      targetId: params.disputeId,
      targetRoute: '/account/disputes-history',
      disputeId: params.disputeId,
    });
  }
  await addAdminAuditLog('resolve_dispute', String(params.disputeId));
}

export async function ensureDisputeGroupChat(params: {
  disputeId: string | number;
  buyerId: string;
  sellerId: string;
  openerAdminId: string;
  note?: string;
}) {
  const thread = await findOrCreateGroupThread({
    groupKey: `dispute-${String(params.disputeId)}`,
    participantIds: Array.from(new Set([params.buyerId, params.sellerId, params.openerAdminId].filter(Boolean))),
    title: `Dispute #${String(params.disputeId)} chat`,
    productId: `dispute-${String(params.disputeId)}`,
    productName: `Dispute #${String(params.disputeId)}`,
    threadType: 'dispute',
  });

  await updateDispute(params.disputeId, {
    thread_id: thread.id,
  });

  if (params.note?.trim()) {
    await sendMessage(thread.id, params.openerAdminId, params.note.trim());
  }

  await addAdminAuditLog('open_dispute_group_chat', String(params.disputeId));
  return thread;
}

export async function updateWithdrawalAdmin(params: {
  withdrawalId: string | number;
  sellerId: string;
  status: 'approved' | 'rejected' | 'paid';
  amount?: number;
  reason?: string;
  evidenceUrl?: string;
}) {
  const patch: Record<string, unknown> = {
    status: params.status,
    updated_at: new Date().toISOString(),
  };

  if (params.reason) {
    patch.admin_reason = params.reason;
  }

  if (params.status === 'approved' || params.status === 'paid') {
    patch.processed_at = new Date().toISOString();
  }
  if (params.evidenceUrl) {
    patch.evidence_url = params.evidenceUrl;
  }

  await updateWithdrawal(params.withdrawalId, patch);

  if (params.status === 'approved' || params.status === 'paid') {
    const payoutId = await getNextNumericId('payoutTransactions', 'payout_id', 9000);
    await setDocument('payoutTransactions', payoutId, {
      payout_id: payoutId,
      withdrawal_id: params.withdrawalId,
      seller_id: params.sellerId,
      amount: Number(params.amount ?? 0),
      status: params.status === 'paid' ? 'paid' : 'approved_manual_transfer',
      evidence_url: params.evidenceUrl ?? '',
      created_at: new Date().toISOString(),
    });
  }

  await createNotification({
    userId: params.sellerId,
    title: 'Withdrawal update',
    body: `Your withdrawal request is now ${params.status}.`,
    type: 'payment',
    targetType: 'wallet',
    targetId: params.withdrawalId,
    targetRoute: '/account/wallet',
  });
  await addAdminAuditLog('update_withdrawal', String(params.withdrawalId));
}

export async function sendBroadcastNotification(title: string, body: string) {
  const users = await getCollection<Record<string, unknown>>('users');
  const formattedTitle = title.toLowerCase().startsWith('umt shop notice:')
    ? title
    : `UMT Shop Notice: ${title}`;
  await Promise.all(
    users.map((user) =>
      createNotification({
        userId: String(user.user_id),
        title: formattedTitle,
        body,
        type: 'system',
        targetType: 'announcement',
        targetRoute: '/notifications',
      })
    )
  );
  await addAdminAuditLog('broadcast_notification', title);
}
