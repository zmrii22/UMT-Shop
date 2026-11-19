import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Link } from 'expo-router';
import { Alert, Linking, Modal, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useWishlist } from '@/hooks/use-wishlist';
import { colors, shadows } from '@/lib/theme';
import { reportProduct } from '@/services/report-service';
import type { Product } from '@/types/product';
import { formatCurrency } from '@/utils/currency';

const REPORT_REASONS = [
  'Suspicious or scam listing',
  'Prohibited or unsafe item',
  'Misleading description or fake photo',
  'Wrong category or spam',
  'Offensive content',
  'Other',
];

type ProductCardProps = {
  product: Product;
};

export function ProductCard({ product }: ProductCardProps) {
  const { isLoggedIn, user } = useAuth();
  const { isWishlisted, toggleItem } = useWishlist();
  const wishlisted = isWishlisted(product.$id);
  const [menuVisible, setMenuVisible] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [otherReason, setOtherReason] = useState('');
  const isUnavailable = product.status === 'sold' || product.stock <= 0;
  const productLink = `umtshop://product/${product.$id}`;
  const publicProductLink = `https://umtshop.app/product/${product.$id}`;
  const shareMessage = `${product.name}\n${formatCurrency(product.price)} on UMT Shop\n${publicProductLink}\nOpen in app: ${productLink}`;

  const submitReport = async () => {
    if (!user) {
      Alert.alert('Login required', 'Please login first before reporting a listing.');
      return;
    }

    if (String(product.seller_id) === String(user.user_id)) {
      Alert.alert('Own listing', 'You cannot report your own product listing.');
      return;
    }

    const reason = selectedReason === 'Other' ? otherReason.trim() : selectedReason;
    if (!reason) {
      Alert.alert('Reason required', 'Please choose or type a report reason.');
      return;
    }

    try {
      await reportProduct({
        productId: product.$id,
        reporterId: user.user_id,
        reason,
      });
      setReportVisible(false);
      setMenuVisible(false);
      setOtherReason('');
      setSelectedReason(REPORT_REASONS[0]);
      Alert.alert('Report submitted', 'Admin will review this listing.');
    } catch (error) {
      Alert.alert('Report failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <>
      <Link href={`/product/${product.$id}`} asChild>
        <Pressable style={styles.card}>
        <View style={styles.imageWrap}>
          <Image source={{ uri: product.imageUrls[0] ?? product.imageUrl }} style={styles.image} />
          {isUnavailable ? (
            <View style={[styles.statusBadge, product.status === 'sold' ? styles.statusSold : styles.statusReserved]}>
              <Text style={styles.statusBadgeText}>{product.status === 'sold' ? 'Sold Out' : 'Reserved'}</Text>
            </View>
          ) : null}
          <Pressable
            style={styles.menuButton}
            onPress={(event) => {
              event.stopPropagation();
              setMenuVisible(true);
            }}
          >
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.ink} />
          </Pressable>
        </View>
        <View style={styles.content}>
          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatCurrency(product.price)}</Text>
            <Pressable
              style={[styles.wishlistButton, wishlisted && styles.wishlistButtonActive]}
              onPress={(event) => {
                event.stopPropagation();

                if (!isLoggedIn) {
                  Alert.alert('Login required', 'Please log in first to use the wishlist.');
                  return;
                }

                if (String(product.seller_id) === String(user?.user_id)) {
                  Alert.alert('Own listing', 'You cannot wishlist your own product listing.');
                  return;
                }

                toggleItem(product);
              }}
            >
              <Ionicons
                name={wishlisted ? 'heart' : 'heart-outline'}
                size={20}
                color={wishlisted ? colors.white : colors.brand700}
              />
            </Pressable>
          </View>
          <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
          <View style={styles.metaRow}>
            <Text numberOfLines={1} style={styles.conditionText}>{product.condition || 'Good condition'}</Text>
            <Text style={styles.dot}>•</Text>
            <Text numberOfLines={1} style={styles.stockText}>
              {isUnavailable ? 'Unavailable' : `${product.stock} left`}
            </Text>
          </View>
        </View>
        </Pressable>
      </Link>

      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuVisible(false)}>
          <View style={styles.menuSheet}>
            <Text style={styles.menuTitle}>{product.name}</Text>
            <Pressable
              style={styles.menuAction}
              onPress={async () => {
                setMenuVisible(false);
                await Share.share({
                  title: product.name,
                  message: shareMessage,
                  url: publicProductLink,
                });
              }}
            >
              <Ionicons name="share-social-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuActionText}>Share listing</Text>
            </Pressable>
            <View style={styles.shareShortcutRow}>
              <Pressable
                style={styles.shareShortcut}
                onPress={async () => {
                  setMenuVisible(false);
                  const url = `whatsapp://send?text=${encodeURIComponent(shareMessage)}`;
                  const supported = await Linking.canOpenURL(url);
                  if (supported) {
                    await Linking.openURL(url);
                    return;
                  }
                  Alert.alert('WhatsApp unavailable', 'WhatsApp is not installed on this device. Use Share listing instead.');
                }}
              >
                <Ionicons name="logo-whatsapp" size={18} color="#16a34a" />
                <Text style={styles.shortcutText}>WhatsApp</Text>
              </Pressable>
              <Pressable
                style={styles.shareShortcut}
                onPress={async () => {
                  setMenuVisible(false);
                  const url = `tg://msg?text=${encodeURIComponent(shareMessage)}`;
                  const supported = await Linking.canOpenURL(url);
                  if (supported) {
                    await Linking.openURL(url);
                    return;
                  }
                  Alert.alert('Telegram unavailable', 'Telegram is not installed on this device. Use Share listing instead.');
                }}
              >
                <Ionicons name="paper-plane-outline" size={18} color="#0284c7" />
                <Text style={styles.shortcutText}>Telegram</Text>
              </Pressable>
            </View>
            <Pressable
              style={styles.menuAction}
              onPress={async () => {
                await Clipboard.setStringAsync(shareMessage);
                setMenuVisible(false);
                Alert.alert('Link copied', 'Product share text copied. You can paste it into WhatsApp, Telegram, Instagram, or messages.');
              }}
            >
              <Ionicons name="copy-outline" size={18} color={colors.brand700} />
              <Text style={styles.menuActionText}>Copy product link</Text>
            </Pressable>
            <Pressable
              style={styles.menuAction}
              onPress={() => {
                if (!isLoggedIn) {
                  setMenuVisible(false);
                  Alert.alert('Login required', 'Please login first before reporting a listing.');
                  return;
                }
                if (String(product.seller_id) === String(user?.user_id)) {
                  setMenuVisible(false);
                  Alert.alert('Own listing', 'You cannot report your own product listing.');
                  return;
                }
                setMenuVisible(false);
                setReportVisible(true);
              }}
            >
              <Ionicons name="flag-outline" size={18} color="#dc2626" />
              <Text style={[styles.menuActionText, styles.reportActionText]}>Report listing</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={reportVisible} transparent animationType="fade" onRequestClose={() => setReportVisible(false)}>
        <View style={styles.reportModalBackdrop}>
          <View style={styles.reportSheet}>
            <View style={styles.reportSheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.reportTitle}>Report listing</Text>
                <Text style={styles.reportSubtitle}>Choose a reason so admin can review faster.</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={() => setReportVisible(false)}>
                <Ionicons name="close" size={20} color={colors.slate600} />
              </Pressable>
            </View>
            {REPORT_REASONS.map((reason) => (
              <Pressable
                key={reason}
                style={[styles.reasonRow, selectedReason === reason && styles.reasonRowActive]}
                onPress={() => setSelectedReason(reason)}
              >
                <Ionicons
                  name={selectedReason === reason ? 'radio-button-on' : 'radio-button-off'}
                  size={18}
                  color={selectedReason === reason ? '#dc2626' : colors.slate500}
                />
                <Text style={[styles.reasonText, selectedReason === reason && styles.reasonTextActive]}>{reason}</Text>
              </Pressable>
            ))}
            {selectedReason === 'Other' ? (
              <TextInput
                value={otherReason}
                onChangeText={setOtherReason}
                placeholder="Type your reason"
                placeholderTextColor={colors.slate400}
                multiline
                style={styles.otherReasonInput}
              />
            ) : null}
            <Pressable style={styles.submitReportButton} onPress={submitReport}>
              <Text style={styles.submitReportText}>Submit report</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 8,
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: '#fffdf8',
    borderWidth: 1,
    borderColor: '#ece7dc',
  },
  content: {
    gap: 2,
    paddingHorizontal: 10,
    paddingTop: 7,
    paddingBottom: 8,
  },
  imageWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#f2eee7',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  name: {
    minHeight: 34,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  price: {
    flex: 1,
    fontSize: 17,
    fontWeight: '900',
    color: '#0f2f24',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metaRow: {
    minHeight: 16,
    marginTop: -2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  conditionText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate500,
  },
  dot: {
    fontSize: 10,
    color: colors.slate400,
  },
  stockText: {
    maxWidth: 56,
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand700,
  },
  wishlistButton: {
    height: 38,
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: '#d8efe4',
  },
  wishlistButtonActive: {
    backgroundColor: '#ef4444',
  },
  menuButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    height: 36,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  statusBadge: {
    position: 'absolute',
    left: 8,
    top: 8,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusSold: {
    backgroundColor: 'rgba(15,23,42,0.78)',
  },
  statusReserved: {
    backgroundColor: 'rgba(239,125,87,0.88)',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.white,
  },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)' },
  menuSheet: { margin: 16, borderRadius: 24, backgroundColor: colors.white, padding: 16, gap: 10, ...shadows.card },
  menuTitle: { fontSize: 16, fontWeight: '900', color: colors.ink },
  menuAction: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, backgroundColor: '#f8fafc', padding: 14 },
  menuActionText: { fontSize: 14, fontWeight: '800', color: colors.brand700 },
  reportActionText: { color: '#dc2626' },
  shareShortcutRow: { flexDirection: 'row', gap: 10 },
  shareShortcut: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 16,
    backgroundColor: colors.brand50,
    paddingVertical: 12,
  },
  shortcutText: { fontSize: 13, fontWeight: '900', color: colors.ink },
  reportModalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.45)' },
  reportSheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.white, padding: 20, gap: 12 },
  reportSheetHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  reportTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  reportSubtitle: { marginTop: 3, fontSize: 13, color: colors.slate600 },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#f1f5f9' },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.slate200, padding: 12 },
  reasonRowActive: { borderColor: '#fecaca', backgroundColor: '#fff1f2' },
  reasonText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.slate600 },
  reasonTextActive: { color: '#be123c' },
  otherReasonInput: {
    minHeight: 88,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: '#f8fafc',
    padding: 12,
    fontSize: 14,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  submitReportButton: { alignItems: 'center', borderRadius: 999, backgroundColor: '#dc2626', paddingVertical: 14 },
  submitReportText: { fontSize: 15, fontWeight: '900', color: colors.white },
});
