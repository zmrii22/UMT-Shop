import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ImageGalleryViewer } from '@/components/ui/image-gallery-viewer';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { uploadImagesToCloudinary } from '@/services/cloudinary-service';
import {
  approveAdminApplication,
  attachReportThreadAdmin,
  deleteUserAdmin,
  ensureDisputeGroupChat,
  getAdminDashboardData,
  markDisputeResolvedAdmin,
  rejectAdminApplication,
  removeProductAdmin,
  updateProductAdmin,
  updateOrderAdmin,
  updateReportAdmin,
  updateUserAdmin,
  updateWithdrawalAdmin,
} from '@/services/admin-service';
import { findOrCreateThread } from '@/services/chat-service';

type AdminData = Awaited<ReturnType<typeof getAdminDashboardData>>;
type SectionKey = 'users' | 'applications' | 'products' | 'reports' | 'orders' | 'disputes' | 'delivery' | 'withdrawals' | 'logs';
type ReportType = 'product' | 'user' | 'support';

const ADMIN_SUPPORT_USER_ID = '1';

const TITLES: Record<SectionKey, string> = {
  users: 'User Management',
  applications: 'Admin Applications',
  products: 'Product Moderation',
  reports: 'Reports',
  orders: 'Order Oversight',
  disputes: 'Disputes',
  delivery: 'Delivery Tracking',
  withdrawals: 'Withdrawals',
  logs: 'Audit Logs',
};

function idOf(record: Record<string, unknown>, key: string) {
  return String(record[key] ?? record.id ?? record.firebase_key ?? '');
}

function normalizeSection(section?: string): SectionKey {
  const value = String(section ?? 'users').toLowerCase();
  return value in TITLES ? (value as SectionKey) : 'users';
}

