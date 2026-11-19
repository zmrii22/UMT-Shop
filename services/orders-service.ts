import * as Linking from 'expo-linking';
import type { ShippingAddress } from '@/data/mock-addresses';
import { getCollection, getNextNumericId, isFirebaseConfigured, setDocument, updateDocument } from '@/lib/firebase';
import { createNotification } from '@/services/notifications-service';
import { getAcceptedOfferPriceMapForBuyer } from '@/services/offer-service';
import { confirmToyyibPayPayment, createToyyibPaySession, openPaymentUrl } from '@/services/payment-service';
import { getProductById, updateProductMetrics } from '@/services/products-service';
import { listReviewIdsForUser } from '@/services/reviews-service';
import type { Payment } from '@/types/payment';
import type { Order, OrderStatus, OrderTimelineStep } from '@/types/order';
import type { AppUser } from '@/types/user';
import type { CartItem } from '@/store/cart-store';

type CheckoutPayload = {
  user: AppUser;
  items: CartItem[];
  totalAmount: number;
  shippingAddress?: ShippingAddress | null;
  shippingMethod?: 'delivery' | 'meetup';
  meetupSpot?: string;
};

const localOrders = new Map<string, Order[]>();
const ORDER_FLOW: OrderStatus[] = ['Pending', 'Paid', 'Packed', 'Shipped', 'Delivered'];
const PAYMENT_TIMEOUT_MS = 15 * 60 * 1000;
const BUYER_PROTECTION_DAYS = 3;

function buildTimeline(status: OrderStatus): OrderTimelineStep[] {
  if (status === 'Cancelled') {
    return ORDER_FLOW.map((step, index) => ({
      key: step,
      label: step,
      done: index === 0,
    }));
  }

  if (status === 'Refund') {
    const refundFlow: OrderStatus[] = [...ORDER_FLOW, 'Refund'];
    return refundFlow.map((step) => ({
      key: step,
      label: step === 'Refund' ? 'Refunded' : step,
      done: step === 'Refund',
    }));
  }

  const currentIndex = ORDER_FLOW.indexOf(status);
  return ORDER_FLOW.map((step, index) => ({
    key: step,
    label: step,
    done: index <= currentIndex,
  }));
}

function normalizeStatus(rawStatus: string): OrderStatus {
  if (ORDER_FLOW.includes(rawStatus as OrderStatus) || rawStatus === 'Cancelled' || rawStatus === 'Refund') {
    return rawStatus as OrderStatus;
  }

  return 'Pending';
}

function isExpiredPendingOrder(order: Record<string, unknown>) {
  if (String(order.order_status ?? '') !== 'Pending') {
    return false;
  }

  const createdAt = new Date(String(order.order_date ?? '')).getTime();
  return Number.isFinite(createdAt) && Date.now() - createdAt > PAYMENT_TIMEOUT_MS;
}

async function restoreOrderInventory(orderId: number) {
  if (!isFirebaseConfigured) {
    return;
  }

  const [orderItems, products] = await Promise.all([
    getCollection<Record<string, unknown>>('orderItems'),
    getCollection<Record<string, unknown>>('products'),
  ]);

  const itemsForOrder = orderItems.filter((item) => Number(item.order_id) === Number(orderId));
  await Promise.all(
    itemsForOrder.map(async (item) => {
      const product = products.find((entry) => Number(entry.product_id) === Number(item.product_id));
      if (!product) {
        return;
      }
      const restoredStock = Math.max(Number(product.stock ?? 0) + Number(item.quantity ?? 0), 0);
      await updateProductMetrics(String(item.product_id), {
        stock: restoredStock,
        status: restoredStock > 0 ? 'active' : 'sold',
      });
    })
  );
}

