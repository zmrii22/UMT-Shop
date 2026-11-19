import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors } from '@/lib/theme';

type ImageGalleryViewerProps = {
  images: string[];
  initialIndex?: number;
  visible: boolean;
  onClose: () => void;
};

export function ImageGalleryViewer({ images, initialIndex = 0, visible, onClose }: ImageGalleryViewerProps) {
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<string> | null>(null);
  const safeImages = images.filter(Boolean);
  const [activeIndex, setActiveIndex] = useState(initialIndex);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const nextIndex = Math.min(Math.max(initialIndex, 0), Math.max(safeImages.length - 1, 0));
    setActiveIndex(nextIndex);
    if (safeImages.length) {
      requestAnimationFrame(() => {
        listRef.current?.scrollToIndex({ index: nextIndex, animated: false });
      });
    }
  }, [initialIndex, safeImages.length, visible, width]);

  const goTo = (nextIndex: number) => {
    if (!safeImages.length) {
      return;
    }
    const clampedIndex = Math.min(Math.max(nextIndex, 0), safeImages.length - 1);
    setActiveIndex(clampedIndex);
    listRef.current?.scrollToIndex({ index: clampedIndex, animated: true });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.topBar}>
          <Text style={styles.counter}>
            {safeImages.length ? `${activeIndex + 1} / ${safeImages.length}` : '0 / 0'}
          </Text>
          <Pressable style={styles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.white} />
          </Pressable>
        </View>

        <FlatList
          ref={listRef}
          data={safeImages}
          horizontal
          pagingEnabled
          keyExtractor={(item, index) => `${item}-${index}`}
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onScrollToIndexFailed={(info) => {
            requestAnimationFrame(() => {
              listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            });
          }}
          onMomentumScrollEnd={(event) => {
            const nextIndex = Math.round(event.nativeEvent.contentOffset.x / width);
            setActiveIndex(nextIndex);
          }}
          renderItem={({ item }) => (
            <View style={[styles.slide, { width }]}>
              <ScrollView
                style={styles.zoomScroll}
                contentContainerStyle={styles.zoomContent}
                maximumZoomScale={3}
                minimumZoomScale={1}
                centerContent
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
              >
                <Image source={{ uri: item }} style={styles.image} contentFit="contain" />
              </ScrollView>
            </View>
          )}
        />

        {safeImages.length > 1 ? (
          <>
            <Pressable
              style={[styles.arrowButton, styles.leftArrow, activeIndex === 0 && styles.arrowDisabled]}
              disabled={activeIndex === 0}
              onPress={() => goTo(activeIndex - 1)}
            >
              <Ionicons name="chevron-back" size={30} color={colors.white} />
            </Pressable>
            <Pressable
              style={[styles.arrowButton, styles.rightArrow, activeIndex === safeImages.length - 1 && styles.arrowDisabled]}
              disabled={activeIndex === safeImages.length - 1}
              onPress={() => goTo(activeIndex + 1)}
            >
              <Ionicons name="chevron-forward" size={30} color={colors.white} />
            </Pressable>
          </>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 48,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counter: { borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 12, paddingVertical: 7, fontSize: 13, fontWeight: '900', color: colors.white },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)' },
  slide: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  zoomScroll: { width: '100%', height: '100%' },
  zoomContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  image: { width: '100%', height: '82%' },
  arrowButton: {
    position: 'absolute',
    top: '48%',
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  leftArrow: { left: 14 },
  rightArrow: { right: 14 },
  arrowDisabled: { opacity: 0.25 },
});
