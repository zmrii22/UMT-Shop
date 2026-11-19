import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ImageGalleryViewer } from '@/components/ui/image-gallery-viewer';
import { useAuth } from '@/hooks/use-auth';
import { useCart } from '@/hooks/use-cart';
import { getCollection } from '@/lib/firebase';
import { colors, shadows } from '@/lib/theme';
import { uploadImagesToCloudinary } from '@/services/cloudinary-service';
import {
  getChatThread,
  getSellerResponseAnalytics,
  listMessages,
  listTypingUsers,
  markThreadRead,
  sendMessage,
  setTypingStatus,
} from '@/services/chat-service';
import {
  acceptCounterOfferAsBuyer,
  createOffer,
  listOffersForBuyer,
  listOffersForSeller,
  respondToOfferAsSeller,
} from '@/services/offer-service';
import { getProductById } from '@/services/products-service';
import { reportUser } from '@/services/report-service';
import type { Offer } from '@/types/offer';
import type { ChatMessage, ChatThread } from '@/types/chat';

function formatMessageTime(value: string) {
  if (!value) return '';
  return new Date(value).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' });
}

function getOnlineState(lastSeen: string, presence: string) {
  const lastSeenTime = new Date(lastSeen).getTime();
  const recent = Number.isFinite(lastSeenTime) && Date.now() - lastSeenTime <= 5 * 60 * 1000;
  return presence === 'online' || recent;
}

function describeOfferStatus(offer: Offer | null) {
  if (!offer) {
    return 'No offer yet. Start negotiation with a price proposal.';
  }
  if (offer.status === 'pending') {
    return `Pending review at RM ${Number(offer.offered_price).toFixed(2)}.`;
  }
  if (offer.status === 'countered') {
    const counter = Number(offer.counter_price ?? offer.offered_price);
    return `Counter offer at RM ${counter.toFixed(2)}.`;
  }
  if (offer.status === 'accepted') {
    const finalPrice = Number(offer.final_price ?? offer.counter_price ?? offer.offered_price);
    return `Accepted at RM ${finalPrice.toFixed(2)}.`;
  }
  if (offer.status === 'rejected') {
    return 'Rejected by seller.';
  }
  return `Status: ${offer.status}.`;
}

