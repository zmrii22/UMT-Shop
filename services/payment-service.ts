import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

export type PaymentSession = {
  billCode?: string;
  paymentUrl: string;
  returnUrl: string;
  message: string;
  browserResultType?: string;
};

type CreateToyyibPaySessionInput = {
  orderId: string;
  totalAmount: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
};

function sanitizeText(input: string, maxLength: number) {
  return input
    .replace(/[^a-zA-Z0-9 _-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export async function createToyyibPaySession({
  orderId,
  totalAmount,
  buyerName,
  buyerEmail,
  buyerPhone,
}: CreateToyyibPaySessionInput): Promise<PaymentSession> {
  const endpoint = process.env.EXPO_PUBLIC_TOYYIBPAY_CREATE_BILL_URL ?? 'https://toyyibpay.com/index.php/api/createBill';
  const categoryCode = process.env.EXPO_PUBLIC_TOYYIBPAY_CATEGORY_CODE;
  const userSecretKey = process.env.EXPO_PUBLIC_TOYYIBPAY_SECRET_KEY;

  if (!endpoint || !categoryCode || !userSecretKey) {
    return {
      paymentUrl: '',
      returnUrl: '',
      message: `Order ${orderId} was saved as pending. Add ToyyibPay secret key and category code to enable payment.`,
    };
  }

  const billName = sanitizeText(`UMT Shop Order ${orderId}`, 30);
  const billDescription = sanitizeText(`Campus order payment ${orderId}`, 100);
  const returnUrl = Linking.createURL(`/payment-success?order_id=${orderId}`);
  const callbackUrl = process.env.EXPO_PUBLIC_TOYYIBPAY_CALLBACK_URL ?? returnUrl;
  const formData = new URLSearchParams({
    userSecretKey,
    categoryCode,
    billName,
    billDescription,
    billPriceSetting: '1',
    billPayorInfo: '1',
    billAmount: String(Math.round(totalAmount * 100)),
    billReturnUrl: returnUrl,
    billCallbackUrl: callbackUrl,
    billPaymentChannel: '2',
    billChargeToCustomer: '0',
    billTo: sanitizeText(buyerName, 60) || 'UMT Student',
    billEmail: buyerEmail,
    billPhone: buyerPhone || '0000000000',
    billExternalReferenceNo: orderId,
    billContentEmail: sanitizeText(`UMT Shop payment for order ${orderId}`, 1000),
    billExpiryDays: '1',
  });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formData.toString(),
  });

  if (!response.ok) {
    throw new Error('Unable to create a ToyyibPay payment bill.');
  }

  const rawBody = await response.text();
  let parsedBody: Array<{ BillCode?: string }> = [];

  try {
    parsedBody = JSON.parse(rawBody) as Array<{ BillCode?: string }>;
  } catch {
    const matchedBillCode = rawBody.match(/"BillCode"\s*:\s*"([^"]+)"/i)?.[1];

    if (matchedBillCode) {
      parsedBody = [{ BillCode: matchedBillCode }];
    } else {
      throw new Error(`ToyyibPay returned an unexpected response: ${rawBody.slice(0, 120)}`);
    }
  }

  const billCode = parsedBody[0]?.BillCode;

  if (!billCode) {
    throw new Error('ToyyibPay did not return a bill code.');
  }

  return {
    billCode,
    paymentUrl: `https://toyyibpay.com/${billCode}`,
    returnUrl,
    message: 'Redirecting to ToyyibPay to finish your payment with FPX or card.',
  };
}

export async function openPaymentUrl(paymentUrl: string, returnUrl?: string) {
  if (!paymentUrl) {
    return { type: 'cancel' };
  }

  if (returnUrl) {
    return WebBrowser.openAuthSessionAsync(paymentUrl, returnUrl);
  }

  return WebBrowser.openBrowserAsync(paymentUrl);
}

export async function confirmToyyibPayPayment(billCode: string) {
  const response = await fetch('https://toyyibpay.com/index.php/api/getBillTransactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ billCode }).toString(),
  });

  if (!response.ok) {
    throw new Error('Unable to confirm payment with ToyyibPay.');
  }

  const rawBody = await response.text();
  const transactions = JSON.parse(rawBody) as Array<Record<string, string>>;
  const transaction = transactions[0];

  return {
    status: String(transaction?.billpaymentStatus ?? ''),
    paid: String(transaction?.billpaymentStatus ?? '') === '1',
    pending: ['2', '4'].includes(String(transaction?.billpaymentStatus ?? '')),
    failed: String(transaction?.billpaymentStatus ?? '') === '3',
    externalReferenceNo: String(transaction?.billExternalReferenceNo ?? ''),
    amount: String(transaction?.billpaymentAmount ?? ''),
  };
}
