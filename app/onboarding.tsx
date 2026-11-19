import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, shadows } from '@/lib/theme';

const SLIDES = [
  {
    icon: 'shield-checkmark-outline',
    title: 'Safe Student Trading',
    text: 'Browse and trade inside a campus-focused marketplace built around verified student accounts.',
    color: '#147f5e',
  },
  {
    icon: 'card-outline',
    title: 'Fast Protected Payment',
    text: 'Checkout is designed around escrow flow, payment feedback, and order tracking for safer C2C deals.',
    color: '#f97316',
  },
  {
    icon: 'navigate-outline',
    title: 'Easy To Navigate',
    text: 'Search, wishlist, chat, sell, track delivery, and manage listings from a simple mobile-first experience.',
    color: '#2563eb',
  },
] as const;

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const fade = useRef(new Animated.Value(1)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const [activeIndex, setActiveIndex] = useState(0);

  const updateSlide = (index: number) => {
    setActiveIndex(index);
    fade.setValue(0);
    pulse.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: 420,
      useNativeDriver: true,
    }).start();
    Animated.spring(pulse, {
      toValue: 1,
      damping: 16,
      stiffness: 120,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  };

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.2, duration: 1800, useNativeDriver: true }),
      ])
    ).start();

    return undefined;
  }, [pulse]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          updateSlide(Math.round(event.nativeEvent.contentOffset.x / width));
        }}
      >
        {SLIDES.map((slide, index) => (
          <View key={slide.title} style={[styles.slide, { width, paddingTop: insets.top + 34 }]}>
            <Animated.View
              style={[
                styles.iconOrb,
                {
                  backgroundColor: slide.color,
                  opacity: fade,
                  transform: [
                    { translateY: pulse.interpolate({ inputRange: [0, 1], outputRange: [14, -3] }) },
                    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.02] }) },
                  ],
                },
              ]}
            >
              <Ionicons name={slide.icon} size={74} color={colors.white} />
            </Animated.View>
            <Animated.View style={[styles.copyCard, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
              <Text style={styles.step}>Feature {index + 1} of {SLIDES.length}</Text>
              <Text style={styles.title}>{slide.title}</Text>
              <Text style={styles.text}>{slide.text}</Text>
              {index === SLIDES.length - 1 ? (
                <Pressable style={styles.startButton} onPress={() => router.replace('/(tabs)/home')}>
                  <Text style={styles.startButtonText}>Go to Homepage</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.white} />
                </Pressable>
              ) : null}
            </Animated.View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 16, 28) }]}>
        <View style={styles.dots}>
          {SLIDES.map((slide, index) => (
            <View key={slide.title} style={[styles.dot, activeIndex === index && styles.dotActive]} />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6fff9' },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 28 },
  iconOrb: {
    width: 178,
    height: 178,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 89,
    ...shadows.card,
  },
  copyCard: {
    width: '100%',
    borderRadius: 30,
    backgroundColor: colors.white,
    padding: 24,
    ...shadows.card,
  },
  step: { fontSize: 12, fontWeight: '900', letterSpacing: 1.2, textTransform: 'uppercase', color: colors.brand700 },
  title: { marginTop: 10, fontSize: 32, fontWeight: '900', color: colors.ink },
  text: { marginTop: 12, fontSize: 16, lineHeight: 24, color: colors.slate600 },
  startButton: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 22,
    backgroundColor: colors.brand700,
    paddingVertical: 15,
  },
  startButtonText: { fontSize: 15, fontWeight: '900', color: colors.white },
  footer: { position: 'absolute', left: 20, right: 20, bottom: 0, gap: 16 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#cbd5e1' },
  dotActive: { width: 28, backgroundColor: colors.brand700 },
});