export default function AdminSectionScreen() {
  const { section, orderId } = useLocalSearchParams<{ section: string; orderId?: string }>();
  const { user } = useAuth();
  const activeSection = normalizeSection(section);
  const [data, setData] = useState<AdminData | null>(null);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const [reportTab, setReportTab] = useState<'unresolved' | 'resolved'>('unresolved');
  const [disputeTab, setDisputeTab] = useState<'unresolved' | 'resolved'>('unresolved');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [advancedOrderId, setAdvancedOrderId] = useState('');
  const [advancedDeliveryId, setAdvancedDeliveryId] = useState('');
  const [withdrawalEvidenceById, setWithdrawalEvidenceById] = useState<Record<string, string>>({});
  const [uploadingEvidenceId, setUploadingEvidenceId] = useState<string>('');
  const [withdrawalRejectReasonById, setWithdrawalRejectReasonById] = useState<Record<string, string>>({});

  const load = async () => {
    try {
      setData(await getAdminDashboardData());
    } catch {
      setData(null);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (activeSection === 'orders' && orderId) {
      setSearchTerm(String(orderId));
    }
  }, [activeSection, orderId]);

  const records = useMemo<Record<string, unknown>[]>(() => {
    if (!data) {
      return [];
    }

    if (activeSection === 'reports') {
      return sortRecordsLatest([
        ...data.productReports.map((record) => ({ ...record, report_type: 'product' })),
        ...data.userReports.map((record) => ({ ...record, report_type: 'user' })),
        ...data.tickets.map((record) => ({
          ...record,
          report_id: record.ticket_id,
          report_type: 'support',
          reporter_id: record.user_id,
          reason: `${String(record.subject ?? 'Support request')}: ${String(record.message ?? '')}`,
        })),
      ]);
    }

    const map: Record<Exclude<SectionKey, 'reports'>, Record<string, unknown>[]> = {
      users: data.users,
      applications: data.adminApplications,
      products: data.products,
      orders: data.orders.map((order) => {
        const payment = data.payments.find((entry) => String(entry.order_id) === String(order.order_id));
        return {
          ...order,
          admin_status: getOrderAdminStatus(order, payment),
        };
      }),
      disputes: data.disputes,
      delivery: data.orders
        .filter((order) => String(order.tracking_number ?? '') || ['Shipped', 'Delivered'].includes(String(order.order_status)))
        .map((order) => ({
          ...order,
          delivery_status: getDeliveryAdminStatus(order),
        })),
      withdrawals: data.withdrawals,
      logs: data.auditLogs.slice().reverse(),
    };

    return sortRecordsLatest(map[activeSection]);
  }, [activeSection, data]);

  const tabbedRecords = useMemo(() => {
    if (activeSection === 'reports') {
      return records.filter((record) => (reportTab === 'unresolved' ? isUnresolvedReport(record) : !isUnresolvedReport(record)));
    }
    if (activeSection === 'disputes') {
      return records.filter((record) => (disputeTab === 'unresolved' ? isUnresolvedDispute(record) : !isUnresolvedDispute(record)));
    }
    return records;
  }, [activeSection, disputeTab, records, reportTab]);

  const statusOptions = useMemo(() => {
    const options = new Set<string>(['All']);
    tabbedRecords.forEach((record) => {
      options.add(getSectionStatus(activeSection, record));
    });
    return Array.from(options);
  }, [activeSection, tabbedRecords]);

  const filteredRecords = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return sortRecordsLatest(tabbedRecords.filter((record) => {
      const status = getSectionStatus(activeSection, record);
      const matchStatus = statusFilter === 'All' || status === statusFilter;
      const matchQuery =
        !query ||
        Object.values(record).some((value) =>
          String(value ?? '')
            .toLowerCase()
            .includes(query)
        );
      return matchStatus && matchQuery;
    }));
  }, [activeSection, searchTerm, statusFilter, tabbedRecords]);

  const sectionAlertCount = useMemo(() => getSectionAlertCount(activeSection, data), [activeSection, data]);
  const openGallery = (images: string[], index = 0) => {
    const nextImages = images.filter(Boolean);
    if (!nextImages.length) return;
    setGalleryImages(nextImages);
    setGalleryIndex(index);
  };

  const openReportChat = async (record: Record<string, unknown>) => {
    if (!user) {
      return;
    }

    const reportType = normalizeReportType(record);
    const reportId = String(record.report_id ?? record.ticket_id ?? Date.now());
    const status = getSectionStatus('reports', record);
    const readonly = !isUnresolvedReport(record);
    const existingThreadId = String(record.thread_id ?? '');

    if (existingThreadId) {
      router.push({
        pathname: '/chat/[id]' as never,
        params: { id: existingThreadId, readonly: readonly ? '1' : '0', status } as never,
      });
      return;
    }

    try {
      const reporterId = String(record.reporter_id ?? record.user_id ?? '');
      const isSupport = reportType === 'support';
      const thread = await findOrCreateThread({
        productId: isSupport ? `support-${reportId}` : `report-${reportId}`,
        buyerId: reporterId,
        sellerId: isSupport ? ADMIN_SUPPORT_USER_ID : user.user_id,
        title: isSupport ? `Support: ${String(record.subject ?? 'Customer issue')}` : `Admin support for report #${reportId}`,
      });
      await attachReportThreadAdmin({ reportType, reportId, threadId: thread.id });
      router.push({
        pathname: '/chat/[id]' as never,
        params: { id: thread.id, readonly: readonly ? '1' : '0', status } as never,
      });
    } catch (error) {
      Alert.alert('Chat unavailable', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const openDisputeChat = async (record: Record<string, unknown>) => {
    if (!user || !data) {
      return;
    }

    const disputeId = String(record.dispute_id ?? '');
    const status = getSectionStatus('disputes', record);
    const readonly = !isUnresolvedDispute(record);
    const existingThreadId = String(record.thread_id ?? '');
    if (existingThreadId) {
      router.push({ pathname: '/chat/[id]' as never, params: { id: existingThreadId, readonly: readonly ? '1' : '0', status } as never });
      return;
    }

    const orderId = String(record.order_id ?? '');
    const orderItems = data.orderItems.filter((item) => String(item.order_id) === orderId);
    const firstProduct = data.products.find((entry) => String(entry.product_id) === String(orderItems[0]?.product_id ?? ''));
    const thread = await ensureDisputeGroupChat({
      disputeId,
      buyerId: String(record.user_id ?? ''),
      sellerId: String(record.seller_id ?? firstProduct?.seller_id ?? ''),
      openerAdminId: user.user_id,
      note: 'Admin opened this dispute chat. Please attach evidence photos and tracking screenshots here.',
    });
    await load();
    router.push({ pathname: '/chat/[id]' as never, params: { id: thread.id, readonly: readonly ? '1' : '0', status } as never });
  };

  const uploadWithdrawalEvidence = async (withdrawalId: string) => {
    try {
      setUploadingEvidenceId(withdrawalId);
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Please allow photo library access to attach withdrawal evidence.');
        return;
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        quality: 0.85,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
      });
      if (pickerResult.canceled || !pickerResult.assets.length) {
        return;
      }

      const asset = pickerResult.assets[0];
      const [uploadedUrl] = await uploadImagesToCloudinary([
        {
          uri: asset.uri,
          name: asset.fileName ?? `withdrawal-proof-${withdrawalId}.jpg`,
          type: asset.mimeType ?? 'image/jpeg',
        },
      ]);

      setWithdrawalEvidenceById((current) => ({
        ...current,
        [withdrawalId]: uploadedUrl,
      }));
      Alert.alert('Evidence attached', 'Withdrawal payout evidence is ready.');
    } catch (error) {
      Alert.alert('Upload failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setUploadingEvidenceId('');
    }
  };

  const openDisputeOrder = (record: Record<string, unknown>) => {
    router.push({
      pathname: '/(admin)/[section]' as never,
      params: { section: 'orders', orderId: String(record.order_id ?? '') } as never,
    });
  };

  return (
    <>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <Stack.Screen options={{ title: TITLES[activeSection], headerBackTitle: '' }} />
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name={getSectionIcon(activeSection)} size={24} color={colors.white} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.kicker}>Admin module</Text>
            <Text style={styles.title}>{TITLES[activeSection]}</Text>
            <Text style={styles.description}>{filteredRecords.length} record{filteredRecords.length === 1 ? '' : 's'} found</Text>
          </View>
          <Pressable style={styles.refreshButton} onPress={() => void load()}>
            <Ionicons name="refresh" size={17} color={colors.white} />
          </Pressable>
        </View>

        {!data ? (
          <View style={styles.emptyCard}>
            <Text style={styles.rowTitle}>No data loaded</Text>
            <Text style={styles.rowMeta}>Tap refresh to sync admin records from Firebase.</Text>
          </View>
        ) : null}

        {activeSection === 'reports' ? (
          <View style={styles.segment}>
            <SegmentButton title="Unresolved" active={reportTab === 'unresolved'} onPress={() => setReportTab('unresolved')} />
            <SegmentButton title="Resolved" active={reportTab === 'resolved'} onPress={() => setReportTab('resolved')} />
          </View>
        ) : null}

        {activeSection === 'disputes' ? (
          <View style={styles.segment}>
            <SegmentButton title="Unresolved" active={disputeTab === 'unresolved'} onPress={() => setDisputeTab('unresolved')} />
            <SegmentButton title="Resolved" active={disputeTab === 'resolved'} onPress={() => setDisputeTab('resolved')} />
          </View>
        ) : null}

        <View style={styles.filtersCard}>
          {sectionAlertCount > 0 ? <Text style={styles.alertBadge}>{sectionAlertCount} unresolved</Text> : <Text style={styles.alertBadgeMuted}>All clear</Text>}
          <TextInput
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Search this section"
            placeholderTextColor={colors.slate500}
            style={styles.searchInput}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusFilterRow}>
            {statusOptions.map((status) => (
              <Pressable
                key={status}
                style={[styles.filterChip, statusFilter === status && styles.filterChipActive]}
                onPress={() => setStatusFilter(status)}
              >
                <Text style={[styles.filterChipText, statusFilter === status && styles.filterChipTextActive]}>{status}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {activeSection === 'users'
          ? filteredRecords.map((record) => {
              const status = String(record.status ?? 'active');
              const suspended = status === 'suspended' || status === 'banned';

              return (
                <RecordCard key={idOf(record, 'user_id')} title={String(record.full_name ?? 'Student')} meta={String(record.email ?? '')} status={status}>
                  <Text style={styles.rowMeta}>Role: {String(record.role ?? 'buyer')} | Verified: {String(record.is_verified ?? false)}</Text>
                  <View style={styles.actionsRow}>
                    <Action title="Verify" onPress={async () => { await updateUserAdmin(idOf(record, 'user_id'), { is_verified: true }); await load(); }} />
                    <Action title="Make Admin" onPress={async () => { await updateUserAdmin(idOf(record, 'user_id'), { role: 'admin' }); await load(); }} />
                    {suspended ? (
                      <Action title="Unsuspend" onPress={async () => { await updateUserAdmin(idOf(record, 'user_id'), { status: 'active' }); await load(); }} />
                    ) : (
                      <Action title="Suspend" danger onPress={async () => { await updateUserAdmin(idOf(record, 'user_id'), { status: 'suspended' }); await load(); }} />
                    )}
                    <Action
                      title="Delete"
                      danger
                      onPress={async () => {
                        Alert.alert('Delete user?', 'This removes the user record from Firebase. Continue?', [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Delete', style: 'destructive', onPress: () => void deleteUserAdmin(idOf(record, 'user_id')).then(load) },
                        ]);
                      }}
                    />
                  </View>
                </RecordCard>
              );
            })
          : null}

        {activeSection === 'applications'
          ? filteredRecords.map((record) => (
              <RecordCard key={idOf(record, 'application_id')} title={`Application #${String(record.application_id)}`} meta={`User ${String(record.user_id)}`} status={String(record.status ?? 'pending')}>
                <Text style={styles.rowMeta}>{String(record.reason ?? 'No reason provided')}</Text>
                <View style={styles.actionsRow}>
                  <Action title="Approve" onPress={async () => { await approveAdminApplication(record); await load(); }} />
                  <Action title="Reject" danger onPress={async () => { await rejectAdminApplication(record); await load(); }} />
                </View>
              </RecordCard>
            ))
          : null}

        {activeSection === 'products'
          ? filteredRecords.map((record) => (
              <RecordCard key={idOf(record, 'product_id')} title={String(record.title ?? 'Product')} meta={`RM ${String(record.price ?? 0)}`} imageUrl={getFirstImage(record)} onImagePress={(uri) => openGallery([uri])} status={String(record.status ?? 'active')}>
                <Text style={styles.rowMeta}>{String(record.description ?? '').slice(0, 180)}</Text>
                <View style={styles.actionsRow}>
                  <Action title="Remove" danger onPress={async () => { await removeProductAdmin(idOf(record, 'product_id')); await load(); }} />
                </View>
              </RecordCard>
            ))
          : null}

        {activeSection === 'reports'
          ? filteredRecords.map((record) => {
              const reportType = normalizeReportType(record);
              const reportId = String(record.report_id ?? record.ticket_id ?? '');
              const status = getSectionStatus('reports', record);
              const reporterId = String(record.reporter_id ?? record.user_id ?? '');
              const reporterName = getAdminUserName(data, reporterId);
              const targetLabel = getReportTargetLabel(data, record);
              const imageUrl = getReportImage(data, record);
              const createdAt = formatDate(record.created_at ?? record.createdAt ?? record.submitted_at);

              return (
                <RecordCard
                  key={`${String(record.report_type)}-${reportId}`}
                  title={`${reportType} report #${reportId}`}
                  meta={`Reported by ${reporterName}`}
                  imageUrl={imageUrl}
                  onImagePress={(uri) => openGallery([uri])}
                  status={status}
                >
                  <Text style={styles.rowMeta}>Reporter ID: {reporterId || 'N/A'}</Text>
                  <Text style={styles.rowMeta}>Reported item: {targetLabel}</Text>
                  <Text style={styles.rowMeta}>Date/time: {createdAt}</Text>
                  <View style={styles.reasonBox}>
                    <Text style={styles.reasonLabel}>Reason</Text>
                    <Text style={styles.reasonValue}>{String(record.reason ?? 'No reason provided')}</Text>
                  </View>
                  <View style={styles.actionsRow}>
                    <Action title="View Chat" quiet onPress={() => openReportChat(record)} />
                    {isUnresolvedReport(record) ? (
                      <Action
                        title="Mark Resolved"
                        onPress={async () => {
                          await updateReportAdmin({ reportType, reportId, status: 'resolved' });
                          await load();
                        }}
                      />
                    ) : null}
                  </View>
                </RecordCard>
              );
            })
          : null}

        {activeSection === 'orders' && data
          ? filteredRecords.map((record) => {
              const orderId = String(record.order_id);
              const payment = getPaymentForOrder(data, orderId);
              const items = getOrderProducts(data, record);
              const shipped = ['Shipped', 'Delivered'].includes(String(record.order_status));
              const adminStatus = getOrderAdminStatus(record, payment);
              const isCompleted = ['Released to Seller', 'Refunded to Buyer'].includes(adminStatus);

              return (
                <RecordCard key={orderId} title={`Order #${orderId}`} meta={`Buyer ${String(record.buyer_id)}`} status={adminStatus}>
                  <ProductThumbRow items={items} onImagePress={(_, index, images) => openGallery(images, index)} />
                  <Text style={styles.rowMeta}>Total: RM {String(payment?.amount ?? getOrderTotal(items).toFixed(2))}</Text>
                  <Text style={styles.rowMeta}>Payment: {String(payment?.payment_method ?? 'ToyyibPay')} | Bill: {String(payment?.bill_code ?? 'N/A')}</Text>
                  <Text style={styles.rowMeta}>Escrow: {String(payment?.escrow_status ?? 'Held by Admin')}</Text>
                  <Text style={styles.rowMeta}>Shipping: {String(record.courier_name ?? 'Not set')} | {String(record.tracking_number ?? 'No tracking number')}</Text>
                  <Text style={styles.rowMeta}>
                    Completion: {isCompleted ? 'Completed (locked)' : 'Pending admin completion'}
                  </Text>
                  {!isCompleted ? (
                    <Pressable style={styles.advancedButton} onPress={() => setAdvancedOrderId((current) => (current === orderId ? '' : orderId))}>
                      <Text style={styles.advancedText}>{advancedOrderId === orderId ? 'Hide advanced controls' : 'Advanced override'}</Text>
                    </Pressable>
                  ) : null}
                  {!isCompleted && advancedOrderId === orderId ? (
                    <View style={styles.actionsRow}>
                      <Action title="Paid" onPress={async () => { await updateOrderAdmin(orderId, { order_status: 'Paid', admin_override_note: 'Admin forced order to Paid' }); await load(); }} />
                      <Action title="Packed" onPress={async () => { await updateOrderAdmin(orderId, { order_status: 'Packed', admin_override_note: 'Admin forced order to Packed' }); await load(); }} />
                      <Action title="Shipped" onPress={async () => { await updateOrderAdmin(orderId, { order_status: 'Shipped', admin_override_note: 'Admin forced order to Shipped' }); await load(); }} />
                      <Action title="Release Escrow" onPress={async () => { await updateOrderAdmin(orderId, { escrow_status: 'Released to Seller' }); await load(); }} />
                      <Action title="Refund" danger onPress={async () => { await updateOrderAdmin(orderId, { order_status: 'Refund', escrow_status: 'Refunded to Buyer' }); await load(); }} />
                      <Action
                        title="Cancel"
                        danger
                        onPress={async () => {
                          if (shipped) {
                            Alert.alert('Cannot cancel', 'Orders that are already shipped or delivered should be handled through dispute/refund.');
                            return;
                          }
                          await updateOrderAdmin(orderId, { order_status: 'Cancelled', escrow_status: 'Refunded to Buyer' });
                          await load();
                        }}
                      />
                    </View>
                  ) : null}
                </RecordCard>
              );
            })
          : null}

        {activeSection === 'disputes' && data
          ? filteredRecords.map((record) => {
              const disputeId = idOf(record, 'dispute_id');
              const relatedOrder = data.orders.find((order) => String(order.order_id) === String(record.order_id));
              const items = relatedOrder ? getOrderProducts(data, relatedOrder) : [];
              const status = getSectionStatus('disputes', record);
              const unresolved = isUnresolvedDispute(record);

              return (
                <RecordCard key={disputeId} title={`Dispute #${disputeId}`} meta={`Order ${String(record.order_id)}`} status={status}>
                  <ProductThumbRow items={items} onImagePress={(_, index, images) => openGallery(images, index)} />
                  <Text style={styles.rowMeta}>{String(record.reason)}: {String(record.details ?? '').slice(0, 180)}</Text>
                  <Text style={styles.rowMeta}>Resolution: {String(record.resolution ?? 'Pending review')}</Text>
                  <View style={styles.actionsRow}>
                    <Action title="Open Group Chat" quiet onPress={() => openDisputeChat(record)} />
                    <Action title="Open Order" quiet onPress={() => openDisputeOrder(record)} />
                    {unresolved ? (
                      <Action
                        title="Mark Resolved"
                        onPress={async () => {
                          await markDisputeResolvedAdmin({
                            disputeId,
                            buyerId: String(record.user_id ?? ''),
                            sellerId: String(record.seller_id ?? ''),
                            note: 'Resolved by admin.',
                          });
                          await load();
                        }}
                      />
                    ) : null}
                  </View>
                </RecordCard>
              );
            })
          : null}

        {activeSection === 'delivery' && data
          ? filteredRecords.map((record) => {
              const orderId = String(record.order_id);
              const items = getOrderProducts(data, record);
              const trackingNumber = String(record.tracking_number ?? '');
              const courier = String(record.courier_name ?? 'Courier');

              return (
                <RecordCard key={`delivery-${orderId}`} title={`Shipment #${orderId}`} meta={`${courier}`} status={getDeliveryAdminStatus(record)}>
                  <ProductThumbRow items={items} onImagePress={(_, index, images) => openGallery(images, index)} />
                  <Pressable disabled={!trackingNumber} onPress={() => void openTrackingLink(courier, trackingNumber)}>
                    <Text style={[styles.rowMeta, trackingNumber && styles.linkText]}>Tracking number: {trackingNumber || 'Not provided'}</Text>
                  </Pressable>
                  <Text style={styles.rowMeta}>Current status: {String(record.tracking_status ?? record.order_status ?? 'Pending')}</Text>
                  <Text style={styles.rowMeta}>Last update: {formatDate(record.tracking_updated_at ?? record.updated_at ?? record.order_date)}</Text>
                  <Pressable style={styles.advancedButton} onPress={() => setAdvancedDeliveryId((current) => (current === orderId ? '' : orderId))}>
                    <Text style={styles.advancedText}>{advancedDeliveryId === orderId ? 'Hide last resort override' : 'Last resort override'}</Text>
                  </Pressable>
                  {advancedDeliveryId === orderId ? (
                    <View style={styles.actionsRow}>
                      <Action title="Confirm Delivered" onPress={async () => { await updateOrderAdmin(orderId, { order_status: 'Delivered', tracking_status: 'Delivered', admin_confirmed_at: new Date().toISOString() }); await load(); }} />
                      <Action title="Flag Suspicious" danger onPress={async () => { await updateOrderAdmin(orderId, { delivery_flag: 'Suspicious tracking number / manual review needed' }); await load(); }} />
                    </View>
                  ) : null}
                </RecordCard>
              );
            })
          : null}

        {activeSection === 'withdrawals' && data
          ? filteredRecords.map((record) => {
              const sellerId = String(record.seller_id);
              const amount = Number(record.amount ?? 0);
              const balance = getSellerBalance(data, sellerId);
              const overLimit = amount > balance;
              const withdrawalId = idOf(record, 'withdrawal_id');
              const status = String(record.status ?? 'pending').toLowerCase();
              const locked = ['approved', 'paid', 'rejected'].includes(status);
              const evidenceUrl = String(withdrawalEvidenceById[withdrawalId] ?? record.evidence_url ?? '');
              const rejectReason = String(withdrawalRejectReasonById[withdrawalId] ?? '');

              return (
                <RecordCard key={withdrawalId} title={`Withdrawal #${String(record.withdrawal_id)}`} meta={`RM ${amount.toFixed(2)}`} status={String(record.status ?? 'pending')}>
                  <Text style={[styles.rowMeta, overLimit && styles.dangerText]}>User available balance: RM {balance.toFixed(2)}{overLimit ? ' - exceeds balance' : ''}</Text>
                  <Text style={styles.rowMeta}>Bank: {String(record.bank_name)} | Holder: {String(record.account_name ?? record.account_holder_name ?? 'N/A')}</Text>
                  <Text selectable style={styles.rowMeta}>Account: {String(record.account_number ?? '')}</Text>
                  {String(record.admin_reason ?? '') ? <Text style={styles.rowMeta}>Reject reason: {String(record.admin_reason)}</Text> : null}
                  {evidenceUrl ? (
                    <Pressable onPress={() => openGallery([evidenceUrl])}>
                      <Image source={{ uri: evidenceUrl }} style={styles.withdrawalEvidenceImage} />
                      <Text style={styles.linkText}>View payout evidence</Text>
                    </Pressable>
                  ) : null}
                  {locked ? (
                    <Text style={styles.rowMeta}>This request is locked after final decision. Evidence is view-only.</Text>
                  ) : (
                    <View style={styles.actionsRow}>
                      <Action title={uploadingEvidenceId === withdrawalId ? 'Uploading...' : 'Add Evidence'} quiet onPress={() => uploadWithdrawalEvidence(withdrawalId)} />
                      <Action
                        title="Paid"
                        onPress={async () => {
                          if (!evidenceUrl) {
                            Alert.alert('Evidence required', 'Attach payout evidence before marking as paid.');
                            return;
                          }
                          if (amount > balance) {
                            Alert.alert('Cannot mark paid', 'Requested amount is higher than seller available wallet balance.');
                            return;
                          }
                          await updateWithdrawalAdmin({ withdrawalId, sellerId, amount, status: 'paid', evidenceUrl });
                          await load();
                        }}
                      />
                      <TextInput
                        value={rejectReason}
                        onChangeText={(value) => setWithdrawalRejectReasonById((current) => ({ ...current, [withdrawalId]: value }))}
                        placeholder="Reject reason (required)"
                        placeholderTextColor={colors.slate500}
                        style={styles.searchInput}
                      />
                      <Action
                        title="Reject"
                        danger
                        onPress={async () => {
                          if (!rejectReason.trim()) {
                            Alert.alert('Reason required', 'Please add a reason before rejecting this withdrawal.');
                            return;
                          }
                          await updateWithdrawalAdmin({ withdrawalId, sellerId, status: 'rejected', reason: rejectReason.trim() });
                          await load();
                        }}
                      />
                    </View>
                  )}
                </RecordCard>
              );
            })
          : null}

        {activeSection === 'logs'
          ? filteredRecords.map((record) => (
              <RecordCard key={String(record.audit_id)} title={String(record.action)} meta={String(record.created_at)} status="Logged">
                <Text style={styles.rowMeta}>Admin: {String(record.admin_id)} | Target: {String(record.target)}</Text>
              </RecordCard>
            ))
          : null}
      </ScrollView>

      <ImageGalleryViewer
        images={galleryImages}
        initialIndex={galleryIndex ?? 0}
        visible={galleryIndex !== null}
        onClose={() => setGalleryIndex(null)}
      />
    </>
  );
}

function SegmentButton({ title, active, onPress }: { title: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.segmentButton, active && styles.segmentButtonActive]} onPress={onPress}>
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{title}</Text>
    </Pressable>
  );
}