export default function ChatDetailScreen() {
  const { id, readonly, productId, productName, productPrice, productImage, status, offer } = useLocalSearchParams<{
    id: string;
    readonly?: string;
    productId?: string;
    productName?: string;
    productPrice?: string;
    productImage?: string;
    status?: string;
    offer?: string;
  }>();
  const { user } = useAuth();
  const { addItem, items: cartItems } = useCart();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [pendingImageUrl, setPendingImageUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState('');
  const [participantNames, setParticipantNames] = useState<Record<string, string>>({});
  const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
  const [sellerProfile, setSellerProfile] = useState<{
    id: string;
    name: string;
    image: string;
    isOnline: boolean;
    presenceLabel: string;
  } | null>(null);
  const [sellerResponseBadge, setSellerResponseBadge] = useState('Usually replies in around 1 hour');
  const [inquiryProductName, setInquiryProductName] = useState<string>(String(productName ?? ''));
  const [inquiryProductPrice, setInquiryProductPrice] = useState<string>(String(productPrice ?? ''));
  const [inquiryProductImage, setInquiryProductImage] = useState<string>(String(productImage ?? ''));
  const [offers, setOffers] = useState<Offer[]>([]);
  const [offerModalVisible, setOfferModalVisible] = useState(false);
  const [offerPriceInput, setOfferPriceInput] = useState('');
  const [counterPriceInput, setCounterPriceInput] = useState('');
  const [isOfferSubmitting, setIsOfferSubmitting] = useState(false);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);

  const activeProductName = useMemo(() => thread?.productName || thread?.title || 'Chat', [thread]);
  const isCurrentUserSeller = String(user?.user_id ?? '') === String(thread?.sellerId ?? '');
  const threadProductId = String(productId ?? thread?.productId ?? '');
  const isSystemThread =
    threadProductId.startsWith('support-') ||
    threadProductId.startsWith('report-') ||
    threadProductId.startsWith('dispute-') ||
    String(thread?.threadType ?? '') === 'support' ||
    String(thread?.threadType ?? '') === 'dispute';
  const hasSentInquiryForProduct = useMemo(
    () =>
      messages.some(
        (message) =>
          String(message.senderId) === String(user?.user_id ?? '') &&
          String(message.productId ?? '') === threadProductId &&
          String(message.text ?? '').toLowerCase().includes('i am interested in')
      ),
    [messages, threadProductId, user?.user_id]
  );
  const showInquiryCard = Boolean(threadProductId) && !isSystemThread && !isCurrentUserSeller && !hasSentInquiryForProduct;
  const showSellerHeader =
    !isSystemThread &&
    Boolean(sellerProfile?.id) &&
    String(sellerProfile?.id) !== String(user?.user_id);
  const isGroupChat =
    String(thread?.threadType ?? '') === 'group' ||
    String(thread?.threadType ?? '') === 'dispute' ||
    String(thread?.threadType ?? '') === 'support' ||
    (thread?.participantIds?.length ?? 0) > 2;
  const isOfferThread = Boolean(threadProductId) && !isSystemThread && Boolean(thread);
  const isCurrentUserBuyer = String(user?.user_id ?? '') === String(thread?.buyerId ?? '');
  const latestOffer = offers[0] ?? null;
  const latestOfferStatus = describeOfferStatus(latestOffer);
  const productPriceCap = Number(inquiryProductPrice ?? 0);
  const messageImageUrls = useMemo(
    () => messages.map((message) => message.imageUrl).filter((imageUrl): imageUrl is string => Boolean(imageUrl)),
    [messages]
  );

  const refreshOffers = async (activeThread: ChatThread | null) => {
    if (!user?.user_id || !activeThread) {
      setOffers([]);
      return;
    }

    const activeProductId = String(activeThread.productId ?? '');
    if (
      !activeProductId ||
      activeProductId.startsWith('support-') ||
      activeProductId.startsWith('report-') ||
      activeProductId.startsWith('dispute-')
    ) {
      setOffers([]);
      return;
    }

    const currentUserId = String(user.user_id);
    const isSeller = currentUserId === String(activeThread.sellerId ?? '');
    const isBuyer = currentUserId === String(activeThread.buyerId ?? '');
    if (!isSeller && !isBuyer) {
      setOffers([]);
      return;
    }

    const source = isSeller
      ? await listOffersForSeller(currentUserId, activeProductId)
      : await listOffersForBuyer(currentUserId, activeProductId);

    const buyerId = String(activeThread.buyerId ?? '');
    const sellerId = String(activeThread.sellerId ?? '');
    const filtered = source.filter((offer) => {
      if (buyerId && String(offer.buyer_id) !== buyerId) {
        return false;
      }
      if (sellerId && String(offer.seller_id) !== sellerId) {
        return false;
      }
      return true;
    });
    setOffers(filtered);
  };

  useEffect(() => {
    if (!id) return;

    const loadChat = async () => {
      const [nextThread, nextMessages, nextTypingUsers] = await Promise.all([
        getChatThread(id),
        listMessages(id),
        listTypingUsers(id),
      ]);
      setThread(nextThread);
      setMessages(nextMessages);
      setTypingUserIds(nextTypingUsers.filter((typingUserId) => String(typingUserId) !== String(user?.user_id)));
      await markThreadRead(id, user?.user_id);
      await refreshOffers(nextThread);

      if (readonly === '1') {
        setIsLocked(true);
        setLockReason(`Case is ${String(status ?? 'resolved')}. This chat is view-only.`);
        return;
      }

      if (
        String(nextThread?.threadType ?? '') === 'dispute' ||
        String(nextThread?.productId ?? '').startsWith('dispute-')
      ) {
        const disputes = await getCollection<Record<string, unknown>>('disputes');
        const dispute = disputes.find((entry) => String(entry.thread_id ?? '') === String(id));
        if (dispute && ['resolved', 'rejected', 'dismissed'].includes(String(dispute.status ?? '').toLowerCase())) {
          setIsLocked(true);
          setLockReason(`Dispute is ${String(dispute.status)}. Chat is now closed for sending.`);
          return;
        }
      }

      if (
        String(nextThread?.threadType ?? '') === 'support' ||
        String(nextThread?.productId ?? '').startsWith('support-')
      ) {
        const tickets = await getCollection<Record<string, unknown>>('supportTickets');
        const ticket = tickets.find((entry) => String(entry.thread_id ?? '') === String(id));
        if (ticket && ['resolved', 'checked', 'dismissed'].includes(String(ticket.status ?? '').toLowerCase())) {
          setIsLocked(true);
          setLockReason(`Support case is ${String(ticket.status)}. Chat is now view-only.`);
          return;
        }
      }

      if (String(nextThread?.productId ?? '').startsWith('report-')) {
        const [productReports, userReports] = await Promise.all([
          getCollection<Record<string, unknown>>('productReports'),
          getCollection<Record<string, unknown>>('userReports'),
        ]);
        const report = [...productReports, ...userReports].find((entry) => String(entry.thread_id ?? '') === String(id));
        if (report && ['resolved', 'checked', 'dismissed'].includes(String(report.status ?? '').toLowerCase())) {
          setIsLocked(true);
          setLockReason(`Report case is ${String(report.status)}. Chat is now view-only.`);
          return;
        }
      }

      setIsLocked(false);
      setLockReason('');
    };

    void loadChat();
    const interval = setInterval(() => void loadChat(), 2500);
    return () => {
      clearInterval(interval);
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (user?.user_id) {
        void setTypingStatus(id, user.user_id, false);
      }
    };
  }, [id, readonly, status, user?.user_id]);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages.length]);

  useEffect(() => {
    if (offer === '1' && isOfferThread && !isLocked) {
      setOfferModalVisible(true);
    }
  }, [isLocked, isOfferThread, offer]);

  useEffect(() => {
    if (!thread?.sellerId || isSystemThread) {
      setSellerResponseBadge('Usually replies in around 1 hour');
      return;
    }

    getSellerResponseAnalytics(String(thread.sellerId))
      .then((analytics) => setSellerResponseBadge(analytics.badge))
      .catch(() => setSellerResponseBadge('Usually replies in around 1 hour'));
  }, [isSystemThread, thread?.sellerId]);

  useEffect(() => {
    if (!thread?.sellerId && !messages.length) {
      return;
    }

    const loadParticipantNames = async () => {
      const users = await getCollection<Record<string, unknown>>('users');
      const nextMap: Record<string, string> = {};
      users.forEach((entry) => {
        const userId = String(entry.user_id ?? '');
        if (userId) {
          nextMap[userId] = String(entry.full_name ?? entry.name ?? `User ${userId}`);
        }
      });
      setParticipantNames(nextMap);

      const sellerId = String(thread?.sellerId ?? '');
      if (sellerId) {
        const seller = users.find((entry) => String(entry.user_id ?? '') === sellerId);
        if (seller) {
          const lastSeen = String(seller.last_seen ?? '');
          const online = getOnlineState(lastSeen, String(seller.presence_status ?? 'offline'));
          setSellerProfile({
            id: sellerId,
            name: String(seller.full_name ?? seller.name ?? `Seller #${sellerId}`),
            image: String(seller.profile_picture ?? ''),
            isOnline: online,
            presenceLabel: online ? 'Online now' : 'Offline',
          });
        }
      }
    };
    loadParticipantNames().catch(() => undefined);
  }, [messages.length, thread?.sellerId]);

  useEffect(() => {
    if (!showInquiryCard || inquiryProductName.trim()) {
      return;
    }

    const loadInquiryProduct = async () => {
      const targetProductId = String(productId ?? thread?.productId ?? '');
      if (!targetProductId) {
        return;
      }
      const product = await getProductById(targetProductId);
      if (!product) {
        return;
      }
      setInquiryProductName(product.name);
      setInquiryProductPrice(String(product.price));
      setInquiryProductImage(product.imageUrl);
    };

    loadInquiryProduct().catch(() => undefined);
  }, [inquiryProductName, productId, showInquiryCard, thread?.productId]);

  const getSenderName = (senderId: string) => {
    if (String(senderId) === String(user?.user_id)) {
      return 'You';
    }
    return participantNames[String(senderId)] ?? `User ${senderId}`;
  };

  const typingText = useMemo(() => {
    if (!typingUserIds.length) {
      return '';
    }
    const names = typingUserIds
      .map((typingUserId) => participantNames[String(typingUserId)] ?? 'Someone')
      .slice(0, 2);
    if (names.length === 1) {
      return `${names[0]} is typing...`;
    }
    return `${names[0]} and ${names[1]} are typing...`;
  }, [participantNames, typingUserIds]);

  const handleTextChange = (value: string) => {
    setText(value);
    if (!id || !user || isLocked) {
      return;
    }
    const hasContent = value.trim().length > 0;
    if (!hasContent) {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      void setTypingStatus(id, user.user_id, false);
      return;
    }

    void setTypingStatus(id, user.user_id, true);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      void setTypingStatus(id, user.user_id, false);
      typingTimeoutRef.current = null;
    }, 1800);
  };

  const handleSend = async () => {
    if (!id || !user || (!text.trim() && !pendingImageUrl)) return;
    if (isLocked) {
      Alert.alert('View only', lockReason || 'This chat is closed.');
      return;
    }

    try {
      const message = await sendMessage(id, user.user_id, text.trim(), pendingImageUrl ? { imageUrl: pendingImageUrl } : undefined);
      setMessages((current) => [
        ...current,
        {
          ...message,
          threadId: id,
          senderId: user.user_id,
          imageUrl: String((message as { image_url?: string }).image_url ?? ''),
          productId: String((message as { product_id?: string }).product_id ?? ''),
          productName: String((message as { product_name?: string }).product_name ?? ''),
          productPrice: Number((message as { product_price?: number }).product_price ?? 0),
          productImageUrl: String((message as { product_image_url?: string }).product_image_url ?? ''),
          createdAt: message.created_at,
          readAt: '',
        },
      ]);
      setText('');
      setPendingImageUrl('');
      await setTypingStatus(id, user.user_id, false);
    } catch (error) {
      Alert.alert('Message failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleSendImage = async (source: 'camera' | 'gallery') => {
    if (!id || !user) {
      return;
    }
    if (isLocked) {
      Alert.alert('View only', lockReason || 'This chat is closed.');
      return;
    }

    try {
      setIsUploading(true);
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Camera permission needed', 'Please allow camera access to attach evidence images.');
          return;
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Gallery permission needed', 'Please allow photo access to attach evidence images.');
          return;
        }
      }

      const pickerResult =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ quality: 0.8, mediaTypes: ImagePicker.MediaTypeOptions.Images })
          : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, mediaTypes: ImagePicker.MediaTypeOptions.Images });
      if (pickerResult.canceled || !pickerResult.assets.length) {
        return;
      }

      const asset = pickerResult.assets[0];
      const [uploadedUrl] = await uploadImagesToCloudinary([
        {
          uri: asset.uri,
          name: asset.fileName ?? `chat-${Date.now()}.jpg`,
          type: asset.mimeType ?? 'image/jpeg',
        },
      ]);
      setPendingImageUrl(uploadedUrl);
    } catch (error) {
      Alert.alert('Image failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleReportUser = async () => {
    if (!user || !thread) return;
    const reportedUserId = String(user.user_id) === String(thread.buyerId) ? thread.sellerId : thread.buyerId;

    try {
      await reportUser({
        reportedUserId,
        reporterId: user.user_id,
        threadId: id,
        reason: 'User reported this chat conversation.',
      });
      Alert.alert('Report submitted', 'Admin will review this chat and user report.');
    } catch (error) {
      Alert.alert('Report failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleSendInquiry = async () => {
    if (!id || !user || isLocked) {
      return;
    }
    const name = String(inquiryProductName || thread?.productName || 'this product');
    const price = String(inquiryProductPrice ?? '').trim();
    const numericPrice = Number(price || 0);
    const message = `Hi seller, I am interested in ${name}${price ? ` (RM ${price})` : ''}. Is it still available?`;
    try {
      await sendMessage(id, user.user_id, message, {
        productId: threadProductId,
        productName: name,
        productPrice: Number.isFinite(numericPrice) ? numericPrice : 0,
        productImageUrl: inquiryProductImage || '',
      });
      setMessages((current) => [
        ...current,
        {
          id: `manual-inquiry-${Date.now()}`,
          threadId: id,
          senderId: user.user_id,
          text: message,
          productId: threadProductId,
          productName: name,
          productPrice: Number.isFinite(numericPrice) ? numericPrice : 0,
          productImageUrl: inquiryProductImage || '',
          createdAt: new Date().toISOString(),
          readAt: '',
        },
      ]);
      await setTypingStatus(id, user.user_id, false);
    } catch {
      Alert.alert('Inquiry failed', 'Unable to send inquiry now.');
    }
  };

  const appendOfferActivityMessage = async (content: string) => {
    if (!id || !user || !threadProductId) {
      return;
    }

    await sendMessage(id, user.user_id, content, {
      productId: threadProductId,
      productName: String(inquiryProductName || thread?.productName || 'Product'),
      productPrice: Number(productPriceCap > 0 ? productPriceCap : 0),
      productImageUrl: inquiryProductImage || '',
    });
    const nextMessages = await listMessages(id);
    setMessages(nextMessages);
  };

  const handleSendOfferFromChat = async () => {
    if (!id || !user || !thread || !threadProductId) {
      return;
    }
    if (String(user.user_id) === String(thread.sellerId)) {
      Alert.alert('Seller account', 'Seller cannot send buyer offer. Use accept/counter/reject actions.');
      return;
    }

    const offeredPrice = Number(offerPriceInput.trim());
    if (!Number.isFinite(offeredPrice) || offeredPrice <= 0) {
      Alert.alert('Invalid amount', 'Please enter a valid offer price.');
      return;
    }
    if (Number.isFinite(productPriceCap) && productPriceCap > 0 && offeredPrice > productPriceCap) {
      Alert.alert('Offer too high', `Offer cannot exceed RM ${productPriceCap.toFixed(2)}.`);
      return;
    }

    try {
      setIsOfferSubmitting(true);
      await createOffer({
        productId: threadProductId,
        buyerId: user.user_id,
        sellerId: String(thread.sellerId ?? ''),
        offeredPrice,
      });
      await appendOfferActivityMessage(`Offer sent: RM ${offeredPrice.toFixed(2)}.`);
      await refreshOffers(thread);
      setOfferPriceInput('');
      Alert.alert('Offer sent', 'Seller can now accept, reject, or counter your offer.');
    } catch (error) {
      Alert.alert('Offer failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsOfferSubmitting(false);
    }
  };

  const handleAcceptCounterInChat = async () => {
    if (!user || !latestOffer || latestOffer.status !== 'countered') {
      return;
    }

    try {
      setIsOfferSubmitting(true);
      await acceptCounterOfferAsBuyer({
        offerId: latestOffer.offer_id,
        buyerId: user.user_id,
      });
      const amount = Number(latestOffer.counter_price ?? latestOffer.offered_price);
      await appendOfferActivityMessage(`Counter offer accepted: RM ${amount.toFixed(2)}.`);
      await refreshOffers(thread);
      Alert.alert('Accepted', 'Counter offer accepted. Checkout will use this price.');
    } catch (error) {
      Alert.alert('Unable to accept', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsOfferSubmitting(false);
    }
  };

  const handleSellerOfferAction = async (action: 'accept' | 'reject' | 'counter') => {
    if (!user || !thread || !latestOffer) {
      return;
    }
    if (String(user.user_id) !== String(thread.sellerId)) {
      Alert.alert('Buyer account', 'Only seller can accept, reject, or counter.');
      return;
    }
    if (!['pending', 'countered'].includes(latestOffer.status)) {
      Alert.alert('Finalized', 'This offer is already finalized.');
      return;
    }

    const counterPrice = Number(counterPriceInput.trim());
    if (action === 'counter' && (!Number.isFinite(counterPrice) || counterPrice <= 0)) {
      Alert.alert('Invalid counter', 'Please enter a valid counter amount.');
      return;
    }

    try {
      setIsOfferSubmitting(true);
      await respondToOfferAsSeller({
        offerId: latestOffer.offer_id,
        sellerId: user.user_id,
        action,
        counterPrice: action === 'counter' ? counterPrice : undefined,
      });
      const activityText =
        action === 'accept'
          ? `Seller accepted offer at RM ${Number(latestOffer.counter_price ?? latestOffer.offered_price).toFixed(2)}.`
          : action === 'counter'
            ? `Seller counter offer: RM ${counterPrice.toFixed(2)}.`
            : 'Seller rejected the offer.';
      await appendOfferActivityMessage(activityText);
      await refreshOffers(thread);
      if (action === 'counter') {
        setCounterPriceInput('');
      }
      Alert.alert('Offer updated', action === 'counter' ? 'Counter offer sent.' : `Offer ${action}ed.`);
    } catch (error) {
      Alert.alert('Unable to update offer', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsOfferSubmitting(false);
    }
  };

  const handleOpenMessageProduct = async (message: ChatMessage) => {
    const targetProductId = String(message.productId ?? '');
    if (!targetProductId) {
      return;
    }
    if (targetProductId.startsWith('support-') || targetProductId.startsWith('dispute-') || targetProductId.startsWith('report-')) {
      return;
    }

    const shouldDirectToCheckout =
      Boolean(latestOffer) &&
      latestOffer?.status === 'accepted' &&
      isCurrentUserBuyer &&
      String(latestOffer.product_id) === targetProductId;

    if (shouldDirectToCheckout) {
      const alreadyInCart = cartItems.some((item) => item.product.$id === targetProductId);
      if (!alreadyInCart) {
        const product = await getProductById(targetProductId);
        if (!product) {
          Alert.alert('Unavailable', 'This listing is no longer available.');
          return;
        }
        const addResult = addItem(product);
        if (!addResult.ok) {
          Alert.alert('Unable to checkout', addResult.reason ?? 'This product cannot be added to cart now.');
          return;
        }
      }

      router.push({
        pathname: '/checkout' as never,
        params: { selected: targetProductId } as never,
      });
      return;
    }

    router.push({
      pathname: '/product/[id]' as never,
      params: { id: targetProductId } as never,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 8 : 0}
    >
      <Stack.Screen options={{ title: activeProductName }} />

      <View style={styles.topBar}>
        <View style={styles.topBarActions}>
          <Pressable style={styles.reportChatButton} onPress={() => void handleReportUser()}>
            <Text style={styles.reportChatText}>Report user</Text>
          </Pressable>
          {isOfferThread ? (
            <Pressable style={styles.offerButton} onPress={() => setOfferModalVisible(true)}>
              <Text style={styles.offerButtonText}>Offer negotiation</Text>
            </Pressable>
          ) : null}
        </View>
        {isLocked ? <Text style={styles.lockBadge}>View only</Text> : null}
      </View>
      {showSellerHeader && sellerProfile ? (
        <Pressable
          style={styles.sellerHeaderCard}
          onPress={() =>
            router.push({
              pathname: '/seller-profile/[id]' as never,
              params: { id: sellerProfile.id } as never,
            })
          }
        >
          {sellerProfile.image ? (
            <Image source={{ uri: sellerProfile.image }} style={styles.sellerHeaderAvatar} />
          ) : (
            <View style={styles.sellerHeaderAvatarFallback}>
              <Text style={styles.sellerHeaderInitial}>{sellerProfile.name.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <View style={styles.sellerHeaderCopy}>
            <Text style={styles.sellerHeaderName}>{sellerProfile.name}</Text>
            <View style={styles.sellerPresenceRow}>
              <View style={[styles.sellerPresenceDot, sellerProfile.isOnline ? styles.sellerPresenceDotOnline : styles.sellerPresenceDotOffline]} />
              <Text style={styles.sellerPresenceText}>{sellerProfile.presenceLabel}</Text>
            </View>
            {sellerResponseBadge ? <Text style={styles.sellerResponseBadge}>{sellerResponseBadge}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.slate500} />
        </Pressable>
      ) : null}

      {isLocked ? <Text style={styles.lockReason}>{lockReason || 'This chat is closed for new messages.'}</Text> : null}
      {!isLocked && typingText ? <Text style={styles.typingIndicator}>{typingText}</Text> : null}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {messages.map((message, index) => {
          const mine = String(message.senderId) === String(user?.user_id);
          return (
            <View key={`${message.id}-${message.createdAt}-${index}`} style={[styles.messageRow, mine ? styles.mineRow : styles.otherRow]}>
              <View style={[styles.bubbleWrap, mine ? styles.mineBubbleWrap : styles.otherBubbleWrap]}>
                <View style={[styles.bubble, mine ? styles.mineBubble : styles.otherBubble]}>
                  {isGroupChat ? <Text style={styles.senderName}>{getSenderName(message.senderId)}</Text> : null}
                  {message.productId ? (
                    <Pressable style={[styles.messageProductCard, mine && styles.mineMessageProductCard]} onPress={() => void handleOpenMessageProduct(message)}>
                      {message.productImageUrl ? <Image source={{ uri: message.productImageUrl }} style={styles.messageProductImage} /> : null}
                      <View style={styles.messageProductCopy}>
                        <Text numberOfLines={1} style={[styles.messageProductName, mine && styles.mineMessageProductName]}>{message.productName || 'Product'}</Text>
                        <Text style={[styles.messageProductPrice, mine && styles.mineMessageProductPrice]}>
                          {message.productPrice ? `RM ${Number(message.productPrice).toFixed(2)}` : 'Tap to view product'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={14} color={colors.slate500} />
                    </Pressable>
                  ) : null}
                  {message.imageUrl ? (
                    <Pressable
                      onPress={() => {
                        const imageUrl = String(message.imageUrl);
                        setGalleryImages(messageImageUrls);
                        setGalleryIndex(Math.max(0, messageImageUrls.indexOf(imageUrl)));
                      }}
                    >
                      <Image source={{ uri: message.imageUrl }} style={styles.messageImage} />
                    </Pressable>
                  ) : null}
                  {message.text ? <Text style={[styles.messageText, mine && styles.mineText]}>{message.text}</Text> : null}
                  <Text style={[styles.messageMeta, mine && styles.mineMeta]}>
                    {formatMessageTime(message.createdAt)}
                    {mine ? `  ${message.readAt ? 'Read' : 'Unread'}` : ''}
                  </Text>
                </View>
                <View style={[styles.bubbleTail, mine ? styles.mineTail : styles.otherTail]} />
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        {showInquiryCard ? (
          <View style={styles.inquiryDock}>
            {inquiryProductImage ? (
              <Pressable onPress={() => { setGalleryImages([inquiryProductImage]); setGalleryIndex(0); }}>
                <Image source={{ uri: inquiryProductImage }} style={styles.inquiryImage} />
              </Pressable>
            ) : null}
            <View style={styles.inquiryCopy}>
              <Text numberOfLines={1} style={styles.inquiryTitle}>
                {String(inquiryProductName || thread?.productName || 'Product inquiry')}
              </Text>
              <Text style={styles.inquiryMeta}>
                {inquiryProductPrice ? `RM ${inquiryProductPrice}` : 'Tap to send inquiry'}
              </Text>
            </View>
            <Pressable style={styles.inquiryButton} disabled={isLocked} onPress={() => void handleSendInquiry()}>
              <Text style={styles.inquiryButtonText}>Send Inquiry</Text>
            </Pressable>
          </View>
        ) : null}

        {pendingImageUrl ? (
          <View style={styles.pendingImageCard}>
            <Pressable
              onPress={() => {
                setGalleryImages([pendingImageUrl]);
                setGalleryIndex(0);
              }}
            >
              <Image source={{ uri: pendingImageUrl }} style={styles.pendingImage} />
            </Pressable>
            <View style={styles.pendingImageCopy}>
              <Text style={styles.pendingImageTitle}>Image ready</Text>
              <Text style={styles.pendingImageMeta}>Tap Send to deliver, or remove it first.</Text>
            </View>
            <Pressable style={styles.removePendingButton} onPress={() => setPendingImageUrl('')}>
              <Ionicons name="close" size={18} color="#be123c" />
            </Pressable>
          </View>
        ) : null}

        <View style={styles.composer}>
          <Pressable style={styles.attachButton} disabled={isUploading || isLocked} onPress={() => void handleSendImage('camera')}>
            <Ionicons name="camera-outline" size={18} color={colors.brand700} />
          </Pressable>
          <Pressable style={styles.attachButton} disabled={isUploading || isLocked} onPress={() => void handleSendImage('gallery')}>
            <Ionicons name="image-outline" size={18} color={colors.brand700} />
          </Pressable>
          <TextInput
            value={text}
            onChangeText={handleTextChange}
            placeholder={isLocked ? 'Chat is view-only' : isUploading ? 'Uploading image...' : pendingImageUrl ? 'Add caption (optional)' : 'Type a message'}
            placeholderTextColor={colors.slate500}
            style={styles.input}
            multiline
            editable={!isUploading && !isLocked}
          />
          <Pressable
            style={[styles.sendButton, (isLocked || (!text.trim() && !pendingImageUrl)) && styles.sendButtonDisabled]}
            disabled={isUploading || isLocked || (!text.trim() && !pendingImageUrl)}
            onPress={() => void handleSend()}
          >
            <Text style={styles.sendText}>{isUploading ? '...' : 'Send'}</Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={offerModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setOfferModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalKeyboardWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 24 : 24}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setOfferModalVisible(false)}>
            <Pressable style={styles.modalCard} onPress={() => undefined}>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.modalContent}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.modalHeaderRow}>
                  <Text style={styles.modalTitle}>Offer negotiation</Text>
                  <Pressable onPress={() => setOfferModalVisible(false)}>
                    <Ionicons name="close" size={20} color={colors.slate600} />
                  </Pressable>
                </View>
                <Text style={styles.modalStatus}>{latestOfferStatus}</Text>

                {String(user?.user_id ?? '') === String(thread?.sellerId ?? '') ? (
                  <>
                    <Text style={styles.modalLabel}>Counter amount (RM)</Text>
                    <TextInput
                      value={counterPriceInput}
                      onChangeText={setCounterPriceInput}
                      placeholder="e.g. 45"
                      keyboardType="numeric"
                      style={styles.modalInput}
                    />
                    <View style={styles.modalActionRow}>
                      <Pressable
                        style={[styles.modalActionButton, styles.modalAcceptButton, isOfferSubmitting && styles.modalActionDisabled]}
                        disabled={isOfferSubmitting || !latestOffer}
                        onPress={() => void handleSellerOfferAction('accept')}
                      >
                        <Text style={styles.modalActionText}>Accept</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.modalActionButton, styles.modalCounterButton, isOfferSubmitting && styles.modalActionDisabled]}
                        disabled={isOfferSubmitting || !latestOffer}
                        onPress={() => void handleSellerOfferAction('counter')}
                      >
                        <Text style={styles.modalActionText}>Counter</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.modalActionButton, styles.modalRejectButton, isOfferSubmitting && styles.modalActionDisabled]}
                        disabled={isOfferSubmitting || !latestOffer}
                        onPress={() => void handleSellerOfferAction('reject')}
                      >
                        <Text style={styles.modalActionText}>Reject</Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <>
                    {latestOffer?.status === 'countered' ? (
                      <Pressable
                        style={[styles.acceptCounterButton, isOfferSubmitting && styles.modalActionDisabled]}
                        disabled={isOfferSubmitting}
                        onPress={() => void handleAcceptCounterInChat()}
                      >
                        <Text style={styles.acceptCounterText}>
                          Accept counter at RM {Number(latestOffer.counter_price ?? latestOffer.offered_price).toFixed(2)}
                        </Text>
                      </Pressable>
                    ) : null}
                    <Text style={styles.modalLabel}>Your offer amount (RM)</Text>
                    <TextInput
                      value={offerPriceInput}
                      onChangeText={setOfferPriceInput}
                      placeholder={
                        Number.isFinite(productPriceCap) && productPriceCap > 0
                          ? `Max RM ${productPriceCap.toFixed(2)}`
                          : 'Enter amount'
                      }
                      keyboardType="numeric"
                      style={styles.modalInput}
                    />
                    <Pressable
                      style={[styles.sendOfferButton, isOfferSubmitting && styles.modalActionDisabled]}
                      disabled={isOfferSubmitting}
                      onPress={() => void handleSendOfferFromChat()}
                    >
                      <Text style={styles.sendOfferText}>{isOfferSubmitting ? 'Sending...' : 'Send Offer'}</Text>
                    </Pressable>
                  </>
                )}
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
      <ImageGalleryViewer
        images={galleryImages}
        initialIndex={galleryIndex ?? 0}
        visible={galleryIndex !== null}
        onClose={() => setGalleryIndex(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f6f8' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate200,
  },
  topBarActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  reportChatButton: { borderRadius: 999, backgroundColor: '#fff1f2', paddingHorizontal: 10, paddingVertical: 6 },
  reportChatText: { fontSize: 11, fontWeight: '800', color: '#be123c' },
  offerButton: { borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 6 },
  offerButtonText: { fontSize: 11, fontWeight: '800', color: colors.brand700 },
  lockBadge: { borderRadius: 999, backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 5, fontSize: 11, fontWeight: '900', color: '#991b1b' },
  sellerHeaderCard: {
    marginHorizontal: 14,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    backgroundColor: colors.white,
    padding: 10,
    ...shadows.card,
  },
  sellerHeaderAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brand50 },
  sellerHeaderAvatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand600,
  },
  sellerHeaderInitial: { fontSize: 18, fontWeight: '900', color: colors.white },
  sellerHeaderCopy: { flex: 1, gap: 2 },
  sellerHeaderName: { fontSize: 15, fontWeight: '900', color: colors.ink },
  sellerPresenceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sellerPresenceDot: { width: 8, height: 8, borderRadius: 4 },
  sellerPresenceDotOnline: { backgroundColor: '#16a34a' },
  sellerPresenceDotOffline: { backgroundColor: '#94a3b8' },
  sellerPresenceText: { fontSize: 11, fontWeight: '700', color: colors.slate500 },
  sellerResponseBadge: { fontSize: 11, fontWeight: '800', color: colors.brand700 },
  inquiryDock: { marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, backgroundColor: colors.white, padding: 10, ...shadows.card },
  inquiryImage: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.brand50 },
  inquiryCopy: { flex: 1 },
  inquiryTitle: { fontSize: 13, fontWeight: '900', color: colors.ink },
  inquiryMeta: { marginTop: 2, fontSize: 12, color: colors.slate600 },
  inquiryButton: { alignSelf: 'center', borderRadius: 999, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 8 },
  inquiryButtonText: { fontSize: 12, fontWeight: '800', color: colors.brand700 },
  lockReason: { marginHorizontal: 14, marginTop: 8, fontSize: 12, fontWeight: '700', color: '#b45309' },
  typingIndicator: { marginHorizontal: 16, marginTop: 6, marginBottom: 2, fontSize: 12, fontWeight: '700', color: colors.brand700 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 10 },
  messageRow: { flexDirection: 'row' },
  mineRow: { justifyContent: 'flex-end' },
  otherRow: { justifyContent: 'flex-start' },
  bubbleWrap: {
    maxWidth: '80%',
    position: 'relative',
  },
  mineBubbleWrap: { alignItems: 'flex-end', marginRight: 6 },
  otherBubbleWrap: { alignItems: 'flex-start', marginLeft: 6 },
  bubble: {
    minWidth: 86,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  mineBubble: {
    backgroundColor: '#d9fdd3',
    borderBottomRightRadius: 7,
  },
  otherBubble: {
    backgroundColor: '#eef2f5',
    borderBottomLeftRadius: 7,
  },
  bubbleTail: {
    position: 'absolute',
    bottom: 0,
    width: 0,
    height: 0,
  },
  mineTail: {
    right: -8,
    borderTopWidth: 11,
    borderTopColor: 'transparent',
    borderLeftWidth: 13,
    borderLeftColor: '#d9fdd3',
  },
  otherTail: {
    left: -8,
    borderTopWidth: 11,
    borderTopColor: 'transparent',
    borderRightWidth: 13,
    borderRightColor: '#eef2f5',
  },
  senderName: { marginBottom: 4, fontSize: 11, fontWeight: '900', color: colors.brand700 },
  messageProductCard: {
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.7)',
    padding: 8,
  },
  mineMessageProductCard: { backgroundColor: 'rgba(255,255,255,0.55)' },
  messageProductImage: { width: 40, height: 40, borderRadius: 8, backgroundColor: colors.brand50 },
  messageProductCopy: { flex: 1 },
  messageProductName: { fontSize: 12, fontWeight: '800', color: colors.ink },
  messageProductPrice: { marginTop: 2, fontSize: 11, color: colors.slate600 },
  mineMessageProductName: { color: colors.ink },
  mineMessageProductPrice: { color: colors.slate600 },
  messageImage: { width: 180, height: 180, borderRadius: 18, marginBottom: 6, backgroundColor: '#e5e7eb' },
  messageText: { fontSize: 15, lineHeight: 20, color: colors.ink },
  mineText: { color: colors.ink },
  messageMeta: { alignSelf: 'flex-end', marginTop: 5, fontSize: 10, color: '#718096' },
  mineMeta: { color: '#5f7f62' },
  composerWrap: {
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.slate200,
  },
  pendingImageCard: {
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  pendingImage: { width: 58, height: 58, borderRadius: 12, backgroundColor: colors.brand50 },
  pendingImageCopy: { flex: 1 },
  pendingImageTitle: { fontSize: 13, fontWeight: '900', color: colors.ink },
  pendingImageMeta: { marginTop: 2, fontSize: 11, lineHeight: 15, color: colors.slate600 },
  removePendingButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: '#fff1f2',
  },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  attachButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#edf8f4',
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 15,
    color: colors.ink,
  },
  sendButton: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.brand600,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.4 },
  sendText: { fontSize: 14, fontWeight: '700', color: colors.white },
  modalKeyboardWrap: { flex: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end', padding: 14 },
  modalCard: {
    borderRadius: 18,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 10,
    ...shadows.card,
  },
  modalContent: { gap: 10 },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 18, fontWeight: '900', color: colors.ink },
  modalStatus: { fontSize: 12, color: colors.slate600 },
  modalLabel: { marginTop: 2, fontSize: 12, fontWeight: '800', color: colors.slate600 },
  modalInput: {
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
  },
  modalActionRow: { flexDirection: 'row', gap: 8 },
  modalActionButton: { flex: 1, borderRadius: 12, paddingVertical: 10 },
  modalAcceptButton: { backgroundColor: '#166534' },
  modalCounterButton: { backgroundColor: colors.brand700 },
  modalRejectButton: { backgroundColor: '#b91c1c' },
  modalActionDisabled: { opacity: 0.65 },
  modalActionText: { textAlign: 'center', fontSize: 12, fontWeight: '800', color: colors.white },
  acceptCounterButton: { borderRadius: 12, backgroundColor: colors.brand50, paddingVertical: 10, paddingHorizontal: 10 },
  acceptCounterText: { textAlign: 'center', fontSize: 12, fontWeight: '800', color: colors.brand700 },
  sendOfferButton: { borderRadius: 12, backgroundColor: colors.brand600, paddingVertical: 12 },
  sendOfferText: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: colors.white },
});
