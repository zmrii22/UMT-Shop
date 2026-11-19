import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/hooks/use-auth';
import { CATEGORY_OPTIONS, CONDITION_OPTIONS } from '@/lib/marketplace';
import { colors, shadows } from '@/lib/theme';
import { uploadImagesToCloudinary } from '@/services/cloudinary-service';
import { getProductById, updateProduct } from '@/services/products-service';

type DraftImage = {
  uri: string;
  uploaded: boolean;
  name: string;
  type: string;
};

export default function EditProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState(1);
  const [selectedCondition, setSelectedCondition] = useState<(typeof CONDITION_OPTIONS)[number]>('New');
  const [stock, setStock] = useState('1');
  const [status, setStatus] = useState<'active' | 'reserved' | 'sold'>('active');
  const [meetupAvailable, setMeetupAvailable] = useState(false);
  const [pickupSpot, setPickupSpot] = useState('');
  const [images, setImages] = useState<DraftImage[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!id) {
      return;
    }

    getProductById(id).then((product) => {
      if (!product) {
        return;
      }

      setTitle(product.name);
      setDescription(product.description);
      setPrice(String(product.price));
      setSelectedCategoryId(product.categoryId);
      setStock(String(product.stock));
      setStatus(product.status);
      setMeetupAvailable(product.meetupAvailable);
      setPickupSpot(product.pickupSpot);
      setSelectedCondition(
        CONDITION_OPTIONS.find((condition) => condition === product.condition) ?? 'Used'
      );
      setImages(
        (product.imageUrls.length ? product.imageUrls : [product.imageUrl]).filter(Boolean).map((uri, index) => ({
          uri,
          uploaded: true,
          name: `existing-${index}.jpg`,
          type: 'image/jpeg',
        }))
      );
    });
  }, [id]);

  const handlePickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert('Gallery permission needed', 'Please allow photo library access to choose product images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      allowsMultipleSelection: true,
      quality: 0.8,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      selectionLimit: 5,
    });

    if (result.canceled) {
      return;
    }

    setImages((current) => {
      const picked = result.assets.map((asset, index) => ({
        uri: asset.uri,
        uploaded: false,
        type: asset.mimeType ?? 'image/jpeg',
        name: asset.fileName ?? `product-${Date.now()}-${index}.jpg`,
      }));

      return [...current, ...picked].slice(0, 5);
    });
  };

  const handleTakePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert('Camera permission needed', 'Please allow camera access to take product photos.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.8,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });

    if (result.canceled || !result.assets.length) {
      return;
    }

    setImages((current) => {
      const asset = result.assets[0];
      return [
        ...current,
        {
          uri: asset.uri,
          uploaded: false,
          type: asset.mimeType ?? 'image/jpeg',
          name: asset.fileName ?? `camera-${Date.now()}.jpg`,
        },
      ].slice(0, 5);
    });
  };

  const handleRemoveImage = (uri: string) => {
    setImages((current) => current.filter((image) => image.uri !== uri));
  };

  const handleSubmit = async () => {
    if (!id || !user) {
      return;
    }

    if (!images.length) {
      Alert.alert('Add images', 'Please keep at least one product image.');
      return;
    }

    if (title.trim().length < 3) {
      Alert.alert('Invalid title', 'Product title must be at least 3 characters.');
      return;
    }

    if (description.trim().length < 10) {
      Alert.alert('Invalid description', 'Please add a clearer product description with at least 10 characters.');
      return;
    }

    if (!Number.isFinite(Number(price)) || Number(price) <= 0) {
      Alert.alert('Invalid price', 'Please enter a valid product price greater than 0.');
      return;
    }

    if (!Number.isFinite(Number(stock)) || Number(stock) < 0) {
      Alert.alert('Invalid stock', 'Please enter a valid stock quantity.');
      return;
    }

    setIsSubmitting(true);

    try {
      const existingUrls = images.filter((image) => image.uploaded).map((image) => image.uri);
      const freshUploads = images.filter((image) => !image.uploaded);
      const uploadedUrls = freshUploads.length ? await uploadImagesToCloudinary(freshUploads) : [];

      await updateProduct(id, {
        sellerId: user.user_id,
        title: title.trim(),
        description: description.trim(),
        price: Number(price),
        categoryId: selectedCategoryId,
        condition: selectedCondition,
        images: [...existingUrls, ...uploadedUrls],
        stock: Number(stock),
        status,
        meetupAvailable,
        pickupSpot: meetupAvailable ? pickupSpot : '',
      });

      Alert.alert('Product updated', 'Your listing has been updated.');
      router.back();
    } catch (error) {
      Alert.alert('Update failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.card}>
        <Text style={styles.title}>Edit listing</Text>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Gallery</Text>
          <View style={styles.photoActions}>
            <Pressable style={styles.photoButton} onPress={() => void handleTakePhoto()}>
              <Ionicons name="camera-outline" size={18} color={colors.white} />
              <Text style={styles.photoButtonText}>Camera</Text>
            </Pressable>
            <Pressable style={styles.photoButtonSecondary} onPress={() => void handlePickImages()}>
              <Ionicons name="images-outline" size={18} color={colors.brand700} />
              <Text style={styles.photoButtonSecondaryText}>Gallery</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imageRow}>
          {images.map((image) => (
            <View key={image.uri} style={styles.imageCard}>
              <Image source={{ uri: image.uri }} style={styles.imagePreview} />
              {!image.uploaded ? <View style={styles.newBadge}><Text style={styles.newBadgeText}>New</Text></View> : null}
              <Pressable style={styles.removeImageButton} onPress={() => handleRemoveImage(image.uri)}>
                <Ionicons name="close" size={14} color={colors.white} />
              </Pressable>
            </View>
          ))}
        </ScrollView>

        <TextField label="Title" value={title} onChangeText={setTitle} />
        <TextField label="Description" value={description} onChangeText={setDescription} multiline />
        <TextField label="Price" keyboardType="numeric" value={price} onChangeText={setPrice} />
        <TextField label="Stock" keyboardType="numeric" value={stock} onChangeText={setStock} />

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Category</Text>
          <View style={styles.optionWrap}>
            {CATEGORY_OPTIONS.map((category) => {
              const active = selectedCategoryId === category.id;

              return (
                <Pressable
                  key={category.id}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() => setSelectedCategoryId(category.id)}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>{category.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Listing status</Text>
          <View style={styles.optionWrap}>
            {(['active', 'reserved', 'sold'] as const).map((value) => (
              <Pressable key={value} style={[styles.optionChip, status === value && styles.optionChipActive]} onPress={() => setStatus(value)}>
                <Text style={[styles.optionText, status === value && styles.optionTextActive]}>{value}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Exchange</Text>
          <View style={styles.optionWrap}>
            <Pressable style={[styles.optionChip, meetupAvailable && styles.optionChipActive]} onPress={() => setMeetupAvailable(true)}>
              <Text style={[styles.optionText, meetupAvailable && styles.optionTextActive]}>Meetup Available</Text>
            </Pressable>
            <Pressable style={[styles.optionChip, !meetupAvailable && styles.optionChipActive]} onPress={() => setMeetupAvailable(false)}>
              <Text style={[styles.optionText, !meetupAvailable && styles.optionTextActive]}>Delivery Only</Text>
            </Pressable>
          </View>
        </View>

        {meetupAvailable ? <TextField label="Pickup spot" value={pickupSpot} onChangeText={setPickupSpot} /> : null}

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Condition</Text>
          <View style={styles.optionWrap}>
            {CONDITION_OPTIONS.map((condition) => {
              const active = selectedCondition === condition;

              return (
                <Pressable
                  key={condition}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() => setSelectedCondition(condition)}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>{condition}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Pressable style={[styles.button, isSubmitting && styles.buttonDisabled]} onPress={() => void handleSubmit()}>
          <Text style={styles.buttonText}>{isSubmitting ? 'Saving...' : 'Save Changes'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 20, gap: 16, ...shadows.card },
  title: { fontSize: 24, fontWeight: '700', color: colors.ink },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  photoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  photoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    backgroundColor: colors.brand600,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  photoButtonText: { fontSize: 13, fontWeight: '700', color: colors.white },
  photoButtonSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    backgroundColor: colors.brand50,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  photoButtonSecondaryText: { fontSize: 13, fontWeight: '700', color: colors.brand700 },
  imageRow: { gap: 12, paddingRight: 10 },
  imageCard: { position: 'relative' },
  imagePreview: { width: 112, height: 112, borderRadius: 20, backgroundColor: colors.brand50 },
  removeImageButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: 'rgba(20,35,28,0.75)',
  },
  newBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    borderRadius: 999,
    backgroundColor: colors.brand600,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  newBadgeText: { fontSize: 11, fontWeight: '700', color: colors.white },
  fieldGroup: { gap: 8 },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  optionChip: {
    borderRadius: 999,
    backgroundColor: colors.brand50,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  optionChipActive: { backgroundColor: colors.brand600 },
  optionText: { fontSize: 13, fontWeight: '600', color: colors.brand700 },
  optionTextActive: { color: colors.white },
  button: { marginTop: 8, borderRadius: 20, backgroundColor: colors.brand600, paddingVertical: 16 },
  buttonDisabled: { opacity: 0.75 },
  buttonText: { textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.white },
});