function RecordCard({
  title,
  meta,
  imageUrl,
  onImagePress,
  status,
  children,
}: {
  title: string;
  meta: string;
  imageUrl?: string;
  onImagePress?: (uri: string) => void;
  status?: string;
  children?: React.ReactNode;
}) {
  const hasImage = Boolean(imageUrl);
  return (
    <View style={styles.recordCard}>
      <View style={[styles.recordHeader, !hasImage && styles.recordHeaderNoImage]}>
        {hasImage ? (
          <Pressable onPress={() => onImagePress?.(String(imageUrl))}>
            <Image source={{ uri: imageUrl }} style={styles.thumb} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowMeta}>{meta}</Text>
        </View>
        {status ? <StatusBadge status={status} /> : null}
      </View>
      {children}
    </View>
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const isResolved = [
    'resolved',
    'released to seller',
    'refunded to buyer',
    'delivery complete',
    'delivered',
    'active',
    'approved',
    'paid',
    'rejected',
    'logged',
  ].includes(normalized);
  const isPending = [
    'pending',
    'pending escrow release',
    'pending escrow release (pending)',
    'under_review',
    'in_review',
    'held by admin',
    'open',
    'in transit',
    'shipped',
  ].includes(normalized);
  const isDanger = ['suspended', 'banned', 'refund required', 'overdue', 'flagged'].includes(normalized);
  return (
    <Text style={[styles.statusPill, isResolved && styles.statusPillPositive, isPending && styles.statusPillPending, isDanger && styles.statusPillDanger]}>
      {status}
    </Text>
  );
}

function ProductThumbRow({ items, onImagePress }: { items: OrderProduct[]; onImagePress: (uri: string, index: number, images: string[]) => void }) {
  if (!items.length) {
    return <Text style={styles.rowMeta}>No product image snapshot found for this order.</Text>;
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productThumbRow}>
      {items.map((item, index) => (
        <Pressable
          key={`${item.productId}-${item.title}`}
          style={styles.productMiniCard}
          onPress={() => item.imageUrl && onImagePress(item.imageUrl, index, items.map((entry) => entry.imageUrl).filter(Boolean))}
        >
          {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.productMiniImage} /> : <View style={styles.productMiniImage} />}
          <Text numberOfLines={1} style={styles.productMiniTitle}>{item.title}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Action({ title, danger, quiet, onPress }: { title: string; danger?: boolean; quiet?: boolean; onPress: () => Promise<unknown> | unknown }) {
  return (
    <Pressable
      style={[styles.actionButton, danger && styles.actionDanger]}
      onPress={async () => {
        try {
          await onPress();
          if (!quiet) {
            Alert.alert('Updated', `${title} action completed.`);
          }
        } catch (error) {
          Alert.alert('Action failed', error instanceof Error ? error.message : 'Please try again.');
        }
      }}
    >
      <Text style={[styles.actionText, danger && styles.actionDangerText]}>{title}</Text>
    </Pressable>
  );
}

type OrderProduct = {
  productId: string;
  title: string;
  imageUrl: string;
  quantity: number;
  price: number;
};

function getOrderProducts(data: AdminData, order: Record<string, unknown>): OrderProduct[] {
  const orderId = String(order.order_id);
  const items = data.orderItems.filter((item) => String(item.order_id) === orderId);

  if (!items.length && Array.isArray(order.items)) {
    return order.items.map((item) => {
      const entry = item as Record<string, unknown>;
      return {
        productId: String(entry.productId ?? entry.product_id ?? ''),
        title: String(entry.title ?? 'Product'),
        imageUrl: String(entry.imageUrl ?? entry.image_url ?? ''),
        quantity: Number(entry.quantity ?? 1),
        price: Number(entry.price ?? 0),
      };
    });
  }

  return items.map((item) => {
    const product = data.products.find((entry) => String(entry.product_id) === String(item.product_id));
    return {
      productId: String(item.product_id ?? ''),
      title: String(product?.title ?? item.title ?? 'Product'),
      imageUrl: getFirstImage(product ?? item),
      quantity: Number(item.quantity ?? 1),
      price: Number(product?.price ?? item.price ?? 0),
    };
  });
}

function getOrderTotal(items: OrderProduct[]) {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function getPaymentForOrder(data: AdminData, orderId: string) {
  return data.payments.find((payment) => String(payment.order_id) === orderId);
}

function getSellerBalance(data: AdminData, sellerId: string) {
  const sellerProductIds = new Set(
    data.products.filter((product) => String(product.seller_id) === sellerId).map((product) => String(product.product_id))
  );
  const releasedOrderIds = new Set(
    data.payments
      .filter((payment) => String(payment.escrow_status ?? '') === 'Released to Seller')
      .map((payment) => String(payment.order_id))
  );

  const earned = data.orderItems.reduce((sum, item) => {
    const productId = String(item.product_id);
    if (!sellerProductIds.has(productId) || !releasedOrderIds.has(String(item.order_id))) {
      return sum;
    }

    const product = data.products.find((record) => String(record.product_id) === productId);
    return sum + Number(product?.price ?? 0) * Number(item.quantity ?? 1);
  }, 0);

  const requested = data.withdrawals
    .filter((withdrawal) => String(withdrawal.seller_id) === sellerId && ['approved', 'paid'].includes(String(withdrawal.status)))
    .reduce((sum, withdrawal) => sum + Number(withdrawal.amount ?? 0), 0);

  const buyerRefundCredits = data.payments
    .filter((payment) => String(payment.escrow_status ?? '') === 'Refunded to Buyer')
    .reduce((sum, payment) => {
      const order = data.orders.find((entry) => String(entry.order_id) === String(payment.order_id));
      if (!order || String(order.buyer_id) !== sellerId) {
        return sum;
      }
      const amount = Number(payment.amount ?? payment.billpaymentAmount ?? 0);
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);

  return Math.max(earned + buyerRefundCredits - requested, 0);
}

function normalizeReportType(record: Record<string, unknown>): ReportType {
  const value = String(record.report_type ?? 'user');
  return value === 'product' || value === 'support' ? value : 'user';
}

function getRecordSortTime(record: Record<string, unknown>) {
  const keys = [
    'updated_at',
    'created_at',
    'order_date',
    'payment_timestamp',
    'resolved_at',
    'processed_at',
    'reviewed_at',
  ];

  for (const key of keys) {
    const value = String(record[key] ?? '');
    if (!value) continue;
    const timestamp = new Date(value).getTime();
    if (Number.isFinite(timestamp)) {
      return timestamp;
    }
  }

  return Number.NaN;
}

function getRecordSortId(record: Record<string, unknown>) {
  const keys = [
    'order_id',
    'withdrawal_id',
    'dispute_id',
    'report_id',
    'ticket_id',
    'application_id',
    'product_id',
    'user_id',
    'audit_id',
    'payment_id',
    'id',
  ];
  for (const key of keys) {
    const value = Number(record[key] ?? Number.NaN);
    if (Number.isFinite(value)) {
      return value;
    }
  }
  return 0;
}

function sortRecordsLatest(records: Record<string, unknown>[]) {
  return [...records].sort((a, b) => {
    const bTime = getRecordSortTime(b);
    const aTime = getRecordSortTime(a);
    if (Number.isFinite(aTime) || Number.isFinite(bTime)) {
      if (!Number.isFinite(aTime)) return 1;
      if (!Number.isFinite(bTime)) return -1;
      if (bTime !== aTime) return bTime - aTime;
    }

    return getRecordSortId(b) - getRecordSortId(a);
  });
}

function isUnresolvedReport(record: Record<string, unknown>) {
  const status = getSectionStatus('reports', record).toLowerCase();
  return ['open', 'pending', 'under_review', 'in_review'].includes(status);
}

function isUnresolvedDispute(record: Record<string, unknown>) {
  const status = getSectionStatus('disputes', record).toLowerCase();
  return ['open', 'under_review', 'in_review', 'pending'].includes(status);
}

function getSectionStatus(section: SectionKey, record: Record<string, unknown>) {
  if (section === 'reports') {
    const raw = String(record.status ?? 'open').toLowerCase();
    if (raw === 'checked') return 'Resolved';
    if (raw === 'in_review') return 'under_review';
    return raw;
  }
  if (section === 'orders' || section === 'delivery') {
    return String(record.admin_status ?? record.delivery_status ?? record.order_status ?? 'Pending');
  }
  if (section === 'withdrawals' || section === 'applications' || section === 'users' || section === 'disputes' || section === 'products') {
    return String(record.status ?? 'pending');
  }
  return 'Logged';
}

function getSectionAlertCount(section: SectionKey, data: AdminData | null) {
  if (!data) {
    return 0;
  }
  if (section === 'reports') {
    return (
      data.productReports.filter((record) => isUnresolvedReport(record)).length +
      data.userReports.filter((record) => isUnresolvedReport(record)).length +
      data.tickets.filter((record) => isUnresolvedReport(record)).length
    );
  }
  if (section === 'disputes') {
    return data.disputes.filter((record) => isUnresolvedDispute(record)).length;
  }
  if (section === 'orders') {
    return data.orders.filter((record) => {
      const payment = data.payments.find((entry) => String(entry.order_id) === String(record.order_id));
      const status = getOrderAdminStatus(record, payment);
      return !['Released to Seller', 'Refunded to Buyer'].includes(status);
    }).length;
  }
  if (section === 'withdrawals') {
    return data.withdrawals.filter((record) => String(record.status ?? '') === 'pending').length;
  }
  if (section === 'applications') {
    return data.adminApplications.filter((record) => String(record.status ?? '') === 'pending').length;
  }
  if (section === 'delivery') {
    return data.orders.filter((record) => {
      const relevant = String(record.tracking_number ?? '') || ['Shipped', 'Delivered'].includes(String(record.order_status ?? ''));
      return relevant && getDeliveryAdminStatus(record) !== 'Delivery Complete';
    }).length;
  }
  return 0;
}

function getOrderAdminStatus(order: Record<string, unknown>, payment?: Record<string, unknown>) {
  const escrow = String(payment?.escrow_status ?? '').toLowerCase();
  if (escrow === 'released to seller') {
    return 'Released to Seller';
  }
  if (escrow === 'refunded to buyer' || String(order.order_status ?? '').toLowerCase() === 'refund') {
    return 'Refunded to Buyer';
  }
  return `Pending Escrow Release (${String(order.order_status ?? 'Pending')})`;
}

function getDeliveryAdminStatus(order: Record<string, unknown>) {
  const status = String(order.tracking_status ?? order.order_status ?? 'Pending');
  if (status.toLowerCase() === 'delivered') {
    return 'Delivery Complete';
  }
  return status;
}

function getSectionIcon(section: SectionKey): keyof typeof Ionicons.glyphMap {
  const icons: Record<SectionKey, keyof typeof Ionicons.glyphMap> = {
    users: 'people-outline',
    applications: 'person-add-outline',
    products: 'cube-outline',
    reports: 'flag-outline',
    orders: 'receipt-outline',
    disputes: 'shield-half-outline',
    delivery: 'navigate-outline',
    withdrawals: 'wallet-outline',
    logs: 'document-text-outline',
  };

  return icons[section];
}

function getFirstImage(record?: Record<string, unknown>) {
  if (!record) {
    return '';
  }

  const raw = record.images ?? record.imageUrl ?? record.image_url;
  if (Array.isArray(raw)) {
    return String(raw[0] ?? '');
  }
  if (typeof raw === 'string') {
    return raw.split(',').map((item) => item.trim()).filter(Boolean)[0] ?? '';
  }
  return '';
}

function getAdminUserName(data: AdminData | null, userId: string) {
  const user = data?.users.find((entry) => String(entry.user_id) === String(userId));
  return String(user?.full_name ?? user?.email ?? (userId ? `User #${userId}` : 'Unknown reporter'));
}

function getReportProduct(data: AdminData | null, record: Record<string, unknown>) {
  const productId = String(record.product_id ?? '');
  if (!productId || !data) {
    return undefined;
  }

  return data.products.find((product) => String(product.product_id) === productId || String(product.firebase_key) === productId || String(product.$id) === productId);
}

function getReportTargetLabel(data: AdminData | null, record: Record<string, unknown>) {
  const reportType = normalizeReportType(record);
  if (reportType === 'product') {
    const product = getReportProduct(data, record);
    return String(product?.title ?? product?.name ?? `Product #${String(record.product_id ?? 'N/A')}`);
  }
  if (reportType === 'support') {
    return String(record.subject ?? `Support ticket #${String(record.ticket_id ?? 'N/A')}`);
  }

  const reportedUserId = String(record.reported_user_id ?? '');
  return getAdminUserName(data, reportedUserId);
}

function getReportImage(data: AdminData | null, record: Record<string, unknown>) {
  if (normalizeReportType(record) !== 'product') {
    return '';
  }

  return getFirstImage(getReportProduct(data, record) ?? record);
}

function formatDate(value: unknown) {
  const date = new Date(String(value ?? ''));
  if (Number.isNaN(date.getTime())) {
    return 'No update yet';
  }
  return date.toLocaleString();
}

async function openTrackingLink(courier: string, trackingNumber: string) {
  const url = `https://www.google.com/search?q=${encodeURIComponent(`${courier} tracking ${trackingNumber}`)}`;
  const supported = await Linking.canOpenURL(url);
  if (supported) {
    await Linking.openURL(url);
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#eef7f2' },
  content: { padding: 18, paddingBottom: 40, gap: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 26, backgroundColor: colors.white, padding: 18, ...shadows.card },
  heroIcon: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27, backgroundColor: colors.brand700 },
  heroCopy: { flex: 1 },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 1, color: colors.brand700, textTransform: 'uppercase' },
  title: { marginTop: 3, fontSize: 22, fontWeight: '900', color: colors.ink },
  description: { marginTop: 3, fontSize: 13, color: colors.slate600 },
  refreshButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: colors.ink },
  emptyCard: { borderRadius: 22, backgroundColor: colors.white, padding: 18, ...shadows.card },
  segment: { flexDirection: 'row', gap: 8, borderRadius: 22, backgroundColor: colors.white, padding: 6, ...shadows.card },
  segmentButton: { flex: 1, alignItems: 'center', borderRadius: 17, paddingVertical: 10 },
  segmentButtonActive: { backgroundColor: colors.ink },
  segmentText: { fontSize: 13, fontWeight: '900', color: colors.slate600 },
  segmentTextActive: { color: colors.white },
  filtersCard: { borderRadius: 20, backgroundColor: colors.white, padding: 14, gap: 10, ...shadows.card },
  alertBadge: { alignSelf: 'flex-start', borderRadius: 999, backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 5, fontSize: 11, fontWeight: '900', color: '#b91c1c' },
  alertBadgeMuted: { alignSelf: 'flex-start', borderRadius: 999, backgroundColor: '#dcfce7', paddingHorizontal: 10, paddingVertical: 5, fontSize: 11, fontWeight: '900', color: '#166534' },
  searchInput: { borderRadius: 12, backgroundColor: '#f8fafc', paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: colors.ink },
  statusFilterRow: { gap: 8 },
  filterChip: { borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 8 },
  filterChipActive: { backgroundColor: colors.brand700 },
  filterChipText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  filterChipTextActive: { color: colors.white },
  recordCard: { borderRadius: 20, backgroundColor: colors.white, padding: 16, gap: 10, borderWidth: 1, borderColor: '#d8efe4', ...shadows.card },
  recordHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recordHeaderNoImage: { gap: 0 },
  thumb: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.brand50 },
  rowTitle: { flexShrink: 1, fontSize: 16, fontWeight: '900', color: colors.ink },
  rowMeta: { fontSize: 13, lineHeight: 19, color: colors.slate600 },
  reasonBox: { borderRadius: 14, backgroundColor: '#fff7ed', padding: 12, gap: 4 },
  reasonLabel: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.6, color: '#c2410c' },
  reasonValue: { fontSize: 13, lineHeight: 19, fontWeight: '700', color: colors.ink },
  statusPill: { overflow: 'hidden', borderRadius: 999, backgroundColor: '#e2e8f0', paddingHorizontal: 9, paddingVertical: 5, fontSize: 10, fontWeight: '900', color: '#334155' },
  statusPillPositive: { backgroundColor: '#dcfce7', color: '#166534' },
  statusPillPending: { backgroundColor: '#fee2e2', color: '#991b1b' },
  statusPillDanger: { backgroundColor: '#fff1f2', color: '#be123c' },
  linkText: { color: colors.brand700, fontWeight: '800', textDecorationLine: 'underline' },
  dangerText: { color: '#be123c', fontWeight: '900' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'stretch' },
  actionButton: {
    flexGrow: 1,
    flexBasis: '47%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cfe5da',
    backgroundColor: colors.brand50,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDanger: { backgroundColor: '#fff1f2' },
  actionText: { fontSize: 12, fontWeight: '900', color: colors.brand700 },
  actionDangerText: { color: '#be123c' },
  advancedButton: { alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, borderColor: '#cde7dc', paddingHorizontal: 12, paddingVertical: 8 },
  advancedText: { fontSize: 12, fontWeight: '900', color: colors.ink },
  productThumbRow: { gap: 10, paddingVertical: 2 },
  productMiniCard: { width: 88, gap: 6 },
  productMiniImage: { width: 88, height: 72, borderRadius: 16, backgroundColor: colors.brand50 },
  productMiniTitle: { fontSize: 11, fontWeight: '800', color: colors.slate600 },
  withdrawalEvidenceImage: { width: 110, height: 88, borderRadius: 12, backgroundColor: colors.brand50, marginTop: 2 },
});
