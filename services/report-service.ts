import { getCollection, getNextNumericId, isFirebaseConfigured, setDocument } from '@/lib/firebase';

export async function reportProduct(params: {
  productId: string;
  reporterId: string;
  reason: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const existingReports = await getCollection<Record<string, unknown>>('productReports');
  const alreadyReported = existingReports.some(
    (report) =>
      String(report.product_id) === String(params.productId) &&
      String(report.reporter_id) === String(params.reporterId)
  );
  if (alreadyReported) {
    throw new Error('You already reported this product. Admin will review the existing case.');
  }

  const reportId = await getNextNumericId('productReports', 'report_id', 9000);
  await setDocument('productReports', reportId, {
    report_id: reportId,
    product_id: params.productId,
    reporter_id: params.reporterId,
    reason: params.reason,
    status: 'open',
    created_at: new Date().toISOString(),
  });
}

export async function reportUser(params: {
  reportedUserId: string;
  reporterId: string;
  reason: string;
  threadId?: string;
}) {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase database URL is not configured.');
  }

  const reportId = await getNextNumericId('userReports', 'report_id', 9500);
  await setDocument('userReports', reportId, {
    report_id: reportId,
    reported_user_id: params.reportedUserId,
    reporter_id: params.reporterId,
    thread_id: params.threadId ?? '',
    reason: params.reason,
    status: 'open',
    created_at: new Date().toISOString(),
  });
}

export type ReportHistoryItem = {
  id: string;
  type: 'product' | 'user';
  title: string;
  target: string;
  reason: string;
  status: string;
  createdAt: string;
  imageUrl: string;
};

export async function listReportsByUser(reporterId: string): Promise<ReportHistoryItem[]> {
  if (!isFirebaseConfigured) {
    return [];
  }

  const [productReports, userReports, products, users] = await Promise.all([
    getCollection<Record<string, unknown>>('productReports'),
    getCollection<Record<string, unknown>>('userReports'),
    getCollection<Record<string, unknown>>('products'),
    getCollection<Record<string, unknown>>('users'),
  ]);

  const productHistory = productReports
    .filter((report) => String(report.reporter_id) === String(reporterId))
    .map((report) => {
      const product = products.find(
        (entry) =>
          String(entry.product_id) === String(report.product_id) ||
          String(entry.firebase_key) === String(report.product_id)
      );
      return {
        id: String(report.report_id ?? report.firebase_key ?? ''),
        type: 'product' as const,
        title: String(product?.title ?? product?.name ?? `Product #${String(report.product_id ?? '')}`),
        target: String(report.product_id ?? ''),
        reason: String(report.reason ?? 'No reason provided'),
        status: String(report.status ?? 'open'),
        createdAt: String(report.created_at ?? ''),
        imageUrl: getReportProductImage(product),
      };
    });

  const userHistory = userReports
    .filter((report) => String(report.reporter_id) === String(reporterId))
    .map((report) => {
      const reportedUser = users.find((entry) => String(entry.user_id) === String(report.reported_user_id));
      return {
        id: String(report.report_id ?? report.firebase_key ?? ''),
        type: 'user' as const,
        title: String(reportedUser?.full_name ?? reportedUser?.name ?? `User #${String(report.reported_user_id ?? '')}`),
        target: String(report.reported_user_id ?? ''),
        reason: String(report.reason ?? 'No reason provided'),
        status: String(report.status ?? 'open'),
        createdAt: String(report.created_at ?? ''),
        imageUrl: String(reportedUser?.profile_picture ?? ''),
      };
    });

  return [...productHistory, ...userHistory].sort((a, b) => {
    const bTime = new Date(b.createdAt).getTime();
    const aTime = new Date(a.createdAt).getTime();
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });
}

function getReportProductImage(product?: Record<string, unknown>) {
  const raw = product?.images ?? product?.imageUrl ?? product?.image_url;
  if (Array.isArray(raw)) {
    return String(raw[0] ?? '');
  }
  if (typeof raw === 'string') {
    return raw.split(',').map((item) => item.trim()).filter(Boolean)[0] ?? '';
  }
  return '';
}