async function autoCancelExpiredPendingOrders(orders: Record<string, unknown>[]) {
  const expiredOrders = orders.filter(isExpiredPendingOrder);
  await Promise.all(
    expiredOrders.map(async (order) => {
      await updateDocument('orders', String(order.order_id), {
        order_status: 'Cancelled',
        cancelled_reason: 'Payment not completed within 15 minutes.',
      });
      await restoreOrderInventory(Number(order.order_id));
    })
  );
}

function buyerProtectionUntil(orderDate: string, status: OrderStatus) {
  if (status !== 'Delivered') {
    return '';
  }

  const deliveredTime = new Date(orderDate).getTime();
  if (!Number.isFinite(deliveredTime)) {
    return '';
  }

  return new Date(deliveredTime + BUYER_PROTECTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

function buildOrderRecord(
  orderId: number,
  userId: string,
  items: CartItem[],
  totalAmount: number,
  shippingMethod: 'delivery' | 'meetup',
  meetupSpot?: string,
  offeredPriceMap?: Record<string, number>
): Order {
  const status: OrderStatus = 'Pending';

  return {
    $id: String(orderId),
    order_id: orderId,
    userId,
    buyer_id: Number(userId),
    orderDate: new Date().toISOString(),
    totalAmount,
    status,
    itemList: items.map((item) => ({
      productId: item.product.product_id,
      sellerId: item.product.seller_id,
      name: item.product.name,
      imageUrl: item.product.imageUrl,
      price:
        offeredPriceMap && Number.isFinite(Number(offeredPriceMap[item.product.$id]))
          ? Number(offeredPriceMap[item.product.$id])
          : item.product.price,
      quantity: item.quantity,
    })),
    paymentMethod: 'ToyyibPay FPX / Card',
    shippingMethod,
    meetupSpot: meetupSpot ?? '',
    timeline: buildTimeline(status),
    reviewSubmitted: false,
  };
}

export async function checkout({
  user,
  items,
  totalAmount,
  shippingAddress,
  shippingMethod = 'delivery',
  meetupSpot,
}: CheckoutPayload) {
  if (!items.length) {
    throw new Error('Your cart is empty.');
  }

  const liveValidatedItems: CartItem[] = [];
  for (const item of items) {
    const latestProduct = await getProductById(item.product.$id);
    if (!latestProduct) {
      throw new Error(`${item.product.name} is no longer available.`);
    }
    if (latestProduct.status === 'sold' || latestProduct.stock <= 0) {
      throw new Error(`${latestProduct.name} is sold out.`);
    }
    if (item.quantity > latestProduct.stock) {
      throw new Error(`${latestProduct.name} does not have enough stock.`);
    }
    liveValidatedItems.push({ ...item, product: latestProduct });
  }

  if (liveValidatedItems.some((item) => String(item.product.seller_id) === String(user.user_id))) {
    throw new Error('You cannot checkout your own product listing.');
  }

  if (liveValidatedItems.some((item) => item.product.status === 'sold' || item.product.stock <= 0)) {
    throw new Error('One of the selected items is already sold out.');
  }

  if (shippingMethod === 'delivery' && (!shippingAddress?.name.trim() || !shippingAddress?.phone.trim() || !shippingAddress?.line1.trim())) {
    throw new Error('Shipping address is incomplete. Please complete recipient name, phone, and address.');
  }

  if (shippingMethod === 'meetup' && !meetupSpot?.trim()) {
    throw new Error('Please choose a meetup spot for pickup exchange.');
  }

  const orderId = isFirebaseConfigured ? await getNextNumericId('orders', 'order_id', 2000) : Date.now();
  const acceptedOfferMap = await getAcceptedOfferPriceMapForBuyer({
    buyerId: user.user_id,
    productIds: liveValidatedItems.map((item) => item.product.$id),
  });
  const payableTotal = liveValidatedItems.reduce((sum, item) => {
    const offeredPrice = Number(acceptedOfferMap[item.product.$id] ?? 0);
    const unitPrice =
      Number.isFinite(offeredPrice) && offeredPrice > 0
        ? Math.min(item.product.price, offeredPrice)
        : item.product.price;
    return sum + unitPrice * item.quantity;
  }, 0);
  const order = buildOrderRecord(
    orderId,
    user.user_id,
    liveValidatedItems,
    payableTotal || totalAmount,
    shippingMethod,
    meetupSpot,
    acceptedOfferMap
  );

  if (isFirebaseConfigured) {
    await setDocument('orders', orderId, {
      order_id: order.order_id,
      buyer_id: order.buyer_id,
      order_date: order.orderDate,
      order_status: order.status,
      shipping_method: shippingMethod,
      meetup_spot: meetupSpot ?? '',
      payment_method: order.paymentMethod,
    });

    for (const [index, item] of order.itemList.entries()) {
      const orderItemId = await getNextNumericId('orderItems', 'order_item_id', index);
      await setDocument('orderItems', orderItemId, {
        order_item_id: orderItemId,
        order_id: order.order_id,
        product_id: item.productId,
        quantity: item.quantity,
      });

      const product = await getProductById(String(item.productId));
      const nextStock = Math.max((product?.stock ?? 1) - item.quantity, 0);
      await updateProductMetrics(String(item.productId), {
        stock: nextStock,
        status: nextStock <= 0 ? 'sold' : 'active',
      });
    }

    if (shippingMethod === 'delivery' && shippingAddress) {
      await setDocument('orderShipping', orderId, {
        order_id: order.order_id,
        buyer_id: order.buyer_id,
        address_label: shippingAddress.label,
        recipient_name: shippingAddress.name,
        phone: shippingAddress.phone,
        line1: shippingAddress.line1,
        line2: shippingAddress.line2,
        city: shippingAddress.city,
        state: shippingAddress.state,
        postal_code: shippingAddress.postalCode,
        country: shippingAddress.country,
        landmark: shippingAddress.landmark,
        note: shippingAddress.note,
      });
    }
  } else {
    const existingOrders = localOrders.get(user.$id) ?? [];
    localOrders.set(user.$id, [order, ...existingOrders]);
  }

  const payment = await createToyyibPaySession({
    orderId: String(orderId),
    totalAmount: order.totalAmount,
    buyerName: shippingAddress?.name || user.full_name || user.name,
    buyerEmail: user.email,
    buyerPhone: shippingAddress?.phone || user.phone_number,
  });

  if (isFirebaseConfigured) {
    const paymentId = await getNextNumericId('payments', 'payment_id', 3000);
    const paymentRecord: Payment = {
      payment_id: paymentId,
      order_id: order.order_id,
      bill_code: payment.billCode ?? `bill${paymentId}`,
      transaction_id: `transaction${paymentId}`,
      payment_method: 'FPX/Card',
      escrow_status: 'Held by Admin',
      amount: Number(order.totalAmount),
      payment_timestamp: new Date().toISOString(),
    };

    await setDocument('payments', paymentId, paymentRecord);

    await createNotification({
      userId: user.user_id,
      title: 'Payment session created',
      body: `Your ToyyibPay checkout for order #${order.order_id} is ready. Complete payment to confirm the order.`,
      type: 'payment',
      targetType: 'order',
      targetId: order.order_id,
      targetRoute: '/account/orders',
      orderId: order.order_id,
    });
  }

  const browserResult = await openPaymentUrl(payment.paymentUrl, payment.returnUrl);
  return { ...payment, browserResultType: browserResult?.type };
}

export async function listSellerOrders(sellerId: string): Promise<Order[]> {
  const orders = await listAllOrders();
  return orders
    .filter((order) => order.itemList.some((item) => String(item.sellerId) === String(sellerId)))
    .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
}

export async function countSellerSuccessfulOrders(sellerId: string): Promise<number> {
  if (!isFirebaseConfigured) {
    const sellerOrders = await listSellerOrders(sellerId);
    return sellerOrders.filter((order) => order.status === 'Delivered').length;
  }

  const [orderItems, products, payments] = await Promise.all([
    getCollection<Record<string, unknown>>('orderItems'),
    getCollection<Record<string, unknown>>('products'),
    getCollection<Record<string, unknown>>('payments'),
  ]);

  const sellerProductIds = new Set(
    products
      .filter((product) => String(product.seller_id) === String(sellerId))
      .map((product) => String(product.product_id))
  );
  const releasedOrderIds = new Set(
    payments
      .filter((payment) => String(payment.escrow_status ?? '').toLowerCase() === 'released to seller')
      .map((payment) => String(payment.order_id))
  );
  const successfulSellerOrderIds = new Set(
    orderItems
      .filter(
        (item) =>
          sellerProductIds.has(String(item.product_id)) &&
          releasedOrderIds.has(String(item.order_id))
      )
      .map((item) => String(item.order_id))
  );

  return successfulSellerOrderIds.size;
}

async function listAllOrders(): Promise<Order[]> {
  if (isFirebaseConfigured) {
    const [orders, orderItems, products, payments] = await Promise.all([
      getCollection<Record<string, unknown>>('orders'),
      getCollection<Record<string, unknown>>('orderItems'),
      getCollection<Record<string, unknown>>('products'),
      getCollection<Record<string, unknown>>('payments'),
    ]);
    await autoCancelExpiredPendingOrders(orders);

    return orders.map((order) => {
      const orderId = Number(order.order_id);
      const status = normalizeStatus(String(order.order_status ?? 'Pending'));
      const itemList = orderItems
        .filter((item) => Number(item.order_id) === orderId)
        .map((item) => {
          const product = products.find((record) => Number(record.product_id) === Number(item.product_id));

          return {
            productId: Number(item.product_id),
            sellerId: Number(product?.seller_id ?? 0),
            name: String(product?.title ?? 'Product'),
            imageUrl: String(
              Array.isArray(product?.images)
                ? product?.images?.[0] ?? ''
                : String(product?.images ?? '').split(',')[0]?.trim() ?? ''
            ),
            price: Number(product?.price ?? 0),
            quantity: Number(item.quantity ?? 1),
          };
        });
      const payment = payments.find((entry) => Number(entry.order_id) === orderId);

      return {
        $id: String(orderId),
        order_id: orderId,
        userId: String(order.buyer_id),
        buyer_id: Number(order.buyer_id),
        orderDate: String(order.order_date ?? ''),
        totalAmount: itemList.reduce((sum, item) => sum + item.price * item.quantity, 0),
        status,
        itemList,
        paymentMethod: String(payment?.payment_method ?? order.payment_method ?? 'ToyyibPay'),
        cancelReason: String(order.cancelled_reason ?? ''),
        shippingMethod: (String(order.shipping_method ?? 'delivery') as 'delivery' | 'meetup'),
        meetupSpot: String(order.meetup_spot ?? ''),
        trackingNumber: String(order.tracking_number ?? ''),
        courierName: String(order.courier_name ?? ''),
        packedAt: String(order.packed_at ?? ''),
        shippedAt: String(order.shipped_at ?? ''),
        deliveredAt: String(order.buyer_confirmed_at ?? ''),
        buyerProtectionUntil: buyerProtectionUntil(String(order.order_date ?? ''), status),
        timeline: buildTimeline(status),
        reviewSubmitted: false,
      } satisfies Order;
    });
  }

  return Array.from(localOrders.values()).flat();
}

export async function updateSellerOrder(params: {
  orderId: number;
  nextStatus: OrderStatus;
  trackingNumber?: string;
  courierName?: string;
  buyerId: string;
}) {
  if (!isFirebaseConfigured) {
    return;
  }

  if (params.nextStatus === 'Delivered') {
    throw new Error('Only the buyer can mark an order as Delivered.');
  }

  const statusTimestamp = new Date().toISOString();
  await updateDocument('orders', params.orderId, {
    order_status: params.nextStatus,
    tracking_number: params.trackingNumber ?? '',
    courier_name: params.courierName ?? '',
    packed_at: params.nextStatus === 'Packed' ? statusTimestamp : undefined,
    shipped_at: params.nextStatus === 'Shipped' ? statusTimestamp : undefined,
  });

  await createNotification({
    userId: params.buyerId,
    title: `Order ${params.nextStatus}`,
    body:
      params.nextStatus === 'Shipped' && params.trackingNumber
        ? `Order #${params.orderId} is shipped. Tracking number: ${params.trackingNumber}`
        : `Order #${params.orderId} is now ${params.nextStatus.toLowerCase()}.`,
    type: 'delivery',
    targetType: 'order',
    targetId: params.orderId,
    targetRoute: '/account/orders',
    orderId: params.orderId,
  });
}

export async function confirmBuyerDelivery(orderId: number, buyerId: string) {
  if (!isFirebaseConfigured) {
    return;
  }

  const [orders, orderItems, products] = await Promise.all([
    getCollection<Record<string, unknown>>('orders'),
    getCollection<Record<string, unknown>>('orderItems'),
    getCollection<Record<string, unknown>>('products'),
  ]);
  const order = orders.find((entry) => Number(entry.order_id) === Number(orderId));

  if (!order || String(order.buyer_id) !== String(buyerId)) {
    throw new Error('You can only confirm delivery for your own order.');
  }

  await updateDocument('orders', orderId, {
    order_status: 'Delivered',
    buyer_confirmed_at: new Date().toISOString(),
  });

  const sellerIds = new Set(
    orderItems
      .filter((item) => Number(item.order_id) === Number(orderId))
      .map((item) => products.find((product) => Number(product.product_id) === Number(item.product_id)))
      .filter(Boolean)
      .map((product) => String(product?.seller_id))
  );

  await Promise.all(
    Array.from(sellerIds).map((sellerId) =>
      createNotification({
        userId: sellerId,
        title: 'Buyer confirmed delivery',
        body: `Order #${orderId} has been confirmed as delivered by the buyer.`,
        type: 'delivery',
        targetType: 'order',
        targetId: orderId,
        targetRoute: '/seller/orders',
        orderId,
      })
    )
  );
}

export async function handlePaymentReturn(params: {
  orderId: string;
  statusId?: string;
  billCode?: string;
}) {
  if (!isFirebaseConfigured || !params.orderId) {
    return { success: false, message: 'Payment status is unavailable.' };
  }

  const orders = await getCollection<Record<string, unknown>>('orders');
  const order = orders.find((entry) => String(entry.order_id) === String(params.orderId));
  if (!order) {
    return { success: false, message: 'Order not found.' };
  }

  let nextStatus: OrderStatus = 'Pending';
  let message = 'Payment is pending or was cancelled.';

  if (params.billCode) {
    try {
      const confirmation = await confirmToyyibPayPayment(params.billCode);
      if (confirmation.externalReferenceNo && String(confirmation.externalReferenceNo) !== String(params.orderId)) {
        message = 'Payment confirmation does not match this order.';
      } else if (confirmation.paid) {
        nextStatus = 'Paid';
        message = 'Payment completed successfully.';
      } else if (confirmation.failed) {
        message = 'Payment was unsuccessful.';
      } else {
        message = 'Payment is still pending confirmation from ToyyibPay.';
      }
    } catch {
      message = 'Payment is still pending confirmation from ToyyibPay.';
    }
  } else if (params.statusId === '3') {
    message = 'Payment was unsuccessful or cancelled.';
  } else if (params.statusId === '2') {
    message = 'Payment is still pending confirmation from ToyyibPay.';
  } else {
    message = 'Payment was not completed. Please try again if you still want this item.';
  }

  await updateDocument('orders', params.orderId, {
    order_status: nextStatus,
  });

  await createNotification({
    userId: String(order.buyer_id),
    title: nextStatus === 'Paid' ? 'Payment successful' : 'Payment update',
    body:
      nextStatus === 'Paid'
        ? `Your payment for order #${params.orderId} was completed successfully.`
        : `Your payment for order #${params.orderId} is pending or was not completed.`,
    type: 'payment',
    targetType: 'order',
    targetId: params.orderId,
    targetRoute: '/account/orders',
    orderId: params.orderId,
  });

  return {
    success: nextStatus === 'Paid',
    message,
  };
}

export async function listMyOrders(userId: string): Promise<Order[]> {
  if (isFirebaseConfigured) {
    const [orders, orderItems, products, payments, reviewIds] = await Promise.all([
      getCollection<Record<string, unknown>>('orders'),
      getCollection<Record<string, unknown>>('orderItems'),
      getCollection<Record<string, unknown>>('products'),
      getCollection<Record<string, unknown>>('payments'),
      listReviewIdsForUser(userId),
    ]);
    await autoCancelExpiredPendingOrders(orders);

    return orders
      .filter((order) => Number(order.buyer_id) === Number(userId))
      .map((order) => {
        const orderId = Number(order.order_id);
        const status = normalizeStatus(String(order.order_status ?? 'Pending'));
        const itemList = orderItems
          .filter((item) => Number(item.order_id) === orderId)
          .map((item) => {
            const product = products.find((record) => Number(record.product_id) === Number(item.product_id));

            return {
              productId: Number(item.product_id),
              sellerId: Number(product?.seller_id ?? 0),
              name: String(product?.title ?? 'Product'),
              imageUrl: String(
                Array.isArray(product?.images)
                  ? product?.images?.[0] ?? ''
                  : String(product?.images ?? '').split(',')[0]?.trim() ?? ''
              ),
              price: Number(product?.price ?? 0),
              quantity: Number(item.quantity ?? 1),
            };
          });
        const payment = payments.find((entry) => Number(entry.order_id) === orderId);

        return {
          $id: String(orderId),
          order_id: orderId,
          userId: String(order.buyer_id),
          buyer_id: Number(order.buyer_id),
          orderDate: String(order.order_date ?? ''),
          totalAmount: itemList.reduce((sum, item) => sum + item.price * item.quantity, 0),
          status,
          itemList,
          paymentMethod: String(payment?.payment_method ?? order.payment_method ?? 'ToyyibPay'),
          billCode: String(payment?.bill_code ?? ''),
          cancelReason: String(order.cancelled_reason ?? ''),
          shippingMethod: (String(order.shipping_method ?? 'delivery') as 'delivery' | 'meetup'),
          meetupSpot: String(order.meetup_spot ?? ''),
          trackingNumber: String(order.tracking_number ?? ''),
          courierName: String(order.courier_name ?? ''),
          packedAt: String(order.packed_at ?? ''),
          shippedAt: String(order.shipped_at ?? ''),
          deliveredAt: String(order.buyer_confirmed_at ?? ''),
          buyerProtectionUntil: buyerProtectionUntil(String(order.order_date ?? ''), status),
          timeline: buildTimeline(status),
          reviewSubmitted: reviewIds.has(orderId),
        } satisfies Order;
      })
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  }

  return localOrders.get(userId)?.map((order) => ({ ...order, timeline: buildTimeline(order.status) })) ?? [];
}

export async function continuePendingPayment(orderId: number, buyerId: string) {
  if (!isFirebaseConfigured) {
    throw new Error('Payment continuation is unavailable in demo mode.');
  }

  const [orders, payments, orderItems, products, users] = await Promise.all([
    getCollection<Record<string, unknown>>('orders'),
    getCollection<Record<string, unknown>>('payments'),
    getCollection<Record<string, unknown>>('orderItems'),
    getCollection<Record<string, unknown>>('products'),
    getCollection<Record<string, unknown>>('users'),
  ]);
  const order = orders.find((entry) => Number(entry.order_id) === Number(orderId));
  if (!order || String(order.buyer_id) !== String(buyerId)) {
    throw new Error('Order not found for this account.');
  }
  if (String(order.order_status) !== 'Pending') {
    throw new Error('Only pending orders can continue payment.');
  }

  const payment = payments.find((entry) => Number(entry.order_id) === Number(orderId));
  const buyer = users.find((entry) => String(entry.user_id) === String(buyerId));
  const computedTotal = orderItems
    .filter((entry) => Number(entry.order_id) === Number(orderId))
    .reduce((sum, entry) => {
      const product = products.find((record) => Number(record.product_id) === Number(entry.product_id));
      return sum + Number(product?.price ?? 0) * Number(entry.quantity ?? 1);
    }, 0);
  const totalAmount = Number(payment?.amount ?? 0) > 0 ? Number(payment?.amount ?? 0) : computedTotal;

  const paymentSession = await createToyyibPaySession({
    orderId: String(orderId),
    totalAmount,
    buyerName: String(buyer?.full_name ?? buyer?.name ?? 'UMT Student'),
    buyerEmail: String(buyer?.email ?? `student${buyerId}@ocean.umt.edu.my`),
    buyerPhone: String(buyer?.phone_number ?? '0000000000'),
  });

  let paymentUrl = paymentSession.paymentUrl;
  let returnUrl = paymentSession.returnUrl || Linking.createURL(`/payment-success?order_id=${orderId}`);
  if (!paymentUrl) {
    const billCode = String(payment?.bill_code ?? '');
    paymentUrl = billCode ? `https://toyyibpay.com/${billCode}` : '';
    returnUrl = Linking.createURL(`/payment-success?order_id=${orderId}&billcode=${billCode}`);
  }

  if (!paymentUrl) {
    throw new Error('Unable to prepare payment session. Please checkout again.');
  }

  if (payment?.payment_id || payment?.firebase_key) {
    await updateDocument('payments', String(payment.payment_id ?? payment.firebase_key), {
      bill_code: paymentSession.billCode ?? String(payment?.bill_code ?? ''),
      payment_timestamp: new Date().toISOString(),
    });
  }

  const browserResult = await openPaymentUrl(paymentUrl, returnUrl);
  return {
    browserResultType: browserResult?.type,
    message: paymentSession.message || 'Redirecting to ToyyibPay...',
  };
}

export async function cancelPendingPayment(params: {
  orderId: number;
  buyerId: string;
  reason: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Payment cancellation is unavailable in demo mode.');
  }

  if (!params.reason.trim()) {
    throw new Error('Please provide a cancellation reason.');
  }

  const [orders, payments] = await Promise.all([
    getCollection<Record<string, unknown>>('orders'),
    getCollection<Record<string, unknown>>('payments'),
  ]);
  const order = orders.find((entry) => Number(entry.order_id) === Number(params.orderId));
  if (!order || String(order.buyer_id) !== String(params.buyerId)) {
    throw new Error('Order not found for this account.');
  }
  if (String(order.order_status) !== 'Pending') {
    throw new Error('Only pending orders can be cancelled.');
  }

  await updateDocument('orders', String(params.orderId), {
    order_status: 'Cancelled',
    cancelled_reason: params.reason.trim(),
    cancelled_at: new Date().toISOString(),
  });
  await restoreOrderInventory(params.orderId);

  const payment = payments.find((entry) => Number(entry.order_id) === Number(params.orderId));
  if (payment) {
    await updateDocument('payments', String(payment.payment_id ?? payment.firebase_key), {
      escrow_status: 'Cancelled',
      cancellation_reason: params.reason.trim(),
    });
  }

  await createNotification({
    userId: params.buyerId,
    title: 'Payment cancelled',
    body: `Order #${params.orderId} payment was cancelled.`,
    type: 'payment',
    targetType: 'order',
    targetId: params.orderId,
    targetRoute: '/account/orders',
    orderId: params.orderId,
  });
}
